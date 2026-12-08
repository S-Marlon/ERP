// API do configurador de vendas (unidades de venda, faixas de preço e custo gerencial)
import { API_URL } from '../../../shared/api/config';
import { json, pedir } from '../../../shared/api/cliente';
const API_BASE_URL = `${API_URL}/api/catalogo`;

export interface UnidadeVendaApi {
  sigla: string;
  descricao: string | null;
  fator: number;
  is_base: boolean;
  configurada: boolean;
  nome_exibicao: string | null;
  gtin: string | null;
  permite_venda: boolean;
  permite_atacado: boolean;
  markup_varejo: number | null;
  padrao_pdv: boolean;
}

export interface FaixaPrecoApi {
  sigla: string;
  tipo_faixa: 'VAREJO' | 'ATACADO';
  ordem: number;
  quantidade_minima: number;
  quantidade_maxima: number | null;
  markup: number;
  preco_unitario: number;
  // Taxa da maquininha com que o preço foi calculado (null = preço anterior a esse registro)
  taxa_embutida?: number | null;
}

export interface CustosApi {
  defasado: boolean;
  custoGerencial: number | null;
  custoMedio: number | null;
  ultimoCusto: number | null;
  variacaoUltimoPct: number | null;
  variacaoMedioPct: number | null;
  quantidadeAtual: number;
}

export interface ConfigVendasApi {
  item: { id_item: number; sku: string; nome: string; tipo_recurso: string; sigla_base: string | null; descricao_base: string | null };
  custos: CustosApi;
  unidades: UnidadeVendaApi[];
  faixas: FaixaPrecoApi[];
}

export interface SalvarConfigPayload {
  custo_gerencial: number;
  unidades: Array<{
    sigla: string;
    descricao: string;
    fator: number;
    is_base: boolean;
    nome_exibicao: string | null;
    gtin: string | null;
    permite_venda: boolean;
    permite_atacado: boolean;
    markup_varejo: number;
    padrao_pdv: boolean;
  }>;
  faixas: Array<Omit<FaixaPrecoApi, 'tipo_faixa'> & { tipo_faixa: 'VAREJO' | 'ATACADO' }>;
}

export interface ItemBusca {
  id: number;
  sku: string;
  name: string;
  unitOfMeasure: string;
}

// o backend também pode responder 200 com success: false
const tratar = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const data = await pedir<any>(url, init, 'Erro na comunicação com o servidor.');
  if (data?.success === false) throw new Error(data.error || 'Erro na comunicação com o servidor.');
  return data;
};

export const buscarItens = async (termo: string, tenantId = 1, signal?: AbortSignal): Promise<ItemBusca[]> => {
  return tratar(`${API_BASE_URL}/produtos/search?tenant_id=${tenantId}&term=${encodeURIComponent(termo)}`, { signal });
};

export const carregarConfigVendas = async (idItem: number, tenantId = 1): Promise<ConfigVendasApi> =>
  tratar(`${API_BASE_URL}/itens/${idItem}/config-vendas?tenant_id=${tenantId}`);

export const salvarConfigVendas = async (idItem: number, payload: SalvarConfigPayload, tenantId = 1): Promise<ConfigVendasApi> =>
  tratar(`${API_BASE_URL}/itens/${idItem}/config-vendas?tenant_id=${tenantId}`, json('PUT', payload));

export const atualizarCustoGerencial = async (idItem: number, custo: number, tenantId = 1): Promise<ConfigVendasApi & { message: string }> =>
  tratar(`${API_BASE_URL}/itens/${idItem}/custo-gerencial?tenant_id=${tenantId}`, json('POST', { custo_gerencial: custo }));
