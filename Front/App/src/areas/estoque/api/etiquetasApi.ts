// Dados para etiquetas: mesmo preço/unidade/GTIN do PDV (modelo novo)
import { API_URL } from '../../../shared/api/config';
import { json, pedir } from '../../../shared/api/cliente';
const PDV = `${API_URL}/api/vendas/pdv`;

export interface ItemEtiquetaApi {
  id: number;
  sku: string;
  name: string;
  barcode: string;
  unitOfMeasure: string;
  salePrice: number;
  origemPreco: 'FAIXA' | 'CADASTRO' | 'SEM_PRECO';
  location: string;
  category: string;
  currentStock: number;
  publicavel: boolean;
  atacado: { quantidadeMinima: number; preco: number } | null;
  /** Todas as faixas de atacado da unidade (cartaz A4); a busca não traz */
  atacadoFaixas?: Array<{ quantidadeMinima: number; quantidadeMaxima: number | null; preco: number }>;
  pictureUrl?: string | null;
  brand?: string;
}

export const getDadosEtiquetas = async (ids: number[]): Promise<ItemEtiquetaApi[]> => {
  if (ids.length === 0) return [];
  const d = await pedir<any>(`${PDV}/etiquetas?ids=${ids.join(',')}`, undefined, 'Erro ao carregar os dados das etiquetas.');
  return d.data || [];
};

// Busca de itens para incluir na fila (inclui os não publicáveis: etiqueta não depende de publicação)
export const buscarItensEtiqueta = async (termo: string): Promise<ItemEtiquetaApi[]> => {
  const p = new URLSearchParams({ query: termo, limit: '20', incluirNaoPublicaveis: 'true' });
  const d = await pedir<any>(`${PDV}/itens?${p.toString()}`, undefined, 'Erro ao buscar itens.');
  return d.data || [];
};

// ---------------------------------------------------------------- Etiquetas de gôndola (última impressa x preço atual)
const ESTOQUE = `${API_URL}/api/estoque/etiquetas`;

export interface EtiquetaDesatualizada {
  idItem: number; sku: string; nome: string; unidade: string | null; precoAtual: number;
  precoImpresso: number | null; unidadeImpressa: string | null; impressoEm: string | null;
  motivo: 'PRECO_MUDOU' | 'UNIDADE_MUDOU' | 'SEM_ETIQUETA';
}

/** Guarda o preço que está na gôndola (ao confirmar a impressão ou ao marcar como já etiquetado). */
export const registrarEtiquetasImpressas = async (itens: Array<{ idItem: number; unidade: string; preco: number }>, operador: string) => {
  return pedir<{ registradas: number }>(`${ESTOQUE}/impressas`, json('POST', { itens, operador }), 'Erro ao registrar as etiquetas.');
};

export const getEtiquetasDesatualizadas = async (): Promise<EtiquetaDesatualizada[]> => {
  const d = await pedir<any>(`${ESTOQUE}/desatualizadas`, undefined, 'Erro ao carregar as etiquetas desatualizadas.');
  return d.itens || [];
};
