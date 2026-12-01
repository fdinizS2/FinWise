import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { Modal, Vazio, Erros } from '../ui';
import { uid, brl } from '../lib';
import { TIPOS, MERCADO, defaultsDoTipo, validarEntrada, simularInvestimento, compararTodos } from '../investimentos';

const VAZIO = { tipo: 'cdb', aporteInicial: '0', aporteMensal: '', prazo: '' };
const pct = (v, d = 2) => (v == null ? '—' : v.toFixed(d).replace('.', ',') + '%');
const mercadoTexto = (m) => ({ selic: String(m.selic), cdi: String(m.cdi), ipca: String(m.ipca), tr: String(m.tr) });

export default function Simulador({ db, update, toast }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState(VAZIO);
  const [params, setParams] = useState(defaultsDoTipo(VAZIO.tipo));
  const [mercado, setMercado] = useState(mercadoTexto(MERCADO));
  const [erros, setErros] = useState([]);
  const [res, setRes] = useState(null);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const tipo = TIPOS[f.tipo];

  const trocarTipo = (id) => { set('tipo', id); setParams(defaultsDoTipo(id)); };
  const entrada = () => ({
    aporteInicial: Number(f.aporteInicial) || 0, aporteMensal: Number(f.aporteMensal) || 0, prazo: Number(f.prazo),
    params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v === '' ? NaN : Number(v)])),
    mercado: Object.fromEntries(Object.entries(mercado).map(([k, v]) => [k, v === '' ? NaN : Number(v)])),
  });

  const calcular = (e) => {
    e.preventDefault();
    const en = entrada();
    const er = validarEntrada(f.tipo, en);
    if (er.length) return setErros(er);
    setErros([]);
    const r = simularInvestimento(f.tipo, en);
    setRes({ r, comparativo: compararTodos({ ...en, params: undefined }) });
    update((d) => ({
      ...d,
      simulacoes: [{ id: uid(), criadoEm: new Date().toISOString(), tipo: f.tipo, aporteInicial: en.aporteInicial, aporteMensal: en.aporteMensal, prazo: en.prazo, params: r.params, mercado: r.mercado, investido: r.investido, bruto: r.bruto, ir: r.ir, liquido: r.liquido }, ...d.simulacoes].slice(0, 20),
    }));
  };
  const fechar = () => { setAberto(false); setRes(null); setErros([]); setF(VAZIO); setParams(defaultsDoTipo(VAZIO.tipo)); setMercado(mercadoTexto(MERCADO)); };

  return (
    <>
      <header className="topo">
        <h1>Simular investimento</h1>
        <button className="btn" onClick={() => setAberto(true)}><Calculator size={16} /> Calcular investimento</button>
      </header>

      <h2 className="sub">Simulações recentes</h2>
      {db.simulacoes.length === 0 ? <Vazio>Você ainda não fez simulações. Clique em “Calcular investimento” para começar.</Vazio> : (
        <div className="card tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Data</th><th>Investimento</th><th className="dir">Aporte inicial</th><th className="dir">Aporte mensal</th><th className="dir">Prazo</th><th className="dir">Valor líquido</th></tr></thead>
            <tbody>{db.simulacoes.map((s) => (
              <tr key={s.id}>
                <td>{new Date(s.criadoEm).toLocaleDateString('pt-BR')}</td>
                <td>{s.tipo ? TIPOS[s.tipo]?.nome : `Juros compostos (${String(s.taxa).replace('.', ',')}% a.m.)`}</td>
                <td className="dir num">{brl(s.aporteInicial)}</td><td className="dir num">{brl(s.aporteMensal)}</td><td className="dir">{s.prazo} meses</td>
                <td className="dir num"><b>{brl(s.liquido ?? s.montante)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {aberto && !res && (
        <Modal titulo="Dados do investimento" onClose={fechar}>
          <form className="form" onSubmit={calcular}>
            <label>Tipo de investimento
              <select value={f.tipo} onChange={(e) => trocarTipo(e.target.value)}>
                {Object.entries(TIPOS).map(([id, t]) => <option key={id} value={id}>{t.nome}</option>)}
              </select>
            </label>
            <p className="aviso">{tipo.desc}</p>
            <div className="duas">
              <label>Aporte inicial (R$)<input type="number" min="0" step="0.01" value={f.aporteInicial} onChange={(e) => set('aporteInicial', e.target.value)} /></label>
              <label>Aporte mensal (R$)<input type="number" min="0" step="0.01" value={f.aporteMensal} onChange={(e) => set('aporteMensal', e.target.value)} /></label>
            </div>
            <div className="duas">
              <label>Tempo (meses)<input type="number" min="1" max="600" step="1" value={f.prazo} onChange={(e) => set('prazo', e.target.value)} required /></label>
              {tipo.campos[0] && <label>{tipo.campos[0].rot}<input type="number" step={tipo.campos[0].passo} value={params[tipo.campos[0].k] ?? ''} onChange={(e) => setParams((p) => ({ ...p, [tipo.campos[0].k]: e.target.value }))} required /></label>}
            </div>
            {tipo.campos[1] && (
              <div className="duas">
                <label>{tipo.campos[1].rot}<input type="number" step={tipo.campos[1].passo} value={params[tipo.campos[1].k] ?? ''} onChange={(e) => setParams((p) => ({ ...p, [tipo.campos[1].k]: e.target.value }))} required /></label>
              </div>
            )}
            <details className="premissas">
              <summary>Premissas de mercado ({MERCADO.referencia})</summary>
              <div className="duas">
                <label>Selic (% a.a.)<input type="number" step="0.01" value={mercado.selic} onChange={(e) => setMercado((m) => ({ ...m, selic: e.target.value }))} /></label>
                <label>CDI (% a.a.)<input type="number" step="0.01" value={mercado.cdi} onChange={(e) => setMercado((m) => ({ ...m, cdi: e.target.value }))} /></label>
                <label>IPCA (% a.a.)<input type="number" step="0.01" value={mercado.ipca} onChange={(e) => setMercado((m) => ({ ...m, ipca: e.target.value }))} /></label>
                <label>TR (% a.a.)<input type="number" step="0.01" value={mercado.tr} onChange={(e) => setMercado((m) => ({ ...m, tr: e.target.value }))} /></label>
              </div>
            </details>
            <Erros lista={erros} />
            <div className="acoes"><button type="button" className="btn sec" onClick={fechar}>Cancelar</button><button className="btn">Calcular</button></div>
          </form>
        </Modal>
      )}

      {aberto && res && <Resultado {...res} onNova={() => setRes(null)} onFechar={() => { fechar(); toast('Simulação salva no histórico.'); }} />}
    </>
  );
}

function Resultado({ r, comparativo, onNova, onFechar }) {
  const t = TIPOS[r.tipo];
  const anuais = r.serie.filter((s) => s.mes > 0 && (s.mes % 12 === 0 || s.mes === r.prazo));
  return (
    <Modal titulo={'Resultado · ' + t.nome} onClose={onFechar} largo>
      <div className="resultado">
        <span>Valor líquido em {r.prazo} meses (já descontados IR e taxas)</span>
        <b>{brl(r.liquido)}</b>
      </div>
      <dl className="det">
        <div><dt>Total investido</dt><dd>{brl(r.investido)}</dd></div>
        <div><dt>Rendimento bruto</dt><dd>{brl(r.rendimentoBruto)}</dd></div>
        <div><dt>Imposto de renda{r.ir > 0 ? ` (média de ${pct(r.aliquotaMediaIR * 100, 1)} do lucro)` : ''}</dt><dd className={r.ir > 0 ? 'neg' : ''}>{r.ir > 0 ? '−' : ''}{brl(r.ir)}</dd></div>
        {t.custodia && <div><dt>Taxa de custódia B3 (já abatida do saldo)</dt><dd className="neg">{r.custodia > 0 ? '−' : ''}{brl(r.custodia)}</dd></div>}
        <div><dt>Rendimento líquido</dt><dd className="pos">{brl(r.rendimentoLiquido)}</dd></div>
        <div><dt>Rentabilidade líquida</dt><dd>{pct(r.rentLiquidaAA)} a.a.</dd></div>
        <div><dt>Rentabilidade real (acima do IPCA de {pct(r.mercado.ipca)})</dt><dd>{pct(r.rentRealAA)} a.a.</dd></div>
        <div><dt>Valor líquido em poder de compra de hoje</dt><dd>{brl(r.liquidoPoderDeCompra)}</dd></div>
      </dl>

      <h4>Regras aplicadas</h4>
      <ul className="regras">{t.regras.map((x) => <li key={x}>{x}</li>)}</ul>

      <h4>Comparativo com os outros investimentos (mesmos aportes e prazo)</h4>
      <div className="tabela-wrap">
        <table className="tabela">
          <thead><tr><th>Investimento</th><th className="dir">Valor líquido</th><th className="dir">Rent. líquida a.a.</th><th className="dir">IR</th></tr></thead>
          <tbody>{comparativo.map((c) => (
            <tr key={c.tipo} className={c.tipo === r.tipo ? 'destaque' : ''}>
              <td>{TIPOS[c.tipo].nome}{TIPOS[c.tipo].classe === 'variavel' && <span className="tag">hipótese</span>}</td>
              <td className="dir num">{brl(c.liquido)}</td><td className="dir">{pct(c.rentLiquidaAA)}</td><td className="dir num">{brl(c.ir)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="aviso">O comparativo usa os parâmetros-padrão de cada tipo (ex.: 100% do CDI no CDB, 90% na LCI/LCA, taxas indicativas nos títulos do Tesouro). Renda variável depende de hipóteses de valorização e proventos.</p>

      <h4>Evolução (valor bruto)</h4>
      <div className="tabela-wrap rolagem">
        <table className="tabela">
          <thead><tr><th>Mês</th><th className="dir">Investido</th><th className="dir">Saldo bruto</th></tr></thead>
          <tbody>{anuais.map((s) => <tr key={s.mes}><td>{s.mes}</td><td className="dir num">{brl(s.investido)}</td><td className="dir num">{brl(s.bruto)}</td></tr>)}</tbody>
        </table>
      </div>

      <p className="aviso">Estimativa com aportes no fim de cada mês e resgate total no fim do prazo. Taxas de referência de {MERCADO.referencia} (Selic {pct(MERCADO.selic)}, IPCA 12 meses {pct(MERCADO.ipca)}); confirme as condições reais com a instituição. Não é recomendação de investimento.</p>
      <div className="acoes"><button className="btn sec" onClick={onNova}>Nova simulação</button><button className="btn" onClick={onFechar}>Fechar</button></div>
    </Modal>
  );
}
