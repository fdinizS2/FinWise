// Camada de dados do FinWise.
// Hoje persiste no localStorage (um "banco" separado por usuário => RN001/RN008).
// Quando o backend Spring Boot existir, troque o corpo destas funções por chamadas fetch() à API REST.
import { useState, useEffect } from 'react';

const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* armazenamento cheio ou bloqueado: mantém os dados em memória */ } };
const pad = (n) => String(n).padStart(2, '0');

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const mesAtual = () => hoje().slice(0, 7);
export const brl = (v) => (Math.round((v || 0) * 100) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBR = (d) => (d ? d.split('-').reverse().join('/') : '—');
export const mesLabel = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); };
export const mesCurto = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); };
export const somarMes = (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const ultimosMeses = (fim, n = 6) => Array.from({ length: n }, (_, i) => somarMes(fim, i - (n - 1)));
/** Meses (AAAA-MM) que têm pelo menos uma transação, do mais recente para o mais antigo. */
export const mesesComDados = (txs) => [...new Set(txs.map((t) => t.data.slice(0, 7)))].sort().reverse();

/* ---------- Autenticação (RNF02 / RI004) ---------- */
async function hash(s) { // apenas para o protótipo; o backend usará BCrypt
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const pub = ({ senhaHash, ...u }) => u;

export async function cadastrar({ nome, email, senha, telefone, salario }) {
  const users = get('fw_users', []);
  email = email.trim().toLowerCase();
  const tel = (telefone || '').replace(/\D/g, '');
  if (users.some((u) => u.email === email)) throw new Error('Este e-mail já está cadastrado.');
  if (tel && users.some((u) => u.telefone === tel)) throw new Error('Este telefone já está cadastrado.');
  const u = { id: uid(), nome: nome.trim(), email, senhaHash: await hash(senha), telefone: tel, salario: salario === '' || salario == null ? null : Number(salario), criadoEm: new Date().toISOString() };
  set('fw_users', [...users, u]);
  set('fw_session', u.id);
  return pub(u);
}
export async function entrar(email, senha) {
  const u = get('fw_users', []).find((x) => x.email === email.trim().toLowerCase());
  if (!u || u.senhaHash !== (await hash(senha))) throw new Error('E-mail ou senha incorretos.');
  set('fw_session', u.id);
  return pub(u);
}
export const sair = () => localStorage.removeItem('fw_session');
export const usuarioDaSessao = () => { const u = get('fw_users', []).find((x) => x.id === get('fw_session', null)); return u ? pub(u) : null; };
export function atualizarUsuario(id, patch) {
  const users = get('fw_users', []);
  const i = users.findIndex((u) => u.id === id);
  const tel = (patch.telefone || '').replace(/\D/g, '');
  if (tel && users.some((u) => u.id !== id && u.telefone === tel)) throw new Error('Este telefone já está em outra conta.');
  users[i] = { ...users[i], nome: patch.nome.trim() || users[i].nome, telefone: tel, salario: patch.salario === '' || patch.salario == null ? null : Number(patch.salario) };
  set('fw_users', users);
  return pub(users[i]);
}

/* ---------- Dados do usuário ---------- */
export const CATEGORIAS_PADRAO = [
  { id: 'c1', descricao: 'Salário', tipo: 'ENTRADA' },
  { id: 'c2', descricao: 'Rendimentos', tipo: 'ENTRADA' },
  { id: 'c3', descricao: 'Alimentação', tipo: 'GASTO' },
  { id: 'c4', descricao: 'Moradia', tipo: 'GASTO' },
  { id: 'c5', descricao: 'Transporte', tipo: 'GASTO' },
  { id: 'c6', descricao: 'Lazer', tipo: 'GASTO' },
  { id: 'c7', descricao: 'Saúde', tipo: 'GASTO' },
];
const novoDb = () => ({ transacoes: [], categorias: CATEGORIAS_PADRAO, simulacoes: [], relatorios: [], chat: [], estado: null, perfil: 'moderado', onboarded: false });

export function useDb(userId) {
  const [db, setDb] = useState(() => {
    const salvo = get('fw_db_' + userId, {});
    // Bases antigas podem não ter todas as listas (ex.: "chat"), o que quebrava a tela do assistente.
    const d = { ...novoDb(), ...salvo };
    for (const k of ['transacoes', 'categorias', 'simulacoes', 'relatorios', 'chat']) if (!Array.isArray(d[k])) d[k] = novoDb()[k];
    return d;
  });
  useEffect(() => { set('fw_db_' + userId, db); }, [db, userId]);
  return [db, setDb]; // setDb(fn(prev) => next)
}

/* ---------- Regras de negócio ---------- */
export function validar(t, categorias) { // RN003 / RI002
  const e = [];
  if (!(t.valor > 0)) e.push('Informe um valor maior que zero.');
  if (!t.data) e.push('Informe a data.');
  const c = categorias.find((x) => x.id === t.categoriaId);
  if (!c || c.tipo !== t.tipo) e.push('Escolha uma categoria compatível com o tipo.');
  if (t.tipo === 'GASTO' && !t.dataVencimento) e.push('Informe a data de vencimento.');
  return e;
}

export function consolidar(txs) { // RN004 / RN005
  let totalEntradas = 0, totalGastos = 0, saldoAtual = 0, saldoProjetado = 0;
  for (const t of txs) {
    if (t.tipo === 'ENTRADA') { totalEntradas += t.valor; saldoProjetado += t.valor; if (t.recebido) saldoAtual += t.valor; }
    else { totalGastos += t.valor; saldoProjetado -= t.valor; if (t.pago) saldoAtual -= t.valor; }
  }
  return { totalEntradas, totalGastos, saldoAtual, saldoProjetado };
}

export function porCategoria(txs, categorias, tipo) {
  const m = {};
  for (const t of txs) if (t.tipo === tipo) m[t.categoriaId] = (m[t.categoriaId] || 0) + t.valor;
  return Object.entries(m)
    .map(([id, total]) => ({ id, nome: categorias.find((c) => c.id === id)?.descricao || 'Sem categoria', total }))
    .sort((a, b) => b.total - a.total);
}

export function simular({ aporteInicial, aporteMensal, taxa, prazo }) { // juros compostos, aporte no fim de cada mês
  const i = taxa / 100, f = Math.pow(1 + i, prazo);
  const montante = aporteInicial * f + (i === 0 ? aporteMensal * prazo : aporteMensal * ((f - 1) / i));
  const investido = aporteInicial + aporteMensal * prazo;
  return { montante, investido, juros: montante - investido };
}

/**
 * Cria ou atualiza uma transação (gasto ou receita), criando a categoria nova se o usuário digitou uma.
 * Devolve { erros, db }: se houver erros, db é o mesmo objeto recebido.
 */
export function aplicarTransacao(d, f, nova = '') {
  const tipo = f.tipo;
  let categorias = d.categorias, categoriaId = f.categoriaId;
  nova = nova.trim();
  if (nova) {
    const ex = categorias.find((c) => c.tipo === tipo && c.descricao.toLowerCase() === nova.toLowerCase());
    if (ex) categoriaId = ex.id;
    else { const c = { id: uid(), descricao: nova, tipo }; categorias = [...categorias, c]; categoriaId = c.id; }
  }
  const t = { ...f, valor: Number(f.valor), categoriaId, tipo, descricao: (f.descricao || '').trim() };
  if (tipo === 'ENTRADA') { delete t.dataVencimento; delete t.pago; t.recebido = !!t.recebido; }
  else { delete t.recebido; t.pago = !!t.pago; }
  const erros = validar(t, categorias);
  if (erros.length) return { erros, db: d };
  const transacoes = f.id
    ? d.transacoes.map((x) => (x.id === f.id ? { ...x, ...t } : x))
    : [...d.transacoes, { ...t, id: uid(), origem: 'web', criadoEm: new Date().toISOString() }];
  return { erros: [], db: { ...d, categorias, transacoes } };
}

/**
 * Regra 50-30-20 aplicada a um conjunto de transações (normalmente um mês).
 * 50% da renda para custos e necessidades, 30% para investimentos e 20% para a reserva de emergência.
 * O que sobra depois dos custos é dividido entre investimentos e reserva na mesma proporção (30:20).
 */
export const REGRA = { custos: 0.5, investimentos: 0.3, reserva: 0.2 };
export function regra502030(txs, salario) {
  const c = consolidar(txs);
  const renda = c.totalEntradas > 0 ? c.totalEntradas : Number(salario) || 0;
  const custos = c.totalGastos;
  const sobra = Math.max(0, renda - custos);
  return {
    renda, custos, sobra,
    rendaEstimada: !(c.totalEntradas > 0) && renda > 0,
    limiteCustos: renda * REGRA.custos,
    metaInvestimentos: renda * REGRA.investimentos,
    metaReserva: renda * REGRA.reserva,
    paraInvestir: sobra * (REGRA.investimentos / (REGRA.investimentos + REGRA.reserva)),
    paraReserva: sobra * (REGRA.reserva / (REGRA.investimentos + REGRA.reserva)),
    pctCustos: renda > 0 ? custos / renda : 0,
  };
}
