"""Extração de lançamentos a partir de áudio e de foto de nota fiscal (Google Gemini).
A mídia é enviada para a IA só durante a chamada; o que guardamos é o JSON resultante."""
import base64
import json
import re

from .config import settings

URL = "https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"


def _cats(cats: dict) -> str:
    return (f"Categorias de GASTO: {', '.join(cats.get('GASTO', []))}. "
            f"Categorias de ENTRADA: {', '.join(cats.get('ENTRADA', []))}.")


def prompt_audio(cats: dict, hoje: str) -> str:
    return (
        "Você é o assistente financeiro do FinWise. O áudio é uma mensagem de WhatsApp, em português do Brasil, "
        "em que a pessoa descreve UM lançamento financeiro. Transcreva e extraia os dados.\n"
        f"Hoje é {hoje}. {_cats(cats)}\n"
        "Regras: 'gastei', 'paguei', 'comprei' = GASTO; 'recebi', 'ganhei' = ENTRADA. "
        "O valor é em reais, como número com ponto decimal (ex.: 45.9). "
        "Escolha a categoria somente entre as listadas do tipo correspondente; se nenhuma servir, use null. "
        'Se o áudio não descrever um lançamento com valor, use "valido": false.\n'
        'Responda SOMENTE com JSON neste formato: {"valido": boolean, "transcricao": string, '
        '"tipo": "GASTO" ou "ENTRADA", "valor": number, "descricao": string curta, '
        '"categoria": string ou null, "data": "AAAA-MM-DD" ou null}'
    )


def prompt_nota(cats: dict, hoje: str) -> str:
    return (
        "Esta é a foto de uma nota ou cupom fiscal brasileiro. Extraia os dados da compra.\n"
        f"Hoje é {hoje}. {_cats(cats)}\n"
        "Regras: o valor é o TOTAL PAGO (total final, não subtotal nem preço de item), em reais, número com ponto decimal. "
        "A descrição é o nome do estabelecimento. A data da compra deve ser convertida de DD/MM/AAAA para AAAA-MM-DD "
        "(use null se não estiver legível). Escolha a categoria somente entre as de GASTO listadas; se nenhuma servir, use null. "
        "NÃO inclua CPF, CNPJ, endereço nem dados pessoais. "
        'Se a imagem não for uma nota legível ou não houver total, use "valido": false.\n'
        'Responda SOMENTE com JSON neste formato: {"valido": boolean, "tipo": "GASTO", "valor": number, '
        '"descricao": string, "categoria": string ou null, "data": "AAAA-MM-DD" ou null}'
    )


def extrair_json(texto: str):
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", texto.strip(), flags=re.MULTILINE).strip()
    dados = json.loads(t)
    return dados[0] if isinstance(dados, list) and dados else dados


async def _chamar(prompt: str, conteudo: bytes, mime: str):
    import httpx

    corpo = {
        "contents": [{"parts": [
            {"text": prompt},
            {"inlineData": {"mimeType": mime.split(";")[0].strip().lower(),
                            "data": base64.b64encode(conteudo).decode()}},
        ]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    async with httpx.AsyncClient(timeout=60) as client:
        r = await client.post(URL.format(modelo=settings.gemini_model), json=corpo,
                              headers={"x-goog-api-key": settings.gemini_api_key})
    if r.status_code >= 400:
        raise RuntimeError(f"Gemini respondeu {r.status_code}: {r.text[:300]}")
    partes = r.json()["candidates"][0]["content"]["parts"]
    return extrair_json("".join(p.get("text", "") for p in partes if not p.get("thought")))


async def extrair(kind: str, conteudo: bytes, mime: str, categorias: dict, hoje: str):
    prompt = prompt_audio(categorias, hoje) if kind == "audio" else prompt_nota(categorias, hoje)
    return await _chamar(prompt, conteudo, mime)
