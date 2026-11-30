// Consignação no banco, usado pela própria tela e por quem lança estoque do parceiro (entrada de NF, correção de NF):
// a parte do parceiro em estoque_consignacao_saldos e o quanto do item é nosso.
import { custoMedioAposEntrada, dividirAjuste } from './consignacao';
import { lancarMovimentoEstoque, LancamentoEstoque } from '../depositos';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };
const DEPOSITO = 'VENDA';
const f4 = (v: number) => Number(v || 0).toFixed(4);
const n = (v: unknown) => Number(v) || 0;

/** Parte do parceiro: trava, soma (entrada, com custo médio dele) ou tira (saída). */
export const moverParteParceiro = async (conn: Conn, tenant: number, idParceiro: number, idItem: number, delta: number, custoEntrada = 0) => {
  const [[s]]: any = await conn.execute(
    `SELECT quantidade, custo_medio FROM estoque_consignacao_saldos
     WHERE tenant_id = ? AND id_item = ? AND deposito = ? AND id_parceiro = ? FOR UPDATE`, [tenant, idItem, DEPOSITO, idParceiro]);
  const antes = n(s?.quantidade);
  const custo = delta > 0 && custoEntrada > 0 ? custoMedioAposEntrada(antes, n(s?.custo_medio), delta, custoEntrada) : n(s?.custo_medio) || custoEntrada;
  await conn.execute(
    `INSERT INTO estoque_consignacao_saldos (tenant_id, id_item, deposito, id_parceiro, quantidade, custo_medio) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quantidade = VALUES(quantidade), custo_medio = VALUES(custo_medio)`,
    [tenant, idItem, DEPOSITO, idParceiro, f4(antes + delta), f4(custo)]);
  return { antes, depois: antes + delta };
};

/** Quanto do item (depósito de venda) é nosso, quanto é deste parceiro e o total físico. */
export const partesNoBanco = async (conn: Conn, tenant: number, idItem: number, idParceiro: number) => {
  const [[r]]: any = await conn.execute(
    `SELECT COALESCE((SELECT quantidade_atual FROM estoque_saldos_itens WHERE tenant_id = ? AND id_item = ? AND deposito = ?), 0) AS total,
            COALESCE((SELECT SUM(quantidade) FROM estoque_consignacao_saldos WHERE tenant_id = ? AND id_item = ? AND deposito = ?), 0) AS parceiros,
            COALESCE((SELECT quantidade FROM estoque_consignacao_saldos WHERE tenant_id = ? AND id_item = ? AND deposito = ? AND id_parceiro = ?), 0) AS dele`,
    [tenant, idItem, DEPOSITO, tenant, idItem, DEPOSITO, tenant, idItem, DEPOSITO, idParceiro]);
  return { total: n(r?.total), nosso: n(r?.total) - n(r?.parceiros), doParceiro: n(r?.dele) };
};

/**
 * Ajuste de estoque (inventário, ajuste manual, consumo interno) com dono: num item do depósito de venda com mercadoria de
 * parceiro, divide a diferença entre nós e ele (dividirAjuste) e lança um movimento por dono; a parte dele acompanha.
 * Sem parceiro no item (ou outro depósito), é o lançamento de sempre. Retorna o id do primeiro movimento.
 */
export const lancarAjusteComDono = async (conn: Conn, l: LancamentoEstoque & { contagem: boolean; somenteNosso?: boolean }) => {
  if (l.deposito !== 'VENDA') return (await lancarMovimentoEstoque(conn, l)).idMovimento;
  const [parceiros]: any = await conn.execute(
    `SELECT id_parceiro, quantidade, custo_medio FROM estoque_consignacao_saldos
     WHERE tenant_id = ? AND id_item = ? AND deposito = ? AND quantidade > 0 ORDER BY id_parceiro FOR UPDATE`, [l.tenant, l.idItem, DEPOSITO]);
  if (!parceiros.length) return (await lancarMovimentoEstoque(conn, l)).idMovimento;
  const [[saldo]]: any = await conn.execute(
    `SELECT quantidade_atual FROM estoque_saldos_itens WHERE tenant_id = ? AND id_item = ? AND deposito = ? FOR UPDATE`, [l.tenant, l.idItem, DEPOSITO]);
  const total = n(saldo?.quantidade_atual);
  const custoDe = new Map<number, number>(parceiros.map((x: any) => [Number(x.id_parceiro), n(x.custo_medio)]));
  const { acerto, pecas } = dividirAjuste({
    total, parceiros: parceiros.map((x: any) => ({ idParceiro: Number(x.id_parceiro), quantidade: n(x.quantidade) })),
    tipo: l.tipo, quantidade: l.quantidade, contagem: l.contagem, somenteNosso: l.somenteNosso,
  });
  // acerto: a parte do parceiro acima do físico sai dele (perda dele no relatório); o físico não muda
  for (const a of acerto) {
    const custo = custoDe.get(a.idParceiro) || 0;
    for (const [tipo, dono] of [['SAIDA', a.idParceiro], ['ENTRADA', null]] as const) {
      await conn.execute(
        `INSERT INTO estoque_movimentos
           (tenant_id, id_item, deposito, id_parceiro, tipo_movimento, origem, id_origem, id_origem_item, documento_origem, tipo_recurso,
            quantidade, custo_unitario, custo_total, saldo_anterior, saldo_posterior, observacao)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [l.tenant, l.idItem, DEPOSITO, dono, tipo, l.origem, l.idOrigem ?? null, l.documento ?? null, l.tipoRecurso || 'PRODUTO',
          f4(a.quantidade), f4(custo), f4(custo * a.quantidade), f4(total), f4(total),
          'Acerto da contagem: a parte do parceiro estava acima do que há na prateleira']);
    }
    await moverParteParceiro(conn, l.tenant, a.idParceiro, l.idItem, -a.quantidade);
  }
  let primeiro: number | null = null;
  for (const p of pecas) {
    const doParceiro = p.idParceiro !== null;
    const r = await lancarMovimentoEstoque(conn, {
      ...l, idParceiro: p.idParceiro, quantidade: p.quantidade,
      custoUnitario: doParceiro ? custoDe.get(p.idParceiro!) || l.custoUnitario : l.custoUnitario,
      // a parte do parceiro não mexe no nosso custo médio
      recalcularCustoMedio: doParceiro ? false : l.recalcularCustoMedio,
      registrarUltimoCusto: doParceiro ? false : l.registrarUltimoCusto,
      observacao: `${l.observacao || ''}${doParceiro ? ' · parte do parceiro' : ''}`.slice(0, 255),
    });
    if (doParceiro) await moverParteParceiro(conn, l.tenant, p.idParceiro!, l.idItem, l.tipo === 'ENTRADA' ? p.quantidade : -p.quantidade, custoDe.get(p.idParceiro!) || 0);
    primeiro = primeiro ?? r.idMovimento;
  }
  return primeiro;
};

/** Quanto do item, no depósito de venda, é nosso (total − parceiros) — para o que só pode usar o nosso (transferência). */
export const nossoNoDeposito = async (conn: Conn, tenant: number, idItem: number) => {
  const [[r]]: any = await conn.execute(
    `SELECT COALESCE((SELECT quantidade_atual FROM estoque_saldos_itens WHERE tenant_id = ? AND id_item = ? AND deposito = 'VENDA'), 0)
          - COALESCE((SELECT SUM(quantidade) FROM estoque_consignacao_saldos WHERE tenant_id = ? AND id_item = ? AND deposito = 'VENDA' AND quantidade > 0), 0) AS nosso,
            COALESCE((SELECT SUM(quantidade) FROM estoque_consignacao_saldos WHERE tenant_id = ? AND id_item = ? AND deposito = 'VENDA' AND quantidade > 0), 0) AS parceiros`,
    [tenant, idItem, tenant, idItem, tenant, idItem]);
  return { nosso: Math.max(0, n(r?.nosso)), parceiros: n(r?.parceiros) };
};
