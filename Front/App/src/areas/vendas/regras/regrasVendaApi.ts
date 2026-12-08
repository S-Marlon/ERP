// Regras de venda (desconto sem autorização, senha, venda abaixo do custo, margens da negociação).
import { json, pedir } from '../../../shared/api/cliente';

const API = '/api/vendas/configuracoes';

export interface Regras {
  descontoMaxPercentual: number; politicaAbaixoCusto: 'PERMITIR' | 'AVISAR' | 'BLOQUEAR'; temSenha: boolean;
  /** Orçamento de negociação (0,3 = 30%). */
  margemAlvoPadrao: number; margemMinimaNegociacao: number;
}

export interface SalvarRegras {
  descontoMaxPercentual: number; politicaAbaixoCusto: Regras['politicaAbaixoCusto'];
  margemAlvoPadrao: number; margemMinimaNegociacao: number; senhaAtual?: string; novaSenha?: string;
}

export const regrasVendaApi = {
  obter: () => pedir<Regras>(API, undefined, 'Erro ao carregar as regras.'),
  salvar: (dados: SalvarRegras) => pedir<Regras>(API, json('PUT', dados), 'Erro ao salvar as regras.'),
};
