// Pré-definições da fila de notas: valem para toda nota aberta pela fila (abrir, próxima, registrar todas).
// - itens: CONFERIR (normal), PATRIMONIO ou ALMOXARIFADO: as linhas sem vínculo já entram como ativo/consumo,
//   cadastradas com os dados da nota (sem SKU nem família), e a conferência é só item e quantidade (entrada rápida);
// - fornecedor: emitente sem cadastro já é cadastrado com a classificação escolhida (ou pergunta, como sempre).
import type { ClassificacaoFornecedor } from '../../../parceiros/fornecedores/classificacaoFornecedor';

export type DestinoItensFila = 'CONFERIR' | 'PATRIMONIO' | 'ALMOXARIFADO';
export type FornecedorNovoFila = 'PERGUNTAR' | ClassificacaoFornecedor;

export interface PredefinicoesFila {
  itens: DestinoItensFila;
  fornecedor: FornecedorNovoFila;
  canal: string | null;
}

export const PREDEFINICOES_PADRAO: PredefinicoesFila = { itens: 'CONFERIR', fornecedor: 'PERGUNTAR', canal: null };

export const DESTINOS_ITENS: Record<DestinoItensFila, { rotulo: string; explica: string }> = {
  CONFERIR: { rotulo: 'Conferir normal', explica: 'Cada item é vinculado ou cadastrado como sempre (produto de venda).' },
  PATRIMONIO: { rotulo: 'Patrimônio', explica: 'Itens novos entram como ativo com os dados da nota; você só confere item e quantidade.' },
  ALMOXARIFADO: { rotulo: 'Almoxarifado', explica: 'Itens novos entram como consumo interno com os dados da nota; você só confere item e quantidade.' },
};

export const FORNECEDOR_NOVO: Record<FornecedorNovoFila, string> = {
  PERGUNTAR: 'Perguntar (cadastro normal)',
  REGULAR: 'Cadastrar como regular',
  OCASIONAL: 'Cadastrar como ocasional',
  ECOMMERCE: 'Cadastrar como e-commerce',
};

/** Tipo do item para o destino (null = conferir normal). */
export const tipoDoDestino = (d: DestinoItensFila | null | undefined): 'ATIVO' | 'CONSUMO' | null =>
  d === 'PATRIMONIO' ? 'ATIVO' : d === 'ALMOXARIFADO' ? 'CONSUMO' : null;

export const temPredefinicao = (p: PredefinicoesFila) => p.itens !== 'CONFERIR' || p.fornecedor !== 'PERGUNTAR';

/** Etiquetas do que está valendo (para o cartão da fila). */
export const resumoPredefinicoes = (p: PredefinicoesFila): string[] => [
  ...(p.itens !== 'CONFERIR' ? [`Itens: ${DESTINOS_ITENS[p.itens].rotulo}`] : []),
  ...(p.fornecedor !== 'PERGUNTAR'
    ? [`Fornecedor novo: ${p.fornecedor === 'ECOMMERCE' ? `e-commerce${p.canal ? ` (${p.canal})` : ''}` : p.fornecedor === 'OCASIONAL' ? 'ocasional' : 'regular'}`]
    : []),
];

/** Lê o que ficou guardado (aba do navegador), ignorando valor estranho. */
export const lerPredefinicoes = (texto: string | null): PredefinicoesFila => {
  try {
    const v = JSON.parse(texto || 'null');
    return {
      itens: ['CONFERIR', 'PATRIMONIO', 'ALMOXARIFADO'].includes(v?.itens) ? v.itens : 'CONFERIR',
      fornecedor: ['PERGUNTAR', 'REGULAR', 'OCASIONAL', 'ECOMMERCE'].includes(v?.fornecedor) ? v.fornecedor : 'PERGUNTAR',
      canal: v?.fornecedor === 'ECOMMERCE' && typeof v?.canal === 'string' && v.canal.trim() ? v.canal.trim().slice(0, 60) : null,
    };
  } catch {
    return PREDEFINICOES_PADRAO;
  }
};
