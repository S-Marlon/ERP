// Textos do documento do orçamento: prazo de entrega (texto livre) e a descrição de cada seção (categoria), guardada
// como JSON {"Nome da categoria": "descrição"} em vendas_pedidos.descricoes_secoes. Puro, com teste.

export const LIMITE_PRAZO = 100;
export const LIMITE_DESCRICAO = 400;

/** Prazo de entrega: texto aparado e cortado na coluna (varchar 100); vazio = null ("a combinar" no documento). */
export const lerPrazoEntrega = (v: unknown): string | null => String(v ?? '').trim().slice(0, LIMITE_PRAZO) || null;

/** Descrições das seções: só pares texto → texto não vazios; JSON para gravar, ou null quando não há nenhuma. */
export const lerDescricoesSecoes = (v: unknown): string | null => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const limpo: Record<string, string> = {};
  for (const [k, texto] of Object.entries(v as Record<string, unknown>)) {
    const chave = String(k).trim().slice(0, 100);
    const valor = typeof texto === 'string' ? texto.trim().slice(0, LIMITE_DESCRICAO) : '';
    if (chave && valor) limpo[chave] = valor;
  }
  return Object.keys(limpo).length ? JSON.stringify(limpo) : null;
};

/** O que está gravado de volta para objeto (JSON inválido vira vazio). */
export const descricoesDoBanco = (v: unknown): Record<string, string> => {
  if (!v) return {};
  try {
    const o = JSON.parse(String(v));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch { return {}; }
};
