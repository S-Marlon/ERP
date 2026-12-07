// Clientes: regras puras da alteração do cadastro (o que atualizar, incluir e tirar nas listas de endereços, e-mails e
// telefones; valores fixos das colunas ENUM, que sem STRICT viram '' em silêncio se vier um valor fora da lista).

export const TIPOS_ENDERECO = ['PRINCIPAL', 'COBRANCA', 'ENTREGA', 'COMERCIAL'] as const;
export const TIPOS_EMAIL = ['PESSOAL', 'FINANCEIRO', 'COMERCIAL'] as const;
export const TIPOS_TELEFONE = ['CELULAR', 'FIXO', 'WHATSAPP', 'RECADO'] as const;
export const STATUS_CLIENTE = ['ATIVO', 'INATIVO'] as const;

/** Valor da lista ou o padrão (primeiro da lista). */
export const daLista = <T extends string>(lista: readonly T[], v: unknown): T => {
  const x = String(v ?? '').trim().toUpperCase() as T;
  return lista.includes(x) ? x : lista[0];
};

/** Linhas que a tela mandou × as gravadas: com id conhecido atualiza, sem id (ou id de outro cliente) inclui,
 *  e as gravadas que não voltaram são tiradas (deleted_at). */
export const separarLinhas = <T>(existentes: number[], enviadas: T[], idDe: (l: T) => unknown) => {
  const ids = new Set(existentes);
  const atualizar: Array<{ id: number; linha: T }> = [];
  const inserir: T[] = [];
  for (const l of enviadas) {
    const id = Number(idDe(l));
    if (Number.isInteger(id) && id > 0 && ids.has(id) && !atualizar.some(a => a.id === id)) atualizar.push({ id, linha: l });
    else inserir.push(l);
  }
  const mantidos = new Set(atualizar.map(a => a.id));
  return { atualizar, inserir, remover: existentes.filter(id => !mantidos.has(id)) };
};

/** Linha vazia do formulário (sem o dado principal) não grava. */
export const linhasPreenchidas = <T>(lista: unknown, campo: keyof T): T[] =>
  (Array.isArray(lista) ? lista : []).filter(l => l && String((l as any)[campo] ?? '').trim() !== '') as T[];
