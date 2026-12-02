import { useState } from 'react';
import { FileText, Download, Share2, Eye, Trash2 } from 'lucide-react';
import { Modal, Vazio, SeletorMes, Erros, maiuscula } from '../ui';
import { uid, consolidar, brl, dataBR, mesAtual, mesLabel } from '../lib';

const periodo = (r) => maiuscula(r.de === r.ate ? mesLabel(r.de) : `${mesLabel(r.de)} a ${mesLabel(r.ate)}`);
const resumoTexto = (r) => `FinWise: ${periodo(r)}\nReceitas: ${brl(r.totalEntradas)}\nDespesas: ${brl(r.totalGastos)}\nSaldo atual: ${brl(r.saldoAtual)}\nSaldo projetado: ${brl(r.saldoProjetado)}`;

function exportarCsv(r) {
  const linhas = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor', 'Situação'], ...r.itens.map((i) => [dataBR(i.data), i.tipo === 'GASTO' ? 'Despesa' : 'Receita', i.categoria, i.descricao, i.valor.toFixed(2).replace('.', ','), i.situacao])];
  const csv = '﻿' + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `finwise-relatorio-${r.de}_${r.ate}.csv`;
  document.body.appendChild(a); // Firefox só dispara o download se o link estiver no documento
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* Copia texto mesmo sem a API de área de transferência (ex.: http em rede local). */
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* tenta o método antigo */ }
  const ta = document.createElement('textarea');
  ta.value = texto; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

export default function Relatorios({ db, update, toast }) {
  const [gerando, setGerando] = useState(false);
  const [de, setDe] = useState(mesAtual());
  const [ate, setAte] = useState(mesAtual());
  const [erros, setErros] = useState([]);
  const [ver, setVer] = useState(null);
  const [filtro, setFiltro] = useState('');
  const nome = (id) => db.categorias.find((c) => c.id === id)?.descricao || '—';

  const gerar = (fechar) => (e) => {
    e.preventDefault();
    if (de > ate) return setErros(['O mês inicial precisa ser igual ou anterior ao mês final.']);
    const txs = db.transacoes.filter((t) => { const m = t.data.slice(0, 7); return m >= de && m <= ate; }).sort((a, b) => a.data.localeCompare(b.data));
    const r = {
      id: uid(), criadoEm: new Date().toISOString(), de, ate, ...consolidar(txs),
      itens: txs.map((t) => ({ data: t.data, tipo: t.tipo, categoria: nome(t.categoriaId), descricao: t.descricao || '', valor: t.valor, situacao: t.tipo === 'ENTRADA' ? (t.recebido ? 'Recebida' : 'Prevista') : (t.pago ? 'Paga' : 'Pendente') })),
    };
    update((d) => ({ ...d, relatorios: [r, ...d.relatorios] }));
    setErros([]);
    fechar();
    toast(txs.length ? 'Relatório gerado.' : 'Relatório gerado, mas o período não tem movimentações.');
  };

  const compartilhar = async (r) => {
    const texto = resumoTexto(r);
    if (navigator.share) {
      try { await navigator.share({ title: 'Relatório FinWise', text: texto }); return; }
      catch (x) { if (x?.name === 'AbortError') return; }
    }
    if (await copiar(texto)) toast('Resumo copiado. Cole onde quiser compartilhar.');
    else toast('Não foi possível copiar. Use "Exportar" para baixar o relatório.', 'erro');
  };
  const excluir = (r) => {
    update((d) => ({ ...d, relatorios: d.relatorios.filter((x) => x.id !== r.id) }));
    toast('Relatório excluído.', 'ok', { rot: 'Desfazer', fn: () => update((d) => (d.relatorios.some((x) => x.id === r.id) ? d : { ...d, relatorios: [r, ...d.relatorios].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)) })) });
  };

  const mesesFiltro = [...new Set(db.relatorios.flatMap((r) => [r.de, r.ate]))].sort().reverse();
  const lista = db.relatorios.filter((r) => !filtro || (r.de <= filtro && filtro <= r.ate));

  return (
    <>
      <header className="cabecalho">
        <div><h1>Meus relatórios</h1><p>Gere um resumo de qualquer período para consultar, exportar em planilha ou compartilhar.</p></div>
        <button type="button" className="btn" onClick={() => setGerando(true)}><FileText size={17} />Gerar relatório</button>
      </header>

      {db.relatorios.length === 0 ? (
        <Vazio icone={FileText} titulo="Nenhum relatório ainda" acao={<button type="button" className="btn" onClick={() => setGerando(true)}>Gerar relatório</button>}>
          Não há relatórios registrados ainda. Escolha um período e o FinWise consolida receitas, despesas e saldos.
        </Vazio>
      ) : (
        <>
          <div className="barra-filtros">
            <div className="filtros">
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Mostrar relatórios que incluem o mês">
                <option value="">Todos os períodos</option>
                {mesesFiltro.map((m) => <option key={m} value={m}>Inclui {mesLabel(m)}</option>)}
              </select>
            </div>
            <span className="mut" style={{ fontSize: '.86rem' }}>{lista.length} {lista.length === 1 ? 'relatório' : 'relatórios'}</span>
          </div>
          <div className="relatorios">
            {lista.map((r) => (
              <article key={r.id} className="painel relatorio">
                <div className="rel-icone"><FileText size={20} /></div>
                <div>
                  <h3>{periodo(r)}</h3>
                  <p>Gerado em {new Date(r.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, {r.itens.length} {r.itens.length === 1 ? 'movimentação' : 'movimentações'}</p>
                  <div className="numeros">
                    <span>Receitas <b className="pos">{brl(r.totalEntradas)}</b></span>
                    <span>Despesas <b className="neg">{brl(r.totalGastos)}</b></span>
                    <span>Saldo projetado <b>{brl(r.saldoProjetado)}</b></span>
                  </div>
                </div>
                <div className="acoes">
                  <button type="button" className="btn sec peq" onClick={() => setVer(r)}><Eye size={15} />Consultar</button>
                  <button type="button" className="btn sec peq" onClick={() => { exportarCsv(r); toast('Planilha baixada.'); }}><Download size={15} />Exportar</button>
                  <button type="button" className="btn sec peq" onClick={() => compartilhar(r)}><Share2 size={15} />Compartilhar</button>
                  <button type="button" className="icone" onClick={() => excluir(r)} aria-label="Excluir relatório"><Trash2 size={16} /></button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {gerando && (
        <Modal titulo="Gerar relatório" descricao="Escolha o primeiro e o último mês do período." onClose={() => { setGerando(false); setErros([]); }}>
          {(fechar) => (
            <form className="form" onSubmit={gerar(fechar)}>
              <div className="campo"><span className="rotulo">De</span><SeletorMes valor={de} onChange={setDe} rotulo="Mês inicial" /></div>
              <div className="campo"><span className="rotulo">Até</span><SeletorMes valor={ate} onChange={setAte} rotulo="Mês final" /></div>
              <Erros lista={erros} />
              <div className="acoes"><button type="button" className="btn sec" onClick={fechar}>Cancelar</button><button className="btn">Gerar relatório</button></div>
            </form>
          )}
        </Modal>
      )}

      {ver && (
        <Modal titulo={periodo(ver)} descricao={`${ver.itens.length} movimentações`} onClose={() => setVer(null)} largo>
          <dl className="resumo-kpi">
            <div><dt>Saldo atual</dt><dd className={ver.saldoAtual < 0 ? 'neg' : ''}>{brl(ver.saldoAtual)}</dd></div>
            <div><dt>Saldo projetado</dt><dd className={ver.saldoProjetado < 0 ? 'neg' : ''}>{brl(ver.saldoProjetado)}</dd></div>
            <div><dt>Receitas</dt><dd className="pos">{brl(ver.totalEntradas)}</dd></div>
            <div><dt>Despesas</dt><dd className="neg">{brl(ver.totalGastos)}</dd></div>
          </dl>
          {ver.itens.length === 0 ? <p className="mut">Nenhuma movimentação neste período.</p> : (
            <div className="rolagem">
              <table className="tabela compacta">
                <thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th className="dir">Valor</th><th>Situação</th></tr></thead>
                <tbody>{ver.itens.map((i, k) => (
                  <tr key={k}>
                    <td className="num nowrap">{dataBR(i.data)}</td><td>{i.categoria}</td><td>{i.descricao || '—'}</td>
                    <td className={'dir num nowrap ' + (i.tipo === 'GASTO' ? 'neg' : 'pos')}>{i.tipo === 'GASTO' ? '−' : '+'}{brl(i.valor)}</td>
                    <td>{i.situacao}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="acoes" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn sec" onClick={() => exportarCsv(ver)}><Download size={15} />Exportar</button>
            <button type="button" className="btn" onClick={() => compartilhar(ver)}><Share2 size={15} />Compartilhar</button>
          </div>
        </Modal>
      )}
    </>
  );
}
