// Cria (ou recria) uma conta de demonstração do FinWise com lançamentos desde 1º de janeiro até hoje.
// Usa a própria API (cadastro + POST /transacoes), então funciona com qualquer banco: H2 local ou PostgreSQL.
//
// Uso (com o back-end rodando):
//   node scripts/seed-demo.mjs                 -> cria a conta demo
//   node scripts/seed-demo.mjs --limpar        -> apaga os lançamentos da conta demo e recria
//   API_URL=https://sua-api.onrender.com/api node scripts/seed-demo.mjs   (outra API, ex.: produção)
//
// Login criado:  demo@finwise.com  /  demo123456

const API = process.env.API_URL || 'http://localhost:8080/api';
const CONTA = { nome: 'Ana Demo', email: 'demo@finwise.com', senha: 'demo123456', salario: 6500 };
const LIMPAR = process.argv.includes('--limpar');

/* ---------- aleatório com semente: toda execução gera os mesmos dados ---------- */
let semente = 20260101;
const rnd = () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
const entre = (a, b) => Math.round((a + rnd() * (b - a)) * 100) / 100;
const escolher = (lista) => lista[Math.floor(rnd() * lista.length)];

/* ---------- datas ---------- */
const pad = (n) => String(n).padStart(2, '0');
const hoje = new Date();
const HOJE = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;
const ANO = hoje.getFullYear();
const diasNoMes = (m) => new Date(ANO, m, 0).getDate(); // m = 1..12
const data = (m, d) => `${ANO}-${pad(m)}-${pad(Math.min(d, diasNoMes(m)))}`;

/* ---------- roteiro da demonstração ----------
 * Renda de R$ 6.500 + freelas. Gastos fixos, mercado, transporte e saúde (essenciais),
 * e supérfluos que variam: iFood frequente (gastos formiga), streaming, lazer e compras.
 * Picos para os insights terem o que mostrar: férias em julho, Black Friday em novembro,
 * presentes em dezembro, e um "mês ruim" em março (conserto do carro).
 */
function gerar() {
  const txs = [];
  const gasto = (m, d, categoria, valor, descricao, extra = {}) =>
    txs.push({ tipo: 'GASTO', novaCategoria: categoria, valor, data: data(m, d), descricao, dataVencimento: data(m, d), pago: true, ...extra });
  const receita = (m, d, categoria, valor, descricao) =>
    txs.push({ tipo: 'ENTRADA', novaCategoria: categoria, valor, data: data(m, d), descricao, recebido: true });

  const mesFinal = hoje.getMonth() + 1;
  for (let m = 1; m <= mesFinal; m++) {
    // Receitas
    receita(m, 5, 'Salário', CONTA.salario, 'Salário');
    if (rnd() < 0.45) receita(m, Math.floor(entre(12, 26)), 'Renda extra', entre(400, 1500), 'Freela de design');
    if (m % 3 === 0) receita(m, 28, 'Rendimentos', entre(60, 140), 'Rendimento CDB');

    // Fixos (essenciais)
    gasto(m, 10, 'Moradia', 1800, 'Aluguel');
    gasto(m, 10, 'Moradia', 420, 'Condomínio');
    gasto(m, 15, 'Moradia', entre(110, 190), 'Conta de luz');
    gasto(m, 15, 'Moradia', 99.9, 'Internet');
    gasto(m, 20, 'Saúde', 289.9, 'Plano de saúde');
    gasto(m, 8, 'Educação', 349, 'Curso de inglês');

    // Mercado semanal + padaria
    for (const d of [3, 10, 17, 24]) gasto(m, d + Math.floor(rnd() * 2), 'Alimentação', entre(180, 320), 'Supermercado');
    for (let i = 0; i < 5; i++) gasto(m, Math.floor(entre(1, 28)), 'Alimentação', entre(12, 30), 'Padaria');

    // Transporte
    gasto(m, 6, 'Transporte', entre(180, 260), 'Combustível');
    gasto(m, 21, 'Transporte', entre(150, 230), 'Combustível');
    for (let i = 0; i < 3; i++) gasto(m, Math.floor(entre(1, 28)), 'Transporte', entre(14, 38), 'Uber');

    // Saúde variável
    if (rnd() < 0.6) gasto(m, Math.floor(entre(1, 28)), 'Saúde', entre(25, 120), 'Farmácia');

    // Supérfluos recorrentes: assinaturas
    gasto(m, 12, 'Lazer', 55.9, 'Netflix');
    gasto(m, 12, 'Lazer', 21.9, 'Spotify');

    // Gastos formiga: iFood e café, mais frequentes no 2º semestre (o insight percebe o aumento)
    const ifoods = m <= 6 ? 4 + Math.floor(rnd() * 3) : 8 + Math.floor(rnd() * 5);
    for (let i = 0; i < ifoods; i++) gasto(m, Math.floor(entre(1, 28)), 'Alimentação', entre(28, 62), 'iFood');
    for (let i = 0; i < 6; i++) gasto(m, Math.floor(entre(1, 28)), 'Lazer', entre(8, 18), 'Café');

    // Lazer variável
    for (let i = 0; i < 2; i++) gasto(m, Math.floor(entre(1, 28)), 'Lazer', entre(60, 180), escolher(['Cinema', 'Bar com amigos', 'Restaurante', 'Show']));
    if (rnd() < 0.5) gasto(m, Math.floor(entre(1, 28)), 'Compras', entre(90, 260), escolher(['Roupas', 'Shopee', 'Presente']));

    // Eventos do ano
    if (m === 3) gasto(m, 14, 'Transporte', 1350, 'Conserto do carro');
    if (m === 7) { gasto(m, 8, 'Lazer', 1900, 'Viagem de férias'); gasto(m, 9, 'Lazer', 620, 'Passeio na viagem'); }
    if (m === 11) { gasto(m, 28, 'Compras', 1240, 'Black Friday: fone e tênis'); gasto(m, 29, 'Compras', 380, 'Shein'); }
    if (m === 12) { gasto(m, 20, 'Compras', 780, 'Presentes de Natal'); receita(m, 20, 'Renda extra', 3250, '13º salário'); }
  }

  // Só até hoje: nada com data no futuro, exceto contas a pagar do mês (pendentes).
  const passados = txs.filter((t) => t.data <= HOJE);
  // Contas fixas do mês atual que ainda não venceram ficam pendentes, para o painel "Contas a pagar".
  const mesAtual = HOJE.slice(0, 7);
  const pendentes = txs.filter((t) => t.data > HOJE && t.data.startsWith(mesAtual) && t.tipo === 'GASTO'
    && ['Aluguel', 'Condomínio', 'Conta de luz', 'Internet', 'Plano de saúde'].includes(t.descricao))
    .map((t) => ({ ...t, data: HOJE, pago: false }));
  // Uma conta atrasada, para mostrar o alerta de vencida.
  const atrasada = passados.find((t) => t.descricao === 'Conta de luz' && t.data.startsWith(mesAtual)) ||
    passados.filter((t) => t.descricao === 'Conta de luz').at(-1);
  if (atrasada) atrasada.pago = false;
  return [...passados, ...pendentes].sort((a, b) => a.data.localeCompare(b.data));
}

/* ---------- chamadas à API ---------- */
async function chamar(metodo, rota, corpo, token) {
  const r = await fetch(API + rota, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  const json = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    const erro = new Error(`${metodo} ${rota} -> ${r.status}: ${json?.erros?.join(' ') || json?.mensagem || texto}`);
    erro.status = r.status;
    throw erro;
  }
  return json;
}

async function main() {
  console.log(`API: ${API}`);
  let token;
  try {
    token = (await chamar('POST', '/auth/cadastro', CONTA)).token;
    console.log('Conta demo criada.');
  } catch (e) {
    if (e.status !== 409) throw e;
    token = (await chamar('POST', '/auth/login', { email: CONTA.email, senha: CONTA.senha })).token;
    const existentes = await chamar('GET', '/transacoes', null, token);
    if (existentes.length && !LIMPAR) {
      console.log(`A conta demo já existe e tem ${existentes.length} lançamentos.`);
      console.log('Para apagar e gerar de novo: node scripts/seed-demo.mjs --limpar');
      return;
    }
    if (existentes.length) {
      console.log(`Apagando ${existentes.length} lançamentos antigos...`);
      for (const t of existentes) await chamar('DELETE', `/transacoes/${t.id}`, null, token);
    }
  }

  const txs = gerar();
  console.log(`Criando ${txs.length} lançamentos de 01/01 até ${HOJE.split('-').reverse().join('/')}...`);
  let feitos = 0;
  for (const t of txs) {
    await chamar('POST', '/transacoes', t, token);
    if (++feitos % 50 === 0) console.log(`  ${feitos}/${txs.length}`);
  }
  console.log(`Pronto! Entre no site com ${CONTA.email} / ${CONTA.senha}`);
}

main().catch((e) => {
  if (e.cause?.code === 'ECONNREFUSED') console.error(`Não consegui conectar em ${API}. O back-end está rodando?`);
  else console.error(e.message);
  process.exit(1);
});
