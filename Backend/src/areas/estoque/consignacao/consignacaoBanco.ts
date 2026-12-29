// Consignação no banco, usado pela própria tela e por quem lança estoque do parceiro (entrada de NF, correção de NF):
// a parte do parceiro em estoque_consignacao_saldos e o quanto do item é nosso.
import { custoMedioAposEntrada, dividirAjuste, donoDoItem } from './consignacao';
import { lancarMovimentoEstoque, LancamentoEstoque } from '../depositos';
import { f4 } from '../../../infra/numeros';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };
const DEPOSITO = 'VENDA';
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
export const lancarAjusteComDono = async (conn: Conn, l: LancamentoEstoque & { contagem: boolean; somenteNosso?: boolean; doParceiro?: number | null }) => {
  if (l.deposito !== 'VENDA') return (await lancarMovimentoEstoque(conn, l)).idMovimento;
  const [parceiros]: any = await conn.execute(
    `SELECT id_parceiro, quantidade, custo_medio FROM estoque_consignacao_saldos
     WHERE tenant_id = ? AND id_item = ? AND deposito = ? AND quantidade > 0 ORDER BY id_parceiro FOR UPDATE`, [l.tenant, l.idItem, DEPOSITO]);
  // Sobra na contagem de item da linha de um parceiro: entra em nome dele (ex.: mercadoria do parceiro cadastrada sem estoque)
  const donoDaLinha = l.contagem && l.tipo === 'ENTRADA' ? await donoDaLinhaDoItem(conn, l.tenant, l.idItem) : null;
  if (!parceiros.length && !donoDaLinha && !l.doParceiro) return (await lancarMovimentoEstoque(conn, l)).idMovimento;
  const [[saldo]]: any = await conn.execute(
    `SELECT quantidade_atual FROM estoque_saldos_itens WHERE tenant_id = ? AND id_item = ? AND deposito = ? FOR UPDATE`, [l.tenant, l.idItem, DEPOSITO]);
  const total = n(saldo?.quantidade_atual);
  const custoDe = new Map<number, number>(parceiros.map((x: any) => [Number(x.id_parceiro), n(x.custo_medio)]));
  const { acerto, pecas } = dividirAjuste({
    total, parceiros: parceiros.map((x: any) => ({ idParceiro: Number(x.id_parceiro), quantidade: n(x.quantidade) })),
    tipo: l.tipo, quantidade: l.quantidade, contagem: l.contagem, somenteNosso: l.somenteNosso, donoDaLinha, doParceiro: l.doParceiro,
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
    if (doParceiro) await moverParteParceiro(conn, l.tenant, p.idParceiro!, l.idItem, l.tipo === 'ENTRADA' ? p.quantidade : -p.quantidade, custoDe.get(p.idParceiro!) || l.custoUnitario || 0);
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

// Dono marcado por item (estoque_consignacao_itens): enquanto o script da tabela não roda, vale só a categoria e o saldo.
let temDonoPorItem = false;
export const temTabelaDonoPorItem = async (conn: Conn): Promise<boolean> => {
  if (temDonoPorItem) return true;
  try {
    const [r] = await conn.execute(`SHOW TABLES LIKE 'estoque_consignacao_itens'`);
    temDonoPorItem = (r as unknown[]).length > 0;
  } catch {
    temDonoPorItem = false;
  }
  return temDonoPorItem;
};

export interface DonoNoCatalogo {
  dono: { idParceiro: number; nome: string; origem: 'ITEM' | 'CATEGORIA' } | null;
  partes: Array<{ idParceiro: number; nome: string; quantidade: number }>;
}

/**
 * Para a lista do catálogo: de quem é a linha de cada item (marcado no item ou pela categoria) e quanto do saldo é de
 * cada parceiro. Só volta os itens que têm alguma das duas coisas.
 */
export const donosDosItens = async (conn: Conn, tenant: number, itens: Array<{ idItem: number; idCategoria: number | null }>) => {
  const resultado = new Map<number, DonoNoCatalogo>();
  const [parceiros] = await conn.execute(`SELECT id_parceiro, nome FROM estoque_consignacao_parceiros WHERE tenant_id = ?`, [tenant]);
  if (!(parceiros as any[]).length) return resultado;
  const nomes = new Map<number, string>((parceiros as any[]).map(p => [Number(p.id_parceiro), String(p.nome)]));
  const [[cats], [donosCat], [saldos], marcados] = await Promise.all([
    conn.execute(`SELECT id, categoria_pai_id FROM comercial_categorias WHERE tenant_id = ?`, [tenant]),
    conn.execute(`SELECT id_categoria, id_parceiro FROM estoque_consignacao_categorias WHERE tenant_id = ?`, [tenant]),
    conn.execute(
      `SELECT id_item, id_parceiro, SUM(quantidade) AS quantidade FROM estoque_consignacao_saldos
       WHERE tenant_id = ? AND quantidade > 0 GROUP BY id_item, id_parceiro`, [tenant]),
    temTabelaDonoPorItem(conn).then(async tem => (tem
      ? (await conn.execute(`SELECT id_item, id_parceiro FROM estoque_consignacao_itens WHERE tenant_id = ?`, [tenant]))[0] as any[]
      : [])),
  ]);
  const arvore = (cats as any[]).map(c => ({ id: String(c.id), pai: c.categoria_pai_id === null ? null : String(c.categoria_pai_id) }));
  const donos = new Map<string, number>((donosCat as any[]).map(d => [String(d.id_categoria), Number(d.id_parceiro)]));
  const marcadoDo = new Map<number, number>((marcados as any[]).map(m => [Number(m.id_item), Number(m.id_parceiro)]));
  const partesDo = new Map<number, DonoNoCatalogo['partes']>();
  for (const s of saldos as any[]) {
    const lista = partesDo.get(Number(s.id_item)) || [];
    lista.push({ idParceiro: Number(s.id_parceiro), nome: nomes.get(Number(s.id_parceiro)) || `Parceiro ${s.id_parceiro}`, quantidade: n(s.quantidade) });
    partesDo.set(Number(s.id_item), lista);
  }
  for (const i of itens) {
    const d = donoDoItem(marcadoDo.get(i.idItem), arvore, donos, i.idCategoria);
    const partes = partesDo.get(i.idItem) || [];
    if (!d.idParceiro && !partes.length) continue;
    resultado.set(i.idItem, {
      dono: d.idParceiro ? { idParceiro: d.idParceiro, nome: nomes.get(d.idParceiro) || `Parceiro ${d.idParceiro}`, origem: d.origem! } : null,
      partes,
    });
  }
  return resultado;
};

/** Parceiro dono da linha do item (marcado no item ou herdado da categoria); null = linha nossa. */
export const donoDaLinhaDoItem = async (conn: Conn, tenant: number, idItem: number): Promise<number | null> => {
  const [[r]]: any = await conn.execute(
    `SELECT COALESCE(f.categoria_id, cpd.categoria_id) AS categoria_id FROM comercial_produtos_dados cpd
     LEFT JOIN comercial_familias f ON f.id = cpd.familia_id WHERE cpd.id_item = ? AND cpd.tenant_id = ?`, [idItem, tenant]);
  const idCategoria = r?.categoria_id !== null && r?.categoria_id !== undefined ? Number(r.categoria_id) : null;
  const d = (await donosDosItens(conn, tenant, [{ idItem, idCategoria }])).get(idItem);
  return d?.dono?.idParceiro ?? null;
};
