// Dono da mercadoria da nota de entrada (consignação): nossa (padrão) ou de um parceiro. Nota do parceiro entra no estoque
// como dele e não gera conta a pagar nossa (a cobrança fica dispensada com o motivo). Ver docs/plano-consignacao.md.
import { Request, Response } from 'express';
import db from '../../../infra/db';
import { carregarArvore } from '../../catalogo/categorias/herancaCategorias';
import { titulosAtivosDoLote } from '../../financeiro/pagar/cobrancaLote';
import { dadosDoXmlParaDono, donoDaCategoria, sugerirDonoDaNota } from '../../estoque/consignacao/consignacao';

const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.body?.tenant_id || 1);
export const PREFIXO_DISPENSA_PARCEIRO = 'Compra do parceiro';

class ErroDono extends Error { constructor(m: string, public status = 400) { super(m); } }
const responder = (res: Response, e: any, padrao: string) => {
  if (e instanceof ErroDono) return res.status(e.status).json({ success: false, error: e.message });
  console.error(padrao, e);
  return res.status(500).json({ success: false, error: padrao, details: e?.message });
};

/** GET /compras/lotes/:loteId/dono : o dono atual, os parceiros ativos e a sugestão (quando a nota ainda é nossa). */
export const donoDaNota = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const loteId = Number(req.params.loteId);
    const [[lote]]: any = await db.execute(
      `SELECT id, status, xml_conteudo, id_parceiro FROM importacoes_lotes WHERE id = ? AND tenant_id = ?`, [loteId, tenant]);
    if (!lote) throw new ErroDono('Nota não encontrada.', 404);
    const [parcs]: any = await db.execute(
      `SELECT id_parceiro, nome, cnpj, ativo FROM estoque_consignacao_parceiros WHERE tenant_id = ? ORDER BY nome`, [tenant]);
    const parceiros = parcs.map((p: any) => ({ id: Number(p.id_parceiro), nome: p.nome, cnpj: p.cnpj || null, ativo: !!Number(p.ativo) }));
    let sugestao = null;
    if (!lote.id_parceiro && parceiros.some((p: any) => p.ativo)) {
      // dono de cada linha pela categoria do item vinculado (ou a escolhida para o item novo)
      const [linhas]: any = await db.execute(
        `SELECT COALESCE(f.categoria_id, cpd.categoria_id, s.categoria_id) AS id_categoria
         FROM importacao_produtos_staging s
         LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = s.produto_id_sistema AND cpd.tenant_id = s.tenant_id
         LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
         WHERE s.lote_importacao_id = ? AND s.tenant_id = ?`, [loteId, tenant]);
      const arvore = (await carregarArvore(db as any, tenant)).map(c => ({ id: String(c.id), pai: c.pai === null || c.pai === undefined ? null : String(c.pai) }));
      const [donosRows]: any = await db.execute(`SELECT id_categoria, id_parceiro FROM estoque_consignacao_categorias WHERE tenant_id = ?`, [tenant]);
      const donos = new Map<string, number>(donosRows.map((d: any) => [String(d.id_categoria), Number(d.id_parceiro)]));
      const xml = dadosDoXmlParaDono(lote.xml_conteudo);
      sugestao = sugerirDonoDaNota({
        ...xml, parceiros,
        donosDasLinhas: linhas.map((l: any) => (l.id_categoria ? donoDaCategoria(arvore, donos, l.id_categoria).idParceiro : null)),
      });
    }
    const atual = parceiros.find((p: any) => p.id === Number(lote.id_parceiro));
    return res.json({
      idParceiro: lote.id_parceiro ? Number(lote.id_parceiro) : null, parceiro: atual?.nome || null,
      editavel: !['IMPORTADO', 'DESCARTADO'].includes(String(lote.status).toUpperCase()),
      parceiros: parceiros.filter((p: any) => p.ativo || p.id === Number(lote.id_parceiro)), sugestao,
    });
  } catch (e) { return responder(res, e, 'Erro ao carregar o dono da nota.'); }
};

/**
 * PUT /compras/lotes/:loteId/dono { idParceiro: number | null }
 * Nota do parceiro: a cobrança fica dispensada ("Compra do parceiro X"); com boletos já lançados, pede para desfazer antes.
 * Voltar para nossa desfaz só a dispensa que foi feita por aqui.
 */
export const definirDonoDaNota = async (req: Request, res: Response) => {
  const conn: any = await db.getConnection();
  try {
    const tenant = tenantDe(req);
    const loteId = Number(req.params.loteId);
    await conn.beginTransaction();
    const [[lote]]: any = await conn.execute(
      `SELECT id, status, financeiro_situacao, financeiro_observacao FROM importacoes_lotes WHERE id = ? AND tenant_id = ? FOR UPDATE`, [loteId, tenant]);
    if (!lote) throw new ErroDono('Nota não encontrada.', 404);
    if (['IMPORTADO', 'DESCARTADO'].includes(String(lote.status).toUpperCase())) throw new ErroDono('Nota já aprovada ou descartada: o dono não muda mais.', 409);
    const idParceiro = req.body?.idParceiro ? Number(req.body.idParceiro) : null;
    const dispensaNossa = String(lote.financeiro_observacao || '').startsWith(PREFIXO_DISPENSA_PARCEIRO);
    if (idParceiro) {
      const [[p]]: any = await conn.execute(`SELECT nome, ativo FROM estoque_consignacao_parceiros WHERE id_parceiro = ? AND tenant_id = ?`, [idParceiro, tenant]);
      if (!p) throw new ErroDono('Parceiro não encontrado.', 404);
      if (!Number(p.ativo)) throw new ErroDono('Parceiro inativo.');
      const titulos = await titulosAtivosDoLote(conn, tenant, loteId);
      if (titulos.qtd > 0) {
        throw new ErroDono('Esta nota já tem boletos lançados no contas a pagar. Como a compra é do parceiro, desfaça a cobrança (Cobrança › Desfazer) antes de marcar a nota como dele.', 409);
      }
      const motivo = `${PREFIXO_DISPENSA_PARCEIRO} ${p.nome} (consignação): a compra é dele`.slice(0, 255);
      await conn.execute(
        `UPDATE importacoes_lotes SET id_parceiro = ?,
           financeiro_situacao = CASE WHEN financeiro_situacao IS NULL OR financeiro_situacao = 'DISPENSADO' THEN 'DISPENSADO' ELSE financeiro_situacao END,
           financeiro_observacao = CASE WHEN financeiro_situacao IS NULL OR financeiro_situacao = 'DISPENSADO' THEN ? ELSE financeiro_observacao END
         WHERE id = ?`, [idParceiro, motivo, loteId]);
    } else {
      await conn.execute(
        `UPDATE importacoes_lotes SET id_parceiro = NULL${dispensaNossa ? ', financeiro_situacao = NULL, financeiro_observacao = NULL' : ''} WHERE id = ?`, [loteId]);
    }
    await conn.commit();
    return res.json({ success: true });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    return responder(res, e, 'Erro ao definir o dono da nota.');
  } finally { conn.release(); }
};
