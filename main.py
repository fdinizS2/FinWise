import hashlib
import hmac
import json
import logging
import uuid
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request, Response
from pydantic import BaseModel

from starlette.concurrency import run_in_threadpool

from . import db, midia, twilio
from .bot import processar
from .config import settings
from .whatsapp import enviar_texto

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("finwise")


@asynccontextmanager
async def lifespan(_: FastAPI):
    conn = db.conectar()
    db.init_db(conn)
    db.semear_usuarios(conn, settings.seed_users)
    conn.close()
    yield


app = FastAPI(title="FinWise WhatsApp Bot", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok"}


def assinatura_valida(corpo: bytes, header: Optional[str]) -> bool:
    """A Meta assina o corpo com HMAC-SHA256 usando o App Secret (header X-Hub-Signature-256)."""
    if not settings.app_secret:
        return settings.dev_mode  # sem segredo configurado, só aceita em modo dev
    if not header or not header.startswith("sha256="):
        return False
    esperado = hmac.new(settings.app_secret.encode(), corpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, header.removeprefix("sha256="))


@app.get("/webhook")
def verificar(
    mode: Optional[str] = Query(None, alias="hub.mode"),
    token: Optional[str] = Query(None, alias="hub.verify_token"),
    challenge: Optional[str] = Query(None, alias="hub.challenge"),
):
    """Handshake de verificação do webhook (configurado no painel da Meta)."""
    if mode == "subscribe" and settings.verify_token and hmac.compare_digest(token or "", settings.verify_token):
        return Response(content=challenge or "", media_type="text/plain")
    raise HTTPException(status_code=403, detail="token inválido")


async def tratar_mensagem(numero: str, texto: Optional[str], wamid: str) -> None:
    try:
        conn = db.conectar()
        try:
            respostas = processar(conn, numero, texto, wamid)
        finally:
            conn.close()
        for r in respostas:
            await enviar_texto(numero, r)
    except Exception:
        log.exception("Erro ao tratar mensagem %s", wamid)


@app.post("/webhook")
async def receber(request: Request, tarefas: BackgroundTasks):
    corpo = await request.body()
    if not assinatura_valida(corpo, request.headers.get("X-Hub-Signature-256")):
        raise HTTPException(status_code=403, detail="assinatura inválida")
    dados = json.loads(corpo or b"{}")
    for entry in dados.get("entry", []):
        for change in entry.get("changes", []):
            for m in change.get("value", {}).get("messages", []):  # "statuses" (entregue/lido) são ignorados
                texto = m.get("text", {}).get("body") if m.get("type") == "text" else None
                tarefas.add_task(tratar_mensagem, m["from"], texto, m["id"])
    return {"ok": True}  # responder 200 rápido evita reenvios da Meta


# ---------- Twilio (sandbox do WhatsApp) ----------
@app.post("/twilio/webhook")
async def twilio_webhook(request: Request, tarefas: BackgroundTasks):
    corpo = await request.body()
    params = twilio.parse_form(corpo)
    if settings.twilio_auth_token:
        url = settings.twilio_webhook_url or str(request.url)
        if not twilio.assinatura_valida(url, params, request.headers.get("X-Twilio-Signature"), settings.twilio_auth_token):
            log.warning("Twilio: assinatura inválida (URL usada na conferência: %s)", url)
            raise HTTPException(status_code=403, detail="assinatura inválida")
    elif not settings.dev_mode:
        raise HTTPException(status_code=403, detail="TWILIO_AUTH_TOKEN não configurado")

    numero = twilio.numero_de(params)

    # Áudio ou foto: responde 200 já e processa em segundo plano (resultado volta pela API do Twilio)
    if int(params.get("NumMedia", "0") or 0) > 0 and params.get("MediaUrl0"):
        log.info("Twilio: mídia %s recebida (%s), processando em segundo plano",
                 (params.get("MessageSid") or "")[-6:], params.get("MediaContentType0", ""))
        tarefas.add_task(midia.tratar_midia_twilio, params.get("From", ""), params.get("To", ""), numero,
                         params.get("MessageSid") or uuid.uuid4().hex,
                         params.get("MediaContentType0", ""), params["MediaUrl0"])
        return Response(content=twilio.twiml([]), media_type="text/xml")

    texto = params.get("Body", "").strip() or None  # mídia sem legenda cai em "só entendo texto"
    sid = params.get("MessageSid") or uuid.uuid4().hex  # RI003: o Twilio pode reenviar a mesma mensagem

    def rodar() -> list[str]:
        conn = db.conectar()
        try:
            return processar(conn, numero, texto, sid)
        finally:
            conn.close()

    try:
        respostas = await run_in_threadpool(rodar)
    except Exception:
        log.exception("Erro ao tratar mensagem %s", sid)
        respostas = ["Tive um problema para processar sua mensagem. Tente de novo em instantes."]
    log.info("Twilio: texto %s de=%s para=%s -> %d resposta(s); início=%r", sid[-6:], params.get("From"),
             params.get("To"), len(respostas), respostas[0][:30] if respostas else None)

    # Com SID + token, responde pela API REST: o erro real do Twilio (ex.: 63038, 63016, 21608) aparece nos logs.
    if respostas and settings.twilio_account_sid and settings.twilio_auth_token and params.get("From") and params.get("To"):
        if await midia.enviar(params["From"], params["To"], respostas):
            return Response(content=twilio.twiml([]), media_type="text/xml")
        log.warning("Envio pela API falhou; devolvendo a resposta em TwiML como alternativa")
    return Response(content=twilio.twiml(respostas), media_type="text/xml")


# ---------- rotas de desenvolvimento (DEV_MODE=1) ----------
class NovoUsuario(BaseModel):
    nome: str
    telefone: str


class Simulacao(BaseModel):
    numero: str
    texto: str
    wamid: Optional[str] = None


def _so_dev():
    if not settings.dev_mode:
        raise HTTPException(status_code=404)


@app.post("/dev/usuarios")
def dev_criar_usuario(u: NovoUsuario):
    _so_dev()
    conn = db.conectar()
    try:
        return {"id": db.criar_usuario(conn, u.nome, u.telefone)}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()


@app.post("/dev/simular")
def dev_simular(s: Simulacao):
    """Roda o bot sem passar pela Meta (não envia nada ao WhatsApp)."""
    _so_dev()
    conn = db.conectar()
    try:
        return {"respostas": processar(conn, s.numero, s.texto, s.wamid or uuid.uuid4().hex)}
    finally:
        conn.close()
