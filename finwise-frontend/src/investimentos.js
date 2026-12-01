// Motor de simulação de investimentos do FinWise.
// Módulo puro (sem React, sem localStorage): é a "fonte da verdade" das regras e foi escrito para ser
// portado 1:1 para o backend (serviço SimulacaoInvestimentoService) quando a API existir.
//
// Convenções (iguais às do simulador anterior):
//  - prazo em meses; aporte inicial em t=0 e aportes mensais ao FIM de cada mês (t=1..n); resgate total em t=n;
//  - mês comercial de 30 dias para contar a idade de cada aporte (tabela regressiva do IR);
//  - taxas informadas em % a.a. e convertidas para taxa mensal equivalente: (1+a)^(1/12)-1.

/** Premissas de mercado (editáveis na tela). Referência: Copom de 04/11/2026 e IPCA de out/2026 (12 meses). */
export const MERCADO = { selic: 13.75, cdi: 13.65, ipca: 4.63, tr: 0, referencia: 'nov/2026' };

const aAm = (aa) => Math.pow(1 + aa / 100, 1 / 12) - 1;
const CUSTODIA_B3_AA = 0.20;        // % a.a. sobre o valor aplicado em títulos do Tesouro Direto
const ISENCAO_CUSTODIA_SELIC = 10000; // Tesouro Selic: parcela até R$ 10 mil não paga custódia
const ISENCAO_VENDA_ACOES = 20000;  // ações: vendas até R$ 20 mil/mês são isentas de IR (swing trade)

/** Tabela regressiva do IR sobre renda fixa. */
export const aliquotaIR = (dias) => (dias <= 180 ? 0.225 : dias <= 360 ? 0.20 : dias <= 720 ? 0.175 : 0.15);

export const TIPOS = {
  poupanca: {
    nome: 'Poupança', classe: 'fixa', ir: 'isento',
    desc: 'Isenta de IR e sem taxas. Rende 0,5% ao mês + TR quando a Selic está acima de 8,5% a.a.; abaixo disso, 70% da Selic + TR.',
    campos: [],
    taxaMensal: (p, m) => (m.selic > 8.5 ? (1 + 0.005) * (1 + aAm(m.tr)) - 1 : (1 + aAm(0.7 * m.selic)) * (1 + aAm(m.tr)) - 1),
    regras: ['Isenta de IR para pessoa física.', 'Regra de rendimento: Selic > 8,5% a.a. ⇒ 0,5% a.m. + TR; caso contrário 70% da Selic + TR.'],
  },
  cdb: {
    nome: 'CDB / RDB', classe: 'fixa', ir: 'regressivo',
    desc: 'Rende um percentual do CDI. IR regressivo (22,5% a 15%) cobrado só sobre o lucro, de acordo com o tempo de cada aporte.',
    campos: [{ k: 'pctCdi', rot: 'Rentabilidade (% do CDI)', def: 100, passo: 1, min: 1 }],
    taxaMensal: (p, m) => aAm((m.cdi * p.pctCdi) / 100),
    regras: ['IR regressivo sobre o lucro: 22,5% (até 180 dias), 20% (181–360), 17,5% (361–720), 15% (acima de 720).', 'Cada aporte mensal tem o próprio prazo, então cada um tem a sua alíquota.', 'IOF não é aplicado: só incide em resgates com menos de 30 dias.'],
  },
  lci_lca: {
    nome: 'LCI / LCA', classe: 'fixa', ir: 'isento',
    desc: 'Letras de crédito imobiliário/do agronegócio: isentas de IR para pessoa física, normalmente pagam menos % do CDI que um CDB.',
    campos: [{ k: 'pctCdi', rot: 'Rentabilidade (% do CDI)', def: 90, passo: 1, min: 1 }],
    taxaMensal: (p, m) => aAm((m.cdi * p.pctCdi) / 100),
    regras: ['Isenta de IR para pessoa física.', 'Costuma exigir carência (em geral 90 dias ou mais) e o FGC cobre até R$ 250 mil por instituição.'],
  },
  tesouro_selic: {
    nome: 'Tesouro Selic', classe: 'fixa', ir: 'regressivo', custodia: true, custodiaIsenta: true,
    desc: 'Acompanha a Selic. IR regressivo e taxa de custódia da B3 de 0,20% a.a. (isenta na parcela até R$ 10 mil).',
    campos: [],
    taxaMensal: (p, m) => aAm(m.selic),
    regras: ['IR regressivo sobre o lucro, igual ao CDB.', 'Custódia B3: 0,20% a.a. sobre o valor aplicado, com isenção da parcela até R$ 10 mil.'],
  },
  tesouro_prefixado: {
    nome: 'Tesouro Prefixado', classe: 'fixa', ir: 'regressivo', custodia: true,
    desc: 'Taxa fixa contratada na compra. Aqui simulamos a taxa mantida até o vencimento (sem marcação a mercado).',
    campos: [{ k: 'taxa', rot: 'Taxa do título (% a.a.)', def: 13.5, passo: 0.05, min: 0 }],
    taxaMensal: (p) => aAm(p.taxa),
    regras: ['IR regressivo sobre o lucro, igual ao CDB.', 'Custódia B3: 0,20% a.a.', 'Resgate antes do vencimento tem marcação a mercado e pode render menos (não simulado).'],
  },
  tesouro_ipca: {
    nome: 'Tesouro IPCA+', classe: 'fixa', ir: 'regressivo', custodia: true,
    desc: 'Protege da inflação: IPCA + taxa real fixa. Simulado mantendo até o vencimento, com o IPCA projetado constante.',
    campos: [{ k: 'taxaReal', rot: 'Taxa real (% a.a. acima do IPCA)', def: 7.5, passo: 0.05, min: 0 }],
    taxaMensal: (p, m) => aAm(((1 + m.ipca / 100) * (1 + p.taxaReal / 100) - 1) * 100),
    regras: ['IR regressivo sobre o lucro, igual ao CDB.', 'Custódia B3: 0,20% a.a.', 'Usa o IPCA das premissas como projeção constante; a inflação real varia mês a mês.'],
  },
  fii: {
    nome: 'Fundos imobiliários (FIIs)', classe: 'variavel', ir: 'ganho', aliquotaGanho: 0.20,
    desc: 'Renda variável: dividendos mensais isentos de IR para pessoa física; ganho de capital na venda paga 20%. Resultado depende de hipóteses.',
    campos: [
      { k: 'dy', rot: 'Dividend yield (% a.a.)', def: 9, passo: 0.1, min: 0 },
      { k: 'valorizacao', rot: 'Valorização das cotas (% a.a.)', def: 2, passo: 0.1, min: -50 },
    ],
    regras: ['Dividendos dos FIIs: isentos de IR para pessoa física (cumpridos os requisitos da lei).', 'Lucro na venda das cotas: 20% de IR, sem isenção por volume.', 'Resultado é uma hipótese: rendimentos passados não garantem os futuros.'],
  },
  acoes: {
    nome: 'Ações / ETFs', classe: 'variavel', ir: 'ganho', aliquotaGanho: 0.15, isencaoVenda: ISENCAO_VENDA_ACOES,
    desc: 'Renda variável: ganho de capital paga 15% (isento se vender até R$ 20 mil no mês). Resultado depende de hipóteses.',
    campos: [
      { k: 'dy', rot: 'Dividendos (% a.a.)', def: 4, passo: 0.1, min: 0 },
      { k: 'valorizacao', rot: 'Valorização (% a.a.)', def: 8, passo: 0.1, min: -50 },
    ],
    regras: ['Ganho de capital: 15% sobre o lucro na venda; vendas totais de até R$ 20 mil no mês são isentas.', 'Dividendos considerados isentos para pessoa física (ver limites da Lei 15.270/2025 para valores altos).', 'Resultado é uma hipótese: rendimentos passados não garantem os futuros.'],
  },
};

export const defaultsDoTipo = (tipoId) => Object.fromEntries((TIPOS[tipoId]?.campos || []).map((c) => [c.k, c.def]));

export function validarEntrada(tipoId, { aporteInicial, aporteMensal, prazo, params = {}, mercado = {} }) {
  const e = [];
  const t = TIPOS[tipoId];
  if (!t) return ['Escolha um tipo de investimento.'];
  if (!(aporteInicial >= 0) || !(aporteMensal >= 0)) e.push('Os aportes não podem ser negativos.');
  if (!(aporteInicial > 0) && !(aporteMensal > 0)) e.push('Informe o aporte inicial ou o aporte mensal.');
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 600) e.push('O prazo deve ser de 1 a 600 meses.');
  for (const c of t.campos) if (!Number.isFinite(params[c.k]) || params[c.k] < c.min) e.push(`Informe um valor válido para "${c.rot}".`);
  for (const k of ['selic', 'cdi', 'ipca', 'tr']) if (mercado[k] != null && !Number.isFinite(mercado[k])) e.push(`Premissa "${k.toUpperCase()}" inválida.`);
  return e;
}

/** Taxa interna de retorno mensal por bisseção (fluxos: saídas nos aportes, entrada no resgate). */
function tirMensal(inicial, aporte, n, liquido) {
  const fluxo = (t) => (t === 0 ? -inicial : -aporte) + (t === n ? liquido : 0);
  const vpl = (r) => { let s = 0; for (let t = 0; t <= n; t++) s += fluxo(t) / Math.pow(1 + r, t); return s; };
  let lo = -0.9, hi = 1;
  if (vpl(lo) * vpl(hi) > 0) return null;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (vpl(lo) * vpl(mid) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}

export function simularInvestimento(tipoId, entrada) {
  const t = TIPOS[tipoId];
  const { aporteInicial = 0, aporteMensal = 0, prazo: n } = entrada;
  const p = { ...defaultsDoTipo(tipoId), ...(entrada.params || {}) };
  const m = { ...MERCADO, ...(entrada.mercado || {}) };

  let saldo = aporteInicial, custo = aporteInicial, caixa = 0, custodia = 0, investido = aporteInicial;
  const r = t.classe === 'fixa' ? t.taxaMensal(p, m) : 0;
  const g = aAm(p.valorizacao || 0), y = aAm(p.dy || 0);
  const custMes = 1 - Math.pow(1 - CUSTODIA_B3_AA / 100, 1 / 12);
  const serie = [{ mes: 0, investido, bruto: saldo }];

  for (let mes = 1; mes <= n; mes++) {
    if (t.classe === 'fixa') {
      saldo *= 1 + r;
      if (t.custodia) {
        const base = t.custodiaIsenta ? Math.max(0, saldo - ISENCAO_CUSTODIA_SELIC) : saldo;
        const taxa = base * custMes; saldo -= taxa; custodia += taxa;
      }
    } else {
      const div = saldo * y; // dividendos calculados sobre o saldo do início do mês e reinvestidos
      saldo *= 1 + g;
      saldo += div; custo += div;
    }
    saldo += aporteMensal; custo += aporteMensal; investido += aporteMensal;
    serie.push({ mes, investido, bruto: saldo + caixa });
  }

  const bruto = saldo + caixa;
  let ir = 0;
  if (t.ir === 'regressivo') {
    // cada aporte é um "lote" com a sua idade; o fator s distribui a custódia entre os lotes
    const lotes = [];
    if (aporteInicial > 0) lotes.push({ aporte: aporteInicial, idadeMeses: n });
    if (aporteMensal > 0) for (let k = 1; k <= n; k++) lotes.push({ aporte: aporteMensal, idadeMeses: n - k });
    const teorico = lotes.map((l) => l.aporte * Math.pow(1 + r, l.idadeMeses));
    const s = saldo / teorico.reduce((a, b) => a + b, 0);
    lotes.forEach((l, i) => { ir += aliquotaIR(l.idadeMeses * 30) * Math.max(0, teorico[i] * s - l.aporte); });
  } else if (t.ir === 'ganho') {
    const lucro = Math.max(0, saldo - custo);
    const isento = t.isencaoVenda && bruto <= t.isencaoVenda;
    ir = isento ? 0 : lucro * t.aliquotaGanho;
  }

  const liquido = bruto - ir;
  const rendimentoBruto = bruto - investido;
  const tirM = tirMensal(aporteInicial, aporteMensal, n, liquido);
  const rentLiquidaAA = tirM == null ? null : (Math.pow(1 + tirM, 12) - 1) * 100;
  const deflator = Math.pow(1 + m.ipca / 100, n / 12);

  return {
    tipo: tipoId, prazo: n, investido, bruto, ir, custodia, liquido,
    rendimentoBruto, rendimentoLiquido: liquido - investido,
    aliquotaMediaIR: rendimentoBruto > 0 ? ir / rendimentoBruto : 0,
    rentLiquidaAA,
    rentRealAA: rentLiquidaAA == null ? null : ((1 + rentLiquidaAA / 100) / (1 + m.ipca / 100) - 1) * 100,
    liquidoPoderDeCompra: liquido / deflator,
    serie, params: p, mercado: m,
  };
}

/** Roda todos os tipos com os parâmetros-padrão de cada um, para comparação lado a lado. */
export function compararTodos(entrada) {
  return Object.keys(TIPOS)
    .map((id) => simularInvestimento(id, { ...entrada, params: defaultsDoTipo(id) }))
    .sort((a, b) => b.liquido - a.liquido);
}
