# FinWise — Bot de WhatsApp (FastAPI)

Backend do chatbot do FinWise (porte do `bot.js` do frontend). Funciona com **Twilio (sandbox)** e,
quando você quiser, com a **WhatsApp Cloud API da Meta**. A lógica é a mesma nos dois canais
(RN006, RN007, RI003, RI007).

```
app/main.py      rotas: POST /twilio/webhook, GET+POST /webhook (Meta), /dev/*
app/bot.py       lógica do chatbot (menu, despesa, receita, saldo, últimas movimentações)
app/twilio.py    leitura do formulário, validação de assinatura e resposta TwiML
app/whatsapp.py  envio pela Cloud API da Meta (só usado no canal Meta)
app/db.py        SQLite (usuários, categorias, transações, interacao_whatsapp, estado da conversa)
tests/           testes da lógica (sem rede)
```

## 1. Rodar localmente
```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Teste sem WhatsApp (com `DEV_MODE=1`):
```bash
curl -X POST localhost:8000/dev/usuarios -H 'content-type: application/json' \
     -d '{"nome":"Ana","telefone":"5511999998888"}'
curl -X POST localhost:8000/dev/simular -H 'content-type: application/json' \
     -d '{"numero":"5511999998888","texto":"gastei 45,90 no mercado"}'
```
Testes: `python -m tests.test_bot` (ou `pytest`).

## 2. Conectar pelo sandbox do Twilio
1. Crie uma conta em twilio.com e abra **Messaging > Try it out > Send a WhatsApp message**.
2. Do seu celular, mande ao número do sandbox a mensagem `join <duas-palavras>` mostrada na tela.
3. Exponha o servidor: `ngrok http 8000` (ou `cloudflared tunnel --url http://localhost:8000`).
4. No Twilio, em **Sandbox settings**, preencha **When a message comes in** com
   `https://SEU-TUNEL/twilio/webhook`, método **POST**, e salve.
5. No `.env`: `TWILIO_AUTH_TOKEN` (Console > Account info) e `TWILIO_WEBHOOK_URL` com **exatamente** a mesma URL do passo 4.
   Reinicie o servidor.
6. Cadastre seu número como usuário (`/dev/usuarios`, com `DEV_MODE=1`) e mande “menu” ao número do sandbox.

Observações:
- A assinatura `X-Twilio-Signature` é validada com o Auth Token. Se der 403, a causa quase sempre é a URL: ela precisa ser idêntica
  à configurada no Twilio (https, mesmo domínio do túnel, mesmo caminho). O ngrok gratuito muda a URL a cada reinício.
- O bot responde no próprio retorno do webhook (TwiML), então não é preciso Account SID nem chamar a API de envio.
- O sandbox é só para testes: cada celular precisa dar `join` e a adesão expira de tempos em tempos (basta repetir o `join`).
  Para produção, será preciso um remetente WhatsApp aprovado (no Twilio ou direto na Meta).

## 3. Áudio e foto de nota fiscal
O usuário pode mandar um **áudio** ("gastei 45 reais em compras") ou a **foto de uma nota fiscal**. Fluxo:

```
WhatsApp -> Twilio -> POST /twilio/webhook (200 imediato)
         -> segundo plano: baixa a mídia -> Gemini devolve JSON -> valida (app/bot.py: validar_extracao)
         -> grava o JSON em `extracoes` e pede confirmação ("Confirma? 1 Sim / 2 Não")
         -> ao confirmar, grava em `transacoes` (origem whatsapp_audio / whatsapp_foto)
```
JSON esperado da IA (a nota usa `tipo: GASTO`, `valor` = total pago, `descricao` = estabelecimento):
```json
{"valido": true, "transcricao": "gastei 45 reais em compras", "tipo": "GASTO",
 "valor": 45.0, "descricao": "compras", "categoria": "Alimentação", "data": null}
```
Configuração:
1. Crie uma chave em https://aistudio.google.com/apikey e coloque em `GEMINI_API_KEY`.
2. Coloque `TWILIO_ACCOUNT_SID` (Console do Twilio, Account Info) e `TWILIO_AUTH_TOKEN`. Com isso a assinatura do webhook passa a ser
   validada, então `TWILIO_WEBHOOK_URL` precisa ser exatamente a URL configurada no Twilio.
3. `GEMINI_MODEL` vem como `gemini-3.5-flash`. Se der 404, use o nome atual do modelo no AI Studio.

Observações:
- A resposta chega como **nova mensagem** (cada uma conta no limite do sandbox).
- A mídia **não é guardada**: só o JSON extraído. O prompt pede para a IA ignorar CPF, CNPJ e endereço.
- O JSON da IA é validado (tipo, valor positivo, categoria existente, data plausível) e **sempre confirmado pelo usuário** antes de lançar.
- Áudios do WhatsApp são OGG/Opus. Se o Gemini recusar o formato, a alternativa é transcrever com o Whisper (OpenAI).

## 4. (Alternativa) Meta Cloud API
Rota `GET/POST /webhook` com verificação por `WHATSAPP_VERIFY_TOKEN` e assinatura `X-Hub-Signature-256` (`META_APP_SECRET`).
Respostas saem por `app/whatsapp.py` (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).

## 5. Deploy na nuvem (Render, plano gratuito)
1. Suba a pasta para um repositório no GitHub (o `.env` e o `.db` já estão no `.gitignore`).
2. No Render: **New + > Blueprint**, escolha o repositório (ele lê o `render.yaml`).
   Ou **New + > Web Service** com build `pip install -r requirements.txt` e start
   `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
3. Em *Environment*, preencha: `TWILIO_AUTH_TOKEN`, `SEED_USERS` (ex.: `Ana:5511940527028`), `DEV_MODE=0`
   e `TWILIO_WEBHOOK_URL` = `https://SEU-APP.onrender.com/twilio/webhook` (a URL só é conhecida depois do primeiro deploy; salve e o Render reinicia).
4. No Twilio (sandbox settings), cole essa mesma URL em **When a message comes in** (POST).
5. Limitações do plano gratuito: o serviço dorme após 15 min sem tráfego e leva cerca de 1 min para acordar (o Twilio desiste
   antes disso e a primeira mensagem se perde), e o disco é efêmero, então o SQLite é zerado a cada reinício ou deploy.
   Por isso o `SEED_USERS` recria o usuário ao iniciar. Para manter o serviço acordado, use um monitor externo (ex.: UptimeRobot)
   chamando `https://SEU-APP.onrender.com/health` a cada 5 minutos. Para dados permanentes, troque o SQLite por Postgres.

## Pontos de atenção
- **9º dígito (Brasil):** o número pode chegar sem o 9. `variantes_telefone()` procura com e sem.
- **Produção:** `DEV_MODE=0` (sem isso os webhooks só aceitam requisições assinadas), HTTPS e segredos fora do repositório.
- **Valores em `REAL`:** ok para protótipo; no banco definitivo prefira `NUMERIC(12,2)` ou centavos inteiros.
- **Frontend:** ele ainda usa `localStorage`; o bot grava no SQLite. Para o dashboard mostrar o que o bot registrou,
  o próximo passo é expor a API REST do README do frontend sobre este mesmo banco e trocar `src/lib.js` por `fetch`.
