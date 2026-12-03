# FinWise — Frontend (React + Vite)

Sistema web de gestão financeira pessoal. Os dados vêm da API Spring Boot (`../finwise-backend`).

## Como rodar
```bash
npm install
npm run dev      # http://localhost:5173 (a API precisa estar rodando em http://localhost:8080)
npm run build    # gera a pasta dist/
```

Em desenvolvimento, o Vite repassa `/api` para `http://localhost:8080` (`vite.config.js`).
Para publicar com a API em outro endereço, defina `VITE_API_URL` (ex.: `https://api.exemplo.com/api`) antes do `npm run build`.

## Integração com a API
- `src/api.js`: cliente Axios, token de login (`fw_token` no navegador) e conversão entre o JSON da API e o formato das telas.
- `src/dados.js`: hook `useDados` carrega transações, categorias, simulações e relatórios e expõe `acoes` (salvar, excluir, marcar como paga...). As telas recebem `db` e `acoes`.
- Token vencido ou inválido: o app volta para o login com o aviso "Sua sessão expirou".
- O simulador calcula no back-end (`MotorSimulacao`); `src/investimentos.js` ficou só com os textos e a validação do formulário.
- A tela **Assistente** continua sendo uma prévia: o bot roda no navegador (`bot.js`), a conversa fica no navegador e os lançamentos criados por ele são gravados na API.

## Design (v2)
- **Tema:** claro, escuro ou automático; 4 cores de destaque (Azul FinWise, Verde, Violeta, Rosa) e 3 níveis de sombra. Tudo em *Perfil e aparência* ou no botão ao lado de "Novo lançamento". Fica salvo no navegador (`fw_aparencia`) e é aplicado antes do primeiro paint (`index.html`).
- **Tokens:** `src/styles.css` começa pelos tokens (cores por tema em `[data-tema]`, destaque em `[data-cor]`, elevação em `[data-sombra]`). Tipografia IBM Plex Sans + IBM Plex Sans Condensed para valores.
- **Regra 50-30-20:** fita no painel (`components/Fita.jsx`) e cálculo em `regra502030()` (`lib.js`); o plano inicial de Sugestões segue a mesma regra.
- **Componentes:** `ui.jsx` (Modal acessível, SeletorMes, Segmentos, Situacao, Avisos com "Desfazer"), `components/TransacaoForm.jsx` (formulário único de gasto/receita).
- **Navegação:** a página fica no endereço (`#/gastos`), então recarregar mantém a tela. No celular há barra de abas inferior e folha "Mais".
- **Acessibilidade:** foco visível, Esc fecha modais e menus, foco preso no modal, `prefers-reduced-motion`, `prefers-reduced-transparency` e `prefers-contrast` respeitados.

## O que está implementado (ligado à documentação)
| Documento | Tela / arquivo |
|---|---|
| UC001 Consultar sugestões | `pages/Sugestoes.jsx` (perfil conservador/moderado/agressivo) |
| UC002 / UC003 Manter gastos e receitas | `pages/Transacoes.jsx` (CRUD, filtros, categorias novas) |
| UC004 Consultar relatórios, RF012 | `pages/Relatorios.jsx` (gerar, filtrar, consultar, exportar CSV, compartilhar) |
| UC005 Consultar dashboards | `pages/Dashboard.jsx` (filtros, saldo atual/projetado, “Sem registros”) |
| UC006 Simular investimento | `pages/Simulador.jsx` (pop-up de dados e de resultado) |
| Chatbot WhatsApp (RN006, RN007, RI003, RI007) | `pages/WhatsApp.jsx` (tela "Assistente") + `bot.js` |
| RNF02 / RI004 autenticação, RNF16 onboarding | `App.jsx` + `api.js` (login com JWT) |
| RN001–RN005, RN008, RI002 | API (`finwise-backend`); validação rápida em `dados.js` |

## API
Os endpoints usados estão em `../finwise-backend/README.md`.
