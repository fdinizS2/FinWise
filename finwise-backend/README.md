# FinWise — API (Spring Boot)

API REST do FinWise: login com JWT, receitas e despesas, painel com a regra 50-30-20, simulador de
investimentos, relatórios e endpoints para o bot do WhatsApp.

Baseada no projeto `SpringBoot_Finwise` (entidades, camadas e tratamento de erros), corrigido e completado.

## Como rodar

```powershell
.\mvnw.cmd spring-boot:run          # modo dev: banco H2 em ./data, nada para instalar
.\mvnw.cmd test                     # testes (H2 em memória)
```

Com PostgreSQL: defina `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`, `DB_USER`, `DB_PASSWORD` e `FINWISE_JWT_SECRET`,
ou use o `docker-compose.yml` da raiz do repositório.

| Perfil | Banco | Quando usar |
|---|---|---|
| `dev` (padrão) | H2 em arquivo (`./data`) | Desenvolvimento no seu computador |
| `prod` | PostgreSQL (variáveis de ambiente) | Docker, servidor, apresentação |
| `test` | H2 em memória | `mvnw test` |

## Estrutura

```
src/main/java/com/finwise/finwise_api/
├── controller/   rotas HTTP (só recebem e devolvem DTOs)
├── service/      regras de negócio
├── repository/   acesso ao banco (Spring Data JPA)
├── entity/       tabelas
├── dto/          formato dos JSON de entrada e saída
├── dominio/      regras puras, sem Spring: MotorSimulacao, RegraOrcamento, TipoInvestimento
├── security/     JWT, chave do bot e configuração do Spring Security
└── exception/    erros e respostas padronizadas
src/main/resources/db/migration/   tabelas (Flyway): V1 esquema, V2 categorias padrão
```

## Autenticação

1. `POST /api/auth/cadastro` ou `POST /api/auth/login` devolvem `{ token, expiraEmSegundos, usuario }`.
2. As outras rotas exigem o cabeçalho `Authorization: Bearer <token>`.
3. O usuário de cada operação vem **do token**, nunca da URL ou do corpo. Assim um usuário não consegue
   ler nem alterar dados de outro (RN001, RN008, RI001, RI004, RI006). Registro de outro usuário responde 404.

Senhas são guardadas com BCrypt. O token é um JWT assinado com HMAC-SHA256 (`finwise.jwt.secret`).

## Endpoints

| Método | Rota | O que faz |
|---|---|---|
| POST | `/api/auth/cadastro` | Cria a conta e já devolve o token |
| POST | `/api/auth/login` | Login |
| GET / PUT | `/api/me` | Ver / editar nome, WhatsApp e renda mensal |
| PATCH | `/api/me/preferencias` | Perfil de investidor (`conservador`, `moderado`, `agressivo`) e `onboarded` |
| GET / POST | `/api/categorias` | Categorias padrão + do usuário / criar categoria |
| DELETE | `/api/categorias/{id}` | Excluir categoria própria sem lançamentos |
| GET | `/api/transacoes?tipo=&de=&ate=` | Listar receitas e despesas (filtros opcionais) |
| POST | `/api/transacoes` | Criar (aceita `novaCategoria` para criar a categoria junto) |
| PUT / DELETE | `/api/transacoes/{id}` | Editar / excluir |
| PATCH | `/api/transacoes/{id}/situacao` | `{"concluida": true}` marca como paga/recebida |
| GET | `/api/dashboard?mes=AAAA-MM` | Totais, despesas por categoria, últimos 6 meses e regra 50-30-20 |
| GET | `/api/simulacoes/premissas` | Selic, CDI, IPCA e TR de referência |
| GET / POST | `/api/simulacoes` | Histórico / calcular e salvar |
| PUT / DELETE | `/api/simulacoes/{id}` | Recalcular gravando por cima / excluir |
| GET / POST | `/api/relatorios` | Listar / gerar relatório de um período (`{"de":"2026-10","ate":"2026-12"}`) |
| DELETE | `/api/relatorios/{id}` | Excluir relatório |
| POST | `/api/bot/lancamentos` | Bot: registrar lançamento (cabeçalho `X-Api-Key`) |
| GET | `/api/bot/resumo?telefone=` | Bot: saldo do mês, últimos lançamentos e categorias |

### Erros

Todas as respostas de erro têm o mesmo formato:

```json
{ "status": 400, "erro": "Dados inválidos", "mensagem": "...", "erros": ["Informe um valor maior que zero."], "campos": { "valor": "..." } }
```

400 dados inválidos · 401 sem login · 403 sem permissão · 404 não encontrado · 409 conflito (ex.: e-mail já cadastrado) · 500 erro inesperado (detalhe só no log).

## Bot do WhatsApp

O bot (`finwise-bot`) interpreta a mensagem e chama `POST /api/bot/lancamentos` com os dados prontos:

```json
{ "telefone": "5511999999999", "mensagemId": "SM123...", "mensagem": "gastei 32 no almoço",
  "tipo": "GASTO", "valor": 32, "categoria": "Alimentação", "descricao": "almoço" }
```

- Telefone sem conta: a mensagem é registrada, nada é lançado e a resposta é 404 (RN006, RI007).
- Categoria desconhecida: 400 com a lista de categorias válidas, para o bot perguntar (RN007).
- Mesmo `mensagemId` de novo: 200 com `"duplicada": true`, sem criar outro lançamento (RI003).

A chave fica em `FINWISE_BOT_API_KEY`. Sem a chave definida, as rotas do bot respondem 401.

## O que mudou em relação ao projeto original

- **Segurança:** login com JWT e BCrypt; `usuarioId` saiu das URLs e dos corpos; `GET /api/usuarios` (lista pública) removido; senha do banco saiu do código; webhook protegido por chave.
- **Banco:** Flyway com o esquema completo (o `ddl-auto=validate` sem script não subia num banco vazio) e perfil H2 para desenvolvimento.
- **Correções:** `delete` executado duas vezes; categorias de outros usuários visíveis e utilizáveis; erros do cliente devolvidos como 500; meses sem movimento sumindo do gráfico de 6 meses; simulador com `double`.
- **Novo:** edição de transações e de simulações, marcar como paga, perfil do usuário, relatórios, simulador completo (CDB, LCI/LCA, Tesouro Selic/Prefixado/IPCA+, poupança, FIIs e ações, com IR e custódia), testes.
- **Bot:** a interpretação por expressão regular saiu da API; quem interpreta é o bot (Gemini), e a API valida e grava.
- **Java 25 (LTS)** no lugar do 27.
