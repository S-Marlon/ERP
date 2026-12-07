// Classificação do fornecedor (coluna pessoas_papeis_atribuido.classificacao, só no papel FORNECEDOR):
// REGULAR (NULL também é regular), OCASIONAL (comprou uma vez, nota avulsa) e ECOMMERCE (vendedor de loja virtual,
// ex.: Mercado Livre). Ocasional e e-commerce ficam fora da lista padrão de Fornecedores e da compra inteligente, para
// não encher o sistema de fornecedor que não compramos de verdade.

export const CLASSIFICACOES = ['REGULAR', 'OCASIONAL', 'ECOMMERCE'] as const;
export type Classificacao = typeof CLASSIFICACOES[number];

/** Compras (notas aprovadas) em 12 meses para sugerir "tornar regular". */
export const COMPRAS_PARA_REGULAR = 3;

export const CANAIS_SUGERIDOS = ['Mercado Livre', 'Shopee', 'Amazon', 'Magalu'];

export class ErroClassificacao extends Error { status = 400; }

/** Classificação gravada (NULL = regular). */
export const ehRegular = (c: string | null | undefined) => !c || String(c).toUpperCase() === 'REGULAR';

/** Confere o que veio da tela. Vazio = REGULAR; canal só vale para e-commerce. */
export const lerClassificacao = (classificacao: unknown, canal?: unknown): { classificacao: Classificacao; canal: string | null } => {
  const c = String(classificacao ?? '').trim().toUpperCase().replace(/[\s-]/g, '') || 'REGULAR';
  if (!(CLASSIFICACOES as readonly string[]).includes(c)) {
    throw new ErroClassificacao('Classificação inválida: use regular, ocasional ou e-commerce.');
  }
  const nomeCanal = String(canal ?? '').trim().slice(0, 60) || null;
  return { classificacao: c as Classificacao, canal: c === 'ECOMMERCE' ? nomeCanal : null };
};

/** Sugere tornar regular quem não é regular e já comprou COMPRAS_PARA_REGULAR vezes em 12 meses. */
export const sugerirTornarRegular = (classificacao: string | null | undefined, compras12m: number) =>
  !ehRegular(classificacao) && compras12m >= COMPRAS_PARA_REGULAR;

/** Motivo da dispensa da cobrança de nota de e-commerce (a compra já foi paga no canal). */
export const motivoDispensaEcommerce = (canal: string | null | undefined) =>
  `Compra em e-commerce (${String(canal || '').trim() || 'loja virtual'}): paga no canal`.slice(0, 220);

export const PREFIXO_DISPENSA_ECOMMERCE = 'Compra em e-commerce';
