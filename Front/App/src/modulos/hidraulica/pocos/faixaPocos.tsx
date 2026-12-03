// Obras de poços › faixa escura da página: uma tela aberta (ex.: a obra) pode pôr o próprio cabeçalho na faixa, no lugar
// do título e das abas do grupo. A página guarda o lugar (o elemento) e esconde o título enquanto alguém usa a faixa.
import React, { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

let estado: { lugar: HTMLElement | null; usos: number } = { lugar: null, usos: 0 };
const ouvintes = new Set<() => void>();
const avisar = (novo: Partial<typeof estado>) => { estado = { ...estado, ...novo }; ouvintes.forEach(f => f()); };

export const faixaPocos = {
  get: () => estado,
  assinar: (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  /** A página informa onde fica o lugar na faixa (ref callback). */
  definirLugar: (el: HTMLElement | null) => { if (el !== estado.lugar) avisar({ lugar: el }); },
};
export const useFaixaPocos = () => useSyncExternalStore(faixaPocos.assinar, faixaPocos.get);

/** Desenha os filhos na faixa escura da página. Com substituir (padrão), no lugar do título e das abas do grupo (ex.: o
 *  cabeçalho da obra); sem, abaixo deles (as abas internas e os números de uma tela). */
export const NaFaixa: React.FC<{ children: React.ReactNode; substituir?: boolean }> = ({ children, substituir = true }) => {
  const { lugar } = useFaixaPocos();
  useEffect(() => {
    if (!substituir) return;
    avisar({ usos: estado.usos + 1 });
    return () => avisar({ usos: Math.max(0, estado.usos - 1) });
  }, [substituir]);
  return lugar ? createPortal(children, lugar) : null;
};

/** As vistas internas de uma tela (ex.: Contatos · Pendências · Indicadores) como abas na faixa, abaixo do título. */
export function AbasNaFaixa<T extends string | number>({ opcoes, valor, onChange }: {
  opcoes: { valor: T; rotulo: React.ReactNode; conta?: number; dica?: string }[]; valor: T; onChange: (v: T) => void;
}) {
  return (
    <NaFaixa substituir={false}>
      <div className="p-partes"><div className="p-fase-abas">
        {opcoes.map(o => (
          <button key={String(o.valor)} type="button" title={o.dica} onClick={() => onChange(o.valor)} className={`p-parte${o.valor === valor ? ' ativa' : ''}`}>
            {o.rotulo}{!!o.conta && <span className="p-conta" style={{ background: '#dc2626' }}>{o.conta}</span>}
          </button>
        ))}
      </div></div>
    </NaFaixa>
  );
}

export interface NumeroFaixa { chave: string; rotulo: string; valor: React.ReactNode; det?: React.ReactNode; estado?: '' | 'ok' | 'ruim'; onClick?: () => void }
/** Os números principais de uma tela na faixa (como os da Central), abaixo do título e das abas. */
export const NumerosNaFaixa: React.FC<{ numeros: NumeroFaixa[] }> = ({ numeros }) => (
  <NaFaixa substituir={false}>
    <div className="p-kpis" style={{ '--p-colunas': Math.min(Math.max(numeros.length, 1), 5) } as React.CSSProperties}>
      {numeros.map(n => (
        <div key={n.chave} className="p-kpi" onClick={n.onClick} role={n.onClick ? 'button' : undefined} style={n.onClick ? undefined : { cursor: 'default' }}>
          <div className="p-rotulo">{n.rotulo}</div><div className="p-v p-num">{n.valor}</div>{n.det && <div className={`p-det ${n.estado || ''}`}>{n.det}</div>}
        </div>
      ))}
    </div>
  </NaFaixa>
);
