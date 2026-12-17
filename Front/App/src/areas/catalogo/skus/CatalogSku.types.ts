// ==========================================
// CATALOG SKU - TIPOS ADAPTADOS AO BANCO DE DADOS
// ==========================================

export interface SkuChildType {
  key: string;
  id_item: number;
  sku: string;
  variacao: string; // Mapeia para `descricao_variacao` do itens_core
  marca?: string;
  estoque: number;
  preco_venda: number;
  custo_gerencial: number;
  imagem_url?: string | null;
  /** A foto é a da família (o item não tem foto própria) */
  imagem_da_familia?: boolean;
  status: 'ATIVO' | 'INATIVO' | 'Esgotado' | 'Sem Estoque';
  // Unidade base (UN, PC, MT...) e se o preço vem das faixas (o do PDV)
  unidade?: string;
  temPrecoFaixa?: boolean;
  nome_item?: string;
  // Gatekeeper: pode ir para o PDV/canais? (motivos quando não)
  publicavel?: boolean;
  motivos_publicacao?: string[];
  // Fornecedores do item (vínculo da entrada de NF)
  fornecedores?: { id: number; nome: string }[];
  // Parceiro de consignação: dono da linha (marcado no item ou pela categoria) e a parte dele no saldo
  dono_parceiro?: { idParceiro: number; nome: string; origem: 'ITEM' | 'CATEGORIA' } | null;
  partes_parceiros?: { idParceiro: number; nome: string; quantidade: number }[];
}

export interface ItemParentType {
  key: string;
  id_item: number;
  tenant_id: number;
  sku: string;
  nome_item: string;
  tipo_recurso: string; // Ex: 'PRODUTO', 'INSUMO'
  status: 'ATIVO' | 'INATIVO';
  categoria_id: number | null;
  categoria?: string | null;
  familia?: string | null;
  familia_id: number | null;
  id_marca?: number | null;
  unidade?: string;
  skus: SkuChildType[];
}

export interface CreateProdutoPayload {
  tenant_id?: number;
  sku?: string;
  codItem?: string;
  nome?: string;
  nome_item?: string;
  tipo_recurso?: string;
  categoria_id?: number | null;
  familia_id?: number | null;
  id_marca?: number | null;
  estoque_inicial?: number;
  financeiro?: {
    preco_venda?: number;
    custo_gerencial?: number;
    margem_lucro?: number;
  };
  skus?: Partial<SkuChildType>[];
}

export interface UpdateProdutoPayload {
  nome_item?: string;
  sku?: string;
  status?: string;
  categoria_id?: number | null;
  familia_id?: number | null;
  id_marca?: number | null;
  preco_venda?: number;
  custo_gerencial?: number;
  skus?: Partial<SkuChildType>[];
  [key: string]: any;
}

export interface GenericProductAPIResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}