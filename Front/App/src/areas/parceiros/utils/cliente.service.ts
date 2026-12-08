// ==========================================
// CLIENTES - SERVIÇO DE API DE CLIENTES
// ==========================================
import { API_URL } from '../../../shared/api/config';
import { json, pedir } from '../../../shared/api/cliente';

const API_BASE_URL = `${API_URL}/api/parceiros`; // Ajuste conforme o prefixo da sua rota no index
const DEFAULT_HEADERS = { 'Content-Type': 'application/json' };

/**
 * 🔄 GET /clientes
 * Busca a lista completa de clientes para a tabela ou listagem
 */
export const getClientes = async (tenantId: number = 1): Promise<any[]> => {
  return pedir<any[]>(`${API_BASE_URL}/clientes?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  }, 'Erro ao carregar a lista de clientes.');
};

/**
 * 🔄 POST /clientes
 * Cria um novo cliente completo (Pessoa Física ou Jurídica) com endereços, e-mails e telefones em lote/transação
 */
export const createCliente = async (payload: any, tenantId: number = 1): Promise<any> => {
  const bodyData = {
    tenant_id: tenantId,
    ...payload
  };


  return pedir<any>(`${API_BASE_URL}/clientes?tenant_id=${tenantId}`, json('POST', bodyData), 'Erro ao cadastrar cliente.');
};
/** PUT /clientes/:id — altera o cadastro (dados, situação, observações, endereços, e-mails e telefones). */
export const updateCliente = async (idCliente: number, payload: any, tenantId: number = 1): Promise<any> => {
  return pedir<any>(`${API_BASE_URL}/clientes/${idCliente}?tenant_id=${tenantId}`, json('PUT', { tenant_id: tenantId, ...payload }), 'Erro ao alterar o cliente.');
};

/** GET /resumo — quantos clientes e fornecedores há (painel de Parceiros). */
export const getResumoParceiros = async (tenantId: number = 1): Promise<{ clientes: number; fornecedores: number }> => {
  return pedir<any>(`${API_BASE_URL}/resumo?tenant_id=${tenantId}`, { headers: DEFAULT_HEADERS }, 'Erro ao contar os parceiros.');
};

/** Venda ou orçamento do cliente, com a nota emitida (se houver). */
export interface VendaDoCliente {
  idVenda: number; status: string; data: string; validade: string | null; total: number; itens: number; observacao: string | null; operador: string | null;
  nota: { modelo: string; status: string; numero: number | null } | null;
}
export interface HistoricoCliente {
  resumo: { compras: number; totalComprado: number; ultimaCompra: string | null; orcamentosAbertos: number };
  vendas: VendaDoCliente[];
}

/** GET /clientes/:id/vendas — vendas, orçamentos e notas do cliente (pedidos suspensos no PDV ficam de fora). */
export const getHistoricoCliente = async (idCliente: number, tenantId: number = 1): Promise<HistoricoCliente> => {
  return pedir<HistoricoCliente>(`${API_BASE_URL}/clientes/${idCliente}/vendas?tenant_id=${tenantId}`, { headers: DEFAULT_HEADERS }, 'Erro ao carregar o histórico do cliente.');
};
