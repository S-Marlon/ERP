// Classificação do fornecedor: regular (padrão), ocasional (comprou uma vez, nota avulsa) e e-commerce (vendedor de loja
// virtual, ex.: Mercado Livre). Ocasional e e-commerce ficam fora da lista padrão e da compra inteligente.

export type ClassificacaoFornecedor = 'REGULAR' | 'OCASIONAL' | 'ECOMMERCE';

export interface InfoClassificacao {
  classificacao: ClassificacaoFornecedor;
  canal: string | null;
  classificadoPor?: string | null;
  classificadoEm?: string | null;
  /** Notas aprovadas nos últimos 12 meses. */
  compras12m?: number;
  /** Não é regular e já comprou 3 vezes em 12 meses. */
  sugerirRegular?: boolean;
}

export const CLASSIFICACOES: Record<ClassificacaoFornecedor, { rotulo: string; cor: string; explica: string }> = {
  REGULAR: { rotulo: 'Regular', cor: 'blue', explica: 'Compramos sempre: aparece na lista, na compra inteligente e nos pedidos.' },
  OCASIONAL: { rotulo: 'Ocasional', cor: 'default', explica: 'Compra de vez em quando: fica fora da lista padrão e da compra inteligente.' },
  ECOMMERCE: { rotulo: 'E-commerce', cor: 'orange', explica: 'Vendedor de loja virtual (Mercado Livre, Shopee...): já pago no canal, a nota não gera conta a pagar.' },
};

export const CANAIS_SUGERIDOS = ['Mercado Livre', 'Shopee', 'Amazon', 'Magalu'];

export const rotuloClassificacao = (c: Pick<InfoClassificacao, 'classificacao' | 'canal'>) =>
  c.classificacao === 'ECOMMERCE' && c.canal ? `E-commerce · ${c.canal}` : CLASSIFICACOES[c.classificacao]?.rotulo || 'Regular';

export type FiltroClassificacao = 'REGULARES' | 'OUTROS' | 'TODOS';

export const passaNoFiltro = (c: ClassificacaoFornecedor | undefined, filtro: FiltroClassificacao) =>
  filtro === 'TODOS' || (filtro === 'REGULARES' ? (c || 'REGULAR') === 'REGULAR' : (c || 'REGULAR') !== 'REGULAR');

export const contarPorFiltro = (lista: Array<{ classificacao?: ClassificacaoFornecedor }>) => ({
  REGULARES: lista.filter(f => passaNoFiltro(f.classificacao, 'REGULARES')).length,
  OUTROS: lista.filter(f => passaNoFiltro(f.classificacao, 'OUTROS')).length,
  TODOS: lista.length,
});
