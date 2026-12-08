// Painel de vendas (Central de vendas): totais do período, comparação, formas, mais vendidos, caixa e pendências.
import { pedir } from '../../../shared/api/cliente';

export interface Painel {
  intervalo: { de: string; ate: string; anteriorDe: string; anteriorAte: string; dias: number; agrupamento: 'hora' | 'dia' };
  totais: {
    qtd: number; faturamento: number; bruto: number; descontos: number; custo: number; taxas: number; qtdCanceladas: number; canceladas: number;
    autorizadas: number; ticketMedio: number; lucroLiquido: number; margemLiquida: number | null;
    faturamentoBruto: number; devolucoes: number; qtdDevolucoes: number;
  };
  anterior: { faturamento: number; qtd: number; ticketMedio: number; margemLiquida: number | null };
  variacao: { faturamento: number | null; qtd: number | null; ticketMedio: number | null };
  formas: Array<{ forma: string; total: number; qtd: number; taxas: number }>;
  serie: Array<{ chave: string; rotulo: string; total: number; qtd: number }>;
  maisVendidos: Array<{ idItem: number; sku: string; nome: string; quantidade: number; unidade: string; total: number; custo: number; vendas: number; margem: number | null }>;
  operadores: Array<{ operador: string; qtd: number; total: number }>;
  clientes: Array<{ idCliente: number; nome: string; qtd: number; total: number }>;
  ultimasVendas: Array<{ idVenda: number; status: string; cliente: string; total: number; criadoEm: string; operador: string | null; autorizado: boolean; formas: string[] }>;
  receber: { emAberto: number; vencido: number; qtdVencidos: number; proximos7: number };
  estoque: { negativos: number };
  caixa: { idCaixa: number; operador: string; abertoEm: string; dinheiroEsperado: number; vendas: number } | null;
}

/** Painel do período (hoje, ontem, 7dias, mes, 30dias ou personalizado com de/ate). */
export const painelVendas = (qs: URLSearchParams) => pedir<Painel>(`/api/vendas/painel?${qs}`, undefined, 'Erro ao carregar o painel.');
