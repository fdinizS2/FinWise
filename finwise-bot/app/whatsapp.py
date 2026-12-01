"""Envio de mensagens pela WhatsApp Cloud API (Meta)."""
import logging

import httpx

from .config import settings

log = logging.getLogger("finwise.whatsapp")


async def enviar_texto(para: str, texto: str) -> None:
    if not (settings.access_token and settings.phone_number_id):
        log.warning("WhatsApp não configurado; resposta NÃO enviada a %s: %s", para, texto)
        return
    url = f"https://graph.facebook.com/{settings.graph_version}/{settings.phone_number_id}/messages"
    payload = {"messaging_product": "whatsapp", "to": para, "type": "text", "text": {"body": texto}}
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(url, json=payload, headers={"Authorization": f"Bearer {settings.access_token}"})
    if r.status_code >= 400:
        log.error("Falha ao enviar para %s: %s %s", para, r.status_code, r.text)
