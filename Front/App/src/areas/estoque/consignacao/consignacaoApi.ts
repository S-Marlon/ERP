// Consignação: mercadoria do parceiro na nossa prateleira (vendemos por comissão). API e tipos; backend em
// areas/estoque/consignacao. Ver docs/plano-consignacao.md.
import { API_URL } from '../../../shared/api/config';
import { operadorAtual } from '../../vendas/caixa/caixaApi';
import { json, pedir } from '../../../shared/api/cliente';
import type { LinhaAuditoria } from './portal/portalApi';

const API = `${API_URL}/api/estoque/consignacao`;

export type FrequenciaAcerto = 'SEMANAL' | 'QUINZENAL' | 'MENSAL';
export type DirecaoTroca = 'PARA_PARCEIRO' | 'DO_PARCEIRO';
/** TROCA só muda o dono (fica na prateleira); ENTREGA: o nosso sai daqui para a loja dele; COMPRA: o dele chega já como nosso. */
export type TipoTroca = 'TROCA' | 'ENTREGA' | 'COMPRA';
export type DirecaoAcerto = 'PAGAMOS' | 'RECEBEMOS';

export interface Parceiro {
  id: number; nome: string; cnpj: string | null; contato: string | null; chavePix: string | null;
  /** Frações: 0.08 = 8%. */
  comissaoPct: number; margemPadrao: number | null; margemMinima: number | null;
  acertoFrequencia: FrequenciaAcerto; ativo: boolean; observacao: string | null;
  valorEstoque?: number; itensComSaldo?: number; categorias?: number;
}
export type DadosParceiro = Omit<Parceiro, 'id' | 'valorEstoque' | 'itensComSaldo' | 'categorias'>;

export interface LinhaCategoria {
  idCategoria: number; nome: string; caminho: string; nivel: number;
  idParceiro: number | null; parceiro: string | null; herdado: boolean; margemPct: number | null; itens: number;
}

export interface ItemConsignacao {
  idItem: number; sku: string; nome: string; unidade: string; idCategoria: number | null; categoria: string | null;
  /** Físico na prateleira, o que é nosso, o que é deste parceiro e de todos os parceiros. */
  total: number; nosso: number; doParceiro: number; deTodosParceiros: number; inconsistente: boolean;
  custoNosso: number; custoParceiro: number; valorParceiro: number; quantidadeSugerida?: number;
}

export interface ItemTroca { idItem: number; sku: string; nome: string; unidade: string; quantidade: number; custoUnitario: number; valorTotal: number }
export interface Troca {
  id: number; direcao: DirecaoTroca; tipo: TipoTroca; valorTotal: number; observacao: string | null; status: string; operador: string; criada: string;
  itens?: ItemTroca[];
}
/** Linha do extrato da conta com o parceiro: movimento de mercadoria ou pagamento, com o efeito e o saldo acumulado. */
export interface LinhaConta {
  chave: string; data: string; origem: 'MOVIMENTO' | 'ACERTO' | 'VENDA' | 'RECEBIDO'; tipo: TipoTroca | 'ACERTO' | 'REPASSE' | 'RECEBIDO';
  direcao: DirecaoTroca | DirecaoAcerto | 'REPASSE' | 'RECEBIDO';
  valor: number; valido: boolean; efeito: number; saldo: number; id: number; observacao: string | null; operador: string;
  itens?: ItemTroca[]; forma?: string;
  /** Repasse das vendas do dia (ou vendas pagas na conta dele): cada venda e o valor (à vista no dia; a prazo quando o cliente pagou). */
  vendas?: Array<{ idVenda: number; valor: number; aPrazo: boolean }>;
}
/** Conta corrente com o parceiro. Saldo positivo = o parceiro nos deve. */
export interface ContaParceiro {
  parceiro: Parceiro; linhas: LinhaConta[]; passamos: number; recebemos: number; pagamos: number; recebidoDele: number;
  /** Repasse das vendas dele que já entrou (devemos a ele) e o que ainda depende de o cliente pagar (a prazo). */
  repasses: number; repassePendente: number;
  /** Vendas pagas na conta dele (PIX/maquininha dele): ele recebeu o dinheiro todo, soma a nosso favor. */
  recebidoPeloParceiro: number;
  saldo: number; aFavorDe: 'NOS' | 'PARCEIRO' | null;
}

export interface LinhaVendaParceiro {
  idVenda: number; tipo: 'VENDA' | 'DEVOLUCAO' | 'CANCELAMENTO'; quando: string; cliente: string; sku: string; nome: string; unidade: string;
  quantidade: number; valorVenda: number; frete: number; taxa: number; base: number; comissao: number; repasse: number; custoParceiro: number;
}
export interface LinhaMercadoria { sku: string; nome: string; quantidade: number; valor: number }
/** Prestação de contas do período (semana ou mês) com o parceiro. */
export interface PrestacaoContas {
  /** mes: AAAA-MM quando o período é um mês; null quando é um intervalo (ex.: a semana). */
  parceiro: Parceiro; mes: string | null; inicio: string; fim: string;
  vendas: { linhas: LinhaVendaParceiro[]; totais: { valorVenda: number; frete: number; taxa: number; base: number; comissao: number; repasse: number } };
  repasse: { entrouNoMes: number; pendenteAPrazo: number };
  /** Vendas pagas na conta dele no período. */
  recebidoPeloParceiro: { total: number; vendas: Array<{ dia: string; idVenda: number; valor: number }> };
  /** ajustes: diferenças de inventário/ajuste na parte dele (negativa = falta, positiva = sobra), pelo custo dele. */
  mercadoria: { recebida: LinhaMercadoria[]; devolvida: LinhaMercadoria[]; ajustes: LinhaMercadoria[] };
  trocas: Troca[];
  pagamentos: Array<{ id: number; data: string; direcao: DirecaoAcerto; valor: number; forma: string; observacao: string | null }>;
  conta: { saldoInicio: number; saldoFimDoMes: number; saldoHoje: number; aFavorDeHoje: 'NOS' | 'PARCEIRO' | null };
  estoqueHoje: { itens: number; quantidade: number; valor: number };
}
export interface CategoriaPosicao { categoria: string; itens: number; qtdNosso: number; valorNosso: number; qtdParceiro: number; valorParceiro: number }
export interface PosicaoDono {
  parceiro: Parceiro; itens: Array<ItemConsignacao & { valorNosso: number }>; categorias: CategoriaPosicao[]; valorNosso: number; valorParceiro: number;
}

const enviar = (metodo: 'POST' | 'PUT', corpo: unknown) => json(metodo, { ...(corpo as object), operador: operadorAtual() });

export const consignacaoApi = {
  parceiros: async () => pedir<Parceiro[]>(`${API}/parceiros`, undefined, 'Erro ao listar os parceiros.'),
  salvarParceiro: async (id: number | null, d: DadosParceiro) =>
    pedir<{ id?: number }>(id ? `${API}/parceiros/${id}` : `${API}/parceiros`, enviar(id ? 'PUT' : 'POST', d), 'Erro ao salvar o parceiro.'),
  linhas: async () => pedir<LinhaCategoria[]>(`${API}/linhas`, undefined, 'Erro ao listar as categorias.'),
  definirDono: async (idCategoria: number, idParceiro: number | null, margemPct: number | null) =>
    pedir<any>(`${API}/linhas/${idCategoria}`, enviar('PUT', { idParceiro, margemPct }), 'Erro ao definir o dono.'),
  buscarItens: async (busca: string, idParceiro: number) =>
    pedir<ItemConsignacao[]>(`${API}/itens?busca=${encodeURIComponent(busca)}&idParceiro=${idParceiro}`, undefined, 'Erro ao buscar itens.'),
  estoque: async (idParceiro: number, busca = '') =>
    pedir<{ itens: ItemConsignacao[]; resumo: { itens: number; quantidade: number; valor: number; inconsistentes: number } }>(`${API}/parceiros/${idParceiro}/estoque?busca=${encodeURIComponent(busca)}`, undefined, 'Erro ao carregar o estoque do parceiro.'),
  receber: async (idParceiro: number, itens: Array<{ idItem: number; quantidade: number; custoUnitario: number }>, observacao: string) =>
    pedir<{ itens: number; valor: number }>(`${API}/parceiros/${idParceiro}/recebimentos`, enviar('POST', { itens, observacao }), 'Erro ao receber a mercadoria.'),
  devolver: async (idParceiro: number, itens: Array<{ idItem: number; quantidade: number }>, observacao: string) =>
    pedir<{ itens: number; valor: number }>(`${API}/parceiros/${idParceiro}/retornos`, enviar('POST', { itens, observacao }), 'Erro ao devolver ao parceiro.'),
  trocaSugerida: async (idParceiro: number, direcao: DirecaoTroca, idCategoria: number) =>
    pedir<ItemConsignacao[]>(`${API}/parceiros/${idParceiro}/troca-sugerida?direcao=${direcao}&idCategoria=${idCategoria}`, undefined, 'Erro ao montar a troca.'),
  registrarTroca: async (idParceiro: number, direcao: DirecaoTroca, tipo: TipoTroca, itens: Array<{ idItem: number; quantidade: number; custoUnitario?: number }>, observacao: string) =>
    pedir<{ id: number; itens: number; valor: number }>(`${API}/parceiros/${idParceiro}/trocas`, enviar('POST', { direcao, tipo, itens, observacao }), 'Erro ao registrar o movimento.'),
  trocas: async (idParceiro: number) => pedir<Troca[]>(`${API}/parceiros/${idParceiro}/trocas`, undefined, 'Erro ao listar as trocas.'),
  conta: async (idParceiro: number) => pedir<ContaParceiro>(`${API}/parceiros/${idParceiro}/conta`, undefined, 'Erro ao carregar a conta do parceiro.'),
  registrarAcerto: async (idParceiro: number, d: { data: string; direcao: DirecaoAcerto; valor: number; forma: string; observacao: string }) =>
    pedir<{ id: number }>(`${API}/parceiros/${idParceiro}/acertos`, enviar('POST', d), 'Erro ao registrar o pagamento.'),
  estornarAcerto: async (idAcerto: number) => pedir<any>(`${API}/acertos/${idAcerto}/estornar`, enviar('PUT', {}), 'Erro ao estornar o pagamento.'),
  /** Período: { inicio, fim } (AAAA-MM-DD, ex.: a semana do acerto). */
  prestacao: async (idParceiro: number, periodo: { inicio: string; fim: string }) =>
    pedir<PrestacaoContas>(`${API}/parceiros/${idParceiro}/prestacao?inicio=${periodo.inicio}&fim=${periodo.fim}`, undefined, 'Erro ao montar a prestação de contas.'),
  /** O que o parceiro mudou pelo acesso dele (Meus produtos): preço, custo, ajuste e contagem. */
  auditoria: async (idParceiro: number) => pedir<LinhaAuditoria[]>(`${API}/parceiros/${idParceiro}/auditoria`, undefined, 'Erro ao carregar o histórico do parceiro.'),
  posicao: async (idParceiro: number) => pedir<PosicaoDono>(`${API}/posicao?idParceiro=${idParceiro}`, undefined, 'Erro ao montar a posição por dono.'),
};

export const ROTULO_FREQUENCIA: Record<FrequenciaAcerto, string> = { SEMANAL: 'Semanal', QUINZENAL: 'Quinzenal', MENSAL: 'Mensal' };
export const FORMAS_ACERTO = [
  { value: 'PIX', label: 'PIX' }, { value: 'DINHEIRO', label: 'Dinheiro' }, { value: 'TRANSFERENCIA', label: 'Transferência' },
  { value: 'MERCADORIA', label: 'Mercadoria' }, { value: 'OUTRO', label: 'Outro' },
];
