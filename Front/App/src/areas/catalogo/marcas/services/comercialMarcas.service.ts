import { API_URL } from '../../../../shared/api/config';
import { pedir } from '../../../../shared/api/cliente';
const API_BASE_URL = `${API_URL}/api/catalogo`;

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
};

// ----------------------
// TIPOS (TYPES)
// ----------------------

export interface Marca {
  id: string;
  tenantId: number;
  codigo: string | null;
  nome: string;
  slug: string;
  site: string | null;
  logoUrl: string | null;
  /** Cor principal (#RRGGBB) e secundária da marca; null = automática. */
  cor: string | null;
  corSecundaria: string | null;
  descricao: string | null;
  status: 'Ativo' | 'Inativo';
  criadoEm: string;
  alteradoEm: string;
  qtdProdutos?: number;
}

export interface CreateMarcaPayload {
  codigo?: string | null;
  nome: string;
  slug?: string | null;
  site?: string | null;
  logoUrl?: string | null;
  cor?: string | null;
  corSecundaria?: string | null;
  descricao?: string | null;
  status?: 'Ativo' | 'Inativo';
}

// ----------------------
// MAPPERS (Transformadores de Dados)
// ----------------------

export const mapBackendToMarca = (backendData: any): Marca => ({
  id: String(backendData.id),
  tenantId: Number(backendData.tenant_id),
  codigo: backendData.codigo || null,
  nome: backendData.nome,
  slug: backendData.slug,
  site: backendData.site || null,
  logoUrl: backendData.logo_url || null,
  cor: backendData.cor || null,
  corSecundaria: backendData.cor_secundaria || null,
  descricao: backendData.descricao || null,
  status: backendData.status || 'Ativo',
  criadoEm: backendData.criado_em,
  alteradoEm: backendData.alterado_em,
  qtdProdutos: backendData.qtd_produtos !== undefined ? Number(backendData.qtd_produtos) : undefined,
});

export const mapPayloadToBackendMarca = (data: CreateMarcaPayload) => ({
  codigo: data.codigo || null,
  nome: data.nome,
  slug: data.slug || null,
  site: data.site || null,
  logo_url: data.logoUrl || null,
  cor: data.cor || null,
  cor_secundaria: data.corSecundaria || null,
  descricao: data.descricao || null,
  status: data.status || 'Ativo',
});

// ----------------------
// API MARCAS COMERCIAIS
// ----------------------

/**
 * 🌐 [READ] Buscar todas as Marcas do Tenant (Com filtros opcionais de busca e status)
 */
export const getMarcas = async (tenantId = 1, search = '', status = ''): Promise<Marca[]> => {
  let url = `${API_BASE_URL}/cadastros/marcas?tenant_id=${tenantId}`;
  
  if (search) {
    url += `&search=${encodeURIComponent(search)}`;
  }
  if (status) {
    url += `&status=${encodeURIComponent(status)}`;
  }

  const data = await pedir<any[]>(url, undefined, 'Erro ao buscar marcas comerciais');
  return data.map(mapBackendToMarca);
};

/**
 * 🟢 [CREATE] Cadastrar uma nova Marca Comercial
 */
export const createMarca = async (
  data: CreateMarcaPayload, 
  tenantId = 1
): Promise<{ success: boolean; id_marca: string; message: string }> => {
  return pedir<any>(`${API_BASE_URL}/cadastros/marcas`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      tenant_id: tenantId,
      ...mapPayloadToBackendMarca(data),
    }),
  }, 'Erro ao cadastrar marca comercial');
};

/** ✏️ [UPDATE] Editar a marca (nome, código, site, descrição, status). */
export const atualizarMarca = async (id: string, dados: { nome: string; codigo?: string | null; site?: string | null; descricao?: string | null; status: 'Ativo' | 'Inativo'; cor?: string | null; corSecundaria?: string | null }) => {
  return pedir<{ success: boolean }>(`${API_BASE_URL}/marcas/${id}`, { method: 'PUT', headers: DEFAULT_HEADERS, body: JSON.stringify(dados) }, 'Erro ao salvar a marca.');
};
