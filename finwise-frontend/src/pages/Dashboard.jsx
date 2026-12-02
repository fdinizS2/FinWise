import { useState, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Plus, MessageCircle, CalendarClock } from 'lucide-react';
import { consolidar, porCategoria, brl, mesAtual, mesLabel, mesCurto, ultimosMeses, hoje, regra502030 } from '../lib';
import { SeletorMes, ValorHeroi, Situacao, useLargura, maiuscula } from '../ui';
import Fita from '../components/Fita';

/* Colunas agrupadas: receitas x despesas nos últimos 6 meses, com dica ao passar o mouse/tocar. */
function GraficoMeses({ serie, mes }) {
  const [ativo, setAtivo] = useState(null);
  const [ref, W] = useLargura();
  const H = 220, top = 12, base = 188, esq = 44;
  const max = Math.max(1, ...serie.flatMap((s) => [s.totalEntradas, s.totalGastos]));
  const passo = Math.pow(10, Math.floor(Math.log10(max)));
  const teto = Math.ceil(max / passo) * passo;
  const ticks = [0, 0.5, 1].map((f) => teto * f);
  const y = (v) => base - (v / teto) * (base - top);
  const larg = (W - esq) / serie.length;
  const bw = Math.min(26, larg / 3.6);
  const compacto = (v) => (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : v.toLocaleString('pt-BR'));
  const barra = (x, v, cls) => {
    const h = Math.max(0, base - y(v));
    if (h < 0.5) return null;
    const r = Math.min(4, h); // ponta arredondada só no topo, ancorada na base
    return <path className={cls} d={`M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + bw - r} Q${x + bw},${base - h} ${x + bw},${base - h + r} V${base} Z`} />;
  };
  const s = ativo != null ? serie[ativo] : null;

  return (
    <div className="grafico" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Receitas e despesas nos últimos 6 meses">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grade-linha" x1={esq} x2={W} y1={y(t)} y2={y(t)} />
            <text className="eixo-txt" x={esq - 8} y={y(t) + 4} textAnchor="end">{compacto(t)}</text>
          </g>
        ))}
        {serie.map((m, i) => {
          const cx = esq + larg * i + larg / 2;
          return (
            <g key={m.m} className={'coluna' + (ativo === i ? ' ativa' : '')}>
              <rect className="faixa-hover" x={esq + larg * i + 4} y={top - 6} width={larg - 8} height={base - top + 6} rx="8" />
              {barra(cx - bw - 1, m.totalEntradas, 'barra-in')}
              {barra(cx + 1, m.totalGastos, 'barra-out')}
              <text className={'mes-txt' + (m.m === mes ? ' atual' : '')} x={cx} y={base + 20} textAnchor="middle">{mesCurto(m.m)}</text>
              <rect className="alvo" x={esq + larg * i} y={0} width={larg} height={H}
                onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)} />
            </g>
          );
        })}
      </svg>
      {s && (
        <div className="dica-grafico" style={{ left: `${((esq + larg * ativo + larg / 2) / W) * 100}%`, top: `${(Math.min(y(s.totalEntradas), y(s.totalGastos)) / H) * 100}%` }}>
          <b>{maiuscula(mesLabel(s.m))}</b>
          <div><span><i style={{ background: 'var(--acc)' }} />Receitas</span><span>{brl(s.totalEntradas)}</span></div>
          <div><span><i style={{ background: 'var(--despesa)' }} />Despesas</span><span>{brl(s.totalGastos)}</span></div>
          <div><span>Saldo</span><span>{brl(s.totalEntradas - s.totalGastos)}</span></div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ db, user, update, toast, ir, novo }) {
  const [mes, setMes] = useState(mesAtual());
  const [cat, setCat] = useState('');
  const nomeCat = (id) => db.categorias.find((x) => x.id === id)?.descricao || 'Sem categoria';

  const dados = useMemo(() => {
    const filtrado = db.transacoes.filter((t) => !cat || t.categoriaId === cat);
    const doMes = filtrado.filter((t) => t.data.slice(0, 7) === mes);
    const gastosCat = porCategoria(doMes, db.categorias, 'GASTO');
    return {
      doMes,
      c: consolidar(doMes),
      gastosCat,
      totalCat: gastosCat.reduce((s, g) => s + g.total, 0),
      serie: ultimosMeses(mes).map((m) => ({ m, ...consolidar(filtrado.filter((t) => t.data.slice(0, 7) === m)) })),
      // a regra 50-30-20 olha o mês inteiro, sem o filtro de categoria
      regra: regra502030(db.transacoes.filter((t) => t.data.slice(0, 7) === mes), user.salario),
    };
  }, [db.transacoes, db.categorias, cat, mes, user.salario]);

  // Contas a pagar: todos os gastos em aberto, vencidos primeiro (independe do mês selecionado).
  const contas = db.transacoes
    .filter((t) => t.tipo === 'GASTO' && !t.pago)
    .sort((a, b) => (a.dataVencimento || a.data).localeCompare(b.dataVencimento || b.data))
    .slice(0, 6);
  const pagar = (t) => {
    update((d) => ({ ...d, transacoes: d.transacoes.map((x) => (x.id === t.id ? { ...x, pago: true } : x)) }));
    toast('Conta marcada como paga.', 'ok', { rot: 'Desfazer', fn: () => update((d) => ({ ...d, transacoes: d.transacoes.map((x) => (x.id === t.id ? { ...x, pago: false } : x)) })) });
  };

  const { doMes, c, gastosCat, totalCat, serie, regra: r } = dados;
  const primeiroNome = user.nome.split(' ')[0];
  const estourou = r.renda > 0 && r.pctCustos > 0.5;

  return (
    <>
      <header className="cabecalho">
        <div>
          <h1>Olá, {primeiroNome}</h1>
          <p>Resumo de {mesLabel(mes)}{cat ? `, só ${nomeCat(cat)}` : ''}.</p>
        </div>
        <div className="filtros">
          <SeletorMes valor={mes} onChange={setMes} />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoria">
            <option value="">Todas as categorias</option>
            <optgroup label="Despesas">{db.categorias.filter((x) => x.tipo === 'GASTO').map((x) => <option key={x.id} value={x.id}>{x.descricao}</option>)}</optgroup>
            <optgroup label="Receitas">{db.categorias.filter((x) => x.tipo === 'ENTRADA').map((x) => <option key={x.id} value={x.id}>{x.descricao}</option>)}</optgroup>
          </select>
        </div>
      </header>

      {doMes.length === 0 ? (
        <div className="sem-registros">
          <strong>Sem registros</strong>
          <p>Nada registrado em {mesLabel(mes)}{cat ? ' nessa categoria' : ''}. Adicione um gasto ou uma receita para ver o resumo do mês.</p>
          <div className="acoes">
            <button type="button" className="btn" onClick={() => novo('GASTO')}><Plus size={16} />Registrar gasto</button>
            <button type="button" className="btn sec" onClick={() => novo('ENTRADA')}>Registrar receita</button>
          </div>
        </div>
      ) : (
        <>
          <section className="saldo" aria-label="Saldos do mês">
            <div className="saldo-principal">
              <small>Saldo atual</small>
              <ValorHeroi valor={c.saldoAtual} />
            </div>
            <dl className="saldo-resumo">
              <div><dt>Saldo projetado</dt><dd className={c.saldoProjetado < 0 ? 'neg' : ''}>{brl(c.saldoProjetado)}</dd></div>
              <div><dt>Receitas</dt><dd className="pos">{brl(c.totalEntradas)}</dd></div>
              <div><dt>Despesas</dt><dd className="neg">{brl(c.totalGastos)}</dd></div>
            </dl>
          </section>

          {!cat && (
            <section className="painel regra" aria-labelledby="regra-titulo">
              <div className="regra-cab">
                <h2 id="regra-titulo">Regra 50-30-20</h2>
                <p>{r.renda > 0 ? <>Renda {r.rendaEstimada ? 'informada no perfil' : 'do mês'}: <b className="num" style={{ color: 'var(--tinta)' }}>{brl(r.renda)}</b></> : 'Registre uma receita ou informe sua renda no perfil.'}</p>
              </div>
              {r.renda > 0 && (
                <>
                  <Fita r={r} key={mes} />
                  <div className="regra-legenda">
                    <div>
                      <h3><i style={{ background: 'var(--custos)' }} />Custos e necessidades</h3>
                      <p><strong>{brl(r.custos)}</strong> de {brl(r.limiteCustos)} ({Math.round(r.pctCustos * 100)}% da renda)</p>
                    </div>
                    <div>
                      <h3><i style={{ background: 'var(--acc)' }} />Investimentos</h3>
                      <p><strong>{brl(r.paraInvestir)}</strong> disponível, meta {brl(r.metaInvestimentos)}</p>
                    </div>
                    <div>
                      <h3><i style={{ background: 'color-mix(in oklab, var(--acc) 45%, var(--sup))' }} />Reserva</h3>
                      <p><strong>{brl(r.paraReserva)}</strong> disponível, meta {brl(r.metaReserva)}</p>
                    </div>
                  </div>
                  {estourou ? (
                    <div className="regra-aviso ruim"><AlertTriangle size={16} /><span>Os custos passaram {brl(r.custos - r.limiteCustos)} do limite de 50% e estão consumindo o que iria para investimentos e reserva.</span></div>
                  ) : r.custos > 0 && (
                    <div className="regra-aviso bom"><CheckCircle2 size={16} /><span>Custos dentro do limite. Sobram {brl(r.sobra)} para investir e guardar este mês.</span></div>
                  )}
                </>
              )}
            </section>
          )}

          <section className="grade duas-col" style={{ marginTop: '1rem' }}>
            <div className="painel">
              <div className="painel-cab">
                <h2>Receitas e despesas</h2>
                <div className="legenda"><span><i className="l-in" />Receitas</span><span><i className="l-out" />Despesas</span></div>
              </div>
              <div className="painel-corpo"><GraficoMeses serie={serie} mes={mes} /></div>
            </div>
            <div className="painel">
              <div className="painel-cab"><h2>Despesas por categoria</h2></div>
              <div className="painel-corpo">
                {gastosCat.length === 0 ? <p className="mut">Sem despesas neste período.</p> : (
                  <ul className="cats">
                    {gastosCat.slice(0, 7).map((g) => (
                      <li key={g.id}>
                        <div><span>{g.nome}<small>{Math.round((g.total / totalCat) * 100)}%</small></span><b>{brl(g.total)}</b></div>
                        <div className="trilho"><i style={{ width: (g.total / gastosCat[0].total) * 100 + '%' }} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <section className="painel" style={{ marginTop: '1rem' }}>
        <div className="painel-cab">
          <div><h2>Contas a pagar</h2><p>Gastos ainda não pagos, dos mais antigos aos mais novos.</p></div>
          <button type="button" className="btn sec peq" onClick={() => ir('gastos')}>Ver todos os gastos</button>
        </div>
        <div className="painel-corpo">
          {contas.length === 0 ? (
            <p className="mut" style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}><CalendarClock size={16} />Nenhuma conta pendente.</p>
          ) : (
            <ul className="contas">
              {contas.map((t) => {
                const venc = t.dataVencimento || t.data;
                const vencida = venc < hoje();
                const [, mm, dd] = venc.split('-');
                return (
                  <li key={t.id}>
                    <div className={'dia' + (vencida ? ' venc' : '')} aria-hidden="true"><b>{dd}</b><small>{mesCurto(venc.slice(0, 7))}</small></div>
                    <div className="desc">
                      <span>{t.descricao || nomeCat(t.categoriaId)}</span>
                      <small>{nomeCat(t.categoriaId)}, {vencida ? 'venceu' : 'vence'} em {dd}/{mm}</small>
                    </div>
                    <Situacao estado={vencida ? 'venc' : 'pend'} texto="Marcar como paga" onClick={() => pagar(t)} />
                    <span className="valor">{brl(t.valor)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {!user.telefone && (
        <p className="aviso" style={{ marginTop: '1rem', display: 'flex', gap: '.4rem', alignItems: 'center' }}>
          <MessageCircle size={14} />Cadastre seu WhatsApp no <button type="button" className="link" onClick={() => ir('perfil')}>perfil</button> para usar o assistente quando ele for lançado.
        </p>
      )}
    </>
  );
}
