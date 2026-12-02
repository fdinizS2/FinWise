# FinWise — Frontend (React + Vite)

Sistema web de gestão financeira pessoal com chatbot de WhatsApp simulado.

## Como rodar
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera a pasta dist/
```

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
| RNF02 / RI004 autenticação, RNF16 onboarding | `App.jsx` |
| RN001–RN005, RN008, RI002 | `lib.js` (validar, consolidar, dados por usuário) |

## Próximo passo: backend Spring Boot
Todo acesso a dados está em `src/lib.js` (hoje em `localStorage`). Mapa sugerido de endpoints:

- `POST /api/auth/cadastro`, `POST /api/auth/login`
- `GET/POST/PUT/DELETE /api/transacoes` (`tipo=ENTRADA|GASTO`) e `PATCH /api/transacoes/{id}/situacao`
- `GET/POST /api/categorias`
- `GET /api/consolidado?competencia=YYYY-MM`
- `GET/POST /api/relatorios`
- `GET /api/sugestoes?perfil=`
- `POST /api/simulacoes` e `GET /api/simulacoes`
- `POST /api/webhook/whatsapp` (substitui `bot.js`; grava em `interacao_whatsapp`)
