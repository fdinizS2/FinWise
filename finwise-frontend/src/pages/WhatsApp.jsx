import { useState, useRef, useLayoutEffect } from 'react';
import { Send, RotateCw, MessageCircle, Info, Trash2 } from 'lucide-react';
import { uid } from '../lib';

// Prévia do chatbot do WhatsApp rodando no navegador (bot.js). Os lançamentos que ele cria são gravados na API;
// a conversa fica só neste navegador. O bot de verdade é o finwise-bot, que vai usar os endpoints /api/bot.
export default function Assistente({ db, acoes, user, toast, ir }) {
  const [numero, setNumero] = useState(user.telefone || '');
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

  const enviar = (texto, wamid = uid()) => {
    if (!texto.trim()) return;
    // RI003: o mesmo wamid reenviado pelo WhatsApp não gera nova transação
    if (chat.some((m) => m.de === 'user' && m.wamid === wamid)) return toast('Mensagem repetida ignorada: nenhuma transação duplicada.', 'erro');
    setTxt('');
    acoes.processarAssistente({ numero, texto: texto.trim(), wamid });
  };
  const limpar = () => {
    const antes = { chat, estado: db.estado };
    acoes.atualizarConversa(() => ({ chat: [], estado: null }));
    toast('Conversa apagada. Os registros continuam salvos.', 'ok', { rot: 'Desfazer', fn: () => acoes.atualizarConversa(() => antes) });
  };

  return (
    <>
      <header className="cabecalho">
        <div><h1>Assistente</h1><p>Prévia do chatbot do WhatsApp. Registre gastos e consulte o saldo escrevendo como numa conversa.</p></div>
      </header>
      {!user.telefone && (
        <div className="caixa-aviso"><Info size={17} /><span>Seu perfil ainda não tem WhatsApp. <button type="button" className="link" onClick={() => ir('perfil')}>Cadastre o número</button> para o assistente reconhecer você e registrar os lançamentos.</span></div>
      )}
      <section className="painel chat">
        <div className="chat-topo">
          <span className="avatar"><MessageCircle size={17} /></span>
          <div><b>FinWise</b><small>Responde na hora</small></div>
          <label className="esconder-cel">Seu número<input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="5511999999999" inputMode="tel" /></label>
          {chat.length > 0 && <button type="button" className="icone" onClick={limpar} aria-label="Apagar conversa"><Trash2 size={16} /></button>}
        </div>
        <div className="chat-msgs" ref={lista} role="log" aria-live="polite">
          {chat.length === 0 && <p className="chat-vazio">Envie “menu” para ver as opções, ou escreva direto: “gastei 45,90 no mercado”.</p>}
          {chat.map((m) => (
            <div key={m.id} className={'bolha ' + (m.de === 'user' ? 'eu' : 'bot')}>
              {m.texto}
              <small>
                {new Date(m.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                {m.de === 'user' && <button type="button" className="reenv" onClick={() => enviar(m.texto, m.wamid)} title="Simular reenvio da mesma mensagem pelo webhook" aria-label="Reenviar mesma mensagem"><RotateCw size={11} /></button>}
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
