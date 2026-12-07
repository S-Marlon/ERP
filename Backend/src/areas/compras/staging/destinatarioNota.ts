// Destinatário da nota de entrada e quem pagou a compra.
// Nota emitida para o CPF do sócio ou para o CPF/CNPJ de terceiro (comum em compra pelo Mercado Livre): o operador diz
// quem pagou. LOJA = normal; SOCIO = o sócio pagou (aporte, ou a loja reembolsa); TERCEIRO = outra pessoa pagou e a loja
// reembolsa. Se a mercadoria é do terceiro, é consignação (dono da nota), não daqui.
// Colunas: importacoes_lotes.pagamento_origem / pagamento_nome.

export const ORIGENS_PAGAMENTO = ['LOJA', 'SOCIO', 'TERCEIRO'] as const;
export type OrigemPagamento = typeof ORIGENS_PAGAMENTO[number];

export const PREFIXO_DISPENSA_PAGAMENTO = 'Paga por';

export class ErroPagamentoNota extends Error { constructor(m: string, public status = 400) { super(m); } }

export interface Destinatario { tipo: 'CPF' | 'CNPJ'; documento: string; nome: string | null }

const digitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** <dest> do XML da NF-e: CPF ou CNPJ e o nome. Sem <dest> (ou sem documento) = null. */
export const destinatarioDoXml = (xml: string | null | undefined): Destinatario | null => {
  const bloco = /<dest>([\s\S]*?)<\/dest>/.exec(String(xml || ''))?.[1];
  if (!bloco) return null;
  const doc = /<(CNPJ|CPF)>\s*([\d.\-/]+)\s*<\/\1>/.exec(bloco);
  if (!doc) return null;
  const nome = /<xNome>([\s\S]*?)<\/xNome>/.exec(bloco)?.[1]?.trim() || null;
  return { tipo: doc[1] as 'CPF' | 'CNPJ', documento: digitos(doc[2]), nome };
};

/** É da loja quando é um dos CNPJs da empresa (matriz ou filial: mesma raiz de 8 números). Sem CNPJ cadastrado = não sabe (null). */
export const destinatarioEhDaLoja = (dest: Destinatario | null, cnpjsLoja: string[]): boolean | null => {
  const lojas = cnpjsLoja.map(digitos).filter(c => c.length === 14);
  if (!dest || !lojas.length) return null;
  if (dest.tipo !== 'CNPJ') return false;
  return lojas.some(c => c.slice(0, 8) === dest.documento.slice(0, 8));
};

export interface PagamentoNota { origem: OrigemPagamento; nome: string | null; reembolsar: boolean }

/** Confere o que veio da tela. Sócio e terceiro precisam do nome; terceiro sempre é reembolsado. */
export const lerPagamento = (b: any): PagamentoNota => {
  const origem = String(b?.origem || '').trim().toUpperCase();
  if (!(ORIGENS_PAGAMENTO as readonly string[]).includes(origem)) throw new ErroPagamentoNota('Informe quem pagou: a loja, o sócio ou um terceiro.');
  if (origem === 'LOJA') return { origem: 'LOJA', nome: null, reembolsar: false };
  const nome = String(b?.nome || '').trim().slice(0, 100);
  if (nome.length < 2) throw new ErroPagamentoNota(origem === 'SOCIO' ? 'Informe o nome do sócio que pagou.' : 'Informe o nome de quem pagou.');
  return { origem: origem as OrigemPagamento, nome, reembolsar: origem === 'TERCEIRO' ? true : Boolean(b?.reembolsar) };
};

/** Motivo gravado na dispensa da cobrança do fornecedor (sócio pagou como aporte, sem reembolso). */
export const motivoDispensaPagamento = (p: PagamentoNota) =>
  `${PREFIXO_DISPENSA_PAGAMENTO} ${p.origem === 'SOCIO' ? 'sócio' : 'terceiro'} ${p.nome}: aporte, sem conta a pagar`.slice(0, 220);

/** Descrição da conta a pagar de reembolso (para quem pagou a nota). */
export const descricaoReembolso = (numeroNf: string | null, emitente: string | null, nome: string) =>
  `Reembolso a ${nome} - NF ${numeroNf || 's/n'}${emitente ? ` - ${emitente}` : ''}`.slice(0, 150);
