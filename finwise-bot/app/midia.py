"""Tratamento em segundo plano de áudio e foto de nota fiscal recebidos pelo Twilio.
O webhook responde na hora (o Twilio só espera ~15 s) e o resultado é enviado depois pela API do Twilio."""
import logging
from typing import Optional

from . import bot, db, ia
from .config import settings

log = logging.getLogger("finwise.midia")


def tipo_de_midia(mime: str) -> Optional[str]:
    m = (mime or "").lower()
    if m.startswith("audio/"):
        return "audio"
    if m.startswith("image/"):
        return "foto"
    return None


async def baixar(url: str, mime: str) -> tuple[bytes, str]:
    import httpx

    auth = (settings.twilio_account_sid, settings.twilio_auth_token)
    async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client:
        r = await client.get(url, auth=auth)
    r.raise_for_status()
    if len(r.content) > settings.max_media_bytes:
        raise ValueError("arquivo maior que o limite")
    return r.content, (r.headers.get("content-type") or mime).split(";")[0]


_content_sid: str = ""  # template de texto simples ({{1}}), criado sob demanda


async def _garantir_content_sid(client) -> str:
    """Alguns remetentes do sandbox exigem ContentSid (erro 21654). Cria uma vez um template twilio/text com {{1}}."""
    global _content_sid
    import os

    if _content_sid:
        return _content_sid
    _content_sid = os.getenv("TWILIO_CONTENT_SID", "")
    if _content_sid:
        return _content_sid
    r = await client.post(
        "https://content.twilio.com/v1/Content",
        json={"friendly_name": "finwise_texto", "language": "pt_BR", "variables": {"1": "texto"},
              "types": {"twilio/text": {"body": "{{1}}"}}},
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
    )
    if r.status_code >= 400:
        log.error("Falha ao criar template de texto no Twilio: %s %s", r.status_code, r.text[:500])
        return ""
    _content_sid = r.json().get("sid", "")
    log.info("Twilio: template de texto criado (%s). Para não recriar, defina TWILIO_CONTENT_SID=%s", _content_sid, _content_sid)
    return _content_sid


async def enviar(para: str, de: str, textos: list[str]) -> bool:
    """Envia pela API REST do Twilio e registra no log o SID/status ou o código de erro real."""
    import json

    import httpx

    if not (settings.twilio_account_sid and settings.twilio_auth_token):
        log.error("TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN ausentes; resposta não enviada")
        return False
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    auth = (settings.twilio_account_sid, settings.twilio_auth_token)
    ok = True
    async with httpx.AsyncClient(timeout=20) as client:
        for texto in textos:
            r = await client.post(url, data={"To": para, "From": de, "Body": texto}, auth=auth)
            if r.status_code == 400 and '"code":21654' in r.text.replace(" ", ""):
                sid = await _garantir_content_sid(client)
                if sid:
                    r = await client.post(url, data={"To": para, "From": de, "ContentSid": sid,
                                                     "ContentVariables": json.dumps({"1": texto})}, auth=auth)
            if r.status_code >= 400:
                ok = False
                log.error("Falha ao enviar pelo Twilio: %s %s", r.status_code, r.text[:500])
            else:
                d = r.json()
                log.info("Twilio: enviada %s status=%s para=%s", (d.get("sid") or "")[-6:], d.get("status"), para)
    return ok


async def _extrair_e_concluir(conn, ctx: dict, kind: str, url: str, mime: str) -> list[str]:
    if not settings.gemini_api_key:
        return [bot.IA_INDISPONIVEL]
    try:
        conteudo, mime_real = await baixar(url, mime)
        dados = await ia.extrair(kind, conteudo, mime_real, ctx["categorias"], db.agora().date().isoformat())
        return bot.concluir_midia(conn, ctx, kind, dados)
    except Exception:
        log.exception("Falha ao tratar %s (interação %s)", kind, ctx.get("interacao_id"))
        return [bot.FALHA_MIDIA]


async def tratar_midia_twilio(para: str, de: str, numero: str, sid: str, mime: str, url: str) -> None:
    """para = 'whatsapp:+55...' (quem enviou); de = número do sandbox/remetente do bot."""
    try:
        kind = tipo_de_midia(mime)
        conn = db.conectar()
        try:
            if kind is None:
                respostas = bot.processar(conn, numero, None, sid)  # tipo não suportado
            else:
                ctx, respostas = bot.iniciar_midia(conn, numero, sid, kind)
                if ctx is not None:
                    respostas = await _extrair_e_concluir(conn, ctx, kind, url, mime)
        finally:
            conn.close()
        if respostas:
            await enviar(para, de, respostas)
    except Exception:
        log.exception("Erro ao tratar mídia %s", sid)
