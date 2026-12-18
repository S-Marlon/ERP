// API de contas a receber (/api/financeiro/receber)
import { useEffect, useState } from 'react';
import { operadorAtual } from '../../vendas/caixa/caixaApi';
import { API_URL } from '../../../shared/api/config';
import { pedir } from '../../../shared/api/cliente';

const API = `${API_URL}/api/financeiro/receber`;

export type SituacaoTitulo = 'VENCIDO' | 'VENCE_HOJE' | 'A_VENCER' | 'SEM_PRAZO' | 'PAGO' | 'CANCELADO';

export interface Titulo {
  idTitulo: number;
  idCliente: number;
  cliente: string;
  idVenda: number | null;
  parcela: number;
  totalParcelas: number;
  descricao: string | null;
  /** null = sem prazo (paga quando puder) */
  vencimento: string | null;
  valor: number;
  valorPago: number;
  saldo: number;
  status: 'ABERTO' | 'PAGO' | 'CANCELADO';
  /** Como vai ser pago (BOLETO, PIX…) e a linha digitável do boleto, quando houver. */
  forma?: string | null;
  codigoBarras?: string | null;
  situacao: SituacaoTitulo;
  diasAtraso: number;
  criadoEm: string;
}

export interface Baixa {
  idBaixa: number; forma: string; valor: number; idCaixa: number | null;
  observacao: string | null; operador: string; estornadoEm: string | null; criadoEm: string;
}

export interface SituacaoCliente {
  idCliente: number;
  limite: number | null;
  bloqueado: boolean;
  observacao: string | null;
  emAberto: number;
  vencido: number;
  qtdVencidas: number;
  disponivel: number | null;
  titulos: Titulo[];
}

export interface ResumoReceber { emAberto: number; vencido: number; qtdVencidos: number; venceHoje: number; proximos7: number; recebidoMes: number; semPrazo: number; qtdSemPrazo: number }

const enviar = (metodo: 'POST' | 'PUT', corpo: unknown): RequestInit => ({
  method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(corpo as object), operador: operadorAtual() }),
});

/** Crédito do cliente na loja (sinal, crédito de devolução) ainda não usado. */
export interface CreditoDoCliente {
  idCredito: number; valor: number; usado: number; saldo: number; forma: string;
  /** De onde veio: ORCAMENTO, DEVOLUCAO, HIDRAULICA_MONTAGENS_OS... (null = sinal avulso no caixa) */
  origem: string | null; idOrigem: number | null; statusOrigem: string | null; observacao: string | null; data: string;
}

export interface ContaCliente {
  idCliente: number; cliente: string; limite: number | null; bloqueado: boolean;
  emAberto: number; vencido: number; qtdVencidas: number; disponivel: number | null; credito: number;
  titulos: Titulo[]; creditos: CreditoDoCliente[];
  /** Telefone principal do cadastro (cobrança pelo WhatsApp). */
  telefone: string | null;
  /** Saldo em aberto por faixa de atraso; inadimplente = mais de 30 dias de atraso. */
  inadimplencia: {
    semPrazo: number; aVencer: number; ate30: number; ate60: number; ate90: number; mais90: number; vencido: number; maiorAtraso: number;
    situacao: 'EM_DIA' | 'ATRASADO' | 'INADIMPLENTE';
  };
  /** Parcelas pagas nos últimos 12 meses: em dia ou com atraso. */
  pontualidade: { parcelas: number; emDia: number; atrasadas: number; mediaAtraso: number; maiorAtraso: number };
  pedidos: Array<{ id: number; status: string; origem: string; total: number; data: string; validade: string | null; valido: boolean; recebido: number }>;
  pagamentos: Array<{ idBaixa: number; forma: string; valor: number; observacao: string | null; operador: string; estornado: boolean; quando: string; idTitulo: number; idVenda: number | null; descricao: string | null }>;
}

export interface ReciboConta {
  recibo: Array<{ idTitulo: number; idVenda: number | null; descricao: string; vencimento: string | null; forma: string; valor: number; quitou: boolean }>;
  recebido: number; usadoCredito: number; devidoAntes: number; devidoDepois: number;
}

export const receberApi = {
  /** Conta do cliente: o que deve, o crédito, orçamentos/pedidos em aberto e os pagamentos. */
  conta: (idCliente: number) => pedir<ContaCliente>(`${API}/clientes/${idCliente}/conta`, undefined, 'Erro ao carregar a conta do cliente.'),
  /** "Pagou R$ X": usa os créditos escolhidos e o valor, abatendo das parcelas mais antigas. */
  receberDaConta: (idCliente: number, dados: { valor: number; forma: string; creditos: number[]; observacao?: string }) =>
    pedir<ReciboConta>(`${API}/clientes/${idCliente}/receber`, enviar('POST', dados), 'Erro ao receber pela conta do cliente.'),
  listar: (filtros: { situacao?: string; busca?: string; idCliente?: number }) =>
    pedir<Titulo[]>(`${API}?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`,
      undefined, 'Erro ao listar as contas a receber.'),
  resumo: () => pedir<ResumoReceber>(`${API}/resumo`, undefined, 'Erro ao carregar o resumo.'),
  cliente: (idCliente: number) => pedir<SituacaoCliente>(`${API}/clientes/${idCliente}`, undefined, 'Erro ao carregar a situação do cliente.'),
  salvarCredito: (idCliente: number, dados: { limite: number | null; bloqueado: boolean; observacao?: string }) =>
    pedir<{ success: boolean }>(`${API}/clientes/${idCliente}/credito`, enviar('PUT', dados), 'Erro ao salvar o crédito.'),
  baixas: (idTitulo: number) => pedir<Baixa[]>(`${API}/${idTitulo}/baixas`, undefined, 'Erro ao listar os recebimentos.'),
  receber: (idTitulo: number, forma: string, valor: number, observacao?: string) =>
    pedir<{ success: boolean; status: string }>(`${API}/${idTitulo}/baixas`, enviar('POST', { forma, valor, observacao }), 'Erro ao registrar o recebimento.'),
  /** Cola (ou tira, com vazio) a linha digitável do boleto da parcela em aberto. */
  salvarBoleto: (idTitulo: number, codigoBarras: string | null) =>
    pedir<{ success: boolean; codigoBarras: string | null }>(`${API}/${idTitulo}/boleto`, enviar('PUT', { codigoBarras }), 'Erro ao salvar o boleto.'),
  estornar: (idBaixa: number, motivo: string) =>
    pedir<{ success: boolean }>(`${API}/baixas/${idBaixa}/estornar`, enviar('POST', { motivo }), 'Erro ao estornar o recebimento.'),
};

/** Situação de crédito do cliente (PDV): dívida em aberto, vencidos e limite. */
export const useSituacaoCliente = (idCliente: number | null | undefined) => {
  const [situacao, setSituacao] = useState<SituacaoCliente | null>(null);
  useEffect(() => {
    // id negativo = cliente cadastrado sem conexão (ainda não existe no servidor)
    if (!idCliente || idCliente < 0) { setSituacao(null); return; }
    let ativo = true;
    receberApi.cliente(idCliente).then(s => { if (ativo) setSituacao(s); }).catch(() => { if (ativo) setSituacao(null); });
    return () => { ativo = false; };
  }, [idCliente]);
  return situacao;
};

export const ROTULO_SITUACAO: Record<SituacaoTitulo, { label: string; color: string }> = {
  VENCIDO: { label: 'Vencida', color: 'red' },
  VENCE_HOJE: { label: 'Vence hoje', color: 'orange' },
  A_VENCER: { label: 'A vencer', color: 'blue' },
  SEM_PRAZO: { label: 'Sem prazo', color: 'purple' },
  PAGO: { label: 'Paga', color: 'green' },
  CANCELADO: { label: 'Cancelada', color: 'default' },
};

export const dataBr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
