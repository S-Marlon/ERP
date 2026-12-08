// API da precificação em lote (lista de precificação)
import { API_URL } from '../../../shared/api/config';
import { json, pedir } from '../../../shared/api/cliente';

export interface ResultadoLote { idItem: number; ok: boolean; erro?: string; faixas?: number }

export const salvarPrecosLote = async (itens: Array<{ idItem: number; custo: number | null; preco: number | null }>) => {
  return pedir<{ resultados: ResultadoLote[]; atualizados: number; taxaPercentual: number }>(
    `${API_URL}/api/catalogo/precos/lote?tenant_id=1`, json('POST', { itens }), 'Erro ao gravar os preços.');
};
