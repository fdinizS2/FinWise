"""Rodar: pytest  (ou: python -m tests.test_bot)"""
from app import bot, db, ia, twilio
from app.bot import MENU, NAO_CADASTRADO, brl, parse_valor, processar, variantes_telefone


def novo_banco():
    conn = db.conectar(":memory:")
    db.init_db(conn)
    db.criar_usuario(conn, "Ana", "+55 (11) 99999-8888")
    return conn


NUM = "5511999998888"


def test_numero_desconhecido():
    conn = novo_banco()
    assert processar(conn, "5521988887777", "oi", "w1") == [NAO_CADASTRADO]
    assert conn.execute("SELECT COUNT(*) FROM transacoes").fetchone()[0] == 0


def test_menu_e_nono_digito():
    conn = novo_banco()
    assert processar(conn, NUM, "oi", "w1") == [MENU]
    assert processar(conn, "551199998888", "menu", "w2") == [MENU]  # sem o 9
    assert "5511999998888" in variantes_telefone("551199998888")


def test_registro_direto_e_saldo():
    conn = novo_banco()
    r = processar(conn, NUM, "gastei 45,90 no mercado", "w1")
    assert "R$ 45,90" in r[0] and "Alimentação" in r[0]
    r = processar(conn, NUM, "recebi 3000 de salário", "w2")
    assert "Salário" in r[0] and "R$ 2.954,10" in r[0]
    r = processar(conn, NUM, "3", "w3")
    assert "R$ 2.954,10" in r[0]
    assert "mercado" in processar(conn, NUM, "4", "w4")[0]


def test_pede_categoria_e_valor():
    conn = novo_banco()
    assert "Qual foi o valor" in processar(conn, NUM, "gastei", "w1")[0]
    r = processar(conn, NUM, "20 xpto", "w2")
    assert "Em qual categoria" in r[0]
    assert "Não entendi a categoria" in processar(conn, NUM, "9", "w3")[0]  # opção inexistente
    r = processar(conn, NUM, "4", "w4")  # 4 = Lazer (Alimentação, Moradia, Transporte, Lazer...)
    assert "registrada em Lazer" in r[0]


def test_fluxo_menu_1():
    conn = novo_banco()
    assert "Nova despesa" in processar(conn, NUM, "1", "w1")[0]
    assert "registrada em Transporte" in processar(conn, NUM, "18,50 uber", "w2")[0]


def test_wamid_repetido_nao_duplica():
    conn = novo_banco()
    assert processar(conn, NUM, "gastei 10 no lanche", "wX")
    assert processar(conn, NUM, "gastei 10 no lanche", "wX") == []
    assert conn.execute("SELECT COUNT(*) FROM transacoes").fetchone()[0] == 1


def test_valores():
    assert parse_valor("1.234,56 aluguel") == 1234.56
    assert parse_valor("gastei 45.90") == 45.90
    assert parse_valor("sem número") is None
    assert brl(1234.5) == "R$ 1.234,50"
    assert brl(-45.9) == "-R$ 45,90"


def test_nao_texto():
    conn = novo_banco()
    assert "foto de nota fiscal" in processar(conn, NUM, None, "w1")[0]



def test_twilio_assinatura_exemplo_da_documentacao():
    params = {"CallSid": "CA1234567890ABCDE", "Caller": "+12349013030", "Digits": "1234",
              "From": "+12349013030", "To": "+18005551212"}
    url = "https://mycompany.com/myapp.php?foo=1&bar=2"
    sig = "0/KCTR6DLpKmkAf8muzZqo1nDgQ="
    assert twilio.assinatura_valida(url, params, sig, "12345")
    assert not twilio.assinatura_valida(url, params, sig, "outro-token")
    assert not twilio.assinatura_valida(url, {**params, "Digits": "9"}, sig, "12345")


def test_twilio_numero_e_twiml():
    assert twilio.numero_de({"From": "whatsapp:+5511999998888"}) == "5511999998888"
    assert twilio.twiml(["a & b <c>"]).endswith("<Response><Message>a &amp; b &lt;c&gt;</Message></Response>")
    assert twilio.twiml([]).endswith("<Response></Response>")



def test_semear_usuarios_e_idempotente():
    conn = db.conectar(":memory:")
    db.init_db(conn)
    assert db.semear_usuarios(conn, "Ana:+55 11 94052-7028; Beto:5511988887777;;sem-telefone:") == 2
    assert db.semear_usuarios(conn, "Ana:5511940527028") == 0
    assert processar(conn, "5511940527028", "menu", "s1") == [MENU]



# ---------- áudio e nota fiscal ----------
def _hoje():
    return db.agora().date().isoformat()


def _midia(conn, kind, dados, wamid="m1"):
    ctx, r = bot.iniciar_midia(conn, NUM, wamid, kind)
    assert ctx is not None and r == []
    return bot.concluir_midia(conn, ctx, kind, dados)


def test_audio_pede_confirmacao_e_registra():
    conn = novo_banco()
    dados = {"valido": True, "transcricao": "gastei 45 reais em compras", "tipo": "GASTO", "valor": 45,
             "descricao": "compras", "categoria": "Alimentação", "data": None}
    r = _midia(conn, "audio", dados)
    assert "R$ 45,00" in r[0] and "Alimentação" in r[0] and "Confirma" in r[0]
    assert conn.execute("SELECT COUNT(*) FROM transacoes").fetchone()[0] == 0  # ainda não lançou
    assert conn.execute("SELECT COUNT(*) FROM extracoes").fetchone()[0] == 1  # JSON guardado
    r = processar(conn, NUM, "1", "t1")
    assert "registrada em Alimentação" in r[0]
    row = conn.execute("SELECT origem, valor, interacao_id FROM transacoes").fetchone()
    assert row["origem"] == "whatsapp_audio" and row["valor"] == 45.0 and row["interacao_id"] is not None


def test_nota_sem_categoria_pergunta_e_data_absurda_vira_hoje():
    conn = novo_banco()
    dados = {"valido": True, "valor": "R$ 132,40", "descricao": "Mercado Bom Preço", "categoria": None, "data": "1999-01-01"}
    r = _midia(conn, "foto", dados)
    assert "Mercado Bom Preço" in r[0] and "a definir" in r[0] and "R$ 132,40" in r[0]
    assert "Em qual categoria" in processar(conn, NUM, "1", "t1")[0]
    assert "registrada em Lazer" in processar(conn, NUM, "4", "t2")[0]
    row = conn.execute("SELECT data, origem FROM transacoes").fetchone()
    assert row["data"] == _hoje() and row["origem"] == "whatsapp_foto"


def test_midia_cancelar_invalido_duplicado_e_desconhecido():
    conn = novo_banco()
    ok = {"valido": True, "tipo": "GASTO", "valor": 10, "descricao": "x", "categoria": "Lazer"}
    _midia(conn, "audio", ok, "a1")
    assert "não registrei nada" in processar(conn, NUM, "2", "t1")[0]
    assert conn.execute("SELECT COUNT(*) FROM transacoes").fetchone()[0] == 0
    assert bot.NAO_ENTENDI_NOTA in _midia(conn, "foto", {"valido": False}, "a2")
    assert bot.NAO_ENTENDI_AUDIO in _midia(conn, "audio", {"valido": True, "tipo": "GASTO", "valor": "abc"}, "a3")
    assert bot.iniciar_midia(conn, NUM, "a1", "audio") == (None, [])
    assert bot.iniciar_midia(conn, "5521988887777", "b1", "audio") == (None, [NAO_CADASTRADO])


def test_ia_json_e_prompts():
    assert ia.extrair_json('```json\n{"valor": 5}\n```') == {"valor": 5}
    assert ia.extrair_json('[{"valor": 7}]') == {"valor": 7}
    p = ia.prompt_nota({"GASTO": ["Lazer"], "ENTRADA": ["Salário"]}, "2026-12-02")
    assert "Lazer" in p and "2026-12-02" in p and "CPF" in p



def test_orquestracao_midia_com_ia_falsa():
    import asyncio
    import types

    from app import midia

    conn = novo_banco()
    ctx, _ = bot.iniciar_midia(conn, NUM, "o1", "audio")

    async def baixar_falso(url, mime):
        return b"bytes", "audio/ogg"

    async def extrair_ok(kind, conteudo, mime, cats, hoje):
        assert kind == "audio" and "Alimentação" in cats["GASTO"]
        return {"valido": True, "tipo": "GASTO", "valor": 45, "descricao": "compras", "categoria": "Alimentação"}

    async def extrair_erro(*a, **k):
        raise RuntimeError("falha de rede")

    midia.baixar = baixar_falso
    midia.settings = types.SimpleNamespace(gemini_api_key="k")
    ia.extrair = extrair_ok
    r = asyncio.run(midia._extrair_e_concluir(conn, ctx, "audio", "http://x", "audio/ogg"))
    assert "Confirma" in r[0]
    ia.extrair = extrair_erro
    assert asyncio.run(midia._extrair_e_concluir(conn, ctx, "audio", "http://x", "audio/ogg")) == [bot.FALHA_MIDIA]
    midia.settings = types.SimpleNamespace(gemini_api_key="")
    assert asyncio.run(midia._extrair_e_concluir(conn, ctx, "audio", "http://x", "audio/ogg")) == [bot.IA_INDISPONIVEL]
    assert midia.tipo_de_midia("audio/ogg; codecs=opus") == "audio" and midia.tipo_de_midia("image/jpeg") == "foto"
    assert midia.tipo_de_midia("application/pdf") is None


if __name__ == "__main__":
    for nome, fn in list(globals().items()):
        if nome.startswith("test_"):
            fn()
            print("ok", nome)
