// types/cart.types.ts

/**
 * ItemType: Tipagem unificada para o tipo de item no carrinho
 * 'product' = Produto do catálogo
 * 'service' = Serviço do catálogo
 * 'os' = Ordem de Serviço (conjunto de itens + serviços + mão de obra)
 */
export type ItemType = 'product' | 'service' | 'os';

export interface SaleItem {
  id: string | number;
  name: string;
  category: string;
  price: number;
  costPrice?: number; // Custo real do produto (para cálculo de margem)
  type: ItemType;
  stock?: number;
  sku?: string;
  unitOfMeasure?: string;
  status?: string;
  brand?: string;
  oemCode?: string;
  compatibility?: string;
  location?: string;
  pictureUrl?: string;
  barcode?: string;
  idUnidadeVenda?: number | null;
  fatorConversao?: number;
  podeVenderSemEstoque?: boolean;
  publicavel?: boolean;
}

import type { UnidadeCarrinho } from '../utils/precoCarrinho';

export interface CartItem extends SaleItem {
  // Modelo novo: unidades de venda com faixas, preço de tabela vigente e se o preço foi alterado à mão
  unidades?: UnidadeCarrinho[];
  precoTabela?: number;
  precoManual?: boolean;
  /** O operador aplicou o preço de atacado (não entra sozinho quando a quantidade alcança a faixa). */
  atacado?: boolean;
  quantity: number;
  type: ItemType; // Agora unificado
  osData?: any;
  originalPrice?: number; // Para descontos
  // Kit configurável: a linha tem chave própria (id), o item do catálogo vai em idItemCatalogo
  idItemCatalogo?: number;
  kitEscolhas?: import('../utils/kitPdv').EscolhaKitPdv[];
  kitPosicoes?: import('../utils/kitPdv').PosicaoKit[];
  ajusteKit?: number;   // diferença de preço por 1 kit (unidade base)
  kitResumo?: string;   // ex.: "BOMBA-2CV; FIO-4MM x80"
  /** Preço profissional: o cliente é de um grupo de preço com regra para este item */
  grupoPreco?: import('../utils/grupoPrecoPdv').GrupoPrecoLinha;
  /** Preço de tabela normal quando o do grupo está valendo (para mostrar a economia) */
  precoSemGrupo?: number;
  /** Preço do orçamento mantido (convertido "mantendo o preço"): o grupo não mexe */
  precoCongelado?: boolean;
}

/** Id do item no catálogo (a linha de kit configurável usa outra chave). */
export const idItemDaLinha = (item: { id: string | number; idItemCatalogo?: number }) => Number(item.idItemCatalogo ?? item.id);

/**
 * ✅ NOVO: CartItemOS
 * Interface específica para Ordem de Serviço no carrinho
 * Garante type safety e imutabilidade de OS
 */
export interface CartItemOS extends CartItem {
  type: 'os';
  quantity: 1;  // ✅ OS sempre tem quantidade 1 (imutável)
  osData: {
    osNumber: string;
    equipment: string;
    application: string;
    gauge: string;
    layers: string;
    finalLength: number;
    laborType: string;
    laborValue: number;
    customerName: string;
    technician: string;
    status: string;
    title: string;
    notes: string;
    items: CartItem[];
    services: CartItem[];
    productsTotal: number;
    servicesTotal: number;
    laborTotal: number;
    total: number;
    paid: number;           // ✅ NOVO: Valor já pago
    remaining: number;      // ✅ NOVO: Valor a pagar
    payments?: any[];       // ✅ NOVO: Histórico de pagamentos
  };
}

/**
 * ✅ NOVO: Guard Type para CartItemOS
 * Verifica se um CartItem é uma Ordem de Serviço
 */
export function isCartItemOS(item: CartItem): item is CartItemOS {
  return (
    item.type === 'os' &&
    item.osData?.osNumber !== undefined &&
    item.quantity === 1
  );
}

