// Obras de poços › faixa escura da página: uma tela aberta (ex.: a obra) pode pôr o próprio cabeçalho na faixa, no lugar
// do título e das abas do grupo. A página guarda o lugar (o elemento) e esconde o título enquanto alguém usa a faixa.
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

let estado: { lugar: HTMLElement | null; usos: number; estreita: number | null } = { lugar: null, usos: 0, estreita: null };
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

/** A tela pede a faixa estreita: o título, a explicação e as abas ficam numa coluna à esquerda (fração da largura, ex.:
 *  7/24 = a coluna lg={7}) e a direita da faixa fica livre para o conteúdo que sobe (SobeAteAFaixa). */
export const useFaixaEstreita = (fracao: number | null) => {
  useEffect(() => {
    avisar({ estreita: fracao });
    return () => avisar({ estreita: null });
  }, [fracao]);
};

/** Sobe o conteúdo até o topo da faixa escura (ex.: a pré-visualização do documento ocupando o espaço vazio da direita).
 *  Mede a distância até a faixa e usa margem negativa; em tela estreita (colunas empilhadas) não sobe. Informa também a
 *  altura que sobra até o pé da janela (--p-livre), para o conteúdo caber sem rolar a página (só ele rola por dentro). */
export const SobeAteAFaixa: React.FC<{ children: React.ReactNode; folga?: number }> = ({ children, folga = 18 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const atual = useRef(0);
  const [sobe, setSobe] = useState(0);
  const [livre, setLivre] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const tema = el?.closest('.pocos-tema');
    const faixa = tema?.querySelector('.pocos-faixa') as HTMLElement | null;
    if (!el || !faixa) return;
    const medir = () => {
      const novo = window.innerWidth < 992 ? 0 : Math.max(0, Math.round(el.getBoundingClientRect().top + atual.current - faixa.getBoundingClientRect().top - folga));
      if (novo !== atual.current) { atual.current = novo; setSobe(novo); }
      // do topo do conteúdo (já subido) até o pé da janela, descontando o espaço de baixo da folha (12 + 48) e uma folga
      const topo = (window.innerWidth < 992 ? el.getBoundingClientRect().top : faixa.getBoundingClientRect().top + folga) + window.scrollY;
      setLivre(Math.max(420, Math.round(window.innerHeight - topo - 72)));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(faixa);
    const folha = el.closest('.p-folha'); if (folha) ro.observe(folha);
    window.addEventListener('resize', medir);
    return () => { ro.disconnect(); window.removeEventListener('resize', medir); };
  }, [folga]);
  return <div ref={ref} style={{ marginTop: -sobe, position: 'relative', zIndex: 2, ...(livre ? { '--p-livre': `${livre}px` } : {}) } as React.CSSProperties}>{children}</div>;
};
