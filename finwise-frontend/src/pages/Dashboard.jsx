import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, CalendarClock } from 'lucide-react';
import { consolidar, brl, mesAtual, mesLabel, mesCurto, hoje, regra502030 } from '../lib';
import { SeletorMes, ValorHeroi, Situacao } from '../ui';
import { ritmoDoMes, variacaoPorCategoria, perfilDeGastos, taxaDePoupanca, gerarInsights } from '../insights';
import { ListaInsights, GraficoRitmo, VariacaoCategorias, PerfilGastos, GraficoPoupanca } from '../components/Insights';
import Fita from '../components/Fita';

export default function Dashboard({ db, user, acoes, toast, ir, novo }) {
  const [mes, setMes] = useState(mesAtual());
  const [cat, setCat] = useState('');
  const nomeCat = (id) => db.categorias.find((x) => x.id === id)?.descricao || 'Sem categoria';

  const dados = useMemo(() => {
    const filtrado = db.transacoes.filter((t) => !cat || t.categoriaId === cat);
    const doMes = filtrado.filter((t) => t.data.slice(0, 7) === mes);
    // a regra 50-30-20 e a taxa de poupança olham o mês inteiro, sem o filtro de categoria
    const regra = regra502030(db.transacoes.filter((t) => t.data.slice(0, 7) === mes), user.salario);
    const ritmo = ritmoDoMes(filtrado, mes);
    const variacao = variacaoPorCategoria(filtrado, mes, nomeCat);
    const perfil = perfilDeGastos(filtrado, mes, nomeCat);
    const poupanca = taxaDePoupanca(db.transacoes, mes, user.salario);
    return {
      doMes, c: consolidar(doMes), regra, ritmo, variacao, perfil, poupanca,
      insights: gerarInsights({ ritmo, variacao, perfil, poupanca, regra }),
    };
  }, [db.transacoes, db.categorias, cat, mes, user.salario]); // eslint-disable-line react-hooks/exhaustive-deps

  // Contas a pagar: todos os gastos em aberto, vencidos primeiro (independe do mês selecionado).
  const contas = db.transacoes
    .filter((t) => t.tipo === 'GASTO' && !t.pago)
    .sort((a, b) => (a.dataVencimento || a.data).localeCompare(b.dataVencimento || b.data))
    .slice(0, 6);
  const pagar = async (t) => {
    if (await acoes.alternarSituacao(t, true)) toast('Conta marcada como paga.', 'ok', { rot: 'Desfazer', fn: () => acoes.alternarSituacao(t, false) });
  };

  const { doMes, c, regra: r, ritmo, variacao, perfil, poupanca, insights } = dados;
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

          <section className="painel" style={{ marginTop: '1rem' }} aria-labelledby="insights-titulo">
            <div className="painel-cab"><h2 id="insights-titulo">O que chama atenção</h2></div>
            <div className="painel-corpo"><ListaInsights itens={insights} /></div>
          </section>

          <section className="grade duas-col" style={{ marginTop: '1rem' }}>
            <div className="painel">
              <div className="painel-cab">
                <div>
                  <h2>Ritmo de gastos</h2>
                  <p>{ritmo.mesesBase.length ? `Acumulado do mês contra a média de ${ritmo.mesesBase.length} ${ritmo.mesesBase.length === 1 ? 'mês anterior' : 'meses anteriores'}.` : 'Acumulado do mês. A média aparece quando houver meses anteriores.'}</p>
                </div>
                <div className="legenda">
                  <span><i className="l-out" />Este mês</span>
                  {ritmo.media && <span><i className="l-media" />Média</span>}
                  {ritmo.ehAtual && ritmo.projecao != null && ritmo.ate < ritmo.dias && <span><i className="l-proj" />Projeção</span>}
                </div>
              </div>
              <div className="painel-corpo">
                <GraficoRitmo r={ritmo} />
                <dl className="ritmo-resumo">
                  <div><dt>{ritmo.ehAtual ? 'Gasto até hoje' : 'Gasto no mês'}</dt><dd>{brl(ritmo.gastoAteAgora)}</dd></div>
                  {ritmo.ehAtual && ritmo.projecao != null && <div><dt>Projeção do mês</dt><dd>{brl(ritmo.projecao)}</dd></div>}
                  {ritmo.mediaFim != null && <div><dt>Média mensal</dt><dd>{brl(ritmo.mediaFim)}</dd></div>}
                </dl>
              </div>
            </div>
            <div className="painel">
              <div className="painel-cab"><div><h2>Essencial x supérfluo</h2><p>Separado pela categoria e pela descrição de cada gasto.</p></div></div>
              <div className="painel-corpo"><PerfilGastos p={perfil} /></div>
            </div>
          </section>

          <section className="grade duas-col" style={{ marginTop: '1rem' }}>
            <div className="painel">
              <div className="painel-cab">
                <div><h2>Taxa de poupança</h2><p>Quanto da renda sobrou em cada mês. A regra 50-30-20 pede 50% (30% investir + 20% reserva).</p></div>
                <div className="legenda"><span><i className="l-in" />Na meta</span><span><i className="l-meio" />Abaixo da meta</span><span><i className="l-neg" />Gastou mais que ganhou</span></div>
              </div>
              <div className="painel-corpo"><GraficoPoupanca serie={poupanca} mes={mes} /></div>
            </div>
            <div className="painel">
              <div className="painel-cab"><div><h2>O que mudou</h2><p>Categorias que mais se afastaram da sua média.</p></div></div>
              <div className="painel-corpo"><VariacaoCategorias v={variacao} /></div>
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

    </>
  );
}