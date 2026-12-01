"""Canal Twilio (sandbox do WhatsApp). O Twilio envia a mensagem como formulário (POST) e
aceitamos a resposta direto no corpo, em TwiML, sem precisar chamar a API de envio."""
import base64
import hashlib
import hmac
import re
from urllib.parse import parse_qsl
from xml.sax.saxutils import escape


def parse_form(corpo: bytes) -> dict[str, str]:
    return dict(parse_qsl(corpo.decode("utf-8"), keep_blank_values=True))


def assinatura_valida(url: str, params: dict[str, str], header: str | None, auth_token: str) -> bool:
    """X-Twilio-Signature = base64(HMAC-SHA1(auth_token, url + parâmetros ordenados como chave+valor))."""
    if not header:
        return False
    base = url + "".join(k + params[k] for k in sorted(params))
    esperado = base64.b64encode(hmac.new(auth_token.encode(), base.encode(), hashlib.sha1).digest()).decode()
    return hmac.compare_digest(esperado, header)


def numero_de(params: dict[str, str]) -> str:
    """'whatsapp:+5511999998888' -> '5511999998888'"""
    return re.sub(r"\D", "", params.get("From", ""))


def twiml(respostas: list[str]) -> str:
    msgs = "".join(f"<Message>{escape(r)}</Message>" for r in respostas)
    return f'<?xml version="1.0" encoding="UTF-8"?><Response>{msgs}</Response>'
