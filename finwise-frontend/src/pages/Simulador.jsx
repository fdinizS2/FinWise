import { useState } from 'react';
import { Calculator, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { Modal, Vazio, Erros, ValorHeroi, useLargura } from '../ui';
import { uid, brl } from '../lib';
import { TIPOS, MERCADO, defaultsDoTipo, validarEntrada, simularInvestimento, compararTodos } from '../investimentos';

const VAZIO = { tipo: 'cdb', aporteInicial: '0', aporteMensal: '', prazo: '' };
const pct = (v, d = 2) => (v == null ? '—' : v.toFixed(d).replace('.', ',') + '%');
const mercadoTexto = (m) => ({ selic: String(m.selic), cdi: String(m.cdi), ipca: String(m.ipca), tr: String(m.tr) });
const prazoTexto = (n) => (n % 12 === 0 ? `${n / 12} ${n === 12 ? 'ano' : 'anos'}` : `${n} meses`);

/* Linha do saldo bruto contra o total investido, com mira ao passar o mouse. */
function Evolucao({ serie }) {
  const [i, setI] = useState(null);
  const [ref, W] = useLargura(640);
  const H = 200, top = 10, base = 172, esq = 8, dir = 8;
  const max = Math.max(1, ...serie.map((s) => s.bruto));
  const n = serie.length - 1 || 1;
  const x = (k) => esq + (k / n) * (W - esq - dir);
  const y = (v) => base - (v / max) * (base - top);
  const linha = (k) => serie.map((s, j) => `${j ? 'L' : 'M'}${x(j).toFixed(1)},${y(s[k]).toFixed(1)}`).join(' ');
  const area = `${linha('bruto')} L${x(n)},${base} L${x(0)},${base} Z`;
  const mover = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.round(((e.clientX - r.left) / r.width * W - esq) / (W - esq - dir) * n);
    setI(Math.max(0, Math.min(n, k)));
  };
  const s = i != null ? serie[i] : null;
  return (
    <div className="grafico evolucao" ref={ref} onMouseLeave={() => setI(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} onMouseMove={mover} onClick={mover} role="img" aria-label="Evolução do saldo bruto e do total investido">
        <line className="grade-linha" x1={esq} x2={W - dir} y1={base} y2={base} />
        <path className="area" d={area} />
        <path className="linha-inv" d={linha('investido')} />
        <path className="linha" d={linha('bruto')} />
        {s && <><line className="mira" x1={x(i)} x2={x(i)} y1={top} y2={base} /><circle className="ponto" cx={x(i)} cy={y(s.bruto)} r="4.5" /></>}
        <text className="eixo-txt" x={esq} y={base + 20}>Hoje</text>
        <text className="eixo-txt" x={W - dir} y={base + 20} textAnchor="end">{prazoTexto(n)}</text>
      </svg>
      {s && (
        <div className="dica-grafico" style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(s.bruto) / H) * 100}%` }}>
          <b>Mês {s.mes}</b>
          <div><span><i style={{ background: 'var(--acc)' }} />Saldo bruto</span><span>{brl(s.bruto)}</span></div>
          <div><span><i style={{ background: 'var(--mut)' }} />Investido</span><span>{brl(s.investido)}</span></div>
        </div>
      )}
    </div>
  );
}

export default function Simulador({ db, update, toast }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState(VAZIO);
  const [params, setParams] = useState(defaultsDoTipo(VAZIO.tipo));
  const [mercado, setMercado] = useState(mercadoTexto(MERCADO));
  const [erros, setErros] = useState([]);
  const [res, setRes] = useState(null);
  const [editId, setEditId] = useState(null); // simulação aberta: null = nova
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
    // o comparativo usa os parâmetros-padrão de cada tipo, mas as premissas de mercado informadas
    setRes({ r, comparativo: compararTodos({ ...en, params: undefined }) });
        // se uma simulação já está aberta, atualiza ela; senão cria uma nova
    const id = editId || uid();
    const agora = new Date().toISOString();
    update((d) => {
      const antiga = d.simulacoes.find((s) => s.id === id);
      const nova = { id, criadoEm: antiga?.criadoEm || agora, atualizadoEm: agora, tipo: f.tipo, aporteInicial: en.aporteInicial, aporteMensal: en.aporteMensal, prazo: en.prazo, params: r.params, mercado: r.mercado, investido: r.investido, bruto: r.bruto, ir: r.ir, liquido: r.liquido };
      // remove a versão antiga e coloca a atualizada no topo
      return { ...d, simulacoes: [nova, ...d.simulacoes.filter((s) => s.id !== id)].slice(0, 20) };
    });
    setEditId(id); // "Alterar dados" + calcular de novo também atualiza, não duplica
  };
    const limpar = () => { setRes(null); setErros([]); setF(VAZIO); setParams(defaultsDoTipo(VAZIO.tipo)); setMercado(mercadoTexto(MERCADO)); setEditId(null); };
  const fechar = () => { setAberto(false); limpar(); };
  const repetir = (s) => { // reabre o formulário com os dados de uma simulação antiga
    setF({ tipo: s.tipo in TIPOS ? s.tipo : 'cdb', aporteInicial: String(s.aporteInicial), aporteMensal: String(s.aporteMensal), prazo: String(s.prazo) });
    setParams(s.params && s.tipo in TIPOS ? Object.fromEntries(Object.entries(s.params).map(([k, v]) => [k, String(v)])) : defaultsDoTipo('cdb'));
    if (s.mercado) setMercado(mercadoTexto(s.mercado));
        setEditId(s.id); // marca qual simulação está sendo editada
    setRes(null); setAberto(true);
  };
  const excluir = (s) => {
    update((d) => ({ ...d, simulacoes: d.simulacoes.filter((x) => x.id !== s.id) }));
    toast('Simulação excluída.', 'ok', {
      rot: 'Desfazer',
      fn: () => update((d) => (d.simulacoes.some((x) => x.id === s.id) ? d : {
        ...d,
        simulacoes: [s, ...d.simulacoes].sort((a, b) => (b.atualizadoEm || b.criadoEm).localeCompare(a.atualizadoEm || a.criadoEm)),
      })),
    });
  };
  return (
    <>
      <header className="cabecalho">
        <div><h1>Simular investimento</h1><p>Compare quanto um valor rende em CDB, Tesouro, LCI, poupança e renda variável, já descontando IR e taxas.</p></div>
        <button type="button" className="btn" onClick={() => setAberto(true)}><Calculator size={17} />Calcular investimento</button>
      </header>

      {db.simulacoes.length === 0 ? (
        <Vazio icone={Calculator} titulo="Nenhuma simulação ainda" acao={<button type="button" className="btn" onClick={() => setAberto(true)}>Calcular investimento</button>}>
          Informe o aporte, o prazo e o tipo de investimento para ver o valor líquido no fim do período.
        </Vazio>
      ) : (
        <section className="painel">
          <div className="painel-cab"><div><h2>Simulações recentes</h2><p>Clique numa linha para abrir e ajustar a simulação.</p></div></div>
          <div className="painel-corpo" style={{ padding: '0.75rem 0 0' }}>
            <div className="tabela-wrap">
              <table className="tabela">
                <thead><tr><th>Data</th><th>Investimento</th><th className="dir">Aporte inicial</th><th className="dir">Aporte mensal</th><th className="dir">Prazo</th><th className="dir">Valor líquido</th><th /></tr></thead>
                <tbody>{db.simulacoes.map((s) => (
                  <tr key={s.id} onClick={() => repetir(s)} style={{ cursor: 'pointer' }}>
                                        <td className="num nowrap">{new Date(s.atualizadoEm || s.criadoEm).toLocaleDateString('pt-BR')}</td>
                    <td>{s.tipo ? TIPOS[s.tipo]?.nome : `Juros compostos (${String(s.taxa).replace('.', ',')}% a.m.)`}</td>
                    <td className="dir num nowrap">{brl(s.aporteInicial)}</td>
                    <td className="dir num nowrap">{brl(s.aporteMensal)}</td>
                    <td className="dir nowrap">{prazoTexto(s.prazo)}</td>
                    <td className="dir valor">{brl(s.liquido ?? s.montante)}</td>
                    <td className="acoes-linha">
                      <button type="button" className="icone" aria-label="Editar simulação" onClick={(e) => { e.stopPropagation(); repetir(s); }}><Pencil size={15} /></button>
                      <button type="button" className="icone" aria-label="Excluir simulação" onClick={(e) => { e.stopPropagation(); excluir(s); }}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {aberto && !res && (
        <Modal titulo="Dados do investimento" descricao="Aportes no fim de cada mês, resgate total no fim do prazo." onClose={fechar}>
          {(sair) => (
            <form className="form" onSubmit={calcular} noValidate>
              <label>Tipo de investimento
                <select value={f.tipo} onChange={(e) => trocarTipo(e.target.value)}>
                  {Object.entries(TIPOS).map(([id, t]) => <option key={id} value={id}>{t.nome}</option>)}
                </select>
                <span className="dica">{tipo.desc}</span>
              </label>
              <div className="duas">
                <label>Aporte inicial<div className="campo-dinheiro"><span>R$</span><input type="number" inputMode="decimal" min="0" step="0.01" value={f.aporteInicial} onChange={(e) => set('aporteInicial', e.target.value)} /></div></label>
                <label>Aporte mensal<div className="campo-dinheiro"><span>R$</span><input type="number" inputMode="decimal" min="0" step="0.01" value={f.aporteMensal} onChange={(e) => set('aporteMensal', e.target.value)} placeholder="0,00" /></div></label>
              </div>
              <div className="duas">
                <label>Prazo em meses<input type="number" inputMode="numeric" min="1" max="600" step="1" value={f.prazo} onChange={(e) => set('prazo', e.target.value)} placeholder="Ex.: 24" required /></label>
                {tipo.campos.map((c) => (
                  <label key={c.k}>{c.rot}<input type="number" inputMode="decimal" step={c.passo} value={params[c.k] ?? ''} onChange={(e) => setParams((p) => ({ ...p, [c.k]: e.target.value }))} required /></label>
                ))}
              </div>
              <details className="desdobrar">
                <summary><ChevronRight size={16} />Premissas de mercado ({MERCADO.referencia})</summary>
                <div className="duas">
                  <label>Selic (% a.a.)<input type="number" step="0.01" value={mercado.selic} onChange={(e) => setMercado((m) => ({ ...m, selic: e.target.value }))} /></label>
                  <label>CDI (% a.a.)<input type="number" step="0.01" value={mercado.cdi} onChange={(e) => setMercado((m) => ({ ...m, cdi: e.target.value }))} /></label>
                  <label>IPCA (% a.a.)<input type="number" step="0.01" value={mercado.ipca} onChange={(e) => setMercado((m) => ({ ...m, ipca: e.target.value }))} /></label>
                  <label>TR (% a.a.)<input type="number" step="0.01" value={mercado.tr} onChange={(e) => setMercado((m) => ({ ...m, tr: e.target.value }))} /></label>
                </div>
              </details>
              <Erros lista={erros} />
              <div className="acoes"><button type="button" className="btn sec" onClick={sair}>Cancelar</button><button className="btn">Calcular</button></div>
            </form>
          )}
        </Modal>
      )}

      {aberto && res && <Resultado {...res} onNova={() => setRes(null)} onFechar={() => { fechar(); toast('Simulação salva no histórico.'); }} />}
    </>
  );
};

function Resultado({ r, comparativo, onNova, onFechar }) {
  const t = TIPOS[r.tipo];
  const anuais = r.serie.filter((s) => s.mes > 0 && (s.mes % 12 === 0 || s.mes === r.prazo));
  return (
    <Modal titulo={t.nome} descricao={`${prazoTexto(r.prazo)}, ${brl(r.investido)} investidos`} onClose={onFechar} largo>
      {(fechar) => (
        <>
          <div className="resultado">
            <span>Valor líquido no fim do prazo, já descontados IR e taxas</span>
            <ValorHeroi valor={r.liquido} />
          </div>
          <Evolucao serie={r.serie} />
          <div className="legenda" style={{ margin: '0.25rem 0 1.25rem' }}><span><i className="l-in" />Saldo bruto</span><span><i className="l-inv" />Total investido</span></div>

          <dl className="det">
            <div><dt>Total investido</dt><dd>{brl(r.investido)}</dd></div>
            <div><dt>Rendimento bruto</dt><dd>{brl(r.rendimentoBruto)}</dd></div>
            <div><dt>Imposto de renda{r.ir > 0 ? ` (${pct(r.aliquotaMediaIR * 100, 1)} do lucro)` : ''}</dt><dd className={r.ir > 0 ? 'neg' : ''}>{r.ir > 0 ? '−' : ''}{brl(r.ir)}</dd></div>
            {t.custodia && <div><dt>Custódia B3 (já abatida)</dt><dd className="neg">{r.custodia > 0 ? '−' : ''}{brl(r.custodia)}</dd></div>}
            <div><dt>Rendimento líquido</dt><dd className="pos">{brl(r.rendimentoLiquido)}</dd></div>
            <div><dt>Rentabilidade líquida</dt><dd>{pct(r.rentLiquidaAA)} a.a.</dd></div>
            <div><dt>Acima da inflação (IPCA {pct(r.mercado.ipca)})</dt><dd>{pct(r.rentRealAA)} a.a.</dd></div>
            <div><dt>Em poder de compra de hoje</dt><dd>{brl(r.liquidoPoderDeCompra)}</dd></div>
          </dl>

          <div className="secao-modal">
            <h4>Comparativo com os mesmos aportes e prazo</h4>
            <div className="rolagem">
              <table className="tabela compacta">
                <thead><tr><th>Investimento</th><th className="dir">Valor líquido</th><th className="dir">Rent. líquida a.a.</th><th className="dir">IR</th></tr></thead>
                <tbody>{comparativo.map((c) => (
                  <tr key={c.tipo} className={c.tipo === r.tipo ? 'destaque' : ''}>
                    <td>{TIPOS[c.tipo].nome} {TIPOS[c.tipo].classe === 'variavel' && <span className="selo">hipótese</span>}</td>
                    <td className="dir valor">{brl(c.liquido)}</td><td className="dir num">{pct(c.rentLiquidaAA)}</td><td className="dir num nowrap">{brl(c.ir)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <p className="aviso" style={{ marginTop: '0.5rem' }}>O comparativo usa os parâmetros-padrão de cada tipo (ex.: 100% do CDI no CDB, 90% na LCI/LCA, taxas indicativas no Tesouro). Renda variável depende de hipóteses de valorização e proventos.</p>
          </div>

          <div className="secao-modal">
            <details className="desdobrar">
              <summary><ChevronRight size={16} />Regras aplicadas e evolução ano a ano</summary>
              <div>
                <ul className="regras">{t.regras.map((x) => <li key={x}>{x}</li>)}</ul>
                <div className="rolagem" style={{ marginTop: '0.75rem' }}>
                  <table className="tabela compacta">
                    <thead><tr><th>Mês</th><th className="dir">Investido</th><th className="dir">Saldo bruto</th></tr></thead>
                    <tbody>{anuais.map((s) => <tr key={s.mes}><td className="num">{s.mes}</td><td className="dir num">{brl(s.investido)}</td><td className="dir num">{brl(s.bruto)}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
            </details>
          </div>

          <p className="aviso" style={{ marginTop: '1rem' }}>Estimativa com taxas de referência de {MERCADO.referencia} (Selic {pct(MERCADO.selic)}, IPCA 12 meses {pct(MERCADO.ipca)}). Confirme as condições com a instituição. Não é recomendação de investimento.</p>
          <div className="acoes" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn sec" onClick={onNova}>Alterar dados</button>
            <button type="button" className="btn" onClick={fechar}>Concluir</button>
          </div>
        </>
      )}
    </Modal>
  );
}
