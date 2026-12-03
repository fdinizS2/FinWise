// Cliente da API do FinWise (Spring Boot).
// Concentra as chamadas HTTP, o token de login e a conversão entre o formato da API e o formato usado nas telas.
import axios from 'axios';

const CHAVE_TOKEN = 'fw_token';

/* ---------- Token de login ---------- */
export const token = {
  get: () => { try { return localStorage.getItem(CHAVE_TOKEN); } catch { return null; } },
  set: (t) => { try { localStorage.setItem(CHAVE_TOKEN, t); } catch { /* navegador sem armazenamento: o login vale só nesta aba */ } },
  limpar: () => { try { localStorage.removeItem(CHAVE_TOKEN); } catch { /* nada a limpar */ } },
};

/*
 * Em desenvolvimento o Vite repassa /api para http://localhost:8080 (veja vite.config.js), então não há CORS.
 * Em produção, defina VITE_API_URL (ex.: https://api.finwise.com/api) antes do "npm run build".
 */
export const http = axios.create({ baseURL: import.meta.env?.VITE_API_URL || '/api', timeout: 20000 });

http.interceptors.request.use((cfg) => {
  const t = token.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

// Token vencido ou inválido: limpa a sessão e avisa o App para voltar à tela de login.
http.interceptors.response.use((r) => r, (err) => {
  const rotaDeLogin = (err.config?.url || '').startsWith('/auth/');
  if (err.response?.status === 401 && !rotaDeLogin && token.get()) {
    token.limpar();
    window.dispatchEvent(new Event('fw:sessao-expirada'));
  }
  return Promise.reject(err);
});

/** Transforma qualquer erro de chamada em uma lista de mensagens para mostrar na tela. */
export function mensagensDeErro(err) {
  if (!err?.response) {
    if (err?.code === 'ECONNABORTED') return ['O servidor demorou para responder. Tente de novo.'];
    return ['Não foi possível conectar à API. Confira se o back-end está rodando na porta 8080.'];
  }
  const corpo = err.response.data || {};
  if (Array.isArray(corpo.erros) && corpo.erros.length) return corpo.erros;
  if (corpo.mensagem) return [corpo.mensagem];
  return [`Erro ${err.response.status} ao falar com o servidor.`];
}

/* ---------- Conversões API -> telas ---------- */
// As telas comparam IDs vindos de <select> (texto), então todo ID vira string aqui.
const n = (v) => (v == null ? null : Number(v));
const id = (v) => (v == null ? '' : String(v));

export const deApi = {
  usuario: (u) => ({
    id: id(u.id), nome: u.nome, email: u.email, telefone: u.telefone || '', salario: n(u.salario),
    perfil: u.perfilInvestidor || 'moderado', onboarded: !!u.onboarded, criadoEm: u.criadoEm,
  }),
  categoria: (c) => ({ id: id(c.id), descricao: c.descricao, tipo: c.tipo, padrao: !!c.padrao }),
  transacao: (t) => ({
    id: id(t.id), tipo: t.tipo, categoriaId: id(t.categoriaId), valor: n(t.valor), data: t.data,
    descricao: t.descricao || '', recebido: t.recebido, dataVencimento: t.dataVencimento, pago: t.pago,
    origem: t.origem === 'WHATSAPP' ? 'whatsapp' : 'web', criadoEm: t.criadoEm || '',
  }),
  simulacao: (s) => ({
    id: id(s.id), tipo: s.tipo, aporteInicial: n(s.aporteInicial), aporteMensal: n(s.aporteMensal), prazo: s.prazo,
    params: Object.fromEntries(Object.entries(s.params || {}).map(([k, v]) => [k, n(v)])),
    mercado: s.mercado ? { selic: n(s.mercado.selic), cdi: n(s.mercado.cdi), ipca: n(s.mercado.ipca), tr: n(s.mercado.tr) } : null,
    investido: n(s.investido), bruto: n(s.bruto), ir: n(s.ir), liquido: n(s.liquido),
    criadoEm: s.criadoEm, atualizadoEm: s.atualizadoEm,
  }),
  resultado: (r) => ({
    ...r,
    investido: n(r.investido), bruto: n(r.bruto), ir: n(r.ir), custodia: n(r.custodia), liquido: n(r.liquido),
    rendimentoBruto: n(r.rendimentoBruto), rendimentoLiquido: n(r.rendimentoLiquido), aliquotaMediaIR: n(r.aliquotaMediaIR),
    rentLiquidaAA: n(r.rentLiquidaAA), rentRealAA: n(r.rentRealAA), liquidoPoderDeCompra: n(r.liquidoPoderDeCompra),
    serie: (r.serie || []).map((p) => ({ mes: p.mes, investido: n(p.investido), bruto: n(p.bruto) })),
    mercado: { ...r.mercado, selic: n(r.mercado?.selic), cdi: n(r.mercado?.cdi), ipca: n(r.mercado?.ipca), tr: n(r.mercado?.tr) },
  }),
  comparativo: (c) => ({ tipo: c.tipo, liquido: n(c.liquido), rentLiquidaAA: n(c.rentLiquidaAA), ir: n(c.ir) }),
  relatorio: (r) => ({
    id: id(r.id), de: r.de, ate: r.ate, criadoEm: r.criadoEm,
    totalEntradas: n(r.totalEntradas), totalGastos: n(r.totalGastos), saldoAtual: n(r.saldoAtual), saldoProjetado: n(r.saldoProjetado),
    itens: (r.itens || []).map((i) => ({ ...i, valor: n(i.valor) })),
  }),
};

/* ---------- Conversões telas -> API ---------- */
const numeroOuNulo = (v) => (v === '' || v == null ? null : Number(v));

/** Formulário de gasto/receita -> corpo do POST/PUT /transacoes. nova = nome de categoria nova (opcional). */
export function transacaoParaApi(f, nova = '') {
  const gasto = f.tipo === 'GASTO';
  const novaCategoria = (nova || '').trim();
  return {
    tipo: f.tipo,
    categoriaId: novaCategoria || !f.categoriaId ? null : Number(f.categoriaId),
    novaCategoria: novaCategoria || null,
    valor: Number(f.valor),
    data: f.data,
    descricao: (f.descricao || '').trim() || null,
    dataVencimento: gasto ? f.dataVencimento || null : null,
    pago: gasto ? !!f.pago : null,
    recebido: gasto ? null : !!f.recebido,
  };
}

/* ---------- Chamadas ---------- */
const dados = (p) => p.then((r) => r.data);

export const api = {
  async cadastrar(f) {
    const r = await dados(http.post('/auth/cadastro', {
      nome: f.nome.trim(), email: f.email.trim(), senha: f.senha,
      telefone: (f.telefone || '').trim() || null, salario: numeroOuNulo(f.salario),
    }));
    token.set(r.token);
    return deApi.usuario(r.usuario);
  },
  async entrar(email, senha) {
    const r = await dados(http.post('/auth/login', { email: email.trim(), senha }));
    token.set(r.token);
    return deApi.usuario(r.usuario);
  },
  sair: () => token.limpar(),
  eu: () => dados(http.get('/me')).then(deApi.usuario),
  atualizarPerfil: (f) => dados(http.put('/me', {
    nome: f.nome.trim(), telefone: (f.telefone || '').trim() || null, salario: numeroOuNulo(f.salario),
  })).then(deApi.usuario),
  preferencias: (p) => dados(http.patch('/me/preferencias', p)).then(deApi.usuario),

  categorias: () => dados(http.get('/categorias')).then((l) => l.map(deApi.categoria)),

  transacoes: () => dados(http.get('/transacoes')).then((l) => l.map(deApi.transacao)),
  criarTransacao: (corpo) => dados(http.post('/transacoes', corpo)).then(deApi.transacao),
  atualizarTransacao: (tid, corpo) => dados(http.put(`/transacoes/${tid}`, corpo)).then(deApi.transacao),
  situacaoTransacao: (tid, concluida) => dados(http.patch(`/transacoes/${tid}/situacao`, { concluida })).then(deApi.transacao),
  excluirTransacao: (tid) => http.delete(`/transacoes/${tid}`),

  simulacoes: () => dados(http.get('/simulacoes')).then((l) => l.map(deApi.simulacao)),
  salvarSimulacao: (sid, corpo) => dados(sid ? http.put(`/simulacoes/${sid}`, corpo) : http.post('/simulacoes', corpo))
    .then((r) => ({ simulacao: deApi.simulacao(r.simulacao), resultado: deApi.resultado(r.resultado), comparativo: r.comparativo.map(deApi.comparativo) })),
  excluirSimulacao: (sid) => http.delete(`/simulacoes/${sid}`),

  relatorios: () => dados(http.get('/relatorios')).then((l) => l.map(deApi.relatorio)),
  gerarRelatorio: (de, ate) => dados(http.post('/relatorios', { de, ate })).then(deApi.relatorio),
  excluirRelatorio: (rid) => http.delete(`/relatorios/${rid}`),
};
