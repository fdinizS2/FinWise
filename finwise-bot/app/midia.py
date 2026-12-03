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


async def enviar(para: str, de: str, textos: list[str]) -> bool:
    """Envia pela API REST do Twilio e registra no log o SID/status ou o código de erro real."""
    import httpx

    if not (settings.twilio_account_sid and settings.twilio_auth_token):
        log.error("TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN ausentes; resposta não enviada")
        return False
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    ok = True
    async with httpx.AsyncClient(timeout=20) as client:
        for texto in textos:
            r = await client.post(url, data={"To": para, "From": de, "Body": texto},
                                  auth=(settings.twilio_account_sid, settings.twilio_auth_token))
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
