// Formulário único para registrar ou editar gastos e receitas.
// Usado na página de cada tipo e no botão "Novo lançamento" da barra superior.
import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Erros, Segmentos } from '../ui';
import { hoje } from '../lib';

const vazio = (tipo) => ({ tipo, valor: '', data: hoje(), categoriaId: '', descricao: '', recebido: true, dataVencimento: hoje(), pago: false });

export default function TransacaoForm({ tipo: tipoInicial = 'GASTO', inicial, trocarTipo, categorias, onSalvar, onCancelar }) {
  const [f, setF] = useState(() => (inicial ? { ...inicial, valor: String(inicial.valor), dataVencimento: inicial.dataVencimento || inicial.data } : vazio(tipoInicial)));
  const [nova, setNova] = useState('');
  const [erros, setErros] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const gasto = f.tipo === 'GASTO';
  const cats = categorias.filter((c) => c.tipo === f.tipo);

  const enviar = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); // evita duplo envio enquanto a API responde e o modal fecha
    const er = await onSalvar(f, nova);
    if (er?.length) { setErros(er); setBusy(false); }
  };

  return (
    <form className="form" onSubmit={enviar} noValidate>
      {trocarTipo && (
        <Segmentos
          cheio rotulo="Tipo de lançamento" valor={f.tipo}
          onChange={(t) => { setF((p) => ({ ...p, tipo: t, categoriaId: '' })); setErros([]); }}
          opcoes={[{ id: 'GASTO', rot: 'Gasto', Icone: TrendingDown }, { id: 'ENTRADA', rot: 'Receita', Icone: TrendingUp }]}
        />
      )}
      <div className="duas">
        <label>Valor
          <div className="campo-dinheiro">
            <span>R$</span>
            <input type="number" inputMode="decimal" step="0.01" min="0.01" value={f.valor} onChange={(e) => set('valor', e.target.value)} placeholder="0,00" autoFocus required />
          </div>
        </label>
        <label>{gasto ? 'Data da compra' : 'Data'}
          <input type="date" value={f.data} onChange={(e) => set('data', e.target.value)} required />
        </label>
      </div>
      <label>Descrição <span className="dica">Opcional. Ex.: {gasto ? 'conta de luz de novembro' : 'salário de novembro'}</span>
        <input value={f.descricao} onChange={(e) => set('descricao', e.target.value)} maxLength={255} />
      </label>
      <div className="duas">
        <label>Categoria
          <select value={nova ? '' : f.categoriaId} onChange={(e) => set('categoriaId', e.target.value)} disabled={!!nova}>
            <option value="">Selecione</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.descricao}</option>)}
          </select>
        </label>
        <label>Ou crie uma categoria
          <input value={nova} onChange={(e) => setNova(e.target.value)} maxLength={80} placeholder={gasto ? 'Ex.: Pets' : 'Ex.: Freelance'} />
        </label>
      </div>
      {gasto ? (
        <div className="duas">
          <label>Vencimento
            <input type="date" value={f.dataVencimento} onChange={(e) => set('dataVencimento', e.target.value)} required />
          </label>
          <label className="check"><input type="checkbox" checked={!!f.pago} onChange={(e) => set('pago', e.target.checked)} /> Já paguei</label>
        </div>
      ) : (
        <label className="check"><input type="checkbox" checked={!!f.recebido} onChange={(e) => set('recebido', e.target.checked)} /> Já recebi este valor</label>
      )}
      <Erros lista={erros} />
      <div className="acoes">
        <button type="button" className="btn sec" onClick={onCancelar}>Cancelar</button>
        <button className="btn" disabled={busy}>{busy ? 'Salvando…' : inicial ? 'Salvar alterações' : gasto ? 'Registrar gasto' : 'Registrar receita'}</button>
      </div>
    </form>
  );
}
