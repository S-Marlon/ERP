// Acesso do parceiro (Meus produtos): chamadas ao backend e tipos. O servidor só deixa o usuário do parceiro passar
// aqui e confere que cada item é dele.
import { json, pedir } from '../../../../shared/api/cliente';
import type { PrestacaoContas } from '../consignacaoApi';

const API = '/api/estoque/consignacao/portal';

export interface ParceiroDoPortal { id: number; nome: string; comissaoPct: number }
/** preco: preço de venda (varejo); repasse: o que ele recebe por unidade (preço − comissão); custoCompra: o que ele pagou. */
export interface ProdutoDoParceiro {
  idItem: number; sku: string; nome: string; unidade: string; categoria: string | null;
  preco: number | null; repasse: number | null; custoCompra: number | null; quantidade: number; naPrateleira: number;
  /** Foto do item (ou da família), como no PDV da loja. */
  foto: string | null;
}
export interface RespostaPortal { parceiro: ParceiroDoPortal; operador: string; itens: ProdutoDoParceiro[] }
export type AcaoAuditoria = 'PRECO' | 'CUSTO' | 'AJUSTE' | 'CONTAGEM';
export interface LinhaAuditoria {
  id: number; acao: AcaoAuditoria; idItem: number; sku: string | null; nome: string | null;
  antes: string | null; depois: string | null; observacao: string | null; operador: string; quando: string;
}
export interface AjusteParceiro { idItem: number; tipo?: 'ENTRADA' | 'SAIDA'; quantidade: number }

export const portalApi = {
  carregar: () => pedir<RespostaPortal>(API, undefined, 'Erro ao carregar os seus produtos.'),
  salvarPrecos: (itens: Array<{ idItem: number; preco?: number | null; custoCompra?: number | null }>) =>
    pedir<{ alterados: number; itens: ProdutoDoParceiro[] }>(`${API}/precos`, json('POST', { itens }), 'Erro ao salvar o preço.'),
  ajustar: (motivo: string, contagem: boolean, itens: AjusteParceiro[]) =>
    pedir<{ lancados: number; semDiferenca: number; produtos: ProdutoDoParceiro[] }>(`${API}/ajustes`, json('POST', { motivo, contagem, itens }), 'Erro ao lançar o ajuste.'),
  auditoria: () => pedir<LinhaAuditoria[]>(`${API}/auditoria`, undefined, 'Erro ao carregar o histórico.'),
  prestacao: (inicio: string, fim: string) => pedir<PrestacaoContas>(`${API}/prestacao?inicio=${inicio}&fim=${fim}`, undefined, 'Erro ao carregar a prestação de contas.'),
};

export const ROTULO_ACAO: Record<AcaoAuditoria, { rotulo: string; cor: string }> = {
  PRECO: { rotulo: 'Preço', cor: 'blue' }, CUSTO: { rotulo: 'Custo', cor: 'purple' },
  AJUSTE: { rotulo: 'Ajuste', cor: 'orange' }, CONTAGEM: { rotulo: 'Contagem', cor: 'green' },
};
