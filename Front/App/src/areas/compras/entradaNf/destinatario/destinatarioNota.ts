// Destinatário da nota de entrada e quem pagou (nota no CPF do sócio ou de terceiro, comum em compra pelo Mercado Livre).
// Backend: GET/PUT /api/compras/lotes/:id/pagamento.
import { API_URL } from '../../../../shared/api/config';
import { formatarDocumento } from '../../../../shared/formularios/documentos';

export type OrigemPagamento = 'LOJA' | 'SOCIO' | 'TERCEIRO';

export interface PagamentoDaNota {
  destinatario: { tipo: 'CPF' | 'CNPJ'; documento: string; nome: string | null } | null;
  /** null = sem CNPJ da loja cadastrado (Notas fiscais › Empresa) ou nota sem destinatário. */
  daLoja: boolean | null;
  origem: OrigemPagamento;
  nome: string | null;
  idParceiro: number | null;
  valorNota: number;
  editavel: boolean;
  reembolso: { idTitulo: number; favorecido: string; valor: number; vencimento: string; status: string } | null;
}

export interface EscolhaPagamento { origem: OrigemPagamento; nome?: string | null; reembolsar?: boolean; vencimento?: string | null; forma?: string }

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (v: string) => v.split('-').reverse().join('/');

/** Mostra o aviso quando a nota não saiu para a loja ou quando já foi dito que outro pagou. */
export const precisaAvisar = (p: PagamentoDaNota | null) => Boolean(p && (p.daLoja === false || p.origem !== 'LOJA'));

export const textoDestinatario = (d: PagamentoDaNota['destinatario']) =>
  (d ? `${d.tipo} ${formatarDocumento(d.documento)}${d.nome ? ` (${d.nome})` : ''}` : 'sem destinatário');

/** O que foi decidido, numa frase. */
export const resumoDoPagamento = (p: PagamentoDaNota) => {
  if (p.origem === 'LOJA') return 'Paga pela loja.';
  const quem = p.origem === 'SOCIO' ? `pelo sócio ${p.nome}` : `por ${p.nome} (terceiro)`;
  if (p.reembolso) {
    return `Paga ${quem}: reembolso de ${brl(p.reembolso.valor)} no contas a pagar, vence ${dataBr(p.reembolso.vencimento)}${p.reembolso.status === 'PAGO' ? ' (pago)' : ''}.`;
  }
  return `Paga ${quem}: aporte do sócio, sem conta a pagar.`;
};

/** Nome sugerido para quem pagou: o do destinatário quando a nota saiu num CPF. */
export const nomeSugerido = (p: PagamentoDaNota) => p.nome || (p.destinatario?.tipo === 'CPF' ? p.destinatario.nome : null) || '';

const ler = async <T,>(r: Response, erro: string): Promise<T> => {
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d.error) throw new Error('Rota não encontrada: reinicie o backend (rs).');
  if (!r.ok) throw new Error(d.error || erro);
  return d as T;
};

const API = `${API_URL}/api/compras/lotes`;
export const pagamentoNotaApi = {
  carregar: async (loteId: number) => ler<PagamentoDaNota>(await fetch(`${API}/${loteId}/pagamento`), 'Erro ao carregar o destinatário da nota.'),
  definir: async (loteId: number, e: EscolhaPagamento) => ler(await fetch(`${API}/${loteId}/pagamento`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e),
  }), 'Erro ao salvar quem pagou a nota.'),
};
