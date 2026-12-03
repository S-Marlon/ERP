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

/** Desenha os filhos na faixa escura da página (no lugar do título e das abas do grupo). */
export const NaFaixa: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lugar } = useFaixaPocos();
  useEffect(() => {
    avisar({ usos: estado.usos + 1 });
    return () => avisar({ usos: Math.max(0, estado.usos - 1) });
  }, []);
  return lugar ? createPortal(children, lugar) : null;
};
