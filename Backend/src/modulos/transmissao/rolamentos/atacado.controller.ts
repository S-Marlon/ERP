// Módulo Rolamentos: atacado em degraus de desconto sobre o varejo, em todos os rolamentos (unidade base).
// Prévia (GET) e gravação (POST) usam a mesma conta (atacadoRolamentos.ts).
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { carregarTaxaPreco } from '../../../areas/vendas/taxas/taxas.controller';
import { temTaxaEmbutida } from '../../../areas/catalogo/precos/taxaEmbutida';
import { atacadoIgual, normalizarAtacado, PlanoAtacado, planejarAtacado } from './atacadoRolamentos';
import { codigoDaFamilia } from './precoLinhas';
import { carregarConfig } from './rolamentos.controller';

const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.headers['x-tenant-id'] || req.body?.tenant_id || 1);

interface ItemAtacado {
  idItem: number; idUnidade: number | null; idFaixaVarejo: number | null;
  sku: string; codigo: string; marca: string | null; linha: 1 | 2 | null;
  custo: number | null; precoVarejo: number | null;
  atual: Array<{ quantidade: number; preco: number }>;
  plano: PlanoAtacado;
  situacao: 'ALTERA' | 'IGUAL' | 'ERRO';
}

const semPlano = (erro: string): PlanoAtacado => ({ erro, varejoQuantidadeMaxima: null, faixas: [], avisos: [] });

const carregarAtacado = async (conn: any, tenant: number, ids: number[] | null, trava = false) => {
  const config = await carregarConfig(tenant);
  const regra = normalizarAtacado(config.atacado);
  const taxa = await carregarTaxaPreco(conn, tenant);
  const subcategorias = Object.values(config.subcategorias || {}).filter(Boolean) as number[];
  if (!subcategorias.length || (ids && !ids.length)) return { regra, taxa, itens: [] as ItemAtacado[] };
  const [itens]: any = await conn.query(
    `SELECT ic.id_item, ic.id_unidade, COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku, f.nome AS familia,
            m.nome AS marca, mm.linha, cpd.custo_gerencial
     FROM comercial_produtos_dados cpd
     INNER JOIN itens_core ic ON ic.id_item = cpd.id_item AND ic.tenant_id = cpd.tenant_id
     INNER JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = cpd.tenant_id
     LEFT JOIN comercial_marcas m ON m.id = cpd.id_marca AND m.tenant_id = cpd.tenant_id
     LEFT JOIN modulo_transmissao_rolamentos_marcas mm ON mm.id_marca = cpd.id_marca AND mm.tenant_id = cpd.tenant_id
     WHERE cpd.tenant_id = ? AND f.categoria_id IN (?) AND ic.status = 'ATIVO' ${ids ? 'AND ic.id_item IN (?)' : ''}
     ORDER BY f.nome, sku`,
    ids ? [tenant, subcategorias, ids] : [tenant, subcategorias]
  );
  const idsItens = itens.map((i: any) => Number(i.id_item));
  const [faixas]: any = idsItens.length
    ? await conn.query(
      `SELECT pf.id_faixa, pf.id_item, pf.tipo_faixa, pf.quantidade_minima, pf.preco_unitario
       FROM comercial_precos_faixas pf INNER JOIN itens_core ic ON ic.id_item = pf.id_item AND ic.id_unidade = pf.id_unidade
       WHERE pf.tenant_id = ? AND pf.id_item IN (?) ORDER BY pf.ordem ${trava ? 'FOR UPDATE' : ''}`, [tenant, idsItens])
    : [[]];
  return {
    regra, taxa,
    itens: itens.map((i: any): ItemAtacado => {
      const doItem = faixas.filter((f: any) => Number(f.id_item) === Number(i.id_item));
      const varejo = doItem.filter((f: any) => f.tipo_faixa === 'VAREJO')
        .sort((a: any, b: any) => Number(a.quantidade_minima) - Number(b.quantidade_minima))[0];
      const atual = doItem.filter((f: any) => f.tipo_faixa === 'ATACADO')
        .map((f: any) => ({ quantidade: Number(f.quantidade_minima), preco: Number(f.preco_unitario) }))
        .sort((a: any, b: any) => a.quantidade - b.quantidade);
      const precoVarejo = varejo ? Number(varejo.preco_unitario) : null;
      const custo = i.custo_gerencial === null ? null : Number(i.custo_gerencial);
      const plano = !i.id_unidade ? semPlano('Item sem unidade base.')
        : !varejo ? semPlano('Sem faixa de varejo: grave o preço na precificação antes.')
          : planejarAtacado(precoVarejo, custo, taxa.fator, regra, i.linha ? (Number(i.linha) === 2 ? 2 : 1) : null);
      return {
        idItem: Number(i.id_item), idUnidade: i.id_unidade ? Number(i.id_unidade) : null, idFaixaVarejo: varejo ? Number(varejo.id_faixa) : null,
        sku: i.sku, codigo: codigoDaFamilia(i.familia), marca: i.marca || null, linha: i.linha ? (Number(i.linha) === 2 ? 2 : 1) : null,
        custo, precoVarejo, atual, plano,
        situacao: plano.erro ? 'ERRO' : atacadoIgual(atual, plano.faixas) ? 'IGUAL' : 'ALTERA',
      };
    }),
  };
};

// GET /api/modulos/transmissao/rolamentos/atacado — prévia do atacado em todos os rolamentos
export const previaAtacado = async (req: Request, res: Response) => {
  try {
    const { regra, itens } = await carregarAtacado(pool, tenantDe(req), null);
    return res.json({ regra, itens: itens.map(({ idUnidade: _u, idFaixaVarejo: _f, ...resto }: ItemAtacado) => resto) });
  } catch (e: any) {
    console.error('Erro na prévia do atacado:', e);
    return res.status(500).json({ error: 'Erro ao montar a prévia do atacado.', details: e?.message });
  }
};

// POST /api/modulos/transmissao/rolamentos/atacado/aplicar { ids } — troca o atacado da unidade base pelos degraus
export const aplicarAtacado = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const brutos: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const ids = [...new Set(brutos.map(v => Number(v)))].filter(n => Number.isInteger(n) && n > 0);
  if (!ids.length) return res.status(400).json({ error: 'Nenhum item para aplicar.' });
  if (ids.length > 500) return res.status(400).json({ error: 'No máximo 500 itens por vez.' });
  const conn: any = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { itens, taxa } = await carregarAtacado(conn, tenant, ids, true);
    const temColuna = await temTaxaEmbutida(conn);
    let alterados = 0;
    const ignorados: Array<{ idItem: number; sku: string; motivo: string }> = [];
    for (const i of itens) {
      if (i.situacao === 'ERRO') { ignorados.push({ idItem: i.idItem, sku: i.sku, motivo: i.plano.erro || 'erro' }); continue; }
      if (i.situacao === 'IGUAL') continue;
      // varejo vai de 0 até a véspera do primeiro degrau
      await conn.execute(`UPDATE comercial_precos_faixas SET quantidade_minima = 0, quantidade_maxima = ? WHERE id_faixa = ?`,
        [i.plano.varejoQuantidadeMaxima, i.idFaixaVarejo]);
      await conn.execute(`DELETE FROM comercial_precos_faixas WHERE tenant_id = ? AND id_item = ? AND id_unidade = ? AND tipo_faixa = 'ATACADO'`,
        [tenant, i.idItem, i.idUnidade]);
      for (const [k, f] of i.plano.faixas.entries()) {
        await conn.execute(
          temColuna
            ? `INSERT INTO comercial_precos_faixas (tenant_id, id_item, id_unidade, tipo_faixa, ordem, quantidade_minima, quantidade_maxima, markup, preco_unitario, taxa_embutida)
               VALUES (?, ?, ?, 'ATACADO', ?, ?, ?, ?, ?, ?)`
            : `INSERT INTO comercial_precos_faixas (tenant_id, id_item, id_unidade, tipo_faixa, ordem, quantidade_minima, quantidade_maxima, markup, preco_unitario)
               VALUES (?, ?, ?, 'ATACADO', ?, ?, ?, ?, ?)`,
          [tenant, i.idItem, i.idUnidade, k + 2, f.quantidadeMinima, f.quantidadeMaxima, f.markup, f.preco, ...(temColuna ? [taxa.percentual] : [])]
        );
      }
      await conn.execute(`UPDATE comercial_unidades_venda SET permite_atacado = ? WHERE tenant_id = ? AND id_item = ? AND id_unidade = ?`,
        [i.plano.faixas.length ? 1 : 0, tenant, i.idItem, i.idUnidade]);
      alterados++;
    }
    await conn.commit();
    return res.json({ alterados, ignorados });
  } catch (e: any) {
    await conn.rollback().catch(() => undefined);
    console.error('Erro ao gravar o atacado:', e);
    return res.status(500).json({ error: 'Erro ao gravar o atacado.', details: e?.message });
  } finally {
    conn.release();
  }
};
