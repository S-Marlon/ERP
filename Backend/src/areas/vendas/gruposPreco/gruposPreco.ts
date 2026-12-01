// Preço profissional (grupos de preço): cliente de um grupo (ex.: Bicicletaria) compra os produtos das regras do grupo
// com desconto sobre o preço de tabela (também no atacado, se a regra deixar), nunca abaixo do piso de margem.
// O preço do grupo vira o preço de tabela da linha: não conta como desconto (não pede a senha do limite).
// Regras puras, sem banco; o front tem a mesma conta em areas/vendas/pdv/utils/grupoPrecoPdv.ts.

export const ALVOS = ['TODOS', 'CATEGORIA', 'FAMILIA', 'TAG', 'ITEM'] as const;
export type AlvoRegra = typeof ALVOS[number];

/** Mais específica ganha: o item, depois a tag, a família, a categoria e por fim "todos". */
export const PRIORIDADE: Record<AlvoRegra, number> = { ITEM: 5, TAG: 4, FAMILIA: 3, CATEGORIA: 2, TODOS: 1 };

export interface RegraGrupo { idRegra?: number; alvo: AlvoRegra; idAlvo: number | null; desconto: number; aplicaAtacado: boolean }

/** De onde o item faz parte: família, categoria (com as categorias acima dela) e tags (dele e da família). */
export interface AlvosDoItem { idItem: number; idFamilia: number | null; categorias: number[]; tags: number[] }

export const regraAlcanca = (r: RegraGrupo, a: AlvosDoItem): boolean => {
  switch (r.alvo) {
    case 'TODOS': return true;
    case 'ITEM': return r.idAlvo === a.idItem;
    case 'FAMILIA': return r.idAlvo !== null && r.idAlvo === a.idFamilia;
    case 'CATEGORIA': return r.idAlvo !== null && a.categorias.includes(r.idAlvo);
    case 'TAG': return r.idAlvo !== null && a.tags.includes(r.idAlvo);
    default: return false;
  }
};

/** A regra que vale para o item: a mais específica; empate (duas tags), o maior desconto. */
export const regraDoItem = (regras: RegraGrupo[], alvos: AlvosDoItem): RegraGrupo | null =>
  regras.filter(r => r.desconto > 0 && regraAlcanca(r, alvos))
    .sort((a, b) => PRIORIDADE[b.alvo] - PRIORIDADE[a.alvo] || b.desconto - a.desconto)[0] ?? null;

/** Categoria e as de cima (pai, avô...), sem laço infinito se o cadastro tiver ciclo. */
export const categoriasAcima = (idCategoria: number | null, pai: Map<number, number | null>): number[] => {
  const lista: number[] = [];
  let atual = idCategoria;
  while (atual !== null && atual !== undefined && !lista.includes(atual)) {
    lista.push(atual);
    atual = pai.get(atual) ?? null;
  }
  return lista;
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Preço da linha para o grupo: tabela x (1 - desconto), arredondado no centavo, nunca abaixo do piso
 * (custo da unidade x markup mínimo x taxa). null quando o grupo não muda o preço (sem regra, atacado fora da regra,
 * ou o piso já é o preço de tabela).
 */
export const precoComGrupo = (p: {
  precoTabela: number; atacado: boolean; regra: RegraGrupo | null; piso: number | null;
}): { preco: number; limitado: boolean } | null => {
  if (!p.regra || !(p.precoTabela > 0)) return null;
  if (p.atacado && !p.regra.aplicaAtacado) return null;
  let preco = r2(p.precoTabela * (1 - p.regra.desconto));
  let limitado = false;
  if (p.piso !== null && p.piso > 0 && preco < p.piso) { preco = r2(p.piso); limitado = true; }
  if (preco >= p.precoTabela - 0.005) return null;
  return { preco, limitado };
};

/** Piso do preço por unidade de venda: custo da base x fator x markup mínimo x taxa embutida. */
export const pisoDoGrupo = (custoBase: number | null, fator: number, markupMinimo: number, fatorTaxa: number): number | null =>
  custoBase && custoBase > 0 && markupMinimo > 0 ? r2(custoBase * (fator || 1) * markupMinimo * (fatorTaxa || 1)) : null;
