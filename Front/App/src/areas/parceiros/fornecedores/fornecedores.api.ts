import { API_URL } from '../../../shared/api/config';
import { ClassificacaoFornecedor, InfoClassificacao } from './classificacaoFornecedor';
import { ErroApi, json, pedir } from '../../../shared/api/cliente';
const API_BASE_URL = `${API_URL}/api/parceiros/fornecedores`; // Base para fornecedores

// --- INTERFACES DE SOLICITAÇÃO E RESPOSTA ---

export interface ProcessarItemXMLPayload {
    tenant_id: number;
    id_fornecedor: number;
    cProd: string;
    cEAN?: string | null;
    xProd?: string | null;
}

export interface ProcessarItemXMLResponse {
    status: 'VINCULO_DIRETO_ENCONTRADO' | 'VINCULO_EAN_RESOLVIDO' | 'PRODUTO_INEDITO';
    message: string;
    id_item?: number;
    proximo_passo: string;
    dados_sugeridos?: {
        cProd: string;
        cEAN: string | null;
        xProd: string | null;
    };
}

// ==========================================
// MÓDULO DE FORNECEDORES
// ==========================================

/**
 * 🟢 BUSCAR TODOS OS FORNECEDORES (Adicionado para corrigir o erro)
 */
export interface FornecedorLista extends InfoClassificacao {
    id_pessoa: number; status: 'ATIVO' | 'INATIVO'; razao_social: string; nome_fantasia: string | null; cnpj: string;
    inscricao_estadual: string | null; email: string; telefone: string;
    enderecos: Array<{ cidade: string | null; estado: string | null; principal: number | boolean }>;
}

export const getFornecedores = async (tenantId: number = 1): Promise<FornecedorLista[]> => {
    return pedir<FornecedorLista[]>(`${API_BASE_URL}?tenant_id=${tenantId}`, undefined, 'Erro ao buscar lista de fornecedores.');
};

/**
 * 1. CHECA SE O FORNECEDOR EXISTE (Apenas consulta)
 */
export const checkSupplier = async (cnpj: string, tenantId: number) => {
    // erro do servidor é erro (antes virava "não cadastrado" e a tela oferecia cadastrar de novo)
    return pedir<any>(`${API_BASE_URL}/verificar?tenant_id=${tenantId}&cnpj=${cnpj}`, undefined, 'Erro ao verificar o fornecedor.');
};

/**
 * 2. CADASTRA O FORNECEDOR
 */
export const createSupplier = async (
    supplierData: {
        cnpj: string; name: string; fantasyName: string;
        // Dados do XML (opcionais): IE, telefone e endereço
        stateRegistration?: string; phone?: string; email?: string;
        endereco?: { logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; estado?: string; cep?: string };
        // Regular (padrão), ocasional ou e-commerce; com a nota aberta (idLote), e-commerce já dispensa a cobrança
        classificacao?: ClassificacaoFornecedor; canal?: string | null; idLote?: number | null;
    },
    tenantId: number = 1
): Promise<{ success: boolean; message: string; id_pessoa: number; criado: boolean; dispensouCobranca?: boolean }> => {
    return pedir(API_BASE_URL, json('POST', {
        tenant_id: tenantId,
        cnpj: supplierData.cnpj.replace(/\D/g, ''),
        razao_social: supplierData.name,
        nome_fantasia: supplierData.fantasyName,
        inscricao_estadual: supplierData.stateRegistration || null,
        telefone: supplierData.phone || null,
        email: supplierData.email || null,
        enderecos: supplierData.endereco?.logradouro || supplierData.endereco?.cidade ? [supplierData.endereco] : [],
        classificacao: supplierData.classificacao || 'REGULAR',
        canal: supplierData.canal || null,
        id_lote: supplierData.idLote || null,
    }), 'Erro interno no servidor de cadastro.',
        // erro inesperado do banco vem com o motivo técnico em "details": vai junto para quem for conferir
        (m, s, d, corpo) => new ErroApi(corpo?.details ? `${m} (${corpo.details})` : m, s, d));
};

// Detalhe do fornecedor (cadastro + notas de entrada, contas a pagar e produtos vinculados) e edição
export interface EnderecoFornecedor { logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; estado: string; cep: string }
export interface FornecedorDetalhe extends InfoClassificacao {
    idPessoa: number; status: 'ATIVO' | 'INATIVO'; observacoes: string | null; criadoEm: string | null;
    razaoSocial: string; nomeFantasia: string | null; cnpj: string; inscricaoEstadual: string | null; inscricaoMunicipal: string | null;
    /** "Matriz" ou "Filial 0009" (pelo CNPJ) e os outros estabelecimentos da mesma empresa (mesma raiz do CNPJ). */
    estabelecimento?: string | null;
    outrosEstabelecimentos?: Array<{ idPessoa: number; nome: string; cnpj: string; estabelecimento: string | null; cidade: string | null }>;
    email: string | null; telefone: string | null; whatsapp: boolean; nomeContato: string | null; endereco: EnderecoFornecedor | null;
    resumo: { qtdNotas: number; totalComprado: number; ultimaCompra: string | null; aPagar: number; vencido: number };
    notas: Array<{ idLote: number; numero: string | null; serie: string | null; emissao: string | null; status: string; financeiro: string | null; valor: number }>;
    titulos: Array<{ idTitulo: number; documento: string | null; parcela: number; totalParcelas: number; vencimento: string; valor: number; status: string; pagoEm: string | null; vencido: boolean; numeroNf: string | null }>;
    produtos: Array<{ idItem: number; sku: string; nome: string; codigoFornecedor: string | null; unidadeCompra: string | null; fatorCompra: number | null; precoUltimaCompra: number | null; vinculadoEm: string | null }>;
}
export type FornecedorEdicao = Pick<FornecedorDetalhe, 'razaoSocial' | 'nomeFantasia' | 'inscricaoEstadual' | 'inscricaoMunicipal' | 'status' | 'observacoes' | 'email' | 'telefone' | 'whatsapp' | 'nomeContato'> & { endereco: Partial<EnderecoFornecedor> | null };

export const getFornecedor = async (id: number, tenantId: number = 1): Promise<FornecedorDetalhe> => {
    return pedir<FornecedorDetalhe>(`${API_BASE_URL}/${id}?tenant_id=${tenantId}`, undefined, 'Erro ao carregar o fornecedor.');
};

export const updateFornecedor = async (id: number, dados: FornecedorEdicao, tenantId: number = 1): Promise<void> => {
    await pedir(`${API_BASE_URL}/${id}`, json('PUT', { tenant_id: tenantId, ...dados }), 'Erro ao salvar o fornecedor.');
};

/** Muda a classificação (regular, ocasional, e-commerce). Com idLote, a nota de e-commerce aberta já fica com a cobrança dispensada. */
export const classificarFornecedor = async (
    id: number, dados: { classificacao: ClassificacaoFornecedor; canal?: string | null; idLote?: number | null }, tenantId: number = 1,
): Promise<{ success: boolean; dispensouCobranca: boolean }> => {
    return pedir<{ success: boolean; dispensouCobranca: boolean }>(`${API_BASE_URL}/${id}/classificacao`, json('PUT', { tenant_id: tenantId, ...dados }),
        'Erro ao classificar o fornecedor.');
};

// ==========================================
// -- MÓDULO DE ITENS / XML (Passo 2)
// ==========================================

