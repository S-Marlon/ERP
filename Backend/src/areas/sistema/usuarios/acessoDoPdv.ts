// Acesso "só PDV" (regras puras): usuário cujo cargo tem acesso = 'PDV' (sistema_cargos.acesso) só vende e opera o caixa.
// Grava apenas o que o PDV e o painel do caixa gravam (venda, cancelamento/ajuste/devolução, orçamento e venda suspensa,
// cliente rápido, sinal, abrir/lançar/fechar o caixa, receber o fiado na conta do cliente, conferir a senha de autorização)
// e não lê os dados de gestão (financeiro, compras, notas, patrimônio, painéis, histórico de caixas, consignação).
// Trava de uso (o usuário vem do cabeçalho x-usuario-id), não login. Middleware em travaDoParceiro.ts.

export const ACESSOS = ['COMPLETO', 'PDV'] as const;
export type Acesso = typeof ACESSOS[number];

/** Valor guardado no cargo → acesso (qualquer outro = COMPLETO, como sempre foi). */
export const lerAcesso = (valor: unknown): Acesso => (String(valor ?? '').toUpperCase() === 'PDV' ? 'PDV' : 'COMPLETO');

/** Gravações que o PDV e o caixa fazem. */
const GRAVACOES_DO_PDV = [
  /^\/api\/vendas\/pdv(\/|$)/,
  /^\/api\/vendas\/caixa\/(abrir|movimentos|fechar)$/,
  /^\/api\/vendas\/adiantamentos(\/\d+\/devolver)?$/,
  /^\/api\/vendas\/negociacao\/preparar$/,
  /^\/api\/vendas\/configuracoes\/conferir-senha$/,
  /^\/api\/financeiro\/receber\/clientes\/\d+\/receber$/,
  /^\/api\/financeiro\/receber\/\d+\/baixas$/,
  /^\/api\/sistema\/usuarios\/\d+\/(uso|conferir-senha)$/,
];

/** Leituras fechadas (dados de gestão da loja). */
const LEITURAS_FECHADAS = [
  '/api/financeiro', '/api/compras', '/api/fiscal', '/api/patrimonio', '/api/inicio', '/api/sistema/backup',
  '/api/vendas/painel', '/api/vendas/pedidos', '/api/vendas/pedidos-faturados', '/api/estoque/consignacao',
  '/api/parceiros/fornecedores', '/api/stagings', '/api/pedidos',
];
/** Leituras liberadas dentro das fechadas (o que o PDV e o caixa pedem). */
const LEITURAS_LIBERADAS = [
  /^\/api\/fiscal\/certificado(\/|$)/,
  /^\/api\/financeiro\/receber\/clientes\/\d+(\/conta)?$/,
  /^\/api\/financeiro\/receber\/\d+\/baixas$/,
  /^\/api\/estoque\/consignacao\/parceiros$/, // nome de quem recebe a venda do item consignado
];
/** Lista de caixas (histórico com os valores de todos os dias): fechada; o caixa aberto e o detalhe de um caixa, não. */
const LISTA_DE_CAIXAS = '/api/vendas/caixas';

const dentro = (caminho: string, prefixo: string) => caminho === prefixo || caminho.startsWith(`${prefixo}/`);

/** O usuário "só PDV" pode fazer esta chamada? `caminho` sem a query (ex.: /api/vendas/pdv/vendas). */
export const pdvPode = (metodo: string, caminho: string): boolean => {
  const c = caminho.replace(/\/+$/, '') || '/';
  const m = metodo.toUpperCase();
  if (m === 'OPTIONS') return true;
  if (m === 'GET' || m === 'HEAD') {
    if (c === LISTA_DE_CAIXAS) return false;
    if (LEITURAS_LIBERADAS.some(r => r.test(c))) return true;
    return !LEITURAS_FECHADAS.some(p => dentro(c, p));
  }
  return GRAVACOES_DO_PDV.some(r => r.test(c));
};
