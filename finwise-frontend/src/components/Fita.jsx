// Fita da regra 50-30-20.
// As três faixas são as metas (50% custos, 30% investimentos, 20% reserva). Por cima delas, o dinheiro real
// do mês é desenhado como uma única linha contínua: primeiro os custos, depois o que dá para investir e,
// por fim, o que vai para a reserva. Custos que passam de 50% invadem as faixas seguintes listrados em vermelho.
import { useEffect, useState } from 'react';
import { REGRA } from '../lib';

const FAIXAS = [
  { k: 'custos', rot: '50%', ini: 0, fim: REGRA.custos },
  { k: 'inv', rot: '30%', ini: REGRA.custos, fim: REGRA.custos + REGRA.investimentos },
  { k: 'res', rot: '20%', ini: REGRA.custos + REGRA.investimentos, fim: 1 },
];

export default function Fita({ r, animar = true }) {
  // Um único momento orquestrado: os trechos crescem de 0 até o valor real ao montar.
  const [pronto, setPronto] = useState(!animar);
  useEffect(() => { if (!animar) return undefined; const id = requestAnimationFrame(() => setPronto(true)); return () => cancelAnimationFrame(id); }, [animar]);

  const renda = r.renda || 0;
  const fr = (v) => (renda > 0 ? Math.max(0, v) / renda : 0);
  const c = Math.min(1, fr(r.custos));
  const i = Math.min(1 - c, fr(r.paraInvestir));
  const s = Math.min(1 - c - i, fr(r.paraReserva));
  // trechos do dinheiro real, em fração da renda
  const trechos = [
    { cls: 'custos', a: 0, b: Math.min(c, REGRA.custos) },
    { cls: 'excesso', a: REGRA.custos, b: c },
    { cls: 'investir', a: c, b: c + i },
    { cls: 'reservar', a: c + i, b: c + i + s },
  ].filter((t) => t.b > t.a);

  return (
    <div className="fita" role="img" aria-label={`Custos usam ${Math.round(c * 100)}% da renda; o limite da regra é 50%.`}>
      {FAIXAS.map((f) => {
        const larg = f.fim - f.ini;
        const partes = trechos
          .map((t) => ({ ...t, a: Math.max(t.a, f.ini), b: Math.min(t.b, f.fim) }))
          .filter((t) => t.b > t.a);
        // o rótulo fica claro quando o começo da faixa está coberto por um trecho escuro
        const cobre = partes.find((t) => t.a <= f.ini + 0.001 && (t.b - f.ini) / larg > 0.22);
        return (
          <div key={f.k} className={'fita-faixa' + (cobre ? ' sobre-' + cobre.cls : '')}>
            {partes.map((t) => (
              <i key={t.cls} className={t.cls} style={{ left: ((t.a - f.ini) / larg) * 100 + '%', width: pronto ? ((t.b - t.a) / larg) * 100 + '%' : 0 }} />
            ))}
            <b>{f.rot}</b>
          </div>
        );
      })}
    </div>
  );
}
