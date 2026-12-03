import { useState, useRef, useLayoutEffect } from 'react';
import { Send, MessageCircle, Trash2 } from 'lucide-react';

// Assistente do FinWise dentro do site. Entende mensagens como "gastei 45 no mercado" (bot.js);
// os lançamentos que ele cria são gravados na API e a conversa fica só neste navegador.
export default function Assistente({ db, acoes, toast }) {
  const [txt, setTxt] = useState('');
  const lista = useRef(null);      // a caixa que rola
  const primeira = useRef(true);   // ao abrir a página, vai direto ao fim sem animação
  const chat = db.chat || [];
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    const suave = !primeira.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: suave ? 'smooth' : 'auto' });
    primeira.current = false;
  }, [chat.length]);

  const enviar = (texto) => {
    if (!texto.trim()) return;
    setTxt('');
    acoes.processarAssistente({ texto: texto.trim() });
  };
  const limpar = () => {
    const antes = { chat, estado: db.estado };
    acoes.atualizarConversa(() => ({ chat: [], estado: null }));
    toast('Conversa apagada. Os registros continuam salvos.', 'ok', { rot: 'Desfazer', fn: () => acoes.atualizarConversa(() => antes) });
  };

  return (
    <>
      <header className="cabecalho">
        <div><h1>Assistente</h1><p>Registre gastos e receitas e consulte o saldo escrevendo como numa conversa.</p></div>
      </header>
      <section className="painel chat">
        <div className="chat-topo">
          <span className="avatar"><MessageCircle size={17} /></span>
          <div><b>FinWise</b><small>Responde na hora</small></div>
          {chat.length > 0 && <button type="button" className="icone" onClick={limpar} aria-label="Apagar conversa"><Trash2 size={16} /></button>}
        </div>
        <div className="chat-msgs" ref={lista} role="log" aria-live="polite">
          {chat.length === 0 && <p className="chat-vazio">Envie “menu” para ver as opções, ou escreva direto: “gastei 45,90 no mercado”.</p>}
          {chat.map((m) => (
            <div key={m.id} className={'bolha ' + (m.de === 'user' ? 'eu' : 'bot')}>
              {m.texto}
              <small>
                {new Date(m.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </small>
            </div>
          ))}
        </div>
        <div className="chat-rapido">{['menu', '1', '2', '3', '4', 'gastei 32 no almoço', 'recebi 500 de freelance'].map((x) => <button type="button" key={x} onClick={() => enviar(x)}>{x}</button>)}</div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); enviar(txt); }}>
          <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escreva uma mensagem" aria-label="Mensagem" enterKeyHint="send" />
          <button className="btn" aria-label="Enviar" disabled={!txt.trim()}><Send size={17} /></button>
        </form>
      </section>
    </>
  );
}