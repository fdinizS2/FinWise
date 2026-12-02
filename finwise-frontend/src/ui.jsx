// Componentes de interface compartilhados.
import { useEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Clock, Check } from 'lucide-react';
import { mesLabel, somarMes, mesAtual, brl } from './lib';

export const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Modal acessível: fecha com Esc ou clicando fora, prende o foco dentro dele,
 * trava a rolagem da página e devolve o foco a quem o abriu.
 */
export function Modal({ titulo, descricao, onClose, children, largo }) {
  const ref = useRef(null);
  const [saindo, setSaindo] = useState(false);
  const fechar = useCallback(() => {
    if (saindo) return;
    setSaindo(true);
    window.setTimeout(onClose, 160);
  }, [onClose, saindo]);

  useEffect(() => {
    const anterior = document.activeElement;
    const el = ref.current;
    const primeiro = el?.querySelector('[autofocus]') || el?.querySelector('.modal-corpo ' + FOCAVEIS) || el;
    primeiro?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (anterior && document.contains(anterior)) anterior.focus?.({ preventScroll: true });
    };
  }, []);

  const teclado = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
    if (e.key !== 'Tab') return;
    const itens = [...ref.current.querySelectorAll(FOCAVEIS)].filter((x) => x.offsetParent !== null);
    if (!itens.length) return;
    const [a, z] = [itens[0], itens[itens.length - 1]];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };

  return (
    <div className={'cortina' + (saindo ? ' saindo' : '')} onMouseDown={(e) => e.target === e.currentTarget && fechar()} onKeyDown={teclado}>
      <div ref={ref} className={'modal' + (largo ? ' largo' : '')} role="dialog" aria-modal="true" aria-labelledby="modal-titulo" tabIndex={-1}>
        <div className="modal-cab">
          <div>
            <h2 id="modal-titulo">{titulo}</h2>
            {descricao && <p>{descricao}</p>}
          </div>
          <button type="button" className="icone" onClick={fechar} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="modal-corpo">{typeof children === 'function' ? children(fechar) : children}</div>
      </div>
    </div>
  );
}

export function Vazio({ icone: Icone, titulo, children, acao }) {
  return (
    <div className="vazio">
      {Icone && <div className="vazio-icone"><Icone size={22} /></div>}
      {titulo && <h3>{titulo}</h3>}
      {children && <p>{children}</p>}
      {acao}
    </div>
  );
}

export const Erros = ({ lista }) => (lista.length ? <ul className="erros" role="alert">{lista.map((e) => <li key={e}>{e}</li>)}</ul> : null);

/** Seletor de mês com setas. Substitui o input type="month", que não existe no Firefox e no Safari desktop. */
export function SeletorMes({ valor, onChange, max = mesAtual(), rotulo = 'Mês' }) {
  return (
    <div className="mes" role="group" aria-label={rotulo}>
      <button type="button" className="icone" onClick={() => onChange(somarMes(valor, -1))} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
      <button type="button" className="mes-rotulo" onClick={() => onChange(mesAtual())} title="Voltar para o mês atual" aria-live="polite">{maiuscula(mesLabel(valor))}</button>
      <button type="button" className="icone" onClick={() => onChange(somarMes(valor, 1))} disabled={max && valor >= max} aria-label="Próximo mês" style={max && valor >= max ? { opacity: 0.35 } : undefined}><ChevronRight size={18} /></button>
    </div>
  );
}

export function Segmentos({ opcoes, valor, onChange, cheio, rotulo }) {
  return (
    <div className={'segmentos' + (cheio ? ' cheio' : '')} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button type="button" key={o.id} aria-pressed={valor === o.id} onClick={() => onChange(o.id)}>
          {o.Icone && <o.Icone size={15} />}{o.rot}
        </button>
      ))}
    </div>
  );
}

/** Situação de um gasto/receita: cor + ícone + texto. Clique alterna o estado. */
export function Situacao({ estado, texto, onClick }) {
  const Ic = estado === 'ok' ? CheckCircle2 : estado === 'venc' ? AlertCircle : Clock;
  return (
    <button type="button" className={'situacao ' + estado} onClick={onClick} title="Clique para alterar a situação">
      <Ic size={14} />{texto}
    </button>
  );
}

/** Valor grande com centavos menores, como num extrato. */
export function ValorHeroi({ valor, className = '' }) {
  const txt = brl(valor);
  const i = txt.lastIndexOf(',');
  return (
    <span className={'valor-heroi ' + className + (valor < 0 ? ' neg' : '')}>
      {txt.slice(0, i)}<span className="centavos">{txt.slice(i)}</span>
    </span>
  );
}

/** Largura real de um elemento, para gráficos SVG desenharem texto no tamanho certo em qualquer tela. */
export function useLargura(padrao = 560) {
  const ref = useRef(null);
  const [w, setW] = useState(padrao);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Fecha algo quando o usuário clica fora ou aperta Esc. */
export function useFora(aberto, fechar) {
  const ref = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const clique = (e) => ref.current && !ref.current.contains(e.target) && fechar();
    const tecla = (e) => e.key === 'Escape' && fechar();
    document.addEventListener('pointerdown', clique);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', clique); document.removeEventListener('keydown', tecla); };
  }, [aberto, fechar]);
  return ref;
}

/* ---------------- Avisos (toasts) ---------------- */
export function Avisos({ lista, remover }) {
  return (
    <div className="avisos" aria-live="polite" aria-atomic="false">
      {lista.map((t) => <AvisoItem key={t.id} t={t} remover={remover} />)}
    </div>
  );
}

function AvisoItem({ t, remover }) {
  const [saindo, setSaindo] = useState(false);
  const sair = useCallback(() => { setSaindo(true); window.setTimeout(() => remover(t.id), 180); }, [remover, t.id]);
  useEffect(() => {
    const id = window.setTimeout(sair, t.acao ? 6000 : 3500);
    return () => window.clearTimeout(id);
  }, [sair, t.acao]);
  return (
    <div className={'aviso-toast' + (t.tipo === 'erro' ? ' erro' : '') + (saindo ? ' saindo' : '')} role={t.tipo === 'erro' ? 'alert' : 'status'}>
      {t.tipo === 'erro' ? <AlertCircle size={18} /> : <Check size={18} className="ok-ic" />}
      <span>{t.msg}</span>
      {t.acao && <button type="button" className="desfazer" onClick={() => { t.acao.fn(); sair(); }}>{t.acao.rot}</button>}
      <button type="button" className="fechar" onClick={sair} aria-label="Dispensar aviso"><X size={15} /></button>
    </div>
  );
}
