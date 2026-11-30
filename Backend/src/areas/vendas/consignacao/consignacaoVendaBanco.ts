// Venda com mercadoria do parceiro, no banco: carrega (e trava) a parte de cada parceiro nos itens da venda, grava a
// parte dele em cada saída (vendas_consignacao_itens) e estorna na devolução/cancelamento. Sem parceiro com saldo nos
// itens, nada muda na venda. Regras em consignacaoVenda.ts.
import { carregarArvore } from '../../catalogo/categorias/herancaCategorias';
import { donoDaCategoria } from '../../estoque/consignacao/consignacao';
import { moverParteParceiro } from '../../estoque/consignacao/consignacaoBanco';
import { consumirSaida, estornoDaParte, ParteParceiro, PartesDoItem, parteDoParceiro, ratear, valorDosComponentes } from './consignacaoVenda';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };
const f4 = (v: number) => Number(v || 0).toFixed(4);
const n = (v: unknown) => Number(v) || 0;

export interface ParceiroNaVenda { nome: string; comissaoPct: number; margemMinima: number | null }
export interface ConsignacaoDaVenda {
  partes: Map<number, PartesDoItem>;
  parceiros: Map<number, ParceiroNaVenda>;
  /** Custo médio do parceiro por item: chave `${idItem}:${idParceiro}`. */
  custos: Map<string, number>;
}

/**
 * Parte de cada parceiro nos itens (trava as linhas, em ordem fixa) e o dono da categoria de cada item.
 * null quando nenhum item tem mercadoria de parceiro: a venda segue como sempre.
 */
export const carregarConsignacaoDaVenda = async (conn: Conn, tenant: number, ids: number[]): Promise<ConsignacaoDaVenda | null> => {
  const unicos = [...new Set(ids)].sort((a, b) => a - b);
  if (!unicos.length) return null;
  const marcas = unicos.map(() => '?').join(',');
  const [rows]: any = await conn.execute(
    `SELECT cs.id_item, cs.id_parceiro, cs.quantidade, cs.custo_medio, p.nome, p.comissao_pct, p.margem_minima
     FROM estoque_consignacao_saldos cs JOIN estoque_consignacao_parceiros p ON p.id_parceiro = cs.id_parceiro
     WHERE cs.tenant_id = ? AND cs.deposito = 'VENDA' AND cs.id_item IN (${marcas}) AND cs.quantidade > 0
     ORDER BY cs.id_item, cs.id_parceiro FOR UPDATE`, [tenant, ...unicos]);
  if (!rows.length) return null;
  const comParceiro = [...new Set<number>(rows.map((r: any) => Number(r.id_item)))];
  const m2 = comParceiro.map(() => '?').join(',');
  const [totais]: any = await conn.execute(
    `SELECT id_item, quantidade_atual FROM estoque_saldos_itens WHERE tenant_id = ? AND deposito = 'VENDA' AND id_item IN (${m2})`, [tenant, ...comParceiro]);
  const [cats]: any = await conn.execute(
    `SELECT ic.id_item, COALESCE(f.categoria_id, cpd.categoria_id) AS id_categoria FROM itens_core ic
     LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
     LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
     WHERE ic.tenant_id = ? AND ic.id_item IN (${m2})`, [tenant, ...comParceiro]);
  const [donosRows]: any = await conn.execute(`SELECT id_categoria, id_parceiro FROM estoque_consignacao_categorias WHERE tenant_id = ?`, [tenant]);
  const donos = new Map<string, number>(donosRows.map((d: any) => [String(d.id_categoria), Number(d.id_parceiro)]));
  const arvore = (await carregarArvore(conn as any, tenant)).map(c => ({ id: String(c.id), pai: c.pai === null || c.pai === undefined ? null : String(c.pai) }));
  const totalDe = new Map<number, number>(totais.map((t: any) => [Number(t.id_item), n(t.quantidade_atual)]));
  const catDe = new Map<number, any>(cats.map((c: any) => [Number(c.id_item), c.id_categoria]));

  const partes = new Map<number, PartesDoItem>();
  const parceiros = new Map<number, ParceiroNaVenda>();
  const custos = new Map<string, number>();
  for (const r of rows) {
    const idItem = Number(r.id_item);
    const idParceiro = Number(r.id_parceiro);
    if (!partes.has(idItem)) {
      const cat = catDe.get(idItem);
      partes.set(idItem, { total: totalDe.get(idItem) || 0, parceiros: [], primeiroParceiro: cat ? donoDaCategoria(arvore, donos, cat).idParceiro : null });
    }
    partes.get(idItem)!.parceiros.push({ idParceiro, quantidade: n(r.quantidade) });
    parceiros.set(idParceiro, { nome: r.nome, comissaoPct: n(r.comissao_pct), margemMinima: r.margem_minima === null ? null : n(r.margem_minima) });
    custos.set(`${idItem}:${idParceiro}`, n(r.custo_medio));
  }
  return { partes, parceiros, custos };
};

/** De quem sai a quantidade (sem mercadoria de parceiro no item: tudo nosso). */
export const dividirSaida = (ctx: ConsignacaoDaVenda | null, idItem: number, quantidade: number) => {
  const partes = ctx?.partes.get(idItem);
  return partes ? consumirSaida(partes, quantidade) : [{ idParceiro: null as number | null, quantidade }];
};

export const gravarParteVenda = async (conn: Conn, tenant: number, r: {
  idParceiro: number; idVenda: number; idVendaItem: number | null; idItem: number; tipo: 'VENDA' | 'DEVOLUCAO' | 'CANCELAMENTO';
  origem: string; idOrigem?: number | null; parte: ParteParceiro; operador: string;
}) => {
  const p = r.parte;
  await conn.execute(
    `INSERT INTO vendas_consignacao_itens
       (tenant_id, id_parceiro, id_venda, id_venda_item, id_item, tipo, origem, id_origem, quantidade, valor_venda, frete, taxa,
        base_comissao, comissao_pct, comissao, repasse, custo_parceiro, competencia, operador)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?)`,
    [tenant, r.idParceiro, r.idVenda, r.idVendaItem, r.idItem, r.tipo, r.origem, r.idOrigem ?? null, f4(p.quantidade), f4(p.valorVenda),
      f4(p.frete), f4(p.taxa), f4(p.baseComissao), p.comissaoPct.toFixed(4), f4(p.comissao), f4(p.repasse), f4(p.custoParceiro), r.operador]);
};

/**
 * Devolução/cancelamento de uma linha: o que volta é primeiro do parceiro (até o que resta dele na linha); estorna a parte
 * dele (linha negativa) e, se a mercadoria volta para a prateleira, devolve à parte dele. Retorna o que voltou para cada parceiro (para o movimento).
 */
export const estornarParteDaLinha = async (conn: Conn, tenant: number, e: {
  idVenda: number; idVendaItem: number; idItem: number; quantidadeVolta: number; voltaEstoque: boolean;
  tipo: 'DEVOLUCAO' | 'CANCELAMENTO'; origem: string; idOrigem?: number | null; operador: string;
}): Promise<Array<{ idParceiro: number; quantidade: number; custoUnitario: number }>> => {
  const [rows]: any = await conn.execute(
    `SELECT id_parceiro,
            SUM(CASE WHEN tipo = 'VENDA' THEN quantidade ELSE 0 END) AS q, SUM(CASE WHEN tipo = 'VENDA' THEN valor_venda ELSE 0 END) AS valor,
            SUM(CASE WHEN tipo = 'VENDA' THEN frete ELSE 0 END) AS frete, SUM(CASE WHEN tipo = 'VENDA' THEN taxa ELSE 0 END) AS taxa,
            SUM(CASE WHEN tipo = 'VENDA' THEN base_comissao ELSE 0 END) AS base, SUM(CASE WHEN tipo = 'VENDA' THEN comissao ELSE 0 END) AS comissao,
            SUM(CASE WHEN tipo = 'VENDA' THEN repasse ELSE 0 END) AS repasse, SUM(CASE WHEN tipo = 'VENDA' THEN custo_parceiro ELSE 0 END) AS custo,
            MAX(comissao_pct) AS pct, SUM(quantidade) AS liquido
     FROM vendas_consignacao_itens
     WHERE tenant_id = ? AND id_venda = ? AND id_venda_item = ? AND id_item = ?
     GROUP BY id_parceiro ORDER BY id_parceiro`, [tenant, e.idVenda, e.idVendaItem, e.idItem]);
  const voltou: Array<{ idParceiro: number; quantidade: number; custoUnitario: number }> = [];
  let resta = e.quantidadeVolta;
  for (const r of rows) {
    const vendido: ParteParceiro = {
      quantidade: n(r.q), valorVenda: n(r.valor), frete: n(r.frete), taxa: n(r.taxa), baseComissao: n(r.base),
      comissaoPct: n(r.pct), comissao: n(r.comissao), repasse: n(r.repasse), custoParceiro: n(r.custo),
    };
    const estorno = estornoDaParte(vendido, n(r.liquido), resta);
    if (!estorno) continue;
    resta = Math.round((resta + estorno.quantidade) * 10000) / 10000;
    const idParceiro = Number(r.id_parceiro);
    await gravarParteVenda(conn, tenant, {
      idParceiro, idVenda: e.idVenda, idVendaItem: e.idVendaItem, idItem: e.idItem, tipo: e.tipo, origem: e.origem, idOrigem: e.idOrigem,
      parte: estorno, operador: e.operador,
    });
    const q = -estorno.quantidade;
    const custoUnitario = vendido.quantidade > 0 ? vendido.custoParceiro / vendido.quantidade : 0;
    if (e.voltaEstoque) await moverParteParceiro(conn, tenant, idParceiro, e.idItem, q, custoUnitario);
    voltou.push({ idParceiro, quantidade: q, custoUnitario });
  }
  return voltou;
};

/** Custo que a nossa parte teve na saída da venda (a linha mista guarda o custo médio com o repasse do parceiro). */
export const custoProprioNaSaida = async (conn: Conn, tenant: number, origens: string[], idOrigem: number, idOrigemItem: number, idItem: number) => {
  const [[m]]: any = await conn.execute(
    `SELECT custo_unitario FROM estoque_movimentos
     WHERE tenant_id = ? AND origem IN (${origens.map(() => '?').join(',')}) AND id_origem = ? AND id_origem_item = ? AND id_item = ?
       AND tipo_movimento = 'SAIDA' AND id_parceiro IS NULL ORDER BY id_movimento LIMIT 1`,
    [tenant, ...origens, idOrigem, idOrigemItem, idItem]);
  return m ? n(m.custo_unitario) : null;
};

export interface PecaDoParceiro { idParceiro: number; nomeParceiro: string; margemMinima: number | null; custoUnitario: number; parte: ParteParceiro }

/**
 * Plano das saídas de uma venda (PDV, Mercado Livre): de quem sai cada saída e a parte do parceiro, com o frete e a taxa
 * rateados pelas linhas (e, no kit, pelos componentes). Sem parceiro nos itens, tudo nosso e sem partes.
 */
export const planejarSaidas = <S extends { idItem: number; quantidadeBase: number }>(
  ctx: ConsignacaoDaVenda | null, linhas: Array<{ totalItem: number; kit: boolean; saidas: S[] }>, frete: number, taxa: number,
  custoItem: (idItem: number) => number,
) => {
  const fretesLinha = ratear(linhas.map(l => l.totalItem), frete);
  const taxasLinha = ratear(linhas.map(l => l.totalItem), taxa);
  return linhas.map((l, i) => {
    const valores = l.kit
      ? valorDosComponentes(l.totalItem, l.saidas.map(s => ({ quantidade: s.quantidadeBase, custo: custoItem(s.idItem) })))
      : l.saidas.map(() => l.totalItem);
    const fretesS = ratear(valores, fretesLinha[i]);
    const taxasS = ratear(valores, taxasLinha[i]);
    return l.saidas.map((s, k) => {
      const divisao = dividirSaida(ctx, s.idItem, s.quantidadeBase);
      const partesParceiro: PecaDoParceiro[] = divisao.filter(d => d.idParceiro !== null).map(d => {
        const par = ctx!.parceiros.get(d.idParceiro!)!;
        const custoUnitario = ctx!.custos.get(`${s.idItem}:${d.idParceiro}`) || 0;
        return {
          idParceiro: d.idParceiro!, nomeParceiro: par.nome, margemMinima: par.margemMinima, custoUnitario,
          parte: parteDoParceiro({
            valor: valores[k], frete: fretesS[k], taxa: taxasS[k], quantidadeSaida: s.quantidadeBase, quantidadeParceiro: d.quantidade,
            comissaoPct: par.comissaoPct, custoUnitarioParceiro: custoUnitario,
          }),
        };
      });
      return { ...s, divisao, partesParceiro };
    });
  });
};

/** Custo de uma linha com parte de parceiro: o nosso pelo custo médio + o repasse dele. Sem parte de parceiro: null. */
export const custoDaLinhaComParceiro = (
  plano: Array<{ idItem: number; divisao: Array<{ idParceiro: number | null; quantidade: number }>; partesParceiro: PecaDoParceiro[] }>,
  custoItem: (idItem: number) => number,
) => (plano.some(s => s.partesParceiro.length)
  ? plano.reduce((a, s) => a
    + s.divisao.reduce((b, d) => b + (d.idParceiro === null ? custoItem(s.idItem) * d.quantidade : 0), 0)
    + s.partesParceiro.reduce((b, p) => b + p.parte.repasse, 0), 0)
  : null);
