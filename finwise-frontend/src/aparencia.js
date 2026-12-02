// Preferências de aparência (tema, cor de destaque e intensidade das sombras).
// Ficam no navegador porque são do dispositivo, não da conta.
import { useEffect, useState } from 'react';

const CHAVE = 'fw_aparencia';
const PADRAO = { tema: 'sistema', cor: 'azul', sombra: 'suave' };

export const TEMAS = [
  { id: 'claro', rot: 'Claro' },
  { id: 'escuro', rot: 'Escuro' },
  { id: 'sistema', rot: 'Automático' },
];
export const CORES = [
  { id: 'azul', rot: 'Azul FinWise', hex: '#1559d6' },
  { id: 'verde', rot: 'Verde', hex: '#0b7f63' },
  { id: 'violeta', rot: 'Violeta', hex: '#6a46c9' },
  { id: 'rosa', rot: 'Rosa', hex: '#c0346b' },
];
export const SOMBRAS = [
  { id: 'nenhuma', rot: 'Planas' },
  { id: 'suave', rot: 'Suaves' },
  { id: 'marcada', rot: 'Marcadas' },
];

const ler = () => { try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { return PADRAO; } };
const escuroDoSistema = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function aplicar(a) {
  const r = document.documentElement;
  const escuro = a.tema === 'escuro' || (a.tema === 'sistema' && escuroDoSistema());
  // Troca de tema suave: liga a transição só durante a mudança, para não pesar no resto do app.
  r.classList.add('trocando-tema');
  r.dataset.tema = escuro ? 'escuro' : 'claro';
  r.dataset.cor = a.cor;
  r.dataset.sombra = a.sombra;
  window.clearTimeout(aplicar.t);
  aplicar.t = window.setTimeout(() => r.classList.remove('trocando-tema'), 320);
}

export function useAparencia() {
  const [a, setA] = useState(ler);
  useEffect(() => {
    aplicar(a);
    try { localStorage.setItem(CHAVE, JSON.stringify(a)); } catch { /* armazenamento cheio ou bloqueado */ }
  }, [a]);
  useEffect(() => { // acompanha o sistema quando o tema é "Automático"
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const fn = () => a.tema === 'sistema' && aplicar(a);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [a]);
  const mudar = (k, v) => setA((p) => ({ ...p, [k]: v }));
  return [a, mudar];
}
