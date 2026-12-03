"""Lógica do chatbot (porte do bot.js do frontend) + lançamentos por áudio e foto de nota fiscal.
Regras: RN006/RI007 (só registra para número cadastrado), RN007 (pede dados que faltam),
RI003 (mesma mensagem reenviada pelo WhatsApp não gera transação duplicada)."""
import re
import unicodedata
from datetime import date, timedelta

from . import db

MENU = (
    "Olá! Sou o assistente do FinWise.\n"
    "Digite 1 para Nova Despesa\n"
    "Digite 2 para Nova Receita\n"
    "Digite 3 para Consultar Saldo\n"
    "Digite 4 para Últimas movimentações\n\n"
    'Ou escreva direto, ex.: "gastei 45,90 no mercado", mande um áudio ou a foto de uma nota fiscal.'
)
NAO_CADASTRADO = (
    "Não consegui identificar seu cadastro por este número, então não registrei nada. "
    "Cadastre este telefone no FinWise e tente de novo."
)
SO_TEXTO = "Por enquanto entendo texto, áudio e foto de nota fiscal. Digite menu para ver as opções."
IA_INDISPONIVEL = "O recurso de áudio e foto não está disponível no momento. Envie o lançamento por texto, ex.: gastei 45,90 no mercado."
FALHA_MIDIA = "Não consegui processar esse arquivo agora. Tente de novo ou envie o lançamento por texto."
NAO_ENTENDI_AUDIO = 'Não consegui entender um lançamento nesse áudio. Tente algo como "gastei 45 reais em compras".'
NAO_ENTENDI_NOTA = "Não consegui ler o total dessa nota. Tire outra foto, com boa luz e a nota inteira, ou envie por texto."

KW = {
    "alimentacao": ["mercado", "restaurante", "lanche", "pizza", "ifood", "padaria", "almoco", "jantar", "comida", "supermercado"],
    "transporte": ["uber", "onibus", "gasolina", "metro", "combustivel", "estacionamento", "pedagio"],
    "moradia": ["aluguel", "luz", "agua", "condominio", "internet", "energia"],
    "lazer": ["cinema", "netflix", "bar", "show", "viagem", "jogo", "spotify"],
    "saude": ["farmacia", "remedio", "consulta", "dentista", "medico", "exame", "academia"],
    "salario": ["salario", "pagamento", "holerite"],
    "rendimentos": ["rendimento", "dividendo", "dividendos", "juros", "fii", "cdb"],
}
RESET = {"menu", "oi", "ola", "inicio", "0", "cancelar"}
SIM = {"1", "sim", "s", "confirmo", "confirmar", "ok"}
NAO = {"2", "nao", "n"}


# ---------- utilitários ----------
def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn").strip()


def so_digitos(s: str) -> str:
    return re.sub(r"\D", "", s or "")


def variantes_telefone(numero: str) -> set[str]:
    """O WhatsApp pode entregar celulares brasileiros sem o 9º dígito (55 + DDD + 8 dígitos).
    Procuramos o usuário com e sem o 9."""
    n = so_digitos(numero)
    v = {n}
    if n.startswith("55"):
        if len(n) == 12:
            v.add(n[:4] + "9" + n[4:])
        elif len(n) == 13 and n[4] == "9":
            v.add(n[:4] + n[5:])
    return v


def brl(v: float) -> str:
    v = round(v or 0, 2)
    s = f"{abs(v):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("-R$ " if v < 0 else "R$ ") + s


def data_br(d: str | None) -> str:
    return "/".join(reversed(d.split("-"))) if d else "—"


def _para_numero(s: str) -> float:
    if "," in s:
        return float(s.replace(".", "").replace(",", "."))
    if re.fullmatch(r"\d+\.\d{1,2}", s):
        return float(s)
    return float(s.replace(".", ""))


def parse_valor(texto: str) -> float | None:
    m = re.search(r"(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)", texto)
    v = _para_numero(m.group(1)) if m else None
    return v if v and v > 0 else None


def detectar_tipo(t: str) -> str | None:
    if re.search(r"(recebi|ganhei|receita|entrada|salario|rendimento|dividendo)", t):
        return "ENTRADA"
    if re.search(r"(gastei|paguei|comprei|despesa|gasto|conta de)", t):
        return "GASTO"
    return None


def _categorias(conn, usuario_id, tipo):
    return conn.execute(
        "SELECT * FROM categorias WHERE usuario_id = ? AND tipo = ? ORDER BY id", (usuario_id, tipo)
    ).fetchall()


def _acha_categoria(conn, usuario_id, t, tipo):
    for c in _categorias(conn, usuario_id, tipo):
        n = norm(c["descricao"])
        if n in t or any(k in t for k in KW.get(n, [])):
            return c
    return None


def _consolidar(conn, usuario_id):
    mes = db.agora().strftime("%Y-%m")
    r = conn.execute(
        """SELECT
             COALESCE(SUM(CASE WHEN tipo='ENTRADA' THEN valor END),0) AS entradas,
             COALESCE(SUM(CASE WHEN tipo='GASTO'   THEN valor END),0) AS gastos,
             COALESCE(SUM(CASE WHEN tipo='ENTRADA' AND recebido=1 THEN valor
                               WHEN tipo='GASTO'   AND pago=1     THEN -valor END),0) AS saldo_atual
           FROM transacoes WHERE usuario_id = ? AND substr(data,1,7) = ?""",
        (usuario_id, mes),
    ).fetchone()
    return {"entradas": r["entradas"], "gastos": r["gastos"],
            "saldo_atual": r["saldo_atual"], "saldo_projetado": r["entradas"] - r["gastos"]}


# ---------- áudio e foto de nota fiscal ----------
def _valor_json(v) -> float | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        x = float(v)
    elif isinstance(v, str):
        m = re.search(r"\d[\d.,]*", v)
        if not m:
            return None
        try:
            x = _para_numero(m.group(0).rstrip(".,"))
        except ValueError:
            return None
    else:
        return None
    return round(x, 2) if 0 < x < 1_000_000 else None


def _data_json(v, hoje: date) -> str:
    try:
        d = date.fromisoformat(str(v)[:10])
    except ValueError:
        return hoje.isoformat()
    if d > hoje + timedelta(days=1) or d < hoje - timedelta(days=400):
        return hoje.isoformat()  # data absurda (erro de leitura): usa hoje
    return d.isoformat()


def validar_extracao(conn, uid: int, kind: str, dados) -> dict | None:
    """Valida o JSON devolvido pela IA. Nunca confiamos nele às cegas: devolve None se não for utilizável."""
    if not isinstance(dados, dict) or dados.get("valido") is False:
        return None
    tipo = str(dados.get("tipo") or ("GASTO" if kind == "foto" else "")).upper()
    tipo = {"DESPESA": "GASTO", "RECEITA": "ENTRADA"}.get(tipo, tipo)
    if kind == "foto":
        tipo = "GASTO"
    if tipo not in ("GASTO", "ENTRADA"):
        return None
    valor = _valor_json(dados.get("valor"))
    if valor is None:
        return None
    descricao = str(dados.get("descricao") or dados.get("estabelecimento") or "").strip()[:80] \
        or ("Nota fiscal" if kind == "foto" else "Lançamento por áudio")
    alvo = norm(str(dados.get("categoria") or ""))
    cat = next((c for c in _categorias(conn, uid, tipo) if alvo and norm(c["descricao"]) == alvo), None)
    return {"tipo": tipo, "valor": valor, "descricao": descricao,
            "categoria_id": cat["id"] if cat else None,
            "categoria_nome": cat["descricao"] if cat else None,
            "data": _data_json(dados.get("data"), db.agora().date())}


def iniciar_midia(conn, numero: str, wamid: str, kind: str):
    """Passo 1 (síncrono): idempotência + identifica o usuário. Retorna (contexto, respostas).
    Se contexto for None, as respostas (possivelmente vazias) já são a resposta final."""
    cur = conn.execute(
        "INSERT OR IGNORE INTO interacao_whatsapp (wamid, numero, texto, processada, criado_em) VALUES (?,?,?,0,?)",
        (wamid, numero, f"[{kind}]", db.agora().isoformat()),
    )
    if cur.rowcount == 0:  # RI003
        conn.commit()
        return None, []
    interacao_id = cur.lastrowid
    user = db.achar_usuario_por_telefones(conn, variantes_telefone(numero))
    if not user:  # RN006 / RI007
        conn.commit()
        return None, [NAO_CADASTRADO]
    conn.execute("UPDATE interacao_whatsapp SET usuario_id = ?, processada = 1 WHERE id = ?", (user["id"], interacao_id))
    conn.commit()
    cats = {t: [c["descricao"] for c in _categorias(conn, user["id"], t)] for t in ("GASTO", "ENTRADA")}
    return {"usuario_id": user["id"], "interacao_id": interacao_id, "categorias": cats}, []


def concluir_midia(conn, ctx: dict, kind: str, dados) -> list[str]:
    """Passo 2: recebe o JSON da IA, guarda, valida e pede confirmação ao usuário antes de lançar."""
    uid = ctx["usuario_id"]
    try:
        db.salvar_extracao(conn, ctx["interacao_id"], kind, dados)
        lanc = validar_extracao(conn, uid, kind, dados)
        if not lanc:
            conn.commit()
            return [NAO_ENTENDI_AUDIO if kind == "audio" else NAO_ENTENDI_NOTA]
        db.salvar_estado(conn, uid, {"passo": "confirmar", "tipo": lanc["tipo"], "valor": lanc["valor"],
                                     "descricao": lanc["descricao"], "categoria_id": lanc["categoria_id"],
                                     "data": lanc["data"], "origem": f"whatsapp_{kind}",
                                     "interacao_id": ctx["interacao_id"]})
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    if kind == "audio":
        fala = str(dados.get("transcricao") or "").strip()[:120]
        cab = f'🎙️ Entendi: "{fala}"' if fala else "🎙️ Entendi seu áudio."
    else:
        cab = f"🧾 Li a nota: {lanc['descricao']}"
    rotulo = "Despesa" if lanc["tipo"] == "GASTO" else "Receita"
    return [f"{cab}\n{rotulo} de {brl(lanc['valor'])} · Categoria: {lanc['categoria_nome'] or 'a definir'} · "
            f"Data: {data_br(lanc['data'])}\nConfirma? Responda 1 para Sim ou 2 para Não."]


# ---------- fluxo principal (texto) ----------
def processar(conn, numero: str, texto: str | None, wamid: str) -> list[str]:
    """Recebe uma mensagem e devolve as respostas (lista de textos) a enviar ao usuário."""
    agora = db.agora().isoformat()
    cur = conn.execute(
        "INSERT OR IGNORE INTO interacao_whatsapp (wamid, numero, texto, processada, criado_em) VALUES (?,?,?,0,?)",
        (wamid, numero, texto, agora),
    )
    if cur.rowcount == 0:  # RI003: mesmo wamid já tratado
        conn.commit()
        return []
    interacao_id = cur.lastrowid

    user = db.achar_usuario_por_telefones(conn, variantes_telefone(numero))
    if not user:  # RN006 / RI007
        conn.commit()
        return [NAO_CADASTRADO]

    conn.execute("UPDATE interacao_whatsapp SET usuario_id = ?, processada = 1 WHERE id = ?", (user["id"], interacao_id))
    try:
        respostas = _tratar(conn, user["id"], texto, interacao_id)
        conn.commit()
        return respostas
    except Exception:
        conn.rollback()
        raise


def _tratar(conn, uid: int, texto: str | None, interacao_id: int) -> list[str]:
    if texto is None:
        return [SO_TEXTO]
    t = norm(texto)
    estado = db.carregar_estado(conn, uid)

    if t in RESET:
        db.salvar_estado(conn, uid, None)
        return [MENU]

    if not estado:
        if t == "1":
            db.salvar_estado(conn, uid, {"passo": "dados", "tipo": "GASTO"})
            return ["Nova despesa. Envie o valor e a descrição. Ex.: 45,90 mercado"]
        if t == "2":
            db.salvar_estado(conn, uid, {"passo": "dados", "tipo": "ENTRADA"})
            return ["Nova receita. Envie o valor e a descrição. Ex.: 3000 salário"]
        if t == "3":
            c = _consolidar(conn, uid)
            return [f"Saldo atual do mês: {brl(c['saldo_atual'])}\nSaldo projetado: {brl(c['saldo_projetado'])}\n"
                    f"Receitas: {brl(c['entradas'])} | Despesas: {brl(c['gastos'])}"]
        if t == "4":
            ult = conn.execute("SELECT * FROM transacoes WHERE usuario_id = ? ORDER BY id DESC LIMIT 5", (uid,)).fetchall()
            if not ult:
                return ['Não há registros ainda. Envie, por exemplo: "gastei 20 no lanche".']
            return ["\n".join(f"{data_br(x['data'])} {'−' if x['tipo'] == 'GASTO' else '+'}{brl(x['valor'])} {x['descricao'] or ''}" for x in ult)]

    def lista(tipo):
        return "\n".join(f"{i + 1} - {c['descricao']}" for i, c in enumerate(_categorias(conn, uid, tipo)))

    def registrar(tipo, valor, descricao, cat, data=None, origem="whatsapp", inter_id=None):
        agora = db.agora()
        data = data or agora.strftime("%Y-%m-%d")
        conn.execute(
            """INSERT INTO transacoes (usuario_id, tipo, categoria_id, valor, data, data_vencimento, descricao,
                                       origem, interacao_id, pago, recebido, criado_em)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
            (uid, tipo, cat["id"], valor, data, data if tipo == "GASTO" else None, descricao, origem,
             inter_id or interacao_id, 1 if tipo == "GASTO" else 0, 1 if tipo == "ENTRADA" else 0, agora.isoformat()),
        )
        db.salvar_estado(conn, uid, None)
        c = _consolidar(conn, uid)
        return [f"✅ {'Despesa' if tipo == 'GASTO' else 'Receita'} de {brl(valor)} registrada em {cat['descricao']}.\n"
                f"Saldo atual do mês: {brl(c['saldo_atual'])}."]

    def pedir_categoria(est):
        return [f"Em qual categoria devo registrar {brl(est['valor'])}? Responda com o número:\n{lista(est['tipo'])}"]

    # confirmação de lançamento vindo de áudio ou foto
    if estado and estado.get("passo") == "confirmar":
        if t in SIM:
            cat = None
            if estado.get("categoria_id"):
                cat = conn.execute("SELECT * FROM categorias WHERE id = ? AND usuario_id = ?",
                                   (estado["categoria_id"], uid)).fetchone()
            if cat:
                return registrar(estado["tipo"], estado["valor"], estado["descricao"], cat,
                                 estado.get("data"), estado.get("origem", "whatsapp"), estado.get("interacao_id"))
            est = {**estado, "passo": "categoria"}
            db.salvar_estado(conn, uid, est)
            return pedir_categoria(est)
        if t in NAO:
            db.salvar_estado(conn, uid, None)
            return ["Tudo bem, não registrei nada. Digite menu para ver as opções."]
        return ["Responda 1 para confirmar ou 2 para cancelar (ou digite menu)."]

    # RN007: pedir dados que faltam
    if estado and estado.get("passo") == "categoria":
        opcoes = _categorias(conn, uid, estado["tipo"])
        cat = opcoes[int(t) - 1] if t.isdigit() and 1 <= int(t) <= len(opcoes) else _acha_categoria(conn, uid, t, estado["tipo"])
        if not cat:
            return ['Não entendi a categoria. Responda com o número ou digite "menu" para cancelar.\n' + lista(estado["tipo"])]
        return registrar(estado["tipo"], estado["valor"], estado["descricao"], cat,
                         estado.get("data"), estado.get("origem", "whatsapp"), estado.get("interacao_id"))

    tipo = detectar_tipo(t) or (estado or {}).get("tipo")
    if not tipo:
        return ["Não entendi a mensagem.\n\n" + MENU]
    valor = parse_valor(texto)
    if not valor:
        db.salvar_estado(conn, uid, {"passo": "dados", "tipo": tipo})
        return ["Qual foi o valor? Ex.: 45,90 mercado"]
    cat = _acha_categoria(conn, uid, t, tipo)
    if not cat:
        est = {"passo": "categoria", "tipo": tipo, "valor": valor, "descricao": texto}
        db.salvar_estado(conn, uid, est)
        return pedir_categoria(est)
    return registrar(tipo, valor, texto, cat)
