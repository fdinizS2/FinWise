"""Lógica do chatbot (porte do bot.js do frontend).
Regras: RN006/RI007 (só registra para número cadastrado), RN007 (pede dados que faltam),
RI003 (mesma mensagem reenviada pelo WhatsApp não gera transação duplicada)."""
import re
import unicodedata

from . import db

MENU = (
    "Olá! Sou o assistente do FinWise.\n"
    "Digite 1 para Nova Despesa\n"
    "Digite 2 para Nova Receita\n"
    "Digite 3 para Consultar Saldo\n"
    "Digite 4 para Últimas movimentações\n\n"
    'Ou escreva direto, ex.: "gastei 45,90 no mercado" ou "recebi 3000 de salário".'
)
NAO_CADASTRADO = (
    "Não consegui identificar seu cadastro por este número, então não registrei nada. "
    "Cadastre este telefone no FinWise e tente de novo."
)
SO_TEXTO = "Por enquanto entendo só mensagens de texto. Digite menu para ver as opções."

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
    s = f"{round(v or 0, 2):,.2f}"
    return "R$ " + s.replace(",", "X").replace(".", ",").replace("X", ".")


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


# ---------- fluxo principal ----------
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

    def registrar(tipo, valor, descricao, cat):
        hoje = db.agora().strftime("%Y-%m-%d")
        conn.execute(
            """INSERT INTO transacoes (usuario_id, tipo, categoria_id, valor, data, data_vencimento, descricao,
                                       origem, interacao_id, pago, recebido, criado_em)
               VALUES (?,?,?,?,?,?,?,'whatsapp',?,?,?,?)""",
            (uid, tipo, cat["id"], valor, hoje, hoje if tipo == "GASTO" else None, descricao, interacao_id,
             1 if tipo == "GASTO" else 0, 1 if tipo == "ENTRADA" else 0, db.agora().isoformat()),
        )
        db.salvar_estado(conn, uid, None)
        c = _consolidar(conn, uid)
        return [f"✅ {'Despesa' if tipo == 'GASTO' else 'Receita'} de {brl(valor)} registrada em {cat['descricao']}.\n"
                f"Saldo atual do mês: {brl(c['saldo_atual'])}."]

    # RN007: pedir dados que faltam
    if estado and estado.get("passo") == "categoria":
        opcoes = _categorias(conn, uid, estado["tipo"])
        cat = opcoes[int(t) - 1] if t.isdigit() and 1 <= int(t) <= len(opcoes) else _acha_categoria(conn, uid, t, estado["tipo"])
        if not cat:
            return ['Não entendi a categoria. Responda com o número ou digite "menu" para cancelar.\n' + lista(estado["tipo"])]
        return registrar(estado["tipo"], estado["valor"], estado["descricao"], cat)

    tipo = detectar_tipo(t) or (estado or {}).get("tipo")
    if not tipo:
        return ["Não entendi a mensagem.\n\n" + MENU]
    valor = parse_valor(texto)
    if not valor:
        db.salvar_estado(conn, uid, {"passo": "dados", "tipo": tipo})
        return ["Qual foi o valor? Ex.: 45,90 mercado"]
    cat = _acha_categoria(conn, uid, t, tipo)
    if not cat:
        db.salvar_estado(conn, uid, {"passo": "categoria", "tipo": tipo, "valor": valor, "descricao": texto})
        return [f"Em qual categoria devo registrar {brl(valor)}? Responda com o número:\n{lista(tipo)}"]
    return registrar(tipo, valor, texto, cat)
