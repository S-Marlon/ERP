import { API_URL } from '../../../shared/api/config';
import { 
  Categoria, 
  CreateCategoryPayload, 
  UpdateCategoryPayload, 
  CreateAtributoRapidoPayload, 
  AtributoGlobalResponse 
} from './CategoryManager.types';
import { pedir } from '../../../shared/api/cliente';

const API_BASE_URL = `${API_URL}/api/catalogo`;

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
};

// ----------------------
// MAPPERS (Transformadores de Dados)
// ----------------------

export const mapBackendToCategoria = (backendData: any): Categoria => ({
  id: String(backendData.id),
  tenantId: Number(backendData.tenant_id),
  nome: backendData.nome,
  slug: backendData.slug,
  descricao: backendData.descricao || '',
  parentId: backendData.categoria_pai_id ? String(backendData.categoria_pai_id) : null,
  ativa: Boolean(backendData.ativa),
  percentualMargemSugerida: backendData.margem_sugerida !== null ? Number(backendData.margem_sugerida) : null,
  modoExibicao: backendData.modo_exibicao || 'grade',
  etiquetaGondola: backendData.etiqueta_gondola === null || backendData.etiqueta_gondola === undefined ? null : Boolean(backendData.etiqueta_gondola),
  ordem: Number(backendData.ordem || 0),
  qtdFamilias: Number(backendData.qtd_familias || 0),
  qtdProdutos: Number(backendData.qtd_produtos || 0),
  atributosHeranca: Array.isArray(backendData.atributosHeranca) 
    ? backendData.atributosHeranca.map((attr: any) => ({
        id: String(attr.id || attr.atributo_id),
        nome: attr.nome,
        tipoDado: attr.tipoDado || attr.tipo_dado || 'texto',
        sufixo: attr.sufixo,
        formatoSufixo: attr.formatoSufixo || '',
        unidadeSimbolo: attr.unidadeSimbolo || '',
        unidade_id: attr.unidade_id ? String(attr.unidade_id) : null,
        escopoComercial: attr.escopoComercial || attr.escopo_comercial || 'ficha',
        obrigatorio: Boolean(attr.obrigatorio),
        pesquisavel: Boolean(attr.pesquisavel),
        ordem: Number(attr.ordem || 0),
        herdar: attr.herdar !== false,
        bloqueado: Boolean(attr.bloqueado),
        retransmitir: attr.retransmitir !== false,
        sobrescreve: Boolean(attr.sobrescreve),
        exemplos: attr.exemplos || ''
      }))
    : [],
  seo: backendData.seo ? (typeof backendData.seo === 'string' ? JSON.parse(backendData.seo) : backendData.seo) : {},
  integracoes: backendData.integracoes ? (typeof backendData.integracoes === 'string' ? JSON.parse(backendData.integracoes) : backendData.integracoes) : {},
});

export const mapPayloadToBackend = (data: UpdateCategoryPayload) => {
  const payload: any = {
    nome: data.nome,
    categoria_pai_id: data.parentId,
    ativa: data.ativa,
    margem_sugerida: data.percentualMargemSugerida,
    modo_exibicao: data.modoExibicao,
    etiqueta_gondola: data.etiquetaGondola,
    descricao: data.descricao,
    seo: data.seo ? JSON.stringify(data.seo) : undefined,
    integracoes: data.integracoes ? JSON.stringify(data.integracoes) : undefined,
  };

  if (data.atributosHeranca !== undefined) {
    payload.atributos_vinculados = data.atributosHeranca
      // Só atributos já cadastrados no dicionário (id numérico)
      .filter(attr => /^\d+$/.test(String(attr.id)))
      .map(attr => ({
        atributo_id: Number(attr.id),
        unidade_id: attr.unidade_id ? Number(attr.unidade_id) : null,
        formato_sufixo: attr.formatoSufixo || '',
        escopo_comercial: attr.escopoComercial || 'ficha',
        obrigatorio: attr.obrigatorio ? 1 : 0,
        pesquisavel: attr.pesquisavel ? 1 : 0,
        herdar: attr.herdar ? 1 : 0,
        ordem: attr.ordem || 0,
        bloqueado: attr.bloqueado ? 1 : 0,
        retransmitir: attr.retransmitir !== false ? 1 : 0,
        sobrescreve: attr.sobrescreve ? 1 : 0,
        exemplos: attr.exemplos || ''
      }));
  }

  return payload;
};

// ----------------------
// API CATEGORIAS / ATRIBUTOS
// ----------------------

/**
 * ✨ [CREATE] Cadastro Rápido de Atributo Global Core direto do Formulário Express
 */
export const createAtributoRapido = async (
  payload: CreateAtributoRapidoPayload,
  tenantId = 1
): Promise<{ success: boolean; id: string }> => {
  return pedir<any>(`${API_BASE_URL}/cadastros/atributos-globais/rapido`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      tenant_id: tenantId,
      ...payload,
    }),
  }, 'Erro ao realizar cadastro rápido do atributo');
};

/**
 * 🌐 Buscar todos os Atributos Globais do Tenant
 */
export const getAtributosGlobais = async (tenantId = 1): Promise<AtributoGlobalResponse[]> => {
  return await pedir<any>(`${API_BASE_URL}/cadastros/atributos-globais?tenant_id=${tenantId}`, undefined, 'Erro ao buscar atributos globais');
};

/**
 * 🔄 [READ] Listar Categorias do Tenant
 */
export const getCategories = async (tenantId = 1): Promise<Categoria[]> => {
  const data = await pedir<any[]>(`${API_BASE_URL}/cadastros/categorias?tenant_id=${tenantId}`, undefined, 'Erro ao buscar categorias');
  return data.map(mapBackendToCategoria);
};

/**
 * 🟢 [CREATE] Criar uma nova categoria
 */
export const createCategory = async (data: CreateCategoryPayload, tenantId = 1): Promise<{ success: boolean; id: string }> => {
  return pedir<any>(`${API_BASE_URL}/cadastros/categorias`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      tenant_id: tenantId,
      ...mapPayloadToBackend(data),
    }),
  }, 'Erro ao criar categoria');
};

/**
 * 🟡 [UPDATE] Atualizar categoria de forma parcial
 */
export const updateCategory = async (id: string, data: UpdateCategoryPayload, tenantId = 1): Promise<{ success: boolean }> => {
  return pedir<any>(`${API_BASE_URL}/cadastros/categorias/${id}?tenant_id=${tenantId}`, {
    method: 'PUT',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(mapPayloadToBackend(data)),
  }, 'Erro ao atualizar categoria');
};

/**
 * 🗑️ [DELETE] Excluir categoria
 */
export const deleteCategory = async (id: string, tenantId = 1): Promise<{ success: boolean }> => {
  return pedir<any>(`${API_BASE_URL}/cadastros/categorias/${id}?tenant_id=${tenantId}`, {
    method: 'DELETE',
  }, 'Erro ao deletar categoria');
};

export interface GrupoAtributo {
  id: number;
  nome: string;
  descricao?: string;
}

/**
 * 📦 Buscar os Grupos de Atributos (Ex: Características Elétricas, Dimensões...)
 */
export const getGruposAtributos = async (tenantId = 1): Promise<GrupoAtributo[]> => {
  return await pedir<any>(`${API_BASE_URL}/cadastros/atributos-grupos?tenant_id=${tenantId}`, undefined, 'Erro ao buscar grupos de atributos');
};

export interface UnidadeMedida {
  id: number;
  nome: string;
  simbolo: string;
}

/**
 * 📏 Buscar as Unidades de Medida cadastradas (Ex: V, BAR, mm...)
 */
export const getUnidadesMedida = async (tenantId = 1): Promise<UnidadeMedida[]> => {
  return await pedir<any>(`${API_BASE_URL}/cadastros/unidades-medida?tenant_id=${tenantId}`, undefined, 'Erro ao buscar unidades de medida');
};
// ---------------------------------------------------------------- Uso da categoria (famílias e itens)
export interface UsoCategoria {
  familias: Array<{ id: number; nome: string; status: string; qtdItens: number }>;
  itensDiretos: Array<{ idItem: number; sku: string; nome: string; status: string }>;
  itensPelasFamilias: number;
}

export const getUsoCategoria = async (idCategoria: string, tenantId = 1): Promise<UsoCategoria> =>
  pedir<any>(`${API_BASE_URL}/cadastros/categorias/${idCategoria}/uso?tenant_id=${tenantId}`, undefined, 'Erro ao carregar o uso da categoria.');

// Família inteira para esta categoria (null = tirar da categoria). Os itens dela passam a herdar daqui.
export const definirCategoriaDaFamilia = async (idFamilia: string | number, idCategoria: string | null, tenantId = 1) =>
  pedir<any>(`${API_BASE_URL}/cadastros/familias/${idFamilia}?tenant_id=${tenantId}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ categoriaPai: idCategoria ?? '' }),
  }, 'Erro ao mudar a categoria da família.');

// Itens direto na categoria (itens de família são ignorados: a categoria vem da família)
export const vincularItensCategoria = async (idCategoria: string, ids: number[], acao: 'adicionar' | 'remover', tenantId = 1):
  Promise<{ alterados: number; ignorados: Array<{ idItem: number; sku: string; familia: string }> }> =>
  pedir<any>(`${API_BASE_URL}/cadastros/categorias/${idCategoria}/itens?tenant_id=${tenantId}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, acao }),
  }, 'Erro ao vincular itens à categoria.');
