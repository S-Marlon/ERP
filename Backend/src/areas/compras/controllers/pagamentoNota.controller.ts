// Destinatário da nota de entrada e quem pagou a compra (nota no CPF do sócio ou no CPF/CNPJ de terceiro).
// LOJA = normal. SOCIO sem reembolso = aporte: a cobrança do fornecedor fica dispensada. SOCIO com reembolso ou TERCEIRO =
// conta a pagar de reembolso para quem pagou (favorecido, sem fornecedor). Mercadoria do terceiro = consignação (donoNota).
// Colunas: importacoes_lotes.pagamento_origem / pagamento_nome. Regras puras em staging/destinatarioNota.ts.
import { Request, Response } from 'express';
import db from '../../../infra/db';
import { operadorDe } from '../../vendas/caixa/caixa.controller';
import { dataValidaPagamento, FORMAS_PAGAMENTO } from '../../financeiro/pagar/pagar';
import {
  descricaoReembolso, destinatarioDoXml, destinatarioEhDaLoja, ErroPagamentoNota, lerPagamento, motivoDispensaPagamento,
  PREFIXO_DISPENSA_PAGAMENTO,
} from '../staging/destinatarioNota';
import { dispensarCobrancaEcommerce } from './cobrancaEcommerce';

const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.body?.tenant_id || 1);
const f4 = (v: number) => Number(v || 0).toFixed(4);

const responder = (res: Response, e: any, padrao: string) => {
  if (e instanceof ErroPagamentoNota) return res.status(e.status).json({ success: false, error: e.message });
  console.error(padrao, e);
  return res.status(500).json({ success: false, error: padrao, details: e?.message });
};

const VALOR_NOTA = `COALESCE(NULLIF(valor_total_nf, 0), CAST(JSON_UNQUOTE(JSON_EXTRACT(dados_nota_fiscal, '$.totais.icmsTot.vNF')) AS DECIMAL(15,2)), 0)`;

const carregarLote = async (conn: any, tenant: number, loteId: number, trava = false) => {
  const [[lote]]: any = await conn.execute(
    `SELECT id, status, numero_nf, razao_social_fornecedor, xml_conteudo, id_parceiro, financeiro_situacao, financeiro_observacao,
            pagamento_origem, pagamento_nome, ${VALOR_NOTA} AS valor_nota
     FROM importacoes_lotes WHERE id = ? AND tenant_id = ? ${trava ? 'FOR UPDATE' : ''}`, [loteId, tenant]);
  if (!lote) throw new ErroPagamentoNota('Nota não encontrada.', 404);
  return lote;
};

/** Títulos de reembolso da nota: os sem fornecedor e com favorecido. */
const reembolsosDoLote = async (conn: any, tenant: number, loteId: number) => {
  const [rows]: any = await conn.execute(
    `SELECT id_titulo, favorecido, valor, status, valor_pago, DATE_FORMAT(vencimento, '%Y-%m-%d') AS vencimento
     FROM financeiro_contas_pagar
     WHERE tenant_id = ? AND id_lote = ? AND id_fornecedor IS NULL AND favorecido IS NOT NULL AND status <> 'CANCELADO'`, [tenant, loteId]);
  return rows as any[];
};

/** GET /compras/lotes/:loteId/pagamento : destinatário da nota, se é da loja e quem pagou. */
export const pagamentoDaNota = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const loteId = Number(req.params.loteId);
    const lote = await carregarLote(db, tenant, loteId);
    const [emitentes]: any = await db.execute(`SELECT cnpj FROM fiscal_emitentes WHERE tenant_id = ?`, [tenant]);
    const destinatario = destinatarioDoXml(lote.xml_conteudo);
    const reembolso = (await reembolsosDoLote(db, tenant, loteId))[0];
    return res.json({
      destinatario,
      daLoja: destinatarioEhDaLoja(destinatario, emitentes.map((e: any) => String(e.cnpj || ''))),
      origem: lote.pagamento_origem || 'LOJA',
      nome: lote.pagamento_nome || null,
      idParceiro: lote.id_parceiro ? Number(lote.id_parceiro) : null,
      valorNota: Number(lote.valor_nota) || 0,
      editavel: String(lote.status).toUpperCase() !== 'DESCARTADO',
      reembolso: reembolso ? {
        idTitulo: Number(reembolso.id_titulo), favorecido: reembolso.favorecido, valor: Number(reembolso.valor),
        vencimento: reembolso.vencimento, status: reembolso.status,
      } : null,
    });
  } catch (e) { return responder(res, e, 'Erro ao carregar o destinatário da nota.'); }
};

/**
 * PUT /compras/lotes/:loteId/pagamento { origem: LOJA|SOCIO|TERCEIRO, nome?, reembolsar?, vencimento?, forma? }
 * Desfaz o que foi feito por aqui antes (reembolso em aberto, dispensa "Paga por") e aplica a escolha nova.
 */
export const definirPagamentoDaNota = async (req: Request, res: Response) => {
  const conn: any = await db.getConnection();
  try {
    const tenant = tenantDe(req);
    const loteId = Number(req.params.loteId);
    const pagamento = lerPagamento(req.body);
    let vencimento: string | null = null;
    let forma = 'PIX';
    if (pagamento.reembolsar) {
      vencimento = dataValidaPagamento(req.body?.vencimento);
      if (!vencimento) throw new ErroPagamentoNota('Informe o vencimento do reembolso.');
      forma = String(req.body?.forma || 'PIX').toUpperCase();
      if (!FORMAS_PAGAMENTO.includes(forma)) throw new ErroPagamentoNota('Forma de pagamento do reembolso inválida.');
    }

    await conn.beginTransaction();
    const lote = await carregarLote(conn, tenant, loteId, true);
    if (String(lote.status).toUpperCase() === 'DESCARTADO') throw new ErroPagamentoNota('Nota descartada: não muda mais.', 409);
    if (pagamento.origem !== 'LOJA' && lote.id_parceiro) {
      throw new ErroPagamentoNota('Esta nota está marcada como do parceiro (consignação): volte o dono para "Nossa" antes.', 409);
    }

    // 1) Desfaz a escolha anterior: reembolso em aberto e a dispensa feita por aqui
    const reembolsos = await reembolsosDoLote(conn, tenant, loteId);
    if (reembolsos.some(r => r.status === 'PAGO' || Number(r.valor_pago) > 0)) {
      throw new ErroPagamentoNota('O reembolso desta nota já foi pago: reabra o pagamento no contas a pagar antes de mudar quem pagou.', 409);
    }
    if (reembolsos.length) {
      await conn.execute(`UPDATE financeiro_contas_pagar SET status = 'CANCELADO' WHERE tenant_id = ? AND id_titulo IN (${reembolsos.map(() => '?').join(',')})`,
        [tenant, ...reembolsos.map(r => r.id_titulo)]);
    }
    const [[fornec]]: any = await conn.execute(
      `SELECT COUNT(*) AS n FROM financeiro_contas_pagar WHERE tenant_id = ? AND id_lote = ? AND id_fornecedor IS NOT NULL AND status <> 'CANCELADO'`, [tenant, loteId]);
    const feitoPorAqui = String(lote.financeiro_observacao || '').startsWith(PREFIXO_DISPENSA_PAGAMENTO)
      || (lote.financeiro_situacao === 'LANCADO' && reembolsos.length > 0 && Number(fornec.n) === 0);
    if (feitoPorAqui) await conn.execute(`UPDATE importacoes_lotes SET financeiro_situacao = NULL, financeiro_observacao = NULL WHERE id = ?`, [loteId]);

    // 2) Aplica a escolha nova
    if (pagamento.origem === 'LOJA') {
      await conn.execute(`UPDATE importacoes_lotes SET pagamento_origem = NULL, pagamento_nome = NULL WHERE id = ?`, [loteId]);
      await dispensarCobrancaEcommerce(conn, loteId, tenant); // volta a dispensa do e-commerce, se for o caso
    } else {
      if (Number(fornec.n) > 0) {
        throw new ErroPagamentoNota('Esta nota já tem boletos do fornecedor no contas a pagar. Se quem pagou foi o sócio ou um terceiro, desfaça a cobrança (Cobrança › Desfazer) antes.', 409);
      }
      await conn.execute(`UPDATE importacoes_lotes SET pagamento_origem = ?, pagamento_nome = ? WHERE id = ?`, [pagamento.origem, pagamento.nome, loteId]);
      if (pagamento.reembolsar) {
        const valor = Number(lote.valor_nota) || 0;
        if (!(valor > 0)) throw new ErroPagamentoNota('A nota está sem valor total: não dá para lançar o reembolso.');
        const [[cat]]: any = await conn.execute(
          `SELECT id_categoria FROM financeiro_categorias WHERE tenant_id = ? AND tipo = 'DESPESA' AND grupo = 'Mercadoria' AND ativo = 1 ORDER BY id_categoria LIMIT 1`, [tenant]);
        await conn.execute(
          `INSERT INTO financeiro_contas_pagar (tenant_id, id_fornecedor, favorecido, id_lote, id_categoria, numero_documento, parcela, total_parcelas, descricao,
             vencimento, valor, forma_pagamento, operador)
           VALUES (?, NULL, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)`,
          [tenant, pagamento.nome, loteId, cat?.id_categoria ?? null, `NF ${lote.numero_nf || loteId}`.slice(0, 60),
            descricaoReembolso(lote.numero_nf, lote.razao_social_fornecedor, pagamento.nome!), vencimento, f4(valor), forma, operadorDe(req)]);
        await conn.execute(`UPDATE importacoes_lotes SET financeiro_situacao = 'LANCADO', financeiro_observacao = NULL WHERE id = ?`, [loteId]);
      } else {
        await conn.execute(`UPDATE importacoes_lotes SET financeiro_situacao = 'DISPENSADO', financeiro_observacao = ? WHERE id = ?`,
          [`${motivoDispensaPagamento(pagamento)} (${operadorDe(req)})`.slice(0, 255), loteId]);
      }
    }
    await conn.commit();
    return res.json({ success: true, ...pagamento });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    return responder(res, e, 'Erro ao salvar quem pagou a nota.');
  } finally { conn.release(); }
};
