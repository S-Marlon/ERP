// PDV: a 1ª linha aparece primeiro. Nos rolamentos de um mesmo código (6202 FAG, 6202 GTOP...), o de 1ª linha vem
// antes e com a etiqueta "ofereça primeiro"; a 2ª linha vem depois, como alternativa para quem achar caro.
// Os outros produtos da página ficam onde estavam. Regras puras (sem fetch).

export interface ProdutoLinha { id: number; name: string; sku?: string; brand?: string; categoryId?: number | null }

/** Código do rolamento pelo nome padrão ("ROLAMENTO 6202-2RS/C3 | ..." → 6202; "ROLAMENTO UC207-20 | ..." → UC207-20). */
export const codigoDoRolamento = (p: Pick<ProdutoLinha, 'name' | 'sku'>): string => {
  const doNome = /^\s*ROLAMENTO\s+(UC\d{3}(?:-\d{1,2})?|[A-Z]{0,3}\d+)/i.exec(p.name || '');
  if (doNome) return doNome[1].toUpperCase();
  return String(p.sku || '').split('/')[0].split('-')[0].toUpperCase();
};

/**
 * Reordena só as posições ocupadas por rolamentos com linha: agrupa pelo código (na ordem em que o código apareceu)
 * e, dentro dele, 1ª linha antes da 2ª. Os demais produtos não saem do lugar.
 */
export const ordenarPorLinha = <T extends ProdutoLinha>(lista: T[], linhaDe: (p: T) => 1 | 2 | null): T[] => {
  const posicoes = lista.map((_, i) => i).filter(i => linhaDe(lista[i]) !== null);
  if (posicoes.length < 2) return lista;
  const rolamentos = posicoes.map(i => lista[i]);
  const ordemCodigo = new Map<string, number>();
  for (const p of rolamentos) {
    const c = codigoDoRolamento(p);
    if (!ordemCodigo.has(c)) ordemCodigo.set(c, ordemCodigo.size);
  }
  const ordenados = rolamentos
    .map((p, k) => ({ p, k }))
    .sort((a, b) => ordemCodigo.get(codigoDoRolamento(a.p))! - ordemCodigo.get(codigoDoRolamento(b.p))!
      || (linhaDe(a.p) ?? 9) - (linhaDe(b.p) ?? 9) || a.k - b.k)
    .map(x => x.p);
  const saida = [...lista];
  posicoes.forEach((i, k) => { saida[i] = ordenados[k]; });
  return saida;
};

/** Linha do produto: só rolamento (subcategoria do módulo) de marca com linha definida. */
export const linhaDoProduto = (p: ProdutoLinha, subcategorias: Set<number>, linhaPorMarca: Map<string, 1 | 2>): 1 | 2 | null => {
  if (!p.categoryId || !subcategorias.has(Number(p.categoryId))) return null;
  return linhaPorMarca.get(String(p.brand || '').trim().toUpperCase()) ?? null;
};

export const ETIQUETAS_LINHA = {
  1: { texto: '1ª linha · ofereça primeiro', cor: 'blue', dica: 'Marca de 1ª linha: ofereça este primeiro. Se o cliente achar caro, a 2ª linha do mesmo código é a alternativa.' },
  2: { texto: '2ª linha · alternativa', cor: 'default', dica: 'Ofereça só se o cliente achar a 1ª linha cara.' },
} as const;
