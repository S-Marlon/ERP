// Kit do núcleo: arredondamentos e conversões de número usados em controllers e regras (áreas e módulos).
// Dinheiro: arredondar por linha antes de somar; decimal(18,4) no banco.

/** Arredonda em 2 casas (dinheiro). O EPSILON evita o erro de ponto flutuante: 1,005 → 1,01. */
export const r2 = (v: number) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

/** Arredonda em 4 casas (custo unitário, fator, quantidade fracionada). */
export const r4 = (v: number) => Math.round((Number(v) + Number.EPSILON) * 10000) / 10000;

/** Texto com 4 casas para gravar em decimal(18,4) sem arredondamento do driver. */
export const f4 = (v: number) => Number(v || 0).toFixed(4);

/** Número ou null (coluna que aceita vazio): null/undefined continuam null. */
export const nulo = (v: unknown) => (v === null || v === undefined ? null : Number(v));
