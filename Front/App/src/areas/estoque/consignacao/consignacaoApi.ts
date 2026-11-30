// Consignação: mercadoria do parceiro na nossa prateleira (vendemos por comissão). API e tipos; backend em
// areas/estoque/consignacao. Ver docs/plano-consignacao.md.
import { API_URL } from '../../../shared/api/config';
import { operadorAtual } from '../../vendas/caixa/caixaApi';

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
  chave: string; data: string; origem: 'MOVIMENTO' | 'ACERTO' | 'VENDA'; tipo: TipoTroca | 'ACERTO' | 'REPASSE'; direcao: DirecaoTroca | DirecaoAcerto | 'REPASSE';
  valor: number; valido: boolean; efeito: number; saldo: number; id: number; observacao: string | null; operador: string;
  itens?: ItemTroca[]; forma?: string;
  /** Repasse das vendas do dia: cada venda e o valor (à vista no dia; a prazo quando o cliente pagou). */
  vendas?: Array<{ idVenda: number; valor: number; aPrazo: boolean }>;
}
/** Conta corrente com o parceiro. Saldo positivo = o parceiro nos deve. */
export interface ContaParceiro {
  parceiro: Parceiro; linhas: LinhaConta[]; passamos: number; recebemos: number; pagamos: number; recebidoDele: number;
  /** Repasse das vendas dele que já entrou (devemos a ele) e o que ainda depende de o cliente pagar (a prazo). */
  repasses: number; repassePendente: number;
  saldo: number; aFavorDe: 'NOS' | 'PARCEIRO' | null;
}

export interface LinhaVendaParceiro {
  idVenda: number; tipo: 'VENDA' | 'DEVOLUCAO' | 'CANCELAMENTO'; quando: string; cliente: string; sku: string; nome: string; unidade: string;
  quantidade: number; valorVenda: number; frete: number; taxa: number; base: number; comissao: number; repasse: number; custoParceiro: number;
}
export interface LinhaMercadoria { sku: string; nome: string; quantidade: number; valor: number }
/** Prestação de contas do mês com o parceiro. */
export interface PrestacaoContas {
  parceiro: Parceiro; mes: string; inicio: string; fim: string;
  vendas: { linhas: LinhaVendaParceiro[]; totais: { valorVenda: number; frete: number; taxa: number; base: number; comissao: number; repasse: number } };
  repasse: { entrouNoMes: number; pendenteAPrazo: number };
  /** ajustes: diferenças de inventário/ajuste na parte dele (negativa = falta, positiva = sobra), pelo custo dele. */
  mercadoria: { recebida: LinhaMercadoria[]; devolvida: LinhaMercadoria[]; ajustes: LinhaMercadoria[] };
  trocas: Troca[];
  pagamentos: Array<{ id: number; data: string; direcao: DirecaoAcerto; valor: number; forma: string; observacao: string | null }>;
  conta: { saldoFimDoMes: number; saldoHoje: number; aFavorDeHoje: 'NOS' | 'PARCEIRO' | null };
  estoqueHoje: { itens: number; quantidade: number; valor: number };
}
export interface CategoriaPosicao { categoria: string; itens: number; qtdNosso: number; valorNosso: number; qtdParceiro: number; valorParceiro: number }
export interface PosicaoDono {
  parceiro: Parceiro; itens: Array<ItemConsignacao & { valorNosso: number }>; categorias: CategoriaPosicao[]; valorNosso: number; valorParceiro: number;
}

const ler = async <T,>(r: Response, erro: string): Promise<T> => {
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d.error) throw new Error('Rota não encontrada: reinicie o backend.');
  if (!r.ok) throw new Error(d.error || erro);
  return d as T;
};
const enviar = (url: string, method: string, corpo: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(corpo as object), operador: operadorAtual() }) });

export const consignacaoApi = {
  parceiros: async () => ler<Parceiro[]>(await fetch(`${API}/parceiros`), 'Erro ao listar os parceiros.'),
  salvarParceiro: async (id: number | null, d: DadosParceiro) =>
    ler<{ id?: number }>(await enviar(id ? `${API}/parceiros/${id}` : `${API}/parceiros`, id ? 'PUT' : 'POST', d), 'Erro ao salvar o parceiro.'),
  linhas: async () => ler<LinhaCategoria[]>(await fetch(`${API}/linhas`), 'Erro ao listar as categorias.'),
  definirDono: async (idCategoria: number, idParceiro: number | null, margemPct: number | null) =>
    ler(await enviar(`${API}/linhas/${idCategoria}`, 'PUT', { idParceiro, margemPct }), 'Erro ao definir o dono.'),
  buscarItens: async (busca: string, idParceiro: number) =>
    ler<ItemConsignacao[]>(await fetch(`${API}/itens?busca=${encodeURIComponent(busca)}&idParceiro=${idParceiro}`), 'Erro ao buscar itens.'),
  estoque: async (idParceiro: number, busca = '') =>
    ler<{ itens: ItemConsignacao[]; resumo: { itens: number; quantidade: number; valor: number; inconsistentes: number } }>(
      await fetch(`${API}/parceiros/${idParceiro}/estoque?busca=${encodeURIComponent(busca)}`), 'Erro ao carregar o estoque do parceiro.'),
  receber: async (idParceiro: number, itens: Array<{ idItem: number; quantidade: number; custoUnitario: number }>, observacao: string) =>
    ler<{ itens: number; valor: number }>(await enviar(`${API}/parceiros/${idParceiro}/recebimentos`, 'POST', { itens, observacao }), 'Erro ao receber a mercadoria.'),
  devolver: async (idParceiro: number, itens: Array<{ idItem: number; quantidade: number }>, observacao: string) =>
    ler<{ itens: number; valor: number }>(await enviar(`${API}/parceiros/${idParceiro}/retornos`, 'POST', { itens, observacao }), 'Erro ao devolver ao parceiro.'),
  trocaSugerida: async (idParceiro: number, direcao: DirecaoTroca, idCategoria: number) =>
    ler<ItemConsignacao[]>(await fetch(`${API}/parceiros/${idParceiro}/troca-sugerida?direcao=${direcao}&idCategoria=${idCategoria}`), 'Erro ao montar a troca.'),
  registrarTroca: async (idParceiro: number, direcao: DirecaoTroca, tipo: TipoTroca, itens: Array<{ idItem: number; quantidade: number; custoUnitario?: number }>, observacao: string) =>
    ler<{ id: number; itens: number; valor: number }>(await enviar(`${API}/parceiros/${idParceiro}/trocas`, 'POST', { direcao, tipo, itens, observacao }), 'Erro ao registrar o movimento.'),
  trocas: async (idParceiro: number) => ler<Troca[]>(await fetch(`${API}/parceiros/${idParceiro}/trocas`), 'Erro ao listar as trocas.'),
  conta: async (idParceiro: number) => ler<ContaParceiro>(await fetch(`${API}/parceiros/${idParceiro}/conta`), 'Erro ao carregar a conta do parceiro.'),
  registrarAcerto: async (idParceiro: number, d: { data: string; direcao: DirecaoAcerto; valor: number; forma: string; observacao: string }) =>
    ler<{ id: number }>(await enviar(`${API}/parceiros/${idParceiro}/acertos`, 'POST', d), 'Erro ao registrar o pagamento.'),
  estornarAcerto: async (idAcerto: number) => ler(await enviar(`${API}/acertos/${idAcerto}/estornar`, 'PUT', {}), 'Erro ao estornar o pagamento.'),
  prestacao: async (idParceiro: number, mes: string) =>
    ler<PrestacaoContas>(await fetch(`${API}/parceiros/${idParceiro}/prestacao?mes=${mes}`), 'Erro ao montar a prestação de contas.'),
  posicao: async (idParceiro: number) => ler<PosicaoDono>(await fetch(`${API}/posicao?idParceiro=${idParceiro}`), 'Erro ao montar a posição por dono.'),
};

export const ROTULO_FREQUENCIA: Record<FrequenciaAcerto, string> = { SEMANAL: 'Semanal', QUINZENAL: 'Quinzenal', MENSAL: 'Mensal' };
export const ROTULO_DIRECAO: Record<DirecaoTroca, string> = { PARA_PARCEIRO: 'Nosso → parceiro', DO_PARCEIRO: 'Parceiro → nosso' };
export const FORMAS_ACERTO = [
  { value: 'PIX', label: 'PIX' }, { value: 'DINHEIRO', label: 'Dinheiro' }, { value: 'TRANSFERENCIA', label: 'Transferência' },
  { value: 'MERCADORIA', label: 'Mercadoria' }, { value: 'OUTRO', label: 'Outro' },
];
