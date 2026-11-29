// Consignação no banco, usado pela própria tela e por quem lança estoque do parceiro (entrada de NF, correção de NF):
// a parte do parceiro em estoque_consignacao_saldos e o quanto do item é nosso.
import { custoMedioAposEntrada } from './consignacao';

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
