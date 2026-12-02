import { useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { Modal, Vazio, Situacao, maiuscula } from '../ui';
import TransacaoForm from '../components/TransacaoForm';
import { hoje, brl, dataBR, mesLabel, mesesComDados, aplicarTransacao } from '../lib';

const ROT = {
  GASTO: {
    titulo: 'Meus gastos', sub: 'Compras, contas e boletos. Clique na situação para marcar como pago.',
    novo: 'Registrar gasto', vazio: 'Não há registros ainda. Registre seus gastos para consultá-los.',
    ok: ['Pago', 'Pendente'], Icone: TrendingDown, salvo: 'Gasto registrado.', excluido: 'Gasto excluído.',
  },
  ENTRADA: {
    titulo: 'Minhas receitas', sub: 'Salário, rendimentos e outras entradas. Clique na situação para marcar como recebida.',
    novo: 'Registrar receita', vazio: 'Não há registros ainda. Registre suas receitas para consultá-las.',
    ok: ['Recebida', 'Prevista'], Icone: TrendingUp, salvo: 'Receita registrada.', excluido: 'Receita excluída.',
  },
};

export default function Transacoes({ tipo, db, update, toast }) {
  const R = ROT[tipo];
  const [modal, setModal] = useState(null); // {} = novo, transação = edição
  const [mes, setMes] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const gasto = tipo === 'GASTO';
  const campo = gasto ? 'pago' : 'recebido';
  const nomeCat = (id) => db.categorias.find((c) => c.id === id)?.descricao || '—';
  const todas = useMemo(() => db.transacoes.filter((t) => t.tipo === tipo), [db.transacoes, tipo]);
  const meses = useMemo(() => mesesComDados(todas), [todas]);
  const lista = useMemo(() => {
    const busca = q.trim().toLowerCase();
    return todas
      .filter((t) => (!mes || t.data.slice(0, 7) === mes) && (!cat || t.categoriaId === cat)
        && (!busca || (t.descricao || '').toLowerCase().includes(busca) || nomeCat(t.categoriaId).toLowerCase().includes(busca)))
      .sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  }, [todas, mes, cat, q, db.categorias]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = lista.reduce((s, t) => s + t.valor, 0);
  const pendente = lista.filter((t) => !t[campo]).reduce((s, t) => s + t.valor, 0);

  const salvar = (fechar) => (f, nova) => {
    const r = aplicarTransacao(db, { ...f, tipo }, nova);
    if (r.erros.length) return r.erros;
    update((d) => aplicarTransacao(d, { ...f, tipo }, nova).db);
    toast(f.id ? 'Alterações salvas.' : R.salvo);
    fechar();
    return [];
  };
  // Excluir não pede confirmação: o aviso oferece "Desfazer", que é mais rápido e igualmente seguro.
  const excluir = (t) => {
    update((d) => ({ ...d, transacoes: d.transacoes.filter((x) => x.id !== t.id) }));
    toast(R.excluido, 'ok', { rot: 'Desfazer', fn: () => update((d) => (d.transacoes.some((x) => x.id === t.id) ? d : { ...d, transacoes: [...d.transacoes, t] })) });
  };
  const alternar = (t) => update((d) => ({ ...d, transacoes: d.transacoes.map((x) => (x.id === t.id ? { ...x, [campo]: !x[campo] } : x)) }));
  const limpar = () => { setMes(''); setCat(''); setQ(''); };

  return (
    <>
      <header className="cabecalho">
        <div><h1>{R.titulo}</h1><p>{R.sub}</p></div>
        <button type="button" className="btn" onClick={() => setModal({})}><Plus size={17} />{R.novo}</button>
      </header>

      {todas.length === 0 ? (
        <Vazio icone={R.Icone} titulo="Nada por aqui ainda" acao={<button type="button" className="btn" onClick={() => setModal({})}><Plus size={16} />{R.novo}</button>}>
          {R.vazio}
        </Vazio>
      ) : (
        <>
          <div className="barra-filtros">
            <div className="filtros">
              <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Filtrar por mês">
                <option value="">Todos os meses</option>
                {meses.map((m) => <option key={m} value={m}>{maiuscula(mesLabel(m))}</option>)}
              </select>
              <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoria">
                <option value="">Todas as categorias</option>
                {db.categorias.filter((c) => c.tipo === tipo).map((c) => <option key={c.id} value={c.id}>{c.descricao}</option>)}
              </select>
            </div>
            <div className="busca">
              <Search size={16} />
              <input type="search" placeholder="Buscar por descrição ou categoria" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
            </div>
          </div>

          <div className="painel">
            {lista.length === 0 ? (
              <div className="painel-corpo" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                <p className="mut">Nenhum registro com esses filtros.</p>
                <button type="button" className="link" onClick={limpar}>Limpar filtros</button>
              </div>
            ) : (
              <>
                <div className="tabela-wrap">
                  <table className="tabela responsiva">
                    <thead>
                      <tr>
                        <th>Data</th><th>Descrição</th><th>Categoria</th>{gasto && <th>Vencimento</th>}
                        <th className="dir">Valor</th><th>Situação</th><th><span className="sr">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map((t) => {
                        const ok = !!t[campo];
                        const vencido = gasto && !ok && (t.dataVencimento || t.data) < hoje();
                        return (
                          <tr key={t.id}>
                            <td data-col="data" className="num nowrap">{dataBR(t.data)}</td>
                            <td data-col="desc" className="desc-col">
                              <span>{t.descricao || nomeCat(t.categoriaId)}{t.origem === 'whatsapp' && <> <span className="selo whats">WhatsApp</span></>}</span>
                            </td>
                            <td data-col="cat">{nomeCat(t.categoriaId)}<span className="so-cel">, {dataBR(t.data).slice(0, 5)}</span></td>
                            {gasto && <td data-col="venc" className="num nowrap">{dataBR(t.dataVencimento)}</td>}
                            <td data-col="valor" className="dir valor">{brl(t.valor)}</td>
                            <td data-col="sit">
                              <Situacao estado={ok ? 'ok' : vencido ? 'venc' : 'pend'} texto={ok ? R.ok[0] : vencido ? 'Vencido' : R.ok[1]} onClick={() => alternar(t)} />
                            </td>
                            <td data-col="acoes" className="acoes-linha">
                              <button type="button" className="icone" onClick={() => setModal(t)} aria-label={`Editar ${t.descricao || 'registro'}`}><Pencil size={16} /></button>
                              <button type="button" className="icone" onClick={() => excluir(t)} aria-label={`Excluir ${t.descricao || 'registro'}`}><Trash2 size={16} /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="rodape-tabela">
                  <span>{lista.length} {lista.length === 1 ? 'registro' : 'registros'}</span>
                  <span>Total <b>{brl(total)}</b>{pendente > 0 && <>, {gasto ? 'a pagar' : 'a receber'} <b>{brl(pendente)}</b></>}</span>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {modal && (
        <Modal titulo={modal.id ? (gasto ? 'Editar gasto' : 'Editar receita') : R.novo} onClose={() => setModal(null)}>
          {(fechar) => <TransacaoForm tipo={tipo} categorias={db.categorias} inicial={modal.id ? modal : null} onSalvar={salvar(fechar)} onCancelar={fechar} />}
        </Modal>
      )}
    </>
  );
}
