# FinWise

Sistema web de gestão financeira pessoal com a regra 50-30-20 (50% custos, 30% investimentos, 20% reserva de emergência).

| Pasta | O que é | Tecnologia |
|---|---|---|
| `finwise-frontend/` | Site (telas) | React + Vite + Axios |
| `finwise-backend/` | API: regras de negócio, login e banco de dados | Java 25 + Spring Boot 4 + PostgreSQL |
| `finwise-bot/` | Bot do WhatsApp | Python + Twilio + Gemini |

```
Navegador ──> finwise-frontend ──┐
                                 ├──> finwise-backend (API) ──> PostgreSQL
WhatsApp ───> finwise-bot ───────┘        (endpoints /api/bot, ainda não ligados ao bot)
```

## Rodar no seu computador (modo desenvolvimento)

Precisa de: **Java 25 ou mais novo** e **Node.js 20 ou mais novo**. Não precisa instalar banco de dados:
no modo desenvolvimento a API usa o H2, um banco que roda dentro dela e grava na pasta `finwise-backend/data`.

**1. Suba a API** (terminal 1)

```powershell
cd finwise-backend
.\mvnw.cmd spring-boot:run
```

Na primeira vez o Maven baixa as dependências (alguns minutos). A API fica pronta quando aparecer
`Started FinwiseApiApplication` e responde em `http://localhost:8080`.

No VS Code também dá para abrir a pasta `finwise-backend` e usar o botão ▶ do painel *Spring Boot Dashboard*.

**2. Suba o site** (terminal 2)

```powershell
cd finwise-frontend
npm install
npm run dev
```

Abra `http://localhost:5173`, crie uma conta e use normalmente. O Vite repassa as chamadas `/api` para a porta 8080.

> Para zerar os dados do modo desenvolvimento, pare a API e apague a pasta `finwise-backend/data`.

## Rodar com PostgreSQL (Docker)

Precisa do **Docker Desktop**.

```powershell
copy .env.example .env      # depois edite o .env e troque as senhas
docker compose up -d --build
```

Isso sobe o PostgreSQL e a API (perfil `prod`) na porta 8080. O site continua com `npm run dev`.
As tabelas são criadas sozinhas pelo Flyway na primeira vez.

## Testes da API

```powershell
cd finwise-backend
.\mvnw.cmd test
```

Os testes usam o H2 em memória: não precisam de banco nem de Docker.

## Segurança: antes de publicar

- **Nunca** coloque senhas no código ou no GitHub. Elas ficam no arquivo `.env` (que o Git ignora) ou em variáveis de ambiente.
- A senha do PostgreSQL que estava no `application.properties` do repositório antigo do back-end ficou no histórico do GitHub. **Troque essa senha** no PostgreSQL onde ela era usada.
- Defina um `FINWISE_JWT_SECRET` próprio (32+ caracteres aleatórios) em qualquer ambiente fora do seu computador.

Detalhes da API: [`finwise-backend/README.md`](finwise-backend/README.md).
Detalhes do site: [`finwise-frontend/README.md`](finwise-frontend/README.md).
