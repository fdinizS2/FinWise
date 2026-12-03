// Tipos de investimento do simulador: textos de tela, parâmetros e validação rápida do formulário.
// O CÁLCULO é feito pela API (MotorSimulacao, no back-end Java). Este arquivo não calcula nada.

/** Premissas de mercado para preencher o formulário. Mesmos valores de PremissasMercado.PADRAO no back-end. */
export const MERCADO = { selic: 13.75, cdi: 13.65, ipca: 4.63, tr: 0, referencia: 'nov/2026' };

export const TIPOS = {
  poupanca: {
    nome: 'Poupança', classe: 'fixa', ir: 'isento',
    desc: 'Isenta de IR e sem taxas. Rende 0,5% ao mês + TR quando a Selic está acima de 8,5% a.a.; abaixo disso, 70% da Selic + TR.',
    campos: [],
    regras: ['Isenta de IR para pessoa física.', 'Regra de rendimento: Selic > 8,5% a.a. ⇒ 0,5% a.m. + TR; caso contrário 70% da Selic + TR.'],
  },
  cdb: {
    nome: 'CDB / RDB', classe: 'fixa', ir: 'regressivo',
    desc: 'Rende um percentual do CDI. IR regressivo (22,5% a 15%) cobrado só sobre o lucro, de acordo com o tempo de cada aporte.',
    campos: [{ k: 'pctCdi', rot: 'Rentabilidade (% do CDI)', def: 100, passo: 1, min: 1 }],
    regras: ['IR regressivo sobre o lucro: 22,5% (até 180 dias), 20% (181–360), 17,5% (361–720), 15% (acima de 720).', 'Cada aporte mensal tem o próprio prazo, então cada um tem a sua alíquota.', 'IOF não é aplicado: só incide em resgates com menos de 30 dias.'],
  },
  lci_lca: {
    nome: 'LCI / LCA', classe: 'fixa', ir: 'isento',
    desc: 'Letras de crédito imobiliário/do agronegócio: isentas de IR para pessoa física, normalmente pagam menos % do CDI que um CDB.',
    campos: [{ k: 'pctCdi', rot: 'Rentabilidade (% do CDI)', def: 90, passo: 1, min: 1 }],
    regras: ['Isenta de IR para pessoa física.', 'Costuma exigir carência (em geral 90 dias ou mais) e o FGC cobre até R$ 250 mil por instituição.'],
  },
  tesouro_selic: {
    nome: 'Tesouro Selic', classe: 'fixa', ir: 'regressivo', custodia: true, custodiaIsenta: true,
    desc: 'Acompanha a Selic. IR regressivo e taxa de custódia da B3 de 0,20% a.a. (isenta na parcela até R$ 10 mil).',
    campos: [],
    regras: ['IR regressivo sobre o lucro, igual ao CDB.', 'Custódia B3: 0,20% a.a. sobre o valor aplicado, com isenção da parcela até R$ 10 mil.'],
  },
  tesouro_prefixado: {
    nome: 'Tesouro Prefixado', classe: 'fixa', ir: 'regressivo', custodia: true,
    desc: 'Taxa fixa contratada na compra. Aqui simulamos a taxa mantida até o vencimento (sem marcação a mercado).',
    campos: [{ k: 'taxa', rot: 'Taxa do título (% a.a.)', def: 13.5, passo: 0.05, min: 0 }],
    regras: ['IR regressivo sobre o lucro, igual ao CDB.', 'Custódia B3: 0,20% a.a.', 'Resgate antes do vencimento tem marcação a mercado e pode render menos (não simulado).'],
  },
  tesouro_ipca: {
    nome: 'Tesouro IPCA+', classe: 'fixa', ir: 'regressivo', custodia: true,
    desc: 'Protege da inflação: IPCA + taxa real fixa. Simulado mantendo até o vencimento, com o IPCA projetado constante.',
    campos: [{ k: 'taxaReal', rot: 'Taxa real (% a.a. acima do IPCA)', def: 7.5, passo: 0.05, min: 0 }],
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
    nome: 'Ações / ETFs', classe: 'variavel', ir: 'ganho', aliquotaGanho: 0.15, isencaoVenda: 20000,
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
