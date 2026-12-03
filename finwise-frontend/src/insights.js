// Insights de gastos do FinWise: cálculos puros (sem React e sem rede) usados pelo Dashboard.
// Tudo parte das transações já carregadas da API, no formato de src/api.js (deApi.transacao).
import { somarMes, ultimosMeses, mesAtual, hoje, brl, REGRA } from './lib';

/* ---------- Essencial x supérfluo ----------
 * A classificação usa o nome da categoria e, quando ajuda, a descrição do lançamento.
 * Ex.: "Alimentação" é essencial, mas "iFood" ou "restaurante" na descrição contam como supérfluo.
 */
const sem = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ESSENCIAL = ['moradia', 'aluguel', 'condominio', 'luz', 'energia', 'agua', 'gas', 'internet', 'telefone',
  'alimentacao', 'mercado', 'supermercado', 'feira', 'acougue', 'padaria', 'transporte', 'combustivel', 'gasolina',
  'onibus', 'metro', 'saude', 'farmacia', 'remedio', 'medic', 'plano de saude', 'dentista', 'educacao', 'escola',
  'faculdade', 'curso', 'mensalidade', 'seguro', 'imposto', 'iptu', 'ipva', 'financiamento', 'emprestimo', 'divida'];
const SUPERFLUO = ['lazer', 'restaurante', 'lanche', 'delivery', 'ifood', 'rappi', 'bar', 'balada', 'cerveja',
  'streaming', 'netflix', 'spotify', 'disney', 'prime', 'hbo', 'assinatura', 'jogo', 'game', 'steam', 'compras',
  'roupa', 'shopping', 'shein', 'shopee', 'aliexpress', 'viagem', 'passeio', 'cinema', 'show', 'presente',
  'cafe', 'doce', 'sorvete', 'aposta', 'bet', 'uber eats', 'cosmetico', 'beleza'];
const tem = (texto, lista) => lista.some((p) => new RegExp(`(^|[^a-z])${p}`).test(texto));

/** 'essencial' | 'superfluo' | 'outros'. A descrição tem prioridade sobre a categoria quando indica supérfluo. */
export function classificar(t, nomeCategoria) {
  const desc = sem(t.descricao);
  const cat = sem(nomeCategoria);
  if (desc && tem(desc, SUPERFLUO)) return 'superfluo';
  if (tem(cat, SUPERFLUO)) return 'superfluo';
  if (tem(cat, ESSENCIAL) || (desc && tem(desc, ESSENCIAL))) return 'essencial';
  return 'outros';
}

/** Valor abaixo do qual um gasto conta como "gasto formiga" (pequeno e frequente). */
export const LIMITE_FORMIGA = 50;

const doMes = (txs, m) => txs.filter((t) => t.data.slice(0, 7) === m);
const gastos = (txs) => txs.filter((t) => t.tipo === 'GASTO');
const soma = (txs) => txs.reduce((s, t) => s + t.valor, 0);
const diasNoMes = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).getDate(); };

/**
 * Meses anteriores a "m" que têm algum gasto (até n). A média só usa meses com dados,
 * para um usuário novo não ter a média puxada para baixo por meses vazios.
 */
function mesesBase(txs, m, n = 3) {
  const comGasto = new Set(gastos(txs).map((t) => t.data.slice(0, 7)));
  return Array.from({ length: 12 }, (_, i) => somarMes(m, -(i + 1))).filter((x) => comGasto.has(x)).slice(0, n);
}

/* ---------- 1. Ritmo do mês ----------
 * Gasto acumulado dia a dia no mês escolhido contra a média acumulada dos meses anteriores.
 * No mês atual, projeta o fim do mês pelo ritmo médio diário até hoje.
 */
export function ritmoDoMes(txs, m) {
  const total = diasNoMes(m);
  const ehAtual = m === mesAtual();
  const ate = ehAtual ? Number(hoje().slice(8, 10)) : total;
  const acumular = (lista, dias) => {
    const porDia = Array(dias + 1).fill(0);
    for (const t of lista) { const d = Math.min(dias, Number(t.data.slice(8, 10))); porDia[d] += t.valor; }
    for (let d = 1; d <= dias; d++) porDia[d] += porDia[d - 1];
    return porDia;
  };
  const atual = acumular(gastos(doMes(txs, m)), total);
  const base = mesesBase(txs, m);
  const media = Array(total + 1).fill(0);
  for (const b of base) {
    const ac = acumular(gastos(doMes(txs, b)), total);
    for (let d = 0; d <= total; d++) media[d] += ac[d] / base.length;
  }
  const gastoAteAgora = atual[ate];
  // Projeção por categoria: cada uma termina o mês em pelo menos a sua média (ou no que já gastou, se passou dela).
  // Assim uma conta fixa paga antes do dia de costume (ex.: aluguel no dia 1) não é contada duas vezes.
  // Sem histórico, usa o ritmo diário, mas só depois da primeira semana.
  let projecao = atual[total];
  if (ehAtual) {
    if (base.length) {
      const porCat = {};
      for (const t of gastos(doMes(txs, m))) porCat[t.categoriaId] = { a: (porCat[t.categoriaId]?.a || 0) + t.valor, m: porCat[t.categoriaId]?.m || 0 };
      for (const b of base) for (const t of gastos(doMes(txs, b))) {
        porCat[t.categoriaId] ??= { a: 0, m: 0 };
        porCat[t.categoriaId].m += t.valor / base.length;
      }
      projecao = Object.values(porCat).reduce((s, c) => s + Math.max(c.a, c.m), 0);
    } else projecao = ate >= 7 ? (gastoAteAgora / ate) * total : null;
  }
  const mediaFim = base.length ? media[total] : null;
  const mediaAteAgora = base.length ? media[ate] : null;
  return { dias: total, ate, ehAtual, atual, media: base.length ? media : null, mesesBase: base, gastoAteAgora, projecao, mediaFim, mediaAteAgora };
}

/* ---------- 2. Variação por categoria ----------
 * Gasto de cada categoria no mês contra a média dela nos meses anteriores com dados.
 */
export function variacaoPorCategoria(txs, m, nomeCat) {
  const base = mesesBase(txs, m);
  if (!base.length) return { base, itens: [] };
  const mapa = {};
  const add = (t, campo, v) => {
    const k = t.categoriaId;
    mapa[k] ??= { id: k, nome: nomeCat(k), atual: 0, media: 0 };
    mapa[k][campo] += v;
  };
  for (const t of gastos(doMes(txs, m))) add(t, 'atual', t.valor);
  for (const b of base) for (const t of gastos(doMes(txs, b))) add(t, 'media', t.valor / base.length);
  const itens = Object.values(mapa)
    .map((c) => ({ ...c, diff: c.atual - c.media, pct: c.media > 0 ? (c.atual - c.media) / c.media : null }))
    .filter((c) => Math.abs(c.diff) >= 1)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, 6);
  return { base, itens };
}

/* ---------- 3. Essencial x supérfluo + gastos formiga ---------- */
export function perfilDeGastos(txs, m, nomeCat) {
  const lista = gastos(doMes(txs, m));
  const grupos = { essencial: 0, superfluo: 0, outros: 0 };
  const destinos = {}; // supérfluos agrupados por descrição (ou categoria, se sem descrição)
  for (const t of lista) {
    const g = classificar(t, nomeCat(t.categoriaId));
    grupos[g] += t.valor;
    if (g === 'superfluo') {
      const nome = (t.descricao || '').trim() || nomeCat(t.categoriaId);
      const k = sem(nome);
      destinos[k] ??= { nome, total: 0, vezes: 0 };
      destinos[k].total += t.valor;
      destinos[k].vezes += 1;
    }
  }
  const formiga = lista.filter((t) => t.valor < LIMITE_FORMIGA);
  return {
    total: soma(lista),
    ...grupos,
    topSuperfluos: Object.values(destinos).sort((a, b) => b.total - a.total).slice(0, 4),
    formiga: { qtd: formiga.length, total: soma(formiga) },
  };
}

/* ---------- 4. Taxa de poupança (6 meses) ----------
 * Quanto da renda sobrou em cada mês. A meta da regra 50-30-20 é sobrar 50% (30% investir + 20% reserva).
 */
export const META_POUPANCA = REGRA.investimentos + REGRA.reserva;
export function taxaDePoupanca(txs, m, salario) {
  return ultimosMeses(m).map((x) => {
    const lista = doMes(txs, x);
    const entradas = soma(lista.filter((t) => t.tipo === 'ENTRADA'));
    const saidas = soma(gastos(lista));
    const renda = entradas > 0 ? entradas : (lista.length ? Number(salario) || 0 : 0);
    return { m: x, renda, gastos: saidas, sobra: renda - saidas, taxa: renda > 0 ? (renda - saidas) / renda : null };
  });
}

/* ---------- 5. Frases de insight ----------
 * Lista curta e ordenada por gravidade ('ruim' > 'atencao' > 'bom'), pronta para a tela.
 */
const pct = (v) => `${Math.round(v * 100)}%`;
export function gerarInsights({ ritmo, variacao, perfil, poupanca, regra }) {
  const out = [];

  if (ritmo.ehAtual && ritmo.projecao != null && ritmo.mediaFim > 0 && ritmo.ate >= 5) {
    const d = ritmo.projecao - ritmo.mediaFim;
    if (d > ritmo.mediaFim * 0.1) out.push({ nivel: 'ruim', texto: `No ritmo atual, o mês fecha em ${brl(ritmo.projecao)} de gastos: ${brl(d)} acima da sua média.` });
    else if (d < -ritmo.mediaFim * 0.1) out.push({ nivel: 'bom', texto: `Você está gastando menos que o normal: a projeção é ${brl(ritmo.projecao)}, ${brl(-d)} abaixo da média.` });
  }

  const alta = variacao.itens.find((c) => c.diff > 0 && c.media > 0 && c.pct >= 0.25);
  if (alta) out.push({ nivel: 'atencao', texto: `${alta.nome} subiu ${pct(alta.pct)} em relação à média (${brl(alta.diff)} a mais).` });
  const nova = variacao.itens.find((c) => c.diff > 0 && c.media === 0);
  if (nova) out.push({ nivel: 'atencao', texto: `${nova.nome} é um gasto novo este mês: ${brl(nova.atual)}.` });

  if (perfil.total > 0 && perfil.superfluo / perfil.total >= 0.3) {
    const corte = perfil.superfluo * 0.3;
    out.push({ nivel: 'atencao', texto: `${pct(perfil.superfluo / perfil.total)} dos gastos foram supérfluos. Cortar 30% deles libera ${brl(corte)} por mês para investimentos e reserva.` });
  }
  if (perfil.formiga.qtd >= 8) {
    out.push({ nivel: 'atencao', texto: `${perfil.formiga.qtd} gastos pequenos (abaixo de ${brl(LIMITE_FORMIGA)}) somaram ${brl(perfil.formiga.total)}. São os "gastos formiga".` });
  }

  if (regra.renda > 0 && regra.pctCustos > REGRA.custos) {
    out.push({ nivel: 'ruim', texto: `Os gastos usaram ${pct(regra.pctCustos)} da renda. Pela regra 50-30-20 o limite é 50%.` });
  }

  const comTaxa = poupanca.filter((p) => p.taxa != null);
  const negativos = comTaxa.filter((p) => p.taxa < 0).length;
  if (negativos >= 2) out.push({ nivel: 'ruim', texto: `Em ${negativos} dos últimos 6 meses você gastou mais do que ganhou.` });
  else if (comTaxa.length >= 3 && comTaxa.slice(-3).every((p) => p.taxa >= META_POUPANCA)) {
    out.push({ nivel: 'bom', texto: 'Três meses seguidos guardando 50% ou mais da renda. Meta da regra 50-30-20 cumprida.' });
  }

  const ordem = { ruim: 0, atencao: 1, bom: 2 };
  return out.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]).slice(0, 4);
}