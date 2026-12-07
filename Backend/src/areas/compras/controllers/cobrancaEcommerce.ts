// Nota de fornecedor de e-commerce (ex.: vendedor do Mercado Livre): a compra já foi paga no canal, então a cobrança da
// nota fica dispensada sozinha. Só mexe em nota sem decisão financeira (sem dispensa, sem boleto lançado, não é de
// parceiro e não foi paga por sócio/terceiro). Chamado ao registrar a nota e ao classificar o fornecedor.
import { motivoDispensaEcommerce } from '../../parceiros/fornecedores/classificacao';

type Executor = { execute: (sql: string, params?: any[]) => Promise<any> };

/** Devolve true se dispensou. */
export const dispensarCobrancaEcommerce = async (db: Executor, loteId: number, tenant: number): Promise<boolean> => {
  const [[l]]: any = await db.execute(
    `SELECT l.id, pa.canal
     FROM importacoes_lotes l
     INNER JOIN pessoas_pj pj ON REPLACE(REPLACE(REPLACE(pj.cnpj, '.', ''), '/', ''), '-', '') = REPLACE(REPLACE(REPLACE(l.cnpj_fornecedor, '.', ''), '/', ''), '-', '')
     INNER JOIN pessoas_core c ON c.id_pessoa = pj.id_cliente AND c.tenant_id = l.tenant_id AND c.deleted_at IS NULL
     INNER JOIN pessoas_papeis_atribuido pa ON pa.id_cliente = c.id_pessoa
     INNER JOIN pessoas_papeis_definicao pd ON pd.id_cliente_papel = pa.id_cliente_papel AND pd.codigo = 'FORNECEDOR'
     WHERE l.id = ? AND l.tenant_id = ? AND pa.classificacao = 'ECOMMERCE'
       AND l.financeiro_situacao IS NULL AND l.id_parceiro IS NULL AND COALESCE(l.pagamento_origem, 'LOJA') = 'LOJA'
       AND UPPER(l.status) NOT IN ('IMPORTADO', 'DESCARTADO')
       AND NOT EXISTS (SELECT 1 FROM financeiro_contas_pagar t WHERE t.tenant_id = l.tenant_id AND t.id_lote = l.id AND t.status <> 'CANCELADO')
     LIMIT 1`,
    [loteId, tenant]
  );
  if (!l) return false;
  await db.execute(
    `UPDATE importacoes_lotes SET financeiro_situacao = 'DISPENSADO', financeiro_observacao = ? WHERE id = ? AND financeiro_situacao IS NULL`,
    [motivoDispensaEcommerce(l.canal), loteId]
  );
  return true;
};
