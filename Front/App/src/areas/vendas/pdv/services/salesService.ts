import { API_URL } from '../../../../shared/api/config';
import { operadorAtual } from '../../caixa/caixaApi';
import { json, pedir as pedirApi } from '../../../../shared/api/cliente';
import type { EntradaVenda } from '../offline/filaVendas';

const apiBase = `${API_URL}/api/vendas/pdv`;

// Venda no modelo novo: o backend recalcula o preço de tabela, baixa o estoque e valida os pagamentos
export type FormaPagamentoPdv = 'DINHEIRO' | 'PIX' | 'DEBITO' | 'CREDITO' | 'PRAZO' | 'TRANSFERENCIA' | 'ADIANTAMENTO';

export interface VendaPdvItemPayload {
    idItem: number;
    quantidade: number;
    idUnidade?: number | null;
    precoUnitario?: number;   // preço praticado (com desconto individual)
    componentes?: Array<{ slot: number; idItem: number; quantidade: number }>; // kit configurável
}

export interface VendaPdvPayload {
    clienteNome?: string;
    idCliente?: number | null;
    /** Só na venda offline: cliente rápido cadastrado sem conexão (o servidor procura pelo telefone ou cadastra). */
    clienteNovo?: { nome: string; telefone: string };
    /** "Pendurar": cliente leva e paga depois; passar do limite de crédito vira aviso (não recusa). */
    pendurado?: boolean;
    observacao?: string;
    descontoGeral?: number;
    // Frete cobrado do cliente (fora do preço dos itens; soma no total)
    frete?: number;
    // Crédito parcelado acima do sem juros: diferença de taxa repassada ao cliente
    acrescimoGeral?: number;
    // Venda gerada de um orçamento (manterPrecoOrcamento: preços do orçamento, se ainda válido)
    idOrcamento?: number;
    manterPrecoOrcamento?: boolean;
    itens: VendaPdvItemPayload[];
    pagamentos: { forma: FormaPagamentoPdv; valor: number; parcelas?: number; intervaloDias?: number; primeiroVencimento?: string; semPrazo?: boolean; idAdiantamento?: number; idParceiroRecebedor?: number }[];
}

export interface VendaPdvResposta {
    success: boolean;
    idVenda: number;
    totalBruto: number;
    totalDesconto: number;
    totalLiquido: number;
    frete?: number;
    totalTaxas?: number;
    troco: number;
    // Venda offline: o que o servidor anotou para conferir (estoque negativo, crédito, desconto sem senha)
    conferir?: string | null;
    /** Avisos da venda (ex.: pendurada acima do limite de crédito). */
    avisos?: string[];
    jaRecebida?: boolean;
    // Venda a prazo: parcelas geradas em contas a receber
    parcelas?: { parcela: number; totalParcelas: number; vencimento: string; valor: number }[];
}

export interface VendaResumo {
    idVenda: number;
    status: 'CONCLUIDA' | 'CANCELADA';
    clienteNome: string;
    operador?: string | null;
    idCaixa?: number | null;
    totalBruto: number;
    totalDesconto: number;
    totalLiquido: number;
    totalCusto: number;
    totalDevolvido?: number;
    qtdItens: number;
    formas: string[];
    criadoEm: string;
    canceladoEm?: string | null;
    motivoCancelamento?: string | null;
}

// Erro do servidor com o código de negócio (ex.: AUTORIZACAO_NECESSARIA, CAIXA_FECHADO) em `detalhes`
export class ErroVendaPdv extends Error {
    constructor(message: string, public status: number, public detalhes?: { codigo?: string; motivos?: string[]; temSenha?: boolean; senhaIncorreta?: boolean }) {
        super(message);
    }
}

// Mesmo cliente HTTP do sistema; o erro sai como ErroVendaPdv (a finalização lê o código em `detalhes`)
const pedir = <T,>(url: string, init: RequestInit | undefined, padrao: string) =>
    pedirApi<T>(url, init, padrao, (m, s, d) => new ErroVendaPdv(m, s, d ?? undefined));

export interface AutorizacaoVenda { senha: string; nome: string; motivo: string }

export const salesService = {
    async saveVenda(venda: VendaPdvPayload, autorizacao?: AutorizacaoVenda): Promise<VendaPdvResposta> {
        return pedir(`${apiBase}/vendas`, json('POST', { ...venda, operador: operadorAtual(), ...(autorizacao ? { autorizacao } : {}) }),
            'Erro ao registrar venda no servidor.');
    },

    /** Venda feita no modo offline: sobe com o código único, a hora em que foi feita e quem vendeu. */
    async enviarVendaOffline(e: EntradaVenda): Promise<VendaPdvResposta> {
        return pedir(`${apiBase}/vendas`, json('POST', { ...e.payload, operador: e.operador, offline: { codigo: e.codigo, feitaEm: e.feitaEm } }),
            'Erro ao enviar a venda feita sem conexão.');
    },

    async listarVendas(data?: string): Promise<VendaResumo[]> {
        return pedir(`${apiBase}/vendas${data ? `?data=${data}` : ''}`, undefined, 'Erro ao listar vendas.');
    },

    async cancelarVenda(idVenda: number, motivo: string): Promise<{ success: boolean }> {
        return pedir(`${apiBase}/vendas/${idVenda}/cancelar`, json('POST', { motivo, operador: operadorAtual() }), 'Erro ao cancelar a venda.');
    },

    /** Itens e pagamentos de uma venda (detalhe da lista de vendas do dia). */
    detalheVenda<T>(idVenda: number): Promise<T> {
        return pedir<T>(`${apiBase}/vendas/${idVenda}`, undefined, 'Falha ao carregar a venda.');
    },
};

// ---------------------------------------------------------------------------------------------
// Devolução parcial/total e troca
// ---------------------------------------------------------------------------------------------
export type ReembolsoDevolucao = 'DINHEIRO' | 'PIX' | 'DEBITO' | 'CREDITO' | 'TRANSFERENCIA' | 'CREDITO_LOJA' | 'ABATER_PRAZO';

export interface DadosDevolucao {
    idVenda: number; status: string; idCliente: number | null; cliente: string; total: number; totalDevolvido: number; criadoEm: string;
    saldoPrazo: number;
    itens: Array<{ idVendaItem: number; idItem: number; nome: string; sku: string; unidade: string; quantidade: number; devolvido: number; restante: number; valorUnitarioPago: number; total: number; servico: boolean }>;
    devolucoes: Array<{ idDevolucao: number; reembolso: string; valor: number; motivo: string; operador: string; criadoEm: string }>;
}

export const devolucoesService = {
    async dados(idVenda: number): Promise<DadosDevolucao> {
        return pedir(`${apiBase}/vendas/${idVenda}/devolucao`, undefined, 'Erro ao carregar a venda.');
    },
    async registrar(idVenda: number, dados: { itens: Array<{ idVendaItem: number; quantidade: number; voltaEstoque: boolean }>; reembolso: ReembolsoDevolucao; motivo: string }) {
        return pedir<{ idDevolucao: number; valor: number; idAdiantamento: number | null }>(`${apiBase}/vendas/${idVenda}/devolucoes`,
            json('POST', { ...dados, operador: operadorAtual() }), 'Erro ao registrar a devolução.');
    },
    async detalhe(idDevolucao: number): Promise<{ idDevolucao: number; idVenda: number; idCliente: number | null; cliente: string; valor: number; idAdiantamento: number | null }> {
        return pedir(`${apiBase}/devolucoes/${idDevolucao}`, undefined, 'Erro ao carregar a devolução.');
    },
};
