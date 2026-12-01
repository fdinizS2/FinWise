"""Rodar: pytest  (ou: python -m tests.test_bot)"""
from app import db, twilio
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


def test_nao_texto():
    conn = novo_banco()
    assert "só mensagens de texto" in processar(conn, NUM, None, "w1")[0]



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


if __name__ == "__main__":
    for nome, fn in list(globals().items()):
        if nome.startswith("test_"):
            fn()
            print("ok", nome)
