import { API_URL } from '../../../shared/api/config';
import type { AtributoFicha } from '../../catalogo/skus/CatalogSku.service';
import { ErroApi, json, pedir } from '../../../shared/api/cliente';
const API_BASE_URL = `${API_URL}/api`; // Mudado para a raiz da API para facilitar o roteamento

// --- INTERFACES DE SOLICITAÇÃO E RESPOSTA ---

export interface ProcessarItemXMLPayload {
    tenant_id: number;
    lote_importacao_id?: number;
    chave_acesso?: string;
    numero_nf?: string;
    cnpj_fornecedor?: string;
    xml_conteudo?: string;       // <-- NOVO: XML em texto bruto
    dados_nota_fiscal?: object;  // <-- NOVO: JSON do cabeçalho/emitente/totais
    cProd: string;
    cEAN?: string | null;
    xProd?: string | null;
    ncm?: string | null;
    cest?: string | null;
    uCom?: string | null;
    quantidade: number;
    preco_custo_unitario: number;
}

export interface ProcessarItemXMLResponse {
    success: boolean;
    lote_importacao_id: number;
    message: string;
}

// ==========================================
// MÓDULO DE FORNECEDORES
// ==========================================

// ==========================================
// MÓDULO DE ITENS / XML & LOTES (Staging)
// ==========================================

/**
 * 3. PROCESSA E SALVA ITEM DO XML NA STAGING (Com suporte a XML Bruto e Lote)
 */
/**
 * BUSCA ITENS DO CATÁLOGO (itens_core) para vincular a um item da NF-e
 */
export interface ItemCatalogoBusca {
    id: number;
    sku: string;
    name: string;
    variacao: string;
    marca: string;
    category: string;
    unitOfMeasure: string;
    status: string;
    tipoRecurso: string;
}

export const buscarItensCatalogo = async (
    termo: string,
    tenantId: number = 1,
    signal?: AbortSignal
): Promise<ItemCatalogoBusca[]> => {
    return pedir<ItemCatalogoBusca[]>(`${API_BASE_URL}/catalogo/produtos/search?tenant_id=${tenantId}&term=${encodeURIComponent(termo)}`,
        { signal }, 'Erro ao buscar itens do catálogo.');
};

/**
 * 4. SINCRONIZAÇÃO EM LOTE DE ITENS DA NF-E (Envia o XML e todos os produtos de uma vez)
 */
export const sincronizarLoteXMLCompleto = async (payloadData: any) => {
    return pedir<any>(`${API_BASE_URL}/compras/lotes/sincronizar-xml`, json('POST', payloadData), 'Erro ao sincronizar lote completo da NF-e.');
};

/**
 * RECONHECIMENTO AUTOMÁTICO: item do catálogo sugerido por código do fornecedor (notas anteriores) ou GTIN
 */

/**
 * ATRIBUTOS QUE UM ITEM NOVO TERÁ pela família (que traz a categoria) ou só pela categoria
 */
export const getAtributosParaItem = async (
    familiaId: number | null,
    categoriaId: number | null,
    tenantId: number = 1
): Promise<{ familia: { id: number; nome: string; status: string } | null; categoria: { id: number; nome: string } | null; atributos: AtributoFicha[] }> => {
    const qs = new URLSearchParams({ tenant_id: String(tenantId) });
    if (familiaId) qs.set('familia_id', String(familiaId));
    if (categoriaId) qs.set('categoria_id', String(categoriaId));
    return pedir<any>(`${API_BASE_URL}/catalogo/atributos-para-item?${qs}`, undefined, 'Erro ao carregar os atributos da família/categoria.');
};

/**
 * FAMÍLIA/CATEGORIA ATUAIS dos itens já cadastrados vinculados na nota
 */
export const buscarClassificacaoItens = async (
    ids: number[],
    tenantId: number = 1
): Promise<Record<string, { familia: { id: number; nome: string; status: string } | null; categoria: { id: number; nome: string } | null }>> => {
    if (ids.length === 0) return {};
    const data = await pedir<any>(`${API_BASE_URL}/compras/classificacao-itens?tenant_id=${tenantId}`, json('POST', { ids }), 'Erro ao carregar a classificação dos itens.');
    return data.itens || {};
};

/**
 * PENTE-FINO DO LOTE (bloqueios e avisos antes da entrada no estoque) e APROVAÇÃO (entrada definitiva)
 */
export interface VerificacaoLote { codigo: string; mensagem: string; itens?: string[] }
export interface AnaliseLote {
    aprovavel: boolean;
    bloqueios: VerificacaoLote[];
    avisos: VerificacaoLote[];
    resumo: { totalItens: number; conferidos: number; novos: number; vinculados: number; valorItens: number; valorNota: number };
}

export const analisarLoteStaging = async (loteId: number, tenantId: number = 1): Promise<AnaliseLote> => {
    const data = await pedir<any>(`${API_BASE_URL}/compras/lotes/${loteId}/analise?tenant_id=${tenantId}`, undefined, 'Erro ao analisar o lote.');
    return data.analise;
};

/** Recusa do pente-fino do servidor (422) traz a análise atual em "analise", para a tela mostrar o que mudou. */
export class ErroAprovacaoLote extends ErroApi {
    constructor(mensagem: string, status: number, public analise?: AnaliseLote) { super(mensagem, status); }
}

export const aprovarLoteStaging = async (loteId: number, tenantId: number = 1): Promise<{ message: string; analise?: AnaliseLote }> => {
    const data = await pedir<any>(`${API_BASE_URL}/compras/lotes/${loteId}/aprovar`, json('POST', { tenant_id: tenantId }), 'Erro ao aprovar o lote.',
        (m, s, _d, corpo) => new ErroAprovacaoLote(m, s, corpo?.analise));
    if (!data.success) throw new ErroAprovacaoLote(data.error || 'Erro ao aprovar o lote.', 200, data.analise);
    return data;
};

/** Lotes do staging (tela de aprovação), itens, cabeçalho e descarte */
export const listarLotesStaging = async (tenantId: number = 1): Promise<any[]> => {
    const data = await pedir<any>(`${API_BASE_URL}/compras/lotes?tenant_id=${tenantId}`, undefined, 'Erro ao carregar lotes.');
    return data.lotes || [];
};

export const itensDoLoteStaging = async (loteId: number, tenantId: number = 1): Promise<any[]> => {
    const data = await pedir<any>(`${API_BASE_URL}/compras/lotes/${loteId}/itens?tenant_id=${tenantId}`, undefined, 'Erro ao carregar itens detalhados do lote.');
    return data.itens || [];
};

export const cabecalhoDoLoteStaging = async (loteId: number, tenantId: number = 1): Promise<any> => {
    const data = await pedir<any>(`${API_BASE_URL}/compras/lotes/${loteId}?tenant_id=${tenantId}`, undefined, 'Erro ao carregar dados do cabeçalho do lote.');
    return data.lote || {};
};

export const descartarLoteStaging = (loteId: number, tenantId: number = 1) =>
    pedir<any>(`${API_BASE_URL}/compras/lotes/${loteId}?tenant_id=${tenantId}`, json('DELETE'), 'Erro ao descartar o lote.');

export const sugerirVinculos = async (
    cnpj: string,
    itens: Array<{ chave: string; codigo?: string; ean?: string; unidade?: string }>,
    tenantId: number = 1
): Promise<{ fornecedorCadastrado: boolean; sugestoes: Record<string, any> }> => {
    if (itens.length === 0) return { fornecedorCadastrado: false, sugestoes: {} };
    return await pedir<any>(`${API_BASE_URL}/compras/sugestoes-vinculo?tenant_id=${tenantId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cnpj, itens }),
    }, 'Erro ao buscar sugestões de vínculo.');
};

/**
 * ESTADO SALVO DE UM LOTE (para retomar a conferência): por id do lote ou pela chave de acesso da NF
 */
export const buscarEstadoLote = async (
    alvo: { loteId: number } | { chave: string },
    tenantId: number = 1
): Promise<{ lote: { id: number; status: string; chave_acesso: string; xml_conteudo: string | null; frete_adicional: unknown } | null; itens: any[] }> => {
    const caminho = 'loteId' in alvo
        ? `lotes/${alvo.loteId}/estado`
        : `lotes/chave/${encodeURIComponent(alvo.chave)}/estado`;
    return pedir<any>(`${API_BASE_URL}/compras/${caminho}?tenant_id=${tenantId}`, undefined, 'Erro ao buscar o estado salvo do lote.');
};

// ---------------------------------------------------------------------------------------------
// Dicionário de unidades de entrada (sigla da NF -> unidade interna, geral ou por fornecedor)
// ---------------------------------------------------------------------------------------------
export interface UnidadeCadastro { id: number; sigla: string; descricao: string }
export interface ResolucaoUnidade { siglaNota: string; siglaInterna: string | null; origem: 'fornecedor' | 'cadastro' | 'geral' | null }
export interface EquivalenciaUnidade {
    id: number; siglaEntrada: string; idFornecedor: number | null; fornecedor: string | null;
    siglaInterna: string; descricaoInterna: string;
}

export const resolverUnidadesEntrada = async (cnpj: string, siglas: string[], tenantId = 1) =>
    pedir<{ idFornecedor: number | null; unidades: UnidadeCadastro[]; resolucoes: Record<string, ResolucaoUnidade> }>(`${API_BASE_URL}/compras/unidades-entrada?tenant_id=${tenantId}&cnpj=${encodeURIComponent(cnpj)}&siglas=${encodeURIComponent(siglas.join(','))}`, undefined, 'Erro ao consultar as unidades da nota.');

export const listarEquivalenciasUnidade = async (tenantId = 1) =>
    pedir<{ equivalencias: EquivalenciaUnidade[]; unidades: UnidadeCadastro[] }>(`${API_BASE_URL}/compras/unidades-equivalencias?tenant_id=${tenantId}`, undefined, 'Erro ao carregar o dicionário de unidades.');

export const salvarEquivalenciaUnidade = async (dados: {
    siglaEntrada: string; siglaInterna: string; descricaoInterna?: string;
    escopo: 'fornecedor' | 'geral'; cnpj?: string; idFornecedor?: number | null;
}, tenantId = 1) =>
    pedir<{ success: boolean }>(`${API_BASE_URL}/compras/unidades-equivalencias?tenant_id=${tenantId}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
        }, 'Erro ao salvar a equivalência de unidade.');

export const excluirEquivalenciaUnidade = async (id: number, tenantId = 1) =>
    pedir<{ success: boolean }>(`${API_BASE_URL}/compras/unidades-equivalencias/${id}?tenant_id=${tenantId}`, { method: 'DELETE' }, 'Erro ao excluir a equivalência de unidade.');
