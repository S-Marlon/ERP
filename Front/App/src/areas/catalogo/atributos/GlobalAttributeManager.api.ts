import { API_URL } from '../../../shared/api/config';
import { 
  IAtributoGlobal, 
  CreateAttributePayload, 
  UpdateAttributePayload, 
  GenericAttributeAPIResponse, 
  UnidadeAPIResponse, 
  GrupoVisualAPIResponse 
} from './GlobalAttributeManager.types';
import { pedir as pedirApi } from '../../../shared/api/cliente';

// Centraliza a base apontando para o novo módulo criado no backend
const API_BASE_URL = `${API_URL}/api/catalogo`;
const DEFAULT_HEADERS = { 'Content-Type': 'application/json' };

/** Erro com detalhes do servidor (ex.: CONFIRMAR com o impacto da mudança). */
export class ErroApiAtributo extends Error {
  constructor(message: string, public status: number, public detalhes?: any) { super(message); }
}

const pedir = <T,>(url: string, init: RequestInit | undefined, padrao: string) =>
  pedirApi<T>(url, init, padrao, (m, s, d) => new ErroApiAtributo(m, s, d ?? undefined));
const corpo = (method: string, body?: unknown, tenantId?: number): RequestInit => ({
  method,
  headers: tenantId === undefined ? DEFAULT_HEADERS : { ...DEFAULT_HEADERS, 'x-tenant-id': String(tenantId) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

// =========================================================================
// 📁 CRUD: GRUPOS VISUAIS (AGRUPADORES DA TELA ESQUERDA)
// =========================================================================

/**
 * 🔍 Listar Grupos de Atributos
 */
export const getGruposAtributos = async (tenantId: number): Promise<GrupoVisualAPIResponse[]> => {
  // 🟢 Corrigido de '/grupos' para '/atributos-grupos'
  const dadosDoBanco = await pedir<any[]>(`${API_BASE_URL}/atributos-grupos?tenant_id=${tenantId}`, undefined, 'Erro ao carregar os grupos de atributos.');
  
  return dadosDoBanco.map((grupo: any) => ({
    id: String(grupo.id),
    nome: grupo.nome,
    descricao: grupo.descricao
  }));
};

/**
 * ➕ Criar novo Grupo Semântico
 */
export const createGrupoAtributo = async (data: { nome: string; descricao?: string }, tenantId: number = 1): Promise<any> => {
  // 🟢 Corrigido de '/grupos' para '/atributos-grupos'
  return pedir<any>(`${API_BASE_URL}/atributos-grupos`, corpo('POST', data, tenantId), 'Erro ao criar o grupo semântico.');
};

/**
 * ✏️ Atualizar Grupo Semântico
 */
export const updateGrupoAtributo = async (idGrupo: string, data: { nome: string; descricao?: string }, tenantId: number = 1): Promise<any> => {
  // 🟢 Corrigido de '/grupos/:id' para '/atributos-grupos/:id'
  return pedir<any>(`${API_BASE_URL}/atributos-grupos/${idGrupo}`, corpo('PUT', data, tenantId), 'Erro ao atualizar o grupo semântico.');
};

/**
 * 🗑️ Deletar Grupo Semântico
 */
export const deleteGrupoAtributo = async (idGrupo: string, tenantId: number = 1): Promise<any> => {
  // 🟢 Corrigido de '/grupos/:id' para '/atributos-grupos/:id'
  return pedir<any>(`${API_BASE_URL}/atributos-grupos/${idGrupo}`, corpo('DELETE', undefined, tenantId), 'Erro ao remover o grupo semântico.');
};
// =========================================================================
// 📏 AUXILIARES: UNIDADES DE MEDIDA
// =========================================================================

/**
 * 📏 Listar Dicionário de Unidades Globais (ex: mm, pol, bar)
 */
export const getUnidadesMedida = async (tenantId: number = 1): Promise<UnidadeAPIResponse[]> => {
  const dados = await pedir<any[]>(`${API_BASE_URL}/unidades?tenant_id=${tenantId}`, undefined, 'Erro ao carregar as unidades de medida.');

  return dados.map((uni: any) => ({
    id: String(uni.id),
    nome: uni.nome || '',
    simbolo: uni.simbolo || '',
    tipo: uni.tipo || 'outro'
  }));
};

// =========================================================================
// 🚀 CRUD PRINCIPAL: ATRIBUTOS GLOBAIS (POOL DO PIM)
// =========================================================================

/**
 * 🔍 Listar todos os atributos cadastrados no pool global
 */
export const getAtributosGlobais = async (tenantId: number): Promise<IAtributoGlobal[]> => {
  const dadosDoBanco = await pedir<any[]>(`${API_BASE_URL}/atributos-globais`, corpo('GET', undefined, tenantId), 'Erro ao carregar os atributos globais.');
  
  return dadosDoBanco.map((attr: any) => ({
    id: attr.id,
    grupoId: attr.grupoId || attr.grupo_id || '',
    unidadeId: attr.unidadeId || attr.unidade_id || undefined,
    nome: attr.nome,
    codigo: attr.codigo,
    tipo: attr.tipo,
    escopoPadrao: attr.escopoPadrao,
    sufixo: attr.sufixo,
    obrigatorioPadrao: attr.obrigatorioPadrao,
    pesquisavel: attr.pesquisavel,
    valoresSugeridos: attr.valoresSugeridos,
    ajudaContextual: attr.descricao || undefined,
    opcoes: Array.isArray(attr.opcoes) ? attr.opcoes : [],
    qtdItens: Number(attr.qtdItens || 0),
    qtdVinculos: Number(attr.qtdVinculos || 0),
    emUso: Boolean(attr.emUso),
  }));
};

/**
 * ➕ Criar novo Atributo Global
 */
export const createAtributoGlobal = async (data: CreateAttributePayload, tenantId: number = 1): Promise<GenericAttributeAPIResponse> => {
  return pedir<GenericAttributeAPIResponse>(`${API_BASE_URL}/atributos-globais`, corpo('POST', data, tenantId), 'Erro ao criar o atributo global.');
};

/**
 * ✏️ Atualizar Atributo Global
 */
export const updateAtributoGlobal = async (idAtributo: string, data: UpdateAttributePayload, tenantId: number = 1): Promise<GenericAttributeAPIResponse> => {
  return pedir<GenericAttributeAPIResponse>(`${API_BASE_URL}/atributos-globais/${idAtributo}`, corpo('PUT', data, tenantId), 'Erro ao atualizar o atributo global.');
};

/**
 * 🔀 Mesclar atributo duplicado (origem) em outro (destino): valores, vínculos e templates vão para o destino
 */
export const mesclarAtributoGlobal = async (idOrigem: string, idDestino: string, tenantId: number = 1): Promise<GenericAttributeAPIResponse> => {
  return pedir<GenericAttributeAPIResponse>(`${API_BASE_URL}/atributos-globais/${idOrigem}/mesclar`, corpo('POST', { destinoId: idDestino }, tenantId), 'Erro ao mesclar os atributos.');
};

/**
 * 🗑️ Excluir Atributo Global (Soft Delete / Hard Delete dependendo da Constraint)
 */
export const deleteAtributoGlobal = async (idAtributo: string, tenantId: number = 1): Promise<GenericAttributeAPIResponse> => {
  return pedir<GenericAttributeAPIResponse>(`${API_BASE_URL}/atributos-globais/${idAtributo}`, corpo('DELETE', undefined, tenantId), 'Erro ao remover o atributo global selecionado.');
};
// =========================================================================
// ✏️ EDIÇÃO DETALHADA: uso, travas, opções no lugar, texto → lista, correções
// =========================================================================

export type NivelTrava = 'livre' | 'aviso' | 'bloqueado';
export interface Trava { nivel: NivelTrava; motivo: string }
export interface FamiliaNoModelo { id: number; nome: string; noNome: { texto: boolean; codigo: boolean }; noSku: { texto: boolean; codigo: boolean } }
export interface OpcaoDetalhe { id: number; valor: string; codigo: string; ordem: number; itens: number }
export interface DetalheAtributo {
  atributo: {
    id: string; nome: string; codigo: string; tipo: string; escopoPadrao: string; grupoId: string; unidadeId: string;
    descricao: string; obrigatorioPadrao: boolean; pesquisavel: boolean;
  };
  uso: {
    itens: number;
    vinculos: Array<{ tipo: 'familia' | 'categoria'; id: number; nome: string; escopo: string; obrigatorio: boolean }>;
    familiasTemplate: FamiliaNoModelo[];
  };
  travas: Record<'tipo' | 'nome' | 'codigo' | 'unidade' | 'escopo' | 'excluir', Trava>;
  opcoes: OpcaoDetalhe[];
  valores: Array<{ texto: string; qtd: number }>;
  inconsistencias: { valoresSemOpcao: number; textosSemOpcao: string[]; valoresDeItensApagados: number };
}

const urlAttr = (id: string | number, resto = '', tenantId = 1) => `${API_BASE_URL}/atributos-globais/${id}${resto}?tenant_id=${tenantId}`;

export const atributoEdicaoApi = {
  detalhe: (id: string | number) => pedir<DetalheAtributo>(urlAttr(id, '/detalhe'), undefined, 'Erro ao carregar o atributo.'),
  adicionarOpcao: (id: string | number, valor: string, codigo?: string) =>
    pedir<{ opcoes: Array<{ valor: string; codigo: string }> }>(urlAttr(id, '/opcoes'), corpo('POST', { valor, codigo }), 'Erro ao acrescentar a opção.'),
  editarOpcao: (id: string | number, idOpcao: number, dados: { valor?: string; codigo?: string; confirmar?: boolean }) =>
    pedir<{ success: boolean; impacto?: { mensagens: string[] } }>(urlAttr(id, `/opcoes/${idOpcao}`), corpo('PUT', dados), 'Erro ao editar a opção.'),
  /** Salva várias opções de uma vez (tudo ou nada; uma confirmação só se mudar nome/SKU de itens) */
  editarOpcoesLote: (id: string | number, opcoes: Array<{ id: number; valor: string; codigo: string }>, confirmar = false) =>
    pedir<{ success: boolean; alteradas: number }>(urlAttr(id, '/opcoes-lote'), corpo('PUT', { opcoes, confirmar }), 'Erro ao salvar as opções.'),
  excluirOpcao: (id: string | number, idOpcao: number) => pedir<{ success: boolean }>(urlAttr(id, `/opcoes/${idOpcao}`), corpo('DELETE'), 'Erro ao excluir a opção.'),
  mesclarOpcao: (id: string | number, idOpcao: number, destinoId: number, confirmar = false) =>
    pedir<{ movidos: number }>(urlAttr(id, `/opcoes/${idOpcao}/mesclar`), corpo('POST', { destinoId, confirmar }), 'Erro ao mesclar as opções.'),
  ordenarOpcoes: (id: string | number, ids: number[]) => pedir<{ success: boolean }>(urlAttr(id, '/opcoes-ordem'), corpo('PUT', { ids }), 'Erro ao ordenar.'),
  converterEmLista: (id: string | number, aplicar: boolean) =>
    pedir<{ aplicado: boolean; aviso: string | null; opcoes: Array<{ valor: string; codigo: string; qtd: number; variantes: string[] }> }>(
      urlAttr(id, '/converter-lista'), corpo('POST', { aplicar }), 'Erro ao converter em lista.'),
  corrigirValores: (id: string | number) =>
    pedir<{ ligados: number; opcoesCriadas: number; orfaosApagados: number }>(urlAttr(id, '/corrigir-valores'), corpo('POST', {}), 'Erro ao corrigir os valores.'),
};
