"""Persistência em SQLite (troque por PostgreSQL/Spring quando o backend definitivo existir)."""
import json
import sqlite3
from datetime import datetime
from zoneinfo import ZoneInfo

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  descricao TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('ENTRADA','GASTO'))
);
CREATE TABLE IF NOT EXISTS interacao_whatsapp (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wamid TEXT NOT NULL UNIQUE,          -- RI003: idempotência
  numero TEXT NOT NULL,
  texto TEXT,
  usuario_id INTEGER,
  processada INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('ENTRADA','GASTO')),
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  valor REAL NOT NULL CHECK (valor > 0),
  data TEXT NOT NULL,
  data_vencimento TEXT,
  descricao TEXT,
  origem TEXT NOT NULL DEFAULT 'web',
  interacao_id INTEGER REFERENCES interacao_whatsapp(id),
  pago INTEGER NOT NULL DEFAULT 0,
  recebido INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS extracoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  interacao_id INTEGER NOT NULL REFERENCES interacao_whatsapp(id),
  tipo_midia TEXT NOT NULL,            -- audio | foto
  json TEXT NOT NULL,                  -- JSON devolvido pela IA (a mídia em si NÃO é guardada)
  criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversa_estado (
  usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id),
  estado TEXT NOT NULL
);
"""

CATEGORIAS_PADRAO = [
    ("Salário", "ENTRADA"), ("Rendimentos", "ENTRADA"),
    ("Alimentação", "GASTO"), ("Moradia", "GASTO"), ("Transporte", "GASTO"),
    ("Lazer", "GASTO"), ("Saúde", "GASTO"),
]


def conectar(path: str | None = None) -> sqlite3.Connection:
    conn = sqlite3.connect(path or settings.db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def agora() -> datetime:
    return datetime.now(ZoneInfo(settings.timezone))


def criar_usuario(conn, nome: str, telefone: str) -> int:
    tel = "".join(ch for ch in telefone if ch.isdigit())
    cur = conn.execute("INSERT INTO usuarios (nome, telefone) VALUES (?, ?)", (nome.strip(), tel))
    uid = cur.lastrowid
    conn.executemany(
        "INSERT INTO categorias (usuario_id, descricao, tipo) VALUES (?, ?, ?)",
        [(uid, d, t) for d, t in CATEGORIAS_PADRAO],
    )
    conn.commit()
    return uid


def achar_usuario_por_telefones(conn, telefones) -> sqlite3.Row | None:
    telefones = list(telefones)
    marcas = ",".join("?" * len(telefones))
    return conn.execute(f"SELECT * FROM usuarios WHERE telefone IN ({marcas})", telefones).fetchone()


def carregar_estado(conn, usuario_id: int) -> dict | None:
    r = conn.execute("SELECT estado FROM conversa_estado WHERE usuario_id = ?", (usuario_id,)).fetchone()
    return json.loads(r["estado"]) if r else None


def salvar_estado(conn, usuario_id: int, estado: dict | None) -> None:
    if estado is None:
        conn.execute("DELETE FROM conversa_estado WHERE usuario_id = ?", (usuario_id,))
    else:
        conn.execute(
            "INSERT INTO conversa_estado (usuario_id, estado) VALUES (?, ?) "
            "ON CONFLICT(usuario_id) DO UPDATE SET estado = excluded.estado",
            (usuario_id, json.dumps(estado)),
        )


def semear_usuarios(conn, texto: str) -> int:
    """Cria (se ainda não existirem) os usuários descritos em 'Nome:telefone;Nome2:telefone2'."""
    criados = 0
    for item in (p.strip() for p in (texto or "").split(";")):
        nome, _, tel = item.partition(":")
        tel = "".join(ch for ch in tel if ch.isdigit())
        if not nome.strip() or not tel:
            continue
        if conn.execute("SELECT 1 FROM usuarios WHERE telefone = ?", (tel,)).fetchone():
            continue
        criar_usuario(conn, nome, tel)
        criados += 1
    return criados


def salvar_extracao(conn, interacao_id: int, tipo_midia: str, dados) -> None:
    conn.execute(
        "INSERT INTO extracoes (interacao_id, tipo_midia, json, criado_em) VALUES (?,?,?,?)",
        (interacao_id, tipo_midia, json.dumps(dados, ensure_ascii=False), agora().isoformat()),
    )
