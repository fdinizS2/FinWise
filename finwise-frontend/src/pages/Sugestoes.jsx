import { useState } from 'react';
import { Lightbulb, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { consolidar, porCategoria, brl, hoje, mesAtual, somarMes, REGRA } from '../lib';

export const PERFIS = {
  conservador: { nome: 'Conservador', desc: 'Prioriza segurança e liquidez, aceita rendimento menor.' },
  moderado: { nome: 'Moderado', desc: 'Equilibra segurança e crescimento.' },
  agressivo: { nome: 'Agressivo', desc: 'Aceita oscilações em busca de maior retorno no longo prazo.' },
};
// Como dividir a parte de investimentos (os 30% da regra) conforme o perfil.
const SPLIT = {
  conservador: [['Renda fixa com liquidez (Tesouro Selic, CDB)', 70], ['Renda fixa de prazo maior (Tesouro IPCA+, LCI/LCA)', 25], ['Renda variável (FIIs, ações, ETFs)', 5]],
  moderado: [['Renda fixa com liquidez (Tesouro Selic, CDB)', 50], ['Renda fixa de prazo maior (Tesouro IPCA+, LCI/LCA)', 30], ['Renda variável (FIIs, ações, ETFs)', 20]],
  agressivo: [['Renda fixa com liquidez (Tesouro Selic, CDB)', 25], ['Renda fixa de prazo maior (Tesouro IPCA+, LCI/LCA)', 25], ['Renda variável (FIIs, ações, ETFs)', 50]],
};
const P = (x) => Math.round(x * 100);

// "Motor de decisão" do UC001: regras simples sobre os últimos 3 meses, guiadas pela regra 50-30-20.
function gerar(db, user) {
  const perfil = db.perfil in PERFIS ? db.perfil : 'moderado';
  const meses = [0, -1, -2].map((n) => somarMes(mesAtual(), n));
  const txs = db.transacoes.filter((t) => meses.includes(t.data.slice(0, 7)));
  const itens = [];

  if (!txs.length) { // exceção do UC001: sem registros => plano inicial pela regra 50-30-20 e pelo perfil
    const renda = Number(user.salario) || 0;
    const v = (p) => (renda ? ` (${brl(renda * p)})` : '');
    itens.push({ nivel: 'dica', titulo: 'Plano inicial: regra 50-30-20', texto: `Você ainda não tem registros. Comece dividindo a renda assim: ${P(REGRA.custos)}% para custos e necessidades${v(REGRA.custos)}, ${P(REGRA.investimentos)}% para investimentos${v(REGRA.investimentos)} e ${P(REGRA.reserva)}% para a reserva de emergência${v(REGRA.reserva)}.` });
    itens.push({ nivel: 'dica', titulo: `Investimentos para o perfil ${PERFIS[perfil].nome.toLowerCase()}`, texto: `Na parte de investimentos, uma divisão possível é ${SPLIT[perfil].map(([n, p]) => `${p}% em ${n.split(' (')[0].toLowerCase()}`).join(', ')}.` });
    itens.push({ nivel: 'dica', titulo: 'Comece a registrar', texto: 'Registre gastos e receitas por aqui. Com algumas semanas de dados, as sugestões passam a usar a sua realidade.' });
    return { itens, alocacao: renda ? { valor: renda * REGRA.investimentos, linhas: SPLIT[perfil].map(([n, p]) => [n, p, (renda * REGRA.investimentos * p) / 100]) } : null, perfil };
  }

  const ativos = meses.filter((m) => txs.some((t) => t.data.slice(0, 7) === m)).length || 1;
  const c = consolidar(txs);
  const renda = c.totalEntradas / ativos || Number(user.salario) || 0;
  const gasto = c.totalGastos / ativos;
  const sobra = renda - gasto;

  if (renda > 0) {
    const pc = gasto / renda;
    if (sobra < 0) itens.push({ nivel: 'alerta', titulo: 'Você gasta mais do que recebe', texto: `Em média, suas despesas (${brl(gasto)}) passam das receitas (${brl(renda)}) em ${brl(-sobra)} por mês. Comece cortando as maiores categorias.` });
    else if (pc > REGRA.custos) itens.push({ nivel: 'alerta', titulo: `Custos em ${P(pc)}% da renda`, texto: `A regra 50-30-20 sugere no máximo ${P(REGRA.custos)}% (${brl(renda * REGRA.custos)}). Reduzir ${brl(gasto - renda * REGRA.custos)} por mês libera espaço para investir e montar a reserva.` });
    else itens.push({ nivel: 'ok', titulo: `Custos em ${P(pc)}% da renda`, texto: `Dentro do limite de ${P(REGRA.custos)}%. Sobram em média ${brl(sobra)} por mês para investimentos e reserva.` });
  }
  const top = porCategoria(txs, db.categorias, 'GASTO')[0];
  if (top && c.totalGastos > 0 && top.total / c.totalGastos > 0.4)
    itens.push({ nivel: 'alerta', titulo: `${top.nome} pesa no orçamento`, texto: `Essa categoria concentra ${P(top.total / c.totalGastos)}% das suas despesas. Vale revisar esses gastos.` });
  const vencidas = db.transacoes.filter((t) => t.tipo === 'GASTO' && !t.pago && (t.dataVencimento || t.data) < hoje());
  if (vencidas.length) itens.push({ nivel: 'alerta', titulo: vencidas.length === 1 ? '1 conta vencida' : `${vencidas.length} contas vencidas`, texto: `Total de ${brl(vencidas.reduce((s, t) => s + t.valor, 0))} em atraso. Pague logo para evitar juros e multa.` });

  let alocacao = null;
  if (sobra > 0) {
    // a sobra é dividida entre investimentos e reserva na proporção 30:20
    const paraReserva = sobra * (REGRA.reserva / (REGRA.investimentos + REGRA.reserva));
    const paraInvestir = sobra - paraReserva;
    const meta = gasto * 6;
    itens.push({ nivel: 'dica', titulo: 'Reserva de emergência', texto: `Uma reserva de 6 meses de despesas seria ${brl(meta)}. Guardando ${brl(paraReserva)} por mês (a parte de ${P(REGRA.reserva)}%), você chega lá em cerca de ${Math.ceil(meta / paraReserva)} meses.` });
    alocacao = { valor: paraInvestir, linhas: SPLIT[perfil].map(([n, p]) => [n, p, (paraInvestir * p) / 100]) };
  }
  return { itens, alocacao, perfil };
}

const ICONES = { alerta: AlertTriangle, ok: CheckCircle2, dica: Lightbulb };

export default function Sugestoes({ db, acoes, user }) {
  const [res, setRes] = useState(null);
  const perfil = db.perfil in PERFIS ? db.perfil : 'moderado';
  return (
    <>
      <header className="cabecalho">
        <div><h1>Sugestões financeiras</h1><p>Recomendações a partir dos seus registros dos últimos 3 meses, do seu perfil e da regra 50-30-20.</p></div>
      </header>

      <section className="painel">
        <div className="painel-cab"><div><h2>Seu perfil de investidor</h2><p>Escolha o que combina com você e consulte as sugestões.</p></div></div>
        <div className="painel-corpo">
          <div className="perfis" role="radiogroup" aria-label="Perfil de investidor">
            {Object.entries(PERFIS).map(([k, p]) => (
              <label key={k} className={'perfil' + (perfil === k ? ' sel' : '')}>
                <input type="radio" name="perfil" checked={perfil === k} onChange={() => { acoes.preferencias({ perfilInvestidor: k }); setRes(null); }} />
                <b>{p.nome}<span className="marcador" /></b><span>{p.desc}</span>
              </label>
            ))}
          </div>
          <div className="acoes" style={{ justifyContent: 'flex-start', marginTop: '1rem' }}>
            <button type="button" className="btn" onClick={() => setRes(gerar(db, user))}><Sparkles size={16} />{res ? 'Atualizar sugestões' : 'Consultar sugestões'}</button>
          </div>
        </div>
      </section>

      {res && (
        <div style={{ marginTop: '1rem' }}>
          <section className="sugestoes" aria-live="polite">
            {res.itens.map((s) => {
              const Ic = ICONES[s.nivel];
              return (
                <article key={s.titulo} className={'painel sugestao ' + s.nivel}>
                  <div className="s-icone"><Ic size={18} /></div>
                  <div><h3>{s.titulo}</h3><p>{s.texto}</p></div>
                </article>
              );
            })}
          </section>
          {res.alocacao && (
            <section className="painel" style={{ marginTop: '1rem' }}>
              <div className="painel-cab"><div><h2>Onde aplicar {brl(res.alocacao.valor)} por mês</h2><p>A parte de investimentos, dividida para o perfil {PERFIS[res.perfil].nome.toLowerCase()}.</p></div></div>
              <div className="painel-corpo">
                <ul className="cats">
                  {res.alocacao.linhas.map(([n, p, v]) => (
                    <li key={n}>
                      <div><span>{n}<small>{p}%</small></span><b>{brl(v)}</b></div>
                      <div className="trilho acc"><i style={{ width: p + '%' }} /></div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
          <p className="aviso" style={{ marginTop: '1rem' }}>As sugestões são automáticas, baseadas nos seus registros, e não substituem a orientação de um profissional certificado.</p>
        </div>
      )}
    </>
  );
}
