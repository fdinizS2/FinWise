// Gráficos e cartões de insight do Dashboard. Os cálculos ficam em src/insights.js.
import { useState } from 'react';
import { AlertTriangle, TrendingUp, CheckCircle2, ArrowUpRight, ArrowDownRight, Bug } from 'lucide-react';
import { brl, mesCurto, mesLabel } from '../lib';
import { META_POUPANCA, LIMITE_FORMIGA } from '../insights';
import { useLargura, maiuscula } from '../ui';

const compacto = (v) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? (a / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(a).toLocaleString('pt-BR');
  return (v < 0 ? '−' : '') + s;
};
const pct = (v) => `${Math.round(v * 100)}%`;

/* ---------- Frases de insight ---------- */
const ICONES = { ruim: AlertTriangle, atencao: TrendingUp, bom: CheckCircle2 };
export function ListaInsights({ itens }) {
  if (!itens.length) return <p className="mut">Sem alertas este mês. Os insights aparecem conforme você registra mais meses de gastos.</p>;
  return (
    <ul className="insights">
      {itens.map((i) => {
        const Icone = ICONES[i.nivel];
        return <li key={i.texto} className={i.nivel}><Icone size={16} aria-hidden="true" /><span>{i.texto}</span></li>;
      })}
    </ul>
  );
}

/* ---------- Ritmo do mês: gasto acumulado x média ---------- */
export function GraficoRitmo({ r }) {
  const [dia, setDia] = useState(null);
  const [ref, W] = useLargura();
  const H = 210, top = 14, base = 180, esq = 44, dir = 8;
  const projetar = r.ehAtual && r.projecao != null && r.ate < r.dias && r.ate > 0;
  const max = Math.max(1, r.atual[r.ehAtual ? r.ate : r.dias], projetar ? r.projecao : 0, r.media ? r.media[r.dias] : 0);
  const passo = Math.pow(10, Math.floor(Math.log10(max)));
  const teto = Math.ceil(max / passo) * passo;
  const x = (d) => esq + ((W - esq - dir) * d) / r.dias;
  const y = (v) => base - (v / teto) * (base - top);
  const linha = (vals, ate) => vals.slice(0, ate + 1).map((v, d) => `${d ? 'L' : 'M'}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ultimo = r.ehAtual ? r.ate : r.dias;
  const marcas = [1, 10, 20, r.dias];

  const mover = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setDia(Math.max(1, Math.min(r.dias, Math.round(((px - esq) / (W - esq - dir)) * r.dias))));
  };

  return (
    <div className="grafico" ref={ref} onMouseLeave={() => setDia(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Gasto acumulado no mês comparado com a média dos meses anteriores">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line className="grade-linha" x1={esq} x2={W - dir} y1={y(teto * f)} y2={y(teto * f)} />
            <text className="eixo-txt" x={esq - 8} y={y(teto * f) + 4} textAnchor="end">{compacto(teto * f)}</text>
          </g>
        ))}
        {marcas.map((d) => <text key={d} className="eixo-txt" x={x(d)} y={base + 18} textAnchor="middle">dia {d}</text>)}
        {r.media && <path className="linha-media" d={linha(r.media, r.dias)} />}
        {projetar && <path className="linha-proj" d={`M${x(r.ate)},${y(r.atual[r.ate])} L${x(r.dias)},${y(r.projecao)}`} />}
        <path className="linha-atual" d={linha(r.atual, ultimo)} />
        <circle className="ponto-atual" cx={x(ultimo)} cy={y(r.atual[ultimo])} r="4.5" />
        {dia != null && <line className="mira" x1={x(dia)} x2={x(dia)} y1={top} y2={base} />}
        <rect className="alvo" x={esq} y={0} width={W - esq - dir} height={base} onMouseMove={mover} onClick={mover} />
      </svg>
      {dia != null && (
        <div className="dica-grafico" style={{ left: `${(x(dia) / W) * 100}%`, top: '8%' }}>
          <b>Dia {dia}</b>
          {dia <= ultimo && <div><span><i style={{ background: 'var(--despesa)' }} />Este mês</span><span>{brl(r.atual[dia])}</span></div>}
          {r.media && <div><span><i style={{ background: 'var(--fraco)' }} />Média</span><span>{brl(r.media[dia])}</span></div>}
          {projetar && dia === r.dias && <div><span>Projeção</span><span>{brl(r.projecao)}</span></div>}
        </div>
      )}
    </div>
  );
}

/* ---------- Variação por categoria: barras divergentes em relação à média ---------- */
export function VariacaoCategorias({ v }) {
  if (!v.base.length) return <p className="mut">Registre gastos em pelo menos um mês anterior para comparar.</p>;
  if (!v.itens.length) return <p className="mut">Gastos iguais à média em todas as categorias.</p>;
  const max = Math.max(...v.itens.map((c) => Math.abs(c.diff)));
  return (
    <ul className="variacao">
      {v.itens.map((c) => {
        const sobe = c.diff > 0;
        const Seta = sobe ? ArrowUpRight : ArrowDownRight;
        return (
          <li key={c.id}>
            <div className="variacao-txt">
              <span>{c.nome}</span>
              <b className={sobe ? 'sobe' : 'desce'}>
                <Seta size={14} aria-hidden="true" />{sobe ? '+' : '−'}{brl(Math.abs(c.diff))}
                <small>{c.pct == null ? 'novo' : `${sobe ? '+' : '−'}${pct(Math.abs(c.pct))}`}</small>
              </b>
            </div>
            <div className="variacao-trilho" aria-hidden="true">
              <i className={sobe ? 'sobe' : 'desce'} style={{ width: `${(Math.abs(c.diff) / max) * 50}%` }} />
            </div>
            <small className="mut">{brl(c.atual)} este mês · média {brl(c.media)}</small>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Essencial x supérfluo ---------- */
const GRUPOS = [
  { k: 'essencial', nome: 'Essencial', cor: 'var(--custos)' },
  { k: 'superfluo', nome: 'Supérfluo', cor: 'var(--despesa)' },
  { k: 'outros', nome: 'Sem classificação', cor: 'color-mix(in oklab, var(--mut) 45%, var(--sup))' },
];
export function PerfilGastos({ p }) {
  if (!p.total) return <p className="mut">Sem gastos neste mês.</p>;
  const grupos = GRUPOS.filter((g) => p[g.k] > 0);
  return (
    <>
      <div className="pilha" role="img" aria-label={grupos.map((g) => `${g.nome}: ${pct(p[g.k] / p.total)}`).join(', ')}>
        {grupos.map((g) => <i key={g.k} style={{ width: `${(p[g.k] / p.total) * 100}%`, background: g.cor }} title={`${g.nome}: ${brl(p[g.k])}`} />)}
      </div>
      <dl className="pilha-legenda">
        {grupos.map((g) => (
          <div key={g.k}><dt><i style={{ background: g.cor }} />{g.nome}</dt><dd>{brl(p[g.k])} <small>{pct(p[g.k] / p.total)}</small></dd></div>
        ))}
      </dl>
      {p.topSuperfluos.length > 0 && (
        <>
          <h3 className="sub-titulo">Para onde foi o supérfluo</h3>
          <ul className="cats">
            {p.topSuperfluos.map((s) => (
              <li key={s.nome}>
                <div><span>{s.nome}<small>{s.vezes}×</small></span><b>{brl(s.total)}</b></div>
                <div className="trilho"><i style={{ width: (s.total / p.topSuperfluos[0].total) * 100 + '%' }} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="formiga"><Bug size={15} aria-hidden="true" />
        <span><b>{p.formiga.qtd}</b> {p.formiga.qtd === 1 ? 'gasto' : 'gastos'} abaixo de {brl(LIMITE_FORMIGA)} somaram <b>{brl(p.formiga.total)}</b></span>
      </p>
    </>
  );
}

/* ---------- Taxa de poupança: quanto da renda sobrou, com a meta de 50% ---------- */
export function GraficoPoupanca({ serie, mes }) {
  const [ativo, setAtivo] = useState(null);
  const [ref, W] = useLargura();
  const H = 210, top = 14, base = 178, esq = 44;
  const taxas = serie.map((s) => s.taxa ?? 0);
  const maxV = Math.max(META_POUPANCA, ...taxas);
  const minV = Math.min(0, ...taxas);
  const teto = Math.ceil(maxV * 4) / 4;
  const piso = Math.floor(Math.max(minV, -1) * 4) / 4; // abaixo de -100% corta no eixo
  const y = (v) => top + ((teto - Math.max(piso, v)) / (teto - piso)) * (base - top);
  const larg = (W - esq) / serie.length;
  const bw = Math.min(30, larg / 2.4);
  const ticks = [...new Set([piso, 0, META_POUPANCA, teto])];
  const s = ativo != null ? serie[ativo] : null;

  return (
    <div className="grafico" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Taxa de poupança nos últimos 6 meses, com a meta de 50%">
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'eixo-zero' : t === META_POUPANCA ? 'linha-meta' : 'grade-linha'} x1={esq} x2={W} y1={y(t)} y2={y(t)} />
            <text className="eixo-txt" x={esq - 8} y={y(t) + 4} textAnchor="end">{pct(t)}</text>
          </g>
        ))}
        <text className="meta-txt" x={esq + 6} y={y(META_POUPANCA) - 6}>meta 50%</text>
        {serie.map((m, i) => {
          const cx = esq + larg * i + larg / 2;
          const v = m.taxa;
          const y0 = y(0), y1 = v == null ? y0 : y(v);
          const h = Math.abs(y1 - y0);
          const cls = v == null ? '' : v < 0 ? 'barra-neg' : v >= META_POUPANCA ? 'barra-in' : 'barra-meio';
          const r = Math.min(4, h);
          const xb = cx - bw / 2;
          const d = v >= 0
            ? `M${xb},${y0} V${y1 + r} Q${xb},${y1} ${xb + r},${y1} H${xb + bw - r} Q${xb + bw},${y1} ${xb + bw},${y1 + r} V${y0} Z`
            : `M${xb},${y0} V${y1 - r} Q${xb},${y1} ${xb + r},${y1} H${xb + bw - r} Q${xb + bw},${y1} ${xb + bw},${y1 - r} V${y0} Z`;
          return (
            <g key={m.m} className={'coluna' + (ativo === i ? ' ativa' : '')}>
              <rect className="faixa-hover" x={esq + larg * i + 4} y={top - 6} width={larg - 8} height={base - top + 6} rx="8" />
              {v != null && h >= 0.5 && <path className={cls} d={d} />}
              <text className={'mes-txt' + (m.m === mes ? ' atual' : '')} x={cx} y={base + 20} textAnchor="middle">{mesCurto(m.m)}</text>
              <rect className="alvo" x={esq + larg * i} y={0} width={larg} height={H} onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)} />
            </g>
          );
        })}
      </svg>
      {s && (
        <div className="dica-grafico" style={{ left: `${((esq + larg * ativo + larg / 2) / W) * 100}%`, top: '6%' }}>
          <b>{maiuscula(mesLabel(s.m))}</b>
          {s.taxa == null ? <div><span>Sem renda registrada</span></div> : (
            <>
              <div><span>Guardou</span><span>{pct(s.taxa)}</span></div>
              <div><span>Renda</span><span>{brl(s.renda)}</span></div>
              <div><span>Gastos</span><span>{brl(s.gastos)}</span></div>
              <div><span>Sobra</span><span>{brl(s.sobra)}</span></div>
            </>
          )}
        </div>
      )}
    </div>
  );
}