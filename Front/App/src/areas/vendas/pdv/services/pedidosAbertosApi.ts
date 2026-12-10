// Orçamentos e vendas suspensas (/api/vendas/pdv/pedidos-abertos)
import { operadorAtual } from '../../caixa/caixaApi';
import { lerConfiguracoes } from '../../../../shared/core/configuracoes/configuracoes';
import { imprimirHtml } from '../../../../shared/core/impressao/saida';
import { API_URL } from '../../../../shared/api/config';
import { modeloOrcamento } from '../../orcamentos/modeloOrcamento';
import { htmlOrcamento } from '../../orcamentos/htmlOrcamento';
import type { CondicaoPagamento } from '../../negociacao/condicaoPagamento';
import { pedir } from '../../../../shared/api/cliente';

const API = `${API_URL}/api/vendas/pdv/pedidos-abertos`;

export type TipoPedidoAberto = 'ORCAMENTO' | 'SUSPENSA';
export type SituacaoPedido = 'VALIDO' | 'VENCIDO' | 'CONVERTIDO' | 'SUSPENSA';

export interface PedidoAbertoResumo {
  id: number; tipo: TipoPedidoAberto; situacao: SituacaoPedido; cliente: string; idCliente: number | null; contato: string | null;
  operador: string | null; total: number; custo: number; observacao: string | null; criadoEm: string; validade: string | null;
  qtdItens: number; idVendaGerada: number | null;
  /** O orçamento virou pedido faturado (Vendas › Pedidos faturados), não venda de balcão. */
  virouPedido?: boolean;
  /** Venda suspensa: orçamento de onde veio (null = venda avulsa). */
  idOrcamento?: number | null;
  /** Orçamento: vendas suspensas ligadas a ele e o que o cliente já pagou (sinais). */
  suspensas?: number; recebido?: number;
}

export interface ItemPedidoAberto {
  idItem: number; sku: string; nome: string; idUnidade: number | null; unidade: string | null; quantidade: number;
  precoTabela: number; precoUnitario: number; desconto: number; total: number;
  componentes?: Array<{ slot: number; idItem: number; quantidade: number }>;
  /** Negociação: unidade base (preço por L, kg, m...), categoria (seções da proposta), custo, item travado e faixas. */
  fator?: number; siglaBase?: string | null; categoria?: string | null; custoUnitarioBase?: number; travado?: boolean;
  faixas?: Array<{ quantidadeMinima: number; precoUnitario: number }>;
}

export interface PedidoAbertoDetalhe {
  id: number; tipo: TipoPedidoAberto; situacao: SituacaoPedido; cliente: string; idCliente: number | null; contato: string | null;
  operador: string | null; observacao: string | null; validade: string | null; criadoEm: string;
  /** Venda suspensa: orçamento de onde veio (null = venda avulsa). */
  idOrcamento?: number | null;
  /** Prazo de entrega (texto livre) e a descrição de cada seção do documento, pelo título da seção. */
  prazoEntrega?: string | null; descricoesSecoes?: Record<string, string>;
  /** Já pago pelo cliente neste orçamento (sinais registrados), em R$. */
  recebido?: number;
  totalBruto: number; totalDesconto: number; total: number; itens: ItemPedidoAberto[];
  /** Orçamento de negociação (null = orçamento comum). */
  margemAlvo?: number | null; condicaoPagamento?: string | null; autorizadoPor?: string | null;
  /** Condição em campos (null = a combinar ou só o texto). */
  condicao?: CondicaoPagamento | null;
  /** Telefone principal do cliente cadastrado (só no detalhe). */
  telefoneCliente?: string | null;
}

export interface NovoPedidoAberto {
  tipo: TipoPedidoAberto;
  itens: Array<{ idItem: number; quantidade: number; idUnidade?: number | null; precoUnitario?: number; componentes?: Array<{ slot: number; idItem: number; quantidade: number }> }>;
  clienteNome?: string; idCliente?: number | null; contato?: string; observacao?: string; validadeDias?: number;
  /** Suspensa: orçamento que estava sendo vendido. */
  idOrcamento?: number | null;
}


/** Evento da linha do tempo do orçamento/pedido (vendas_pedidos_historico). */
export type EventoHistorico = 'CRIADO' | 'ALTERADO' | 'RENEGOCIADO' | 'VALIDADE_RENOVADA' | 'PAGAMENTO_RECEBIDO' | 'PAGAMENTO_DEVOLVIDO'
  | 'SUSPENSO' | 'VENDIDO' | 'VIROU_PEDIDO' | 'DEVOLUCAO';
export interface LinhaHistorico { idItem: number; nome: string; unidade?: string | null; quantidade: number; preco: number; total: number }
export interface ItemAlteradoHistorico {
  idItem: number; nome: string; unidade?: string | null;
  quantidadeAntes: number; quantidadeDepois: number; precoAntes: number; precoDepois: number; totalAntes: number; totalDepois: number;
}
export interface EventoPedido {
  id: number; evento: EventoHistorico; descricao: string; motivo: string | null; totalAntes: number | null; totalDepois: number | null;
  detalhe: { incluidos: LinhaHistorico[]; removidos: LinhaHistorico[]; alterados: ItemAlteradoHistorico[] } | null;
  idReferencia: number | null; operador: string; quando: string;
}

export const pedidosAbertosApi = {
  /** Linha do tempo do orçamento (criado, alterações com o que mudou, pagamentos, suspensão, venda/pedido). */
  historico: (id: number) => pedir<EventoPedido[]>(`${API}/${id}/historico`, undefined, 'Erro ao carregar o histórico.'),
  salvar: (dados: NovoPedidoAberto) => pedir<{ id: number; tipo: TipoPedidoAberto; totalLiquido: number }>(API, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...dados, operador: operadorAtual() }),
  }, 'Erro ao salvar.'),
  listar: (tipo: TipoPedidoAberto, situacao = 'ABERTOS', busca = '') =>
    pedir<PedidoAbertoResumo[]>(`${API}?${new URLSearchParams({ tipo, situacao, busca })}`, undefined, 'Erro ao listar.'),
  detalhe: (id: number) => pedir<PedidoAbertoDetalhe>(`${API}/${id}`, undefined, 'Erro ao carregar.'),
  retomar: (id: number) => pedir<PedidoAbertoDetalhe>(`${API}/${id}/retomar`, { method: 'POST' }, 'Erro ao retomar.'),
  excluir: (id: number) => pedir<{ success: boolean }>(`${API}/${id}`, { method: 'DELETE' }, 'Erro ao excluir.'),
  /** Liga o orçamento (ou venda suspensa) a um cliente do cadastro. */
  definirCliente: (id: number, idCliente: number) => pedir<{ success: boolean; idCliente: number; cliente: string }>(`${API}/${id}/cliente`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idCliente }),
  }, 'Erro ao definir o cliente.'),
};


/** Imprime o orçamento (comum ou negociado) no modelo da empresa: o mesmo desenho do PDF (orcamentos/modeloOrcamento). */
export const imprimirOrcamento = (o: PedidoAbertoDetalhe) => imprimirHtml(htmlOrcamento(modeloOrcamento(o, lerConfiguracoes().empresa)));
