// Tela Início personalizável: regras puras do layout (quais cartões, em que ordem e tamanho, e os atalhos).
// Prioridade: o que o usuário guardou > o padrão da empresa (ADM) > o padrão do código. Cartão que deixou de existir
// (módulo desligado) some; cartão novo (módulo ligado depois) entra no fim, visível. Ver docs/plano-inicio.md.
import type { Pacote } from '../../shared/core/empresa/pacotes';

export type Tamanho = 'DESTAQUE' | 'NORMAL' | 'COMPACTO';
export interface CartaoLayout { id: string; tamanho: Tamanho; visivel: boolean }
export interface LayoutInicio { cartoes: CartaoLayout[]; atalhos: string[] }

/** O que o código sabe de cada cartão para montar o padrão. */
export interface PadraoCartao { id: string; ordem: number; tamanho: Tamanho; pacotes?: Pacote[] }

export const TAMANHOS: Array<{ valor: Tamanho; rotulo: string }> = [
  { valor: 'DESTAQUE', rotulo: 'Destaque' }, { valor: 'NORMAL', rotulo: 'Normal' }, { valor: 'COMPACTO', rotulo: 'Compacto' },
];

/** Colunas (de 24) do cartão em tela larga: destaque ocupa a linha, normal meia, compacto um terço. */
export const colunasDoTamanho = (t: Tamanho) => (t === 'DESTAQUE' ? { xs: 24 } : t === 'NORMAL' ? { xs: 24, lg: 12 } : { xs: 24, md: 12, xl: 8 });

/** Cartões que existem nesta empresa (pacote) entre os conhecidos. */
export const cartoesDoPacote = <T extends PadraoCartao>(cartoes: T[], pacote: Pacote): T[] =>
  cartoes.filter(c => !c.pacotes || c.pacotes.includes(pacote));

export const layoutPadrao = (disponiveis: PadraoCartao[], atalhos: string[]): LayoutInicio => ({
  cartoes: [...disponiveis].sort((a, b) => a.ordem - b.ordem).map(c => ({ id: c.id, tamanho: c.tamanho, visivel: true })),
  atalhos: [...atalhos],
});

/** Junta um layout guardado com os cartões que existem agora. */
export const ajustarLayout = (salvo: LayoutInicio, disponiveis: PadraoCartao[], rotasValidas?: Set<string>): LayoutInicio => {
  const existe = new Map(disponiveis.map(c => [c.id, c]));
  const vistos = new Set<string>();
  const cartoes: CartaoLayout[] = [];
  for (const c of salvo.cartoes) {
    if (!existe.has(c.id) || vistos.has(c.id)) continue;
    vistos.add(c.id);
    cartoes.push({ id: c.id, tamanho: c.tamanho, visivel: c.visivel });
  }
  for (const c of [...disponiveis].sort((a, b) => a.ordem - b.ordem)) {
    if (!vistos.has(c.id)) cartoes.push({ id: c.id, tamanho: c.tamanho, visivel: true });
  }
  const atalhos = rotasValidas ? salvo.atalhos.filter(a => rotasValidas.has(a)) : [...salvo.atalhos];
  return { cartoes, atalhos };
};

export type OrigemLayout = 'USUARIO' | 'EMPRESA' | 'PADRAO';

export const montarLayout = (
  disponiveis: PadraoCartao[], atalhosPadrao: string[],
  doUsuario: LayoutInicio | null, daEmpresa: LayoutInicio | null, rotasValidas?: Set<string>,
): { layout: LayoutInicio; origem: OrigemLayout } => {
  if (doUsuario) return { layout: ajustarLayout(doUsuario, disponiveis, rotasValidas), origem: 'USUARIO' };
  if (daEmpresa) return { layout: ajustarLayout(daEmpresa, disponiveis, rotasValidas), origem: 'EMPRESA' };
  const padrao = layoutPadrao(disponiveis, atalhosPadrao);
  return { layout: ajustarLayout(padrao, disponiveis, rotasValidas), origem: 'PADRAO' };
};

// Edição no modo Personalizar (devolvem um layout novo)
export const moverCartao = (l: LayoutInicio, id: string, delta: -1 | 1): LayoutInicio => {
  const i = l.cartoes.findIndex(c => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= l.cartoes.length) return l;
  const cartoes = [...l.cartoes];
  [cartoes[i], cartoes[j]] = [cartoes[j], cartoes[i]];
  return { ...l, cartoes };
};

export const mudarCartao = (l: LayoutInicio, id: string, mudar: Partial<Omit<CartaoLayout, 'id'>>): LayoutInicio =>
  ({ ...l, cartoes: l.cartoes.map(c => (c.id === id ? { ...c, ...mudar } : c)) });

export const mesmoLayout = (a: LayoutInicio, b: LayoutInicio) => JSON.stringify(a) === JSON.stringify(b);

/** Lê o layout que veio do servidor (null se não houver ou vier estragado). */
export const lerLayoutSalvo = (v: unknown): LayoutInicio | null => {
  if (!v || typeof v !== 'object' || !Array.isArray((v as any).cartoes)) return null;
  const tam = (x: unknown): Tamanho => (x === 'DESTAQUE' || x === 'COMPACTO' ? x : 'NORMAL');
  return {
    cartoes: ((v as any).cartoes as any[]).filter(c => typeof c?.id === 'string').map(c => ({ id: c.id, tamanho: tam(c.tamanho), visivel: c.visivel !== false })),
    atalhos: Array.isArray((v as any).atalhos) ? ((v as any).atalhos as unknown[]).filter((a): a is string => typeof a === 'string') : [],
  };
};
