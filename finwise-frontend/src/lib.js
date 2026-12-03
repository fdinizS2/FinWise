// Funções de apoio do FinWise: formatação e regras usadas para montar as telas.
// Os dados vêm da API (src/api.js e src/dados.js); aqui não há chamadas de rede nem armazenamento.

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

/* ---------- Regras de exibição ----------
 * As mesmas regras rodam no back-end (ConsolidadoService e RegraOrcamento). Aqui elas servem para
 * filtrar e agrupar na tela os dados que já vieram da API, sem uma chamada a cada clique.
 */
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
