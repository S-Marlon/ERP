// Grava e lê a linha do tempo dos orçamentos e pedidos (vendas_pedidos_historico). Regras em historicoPedido.ts.
import { f4 } from '../../../infra/numeros';
import type { DiferencaItens, EventoHistorico, LinhaHistorico } from './historicoPedido';

export interface NovoEventoHistorico {
  evento: EventoHistorico; descricao: string; motivo?: string | null;
  totalAntes?: number | null; totalDepois?: number | null; detalhe?: DiferencaItens | null;
  idReferencia?: number | null; operador: string;
}

/** Grava um evento (dentro da transação de quem chama). */
export const registrarHistorico = async (conn: any, tenant: number, idVenda: number, e: NovoEventoHistorico) => {
  await conn.execute(
    `INSERT INTO vendas_pedidos_historico (tenant_id, id_venda, evento, descricao, motivo, total_antes, total_depois, detalhe, id_referencia, operador)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenant, idVenda, e.evento, e.descricao.slice(0, 255), e.motivo ? e.motivo.trim().slice(0, 255) || null : null,
      e.totalAntes === undefined || e.totalAntes === null ? null : f4(e.totalAntes),
      e.totalDepois === undefined || e.totalDepois === null ? null : f4(e.totalDepois),
      e.detalhe ? JSON.stringify(e.detalhe) : null, e.idReferencia || null, String(e.operador || 'ADM').slice(0, 60)]);
};

/** Itens de um orçamento/venda no formato da comparação (linha tirada, com quantidade 0, não entra). */
export const itensParaHistorico = async (conn: any, tenant: number, idVenda: number): Promise<LinhaHistorico[]> => {
  const [rows]: any = await conn.execute(
    `SELECT id_item, id_unidade, nome_snapshot, unidade_sigla, quantidade, preco_unitario, total_item
     FROM vendas_pedidos_itens WHERE id_venda = ? AND tenant_id = ? AND quantidade > 0 ORDER BY id_venda_item`, [idVenda, tenant]);
  return rows.map((r: any) => ({
    idItem: Number(r.id_item), idUnidade: r.id_unidade ? Number(r.id_unidade) : null, nome: String(r.nome_snapshot || ''),
    unidade: r.unidade_sigla || null, quantidade: Number(r.quantidade), preco: Number(r.preco_unitario), total: Number(r.total_item),
  }));
};

/** Sinais do cliente ainda em aberto neste orçamento (o que ele pagou e ainda não foi usado nem devolvido). */
export const recebidoAbertoDoOrcamento = async (conn: any, tenant: number, idOrcamento: number) => {
  const [[r]]: any = await conn.execute(
    `SELECT COALESCE(SUM(valor - valor_usado), 0) AS aberto FROM vendas_adiantamentos
     WHERE tenant_id = ? AND origem = 'ORCAMENTO' AND id_origem = ? AND status = 'ABERTO'`, [tenant, idOrcamento]);
  return Number(r?.aberto) || 0;
};

/** Linha do tempo de um orçamento/pedido, do mais novo para o mais antigo. */
export const carregarHistorico = async (conn: any, tenant: number, idVenda: number) => {
  const [rows]: any = await conn.execute(
    `SELECT id_historico, evento, descricao, motivo, total_antes, total_depois, detalhe, id_referencia, operador,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS quando
     FROM vendas_pedidos_historico WHERE tenant_id = ? AND id_venda = ? ORDER BY id_historico DESC`, [tenant, idVenda]);
  return rows.map((r: any) => {
    let detalhe: DiferencaItens | null = null;
    try { detalhe = r.detalhe ? JSON.parse(r.detalhe) : null; } catch { detalhe = null; }
    return {
      id: Number(r.id_historico), evento: r.evento as EventoHistorico, descricao: r.descricao, motivo: r.motivo || null,
      totalAntes: r.total_antes === null ? null : Number(r.total_antes), totalDepois: r.total_depois === null ? null : Number(r.total_depois),
      detalhe, idReferencia: r.id_referencia ? Number(r.id_referencia) : null, operador: r.operador, quando: r.quando,
    };
  });
};
