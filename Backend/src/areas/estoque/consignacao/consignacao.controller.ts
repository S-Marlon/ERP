// Consignação (mercadoria do parceiro na nossa prateleira): cadastro do parceiro e acordo, dono de cada categoria,
// estoque do parceiro (recebimento por contagem e retorno), troca de dono e a compensação das trocas.
// O total físico continua em estoque_saldos_itens (depósito VENDA); a parte do parceiro fica em estoque_consignacao_saldos.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { carregarArvore } from '../../catalogo/categorias/herancaCategorias';
import { lancarMovimentoEstoque } from '../depositos';
import { moverParteParceiro } from './consignacaoBanco';
import {
  conferirTipoTroca, DirecaoTroca, DisponivelTroca, donoDaCategoria, ErroConsignacao, extratoDaConta, juntarLinhas,
  lerAcerto, lerParceiro, linhasDaTroca, ORIGEM_COMPRA, ORIGEM_ENTREGA, ORIGEM_RECEBIMENTO, ORIGEM_RETORNO, ORIGEM_TROCA, partesDoItem,
  periodoDaPrestacao, posicaoPorCategoria, recebidosPeloParceiro, repassesDasVendas,
} from './consignacao';
import { operadorDe, tenantDe } from '../../../infra/requisicao';
import { f4, r2 } from '../../../infra/numeros';
import { responderErro } from '../../../infra/erros';

const DEPOSITO = 'VENDA' as const;
const n = (v: unknown) => Number(v) || 0;

const parceiroDaLinha = (p: any) => ({
  id: Number(p.id_parceiro), nome: p.nome, cnpj: p.cnpj || null, contato: p.contato || null, chavePix: p.chave_pix || null,
  comissaoPct: n(p.comissao_pct), margemPadrao: p.margem_padrao === null ? null : n(p.margem_padrao),
  margemMinima: p.margem_minima === null ? null : n(p.margem_minima), acertoFrequencia: p.acerto_frequencia,
  ativo: !!Number(p.ativo), observacao: p.observacao || null,
});

const carregarParceiro = async (conn: any, tenant: number, id: number, trava = false) => {
  const [[p]]: any = await conn.execute(
    `SELECT * FROM estoque_consignacao_parceiros WHERE id_parceiro = ? AND tenant_id = ? ${trava ? 'FOR UPDATE' : ''}`, [id, tenant]);
  if (!p) throw new ErroConsignacao('Parceiro não encontrado.', 404);
  return p;
};

// Itens com o nome, a categoria, o total físico, o nosso custo e a parte de um parceiro
const SELECT_ITENS = `
  SELECT ic.id_item, ic.tipo_recurso, COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku,
         COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome, um.sigla AS unidade,
         COALESCE(f.categoria_id, cpd.categoria_id) AS id_categoria, cat.nome AS categoria, cpd.custo_gerencial,
         COALESCE(es.quantidade_atual, 0) AS total, COALESCE(es.custo_medio, 0) AS custo_medio,
         (SELECT COALESCE(SUM(t.quantidade), 0) FROM estoque_consignacao_saldos t
           WHERE t.tenant_id = ic.tenant_id AND t.id_item = ic.id_item AND t.deposito = '${DEPOSITO}') AS todos_parceiros,
         COALESCE(cs.quantidade, 0) AS do_parceiro, COALESCE(cs.custo_medio, 0) AS custo_parceiro
  FROM itens_core ic
  LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
  LEFT JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = ic.tenant_id
  LEFT JOIN comercial_categorias cat ON cat.id = COALESCE(f.categoria_id, cpd.categoria_id)
  LEFT JOIN itens_unidades_medida um ON um.id_unidade = ic.id_unidade
  LEFT JOIN estoque_saldos_itens es ON es.tenant_id = ic.tenant_id AND es.id_item = ic.id_item AND es.deposito = '${DEPOSITO}'
  LEFT JOIN estoque_consignacao_saldos cs ON cs.tenant_id = ic.tenant_id AND cs.id_item = ic.id_item AND cs.deposito = '${DEPOSITO}' AND cs.id_parceiro = ?`;

const itemDaLinha = (r: any) => {
  const partes = partesDoItem(n(r.total), [{ quantidade: n(r.todos_parceiros) }]);
  const custoNosso = n(r.custo_medio) > 0 ? n(r.custo_medio) : n(r.custo_gerencial);
  return {
    idItem: Number(r.id_item), sku: r.sku, nome: r.nome, unidade: r.unidade || 'un', tipoRecurso: r.tipo_recurso,
    idCategoria: r.id_categoria ? Number(r.id_categoria) : null, categoria: r.categoria || null,
    total: partes.total, nosso: partes.nosso, doParceiro: n(r.do_parceiro), deTodosParceiros: partes.doParceiro,
    inconsistente: partes.inconsistente, custoNosso, custoParceiro: n(r.custo_parceiro),
    valorParceiro: r2(n(r.do_parceiro) * n(r.custo_parceiro)),
  };
};

// Árvore de categorias com ids em texto
const arvoreDe = async (tenant: number) => (await carregarArvore(pool as any, tenant))
  .map(c => ({ id: String(c.id), pai: c.pai === null || c.pai === undefined ? null : String(c.pai), nome: String(c.nome || '') }));

// Ids da categoria e de todas as de baixo
const idsComFilhas = (arvore: Array<{ id: string; pai: string | null }>, raiz: string) => {
  const ids = new Set([raiz]);
  let cresceu = true;
  while (cresceu) {
    cresceu = false;
    for (const c of arvore) if (c.pai && ids.has(c.pai) && !ids.has(c.id)) { ids.add(c.id); cresceu = true; }
  }
  return [...ids];
};

// ---------------------------------------------------------------- parceiros

/** GET /api/estoque/consignacao/parceiros */
export const listarParceiros = async (req: Request, res: Response) => {
  try {
    const [rows]: any = await pool.execute(
      `SELECT p.*,
              (SELECT COALESCE(SUM(s.quantidade * s.custo_medio), 0) FROM estoque_consignacao_saldos s WHERE s.id_parceiro = p.id_parceiro AND s.quantidade > 0) AS valor_estoque,
              (SELECT COUNT(*) FROM estoque_consignacao_saldos s WHERE s.id_parceiro = p.id_parceiro AND s.quantidade > 0) AS itens_com_saldo,
              (SELECT COUNT(*) FROM estoque_consignacao_categorias c WHERE c.id_parceiro = p.id_parceiro) AS categorias
       FROM estoque_consignacao_parceiros p WHERE p.tenant_id = ? ORDER BY p.ativo DESC, p.nome`, [tenantDe(req)]);
    return res.json(rows.map((p: any) => ({
      ...parceiroDaLinha(p), valorEstoque: r2(n(p.valor_estoque)), itensComSaldo: Number(p.itens_com_saldo), categorias: Number(p.categorias),
    })));
  } catch (e) { return responderErro(res, e, 'Erro ao listar os parceiros.'); }
};

const valoresParceiro = (d: ReturnType<typeof lerParceiro>) => [
  d.nome, d.cnpj, d.contato, d.chavePix, f4(d.comissaoPct), d.margemPadrao === null ? null : f4(d.margemPadrao),
  d.margemMinima === null ? null : f4(d.margemMinima), d.acertoFrequencia, d.ativo ? 1 : 0, d.observacao,
];

/** POST /api/estoque/consignacao/parceiros */
export const criarParceiro = async (req: Request, res: Response) => {
  try {
    const d = lerParceiro(req.body);
    const [r]: any = await pool.execute(
      `INSERT INTO estoque_consignacao_parceiros
         (nome, cnpj, contato, chave_pix, comissao_pct, margem_padrao, margem_minima, acerto_frequencia, ativo, observacao, tenant_id, operador)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...valoresParceiro(d), tenantDe(req), operadorDe(req)]);
    return res.status(201).json({ success: true, id: Number(r.insertId) });
  } catch (e) { return responderErro(res, e, 'Erro ao cadastrar o parceiro.'); }
};

/** PUT /api/estoque/consignacao/parceiros/:id */
export const atualizarParceiro = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    await carregarParceiro(pool, tenant, Number(req.params.id));
    const d = lerParceiro(req.body);
    await pool.execute(
      `UPDATE estoque_consignacao_parceiros SET nome = ?, cnpj = ?, contato = ?, chave_pix = ?, comissao_pct = ?, margem_padrao = ?,
         margem_minima = ?, acerto_frequencia = ?, ativo = ?, observacao = ?, operador = ? WHERE id_parceiro = ? AND tenant_id = ?`,
      [...valoresParceiro(d), operadorDe(req), Number(req.params.id), tenant]);
    return res.json({ success: true });
  } catch (e) { return responderErro(res, e, 'Erro ao salvar o parceiro.'); }
};

// ---------------------------------------------------------------- dono das categorias (linhas)

/** GET /api/estoque/consignacao/linhas: todas as categorias com o dono (próprio ou herdado da de cima). */
export const listarLinhas = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const arvore = await arvoreDe(tenant);
    const [donosRows]: any = await pool.execute(
      `SELECT c.id_categoria, c.id_parceiro, c.margem_pct, p.nome FROM estoque_consignacao_categorias c
       JOIN estoque_consignacao_parceiros p ON p.id_parceiro = c.id_parceiro WHERE c.tenant_id = ?`, [tenant]);
    const [contagem]: any = await pool.execute(
      `SELECT COALESCE(f.categoria_id, cpd.categoria_id) AS id_categoria, COUNT(*) AS itens
       FROM comercial_produtos_dados cpd LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
       WHERE cpd.tenant_id = ? GROUP BY COALESCE(f.categoria_id, cpd.categoria_id)`, [tenant]);
    const itensDe = new Map<string, number>(contagem.map((c: any) => [String(c.id_categoria), Number(c.itens)]));
    const donos = new Map<string, number>(donosRows.map((d: any) => [String(d.id_categoria), Number(d.id_parceiro)]));
    const linhaDe = new Map<string, any>(donosRows.map((d: any) => [String(d.id_categoria), d]));
    const nomeParceiro = new Map<number, string>(donosRows.map((d: any) => [Number(d.id_parceiro), d.nome]));
    const porId = new Map(arvore.map(c => [c.id, c]));
    const caminho = (id: string) => {
      const nomes: string[] = [];
      const vistos = new Set<string>();
      for (let c = porId.get(id); c && !vistos.has(c.id); c = c.pai ? porId.get(c.pai) : undefined) { vistos.add(c.id); nomes.unshift(c.nome); }
      return nomes;
    };
    const lista = arvore.map(c => {
      const dono = donoDaCategoria(arvore, donos, c.id);
      const propria = linhaDe.get(c.id);
      const nomes = caminho(c.id);
      return {
        idCategoria: Number(c.id), nome: c.nome, caminho: nomes.join(' › '), nivel: nomes.length - 1,
        idParceiro: dono.idParceiro, parceiro: dono.idParceiro ? nomeParceiro.get(dono.idParceiro) || null : null, herdado: dono.herdado,
        margemPct: propria?.margem_pct === null || propria?.margem_pct === undefined ? null : n(propria.margem_pct), itens: itensDe.get(c.id) || 0,
      };
    }).sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR'));
    return res.json(lista);
  } catch (e) { return responderErro(res, e, 'Erro ao listar as categorias.'); }
};

/** PUT /api/estoque/consignacao/linhas/:idCategoria { idParceiro: number | null, margemPct? } */
export const definirDonoLinha = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const idCategoria = Number(req.params.idCategoria);
    const [[cat]]: any = await pool.execute(`SELECT id FROM comercial_categorias WHERE id = ? AND tenant_id = ?`, [idCategoria, tenant]);
    if (!cat) throw new ErroConsignacao('Categoria não encontrada.', 404);
    const idParceiro = req.body?.idParceiro ? Number(req.body.idParceiro) : null;
    if (!idParceiro) {
      await pool.execute(`DELETE FROM estoque_consignacao_categorias WHERE tenant_id = ? AND id_categoria = ?`, [tenant, idCategoria]);
      return res.json({ success: true });
    }
    const p = await carregarParceiro(pool, tenant, idParceiro);
    if (!Number(p.ativo)) throw new ErroConsignacao('Parceiro inativo.');
    const margem = req.body?.margemPct === null || req.body?.margemPct === undefined || req.body?.margemPct === '' ? null : Number(req.body.margemPct);
    if (margem !== null && !(margem >= 0 && margem <= 0.9)) throw new ErroConsignacao('Margem inválida (0 a 90%).');
    await pool.execute(
      `INSERT INTO estoque_consignacao_categorias (tenant_id, id_categoria, id_parceiro, margem_pct, operador) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_parceiro = VALUES(id_parceiro), margem_pct = VALUES(margem_pct), operador = VALUES(operador)`,
      [tenant, idCategoria, idParceiro, margem === null ? null : f4(margem), operadorDe(req)]);
    return res.json({ success: true });
  } catch (e) { return responderErro(res, e, 'Erro ao definir o dono da categoria.'); }
};

// ---------------------------------------------------------------- estoque do parceiro

/** GET /api/estoque/consignacao/parceiros/:id/estoque?busca= : o que é dele na prateleira, com o custo e o valor. */
export const estoqueDoParceiro = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    await carregarParceiro(pool, tenant, id);
    const busca = String(req.query.busca || '').trim();
    const params: any[] = [id, tenant];
    let filtro = '';
    if (busca) { filtro = ` AND (ic.sku LIKE ? OR cpd.sku_customizado LIKE ? OR ic.nome_item LIKE ? OR cpd.nome_comercial LIKE ?)`; params.push(...Array(4).fill(`%${busca}%`)); }
    const [rows]: any = await pool.execute(`${SELECT_ITENS} WHERE ic.tenant_id = ? AND cs.quantidade <> 0${filtro} ORDER BY nome`, params);
    const itens = rows.map(itemDaLinha);
    return res.json({
      itens,
      resumo: {
        itens: itens.length, quantidade: itens.reduce((a: number, i: any) => a + i.doParceiro, 0),
        valor: r2(itens.reduce((a: number, i: any) => a + i.valorParceiro, 0)), inconsistentes: itens.filter((i: any) => i.inconsistente).length,
      },
    });
  } catch (e) { return responderErro(res, e, 'Erro ao carregar o estoque do parceiro.'); }
};

/** GET /api/estoque/consignacao/itens?busca=&idParceiro= : busca de itens com as partes (para recebimento, retorno e troca). */
export const buscarItens = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const busca = String(req.query.busca || '').trim();
    if (busca.length < 2) return res.json([]);
    const termo = `%${busca}%`;
    const [rows]: any = await pool.execute(
      `${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.tipo_recurso <> 'SERVICO'
         AND (ic.sku LIKE ? OR cpd.sku_customizado LIKE ? OR ic.nome_item LIKE ? OR cpd.nome_comercial LIKE ?
              OR EXISTS (SELECT 1 FROM comercial_unidades_venda g WHERE g.tenant_id = ic.tenant_id AND g.id_item = ic.id_item AND g.gtin = ?))
       ORDER BY nome LIMIT 30`,
      [Number(req.query.idParceiro) || 0, tenant, termo, termo, termo, termo, busca]);
    return res.json(rows.map(itemDaLinha));
  } catch (e) { return responderErro(res, e, 'Erro ao buscar itens.'); }
};

const itensDoBanco = async (conn: any, tenant: number, idParceiro: number, ids: number[], trava = false) => {
  if (trava) {
    // trava o físico e a parte do parceiro, em ordem fixa
    await conn.execute(`SELECT id_item FROM estoque_saldos_itens WHERE tenant_id = ? AND deposito = ? AND id_item IN (${ids.map(() => '?').join(',')}) ORDER BY id_item FOR UPDATE`, [tenant, DEPOSITO, ...ids]);
    await conn.execute(`SELECT id_item FROM estoque_consignacao_saldos WHERE tenant_id = ? AND deposito = ? AND id_item IN (${ids.map(() => '?').join(',')}) ORDER BY id_item, id_parceiro FOR UPDATE`, [tenant, DEPOSITO, ...ids]);
  }
  const [rows]: any = await conn.execute(`${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.id_item IN (${ids.map(() => '?').join(',')})`, [idParceiro, tenant, ...ids]);
  const mapa = new Map<number, ReturnType<typeof itemDaLinha>>(rows.map((r: any) => [Number(r.id_item), itemDaLinha(r)]));
  const faltando = ids.filter(i => !mapa.has(i));
  if (faltando.length) throw new ErroConsignacao(`Item não encontrado: ${faltando.join(', ')}.`, 404);
  return mapa;
};

const comTransacao = async <T,>(fn: (conn: any) => Promise<T>) => {
  const conn: any = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await fn(conn);
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    throw e;
  } finally { conn.release(); }
};

/**
 * POST /api/estoque/consignacao/parceiros/:id/recebimentos { itens: [{ idItem, quantidade, custoUnitario }], observacao? }
 * Mercadoria do parceiro que chegou (carga inicial por contagem): entra no físico e na parte dele, com o custo dele.
 */
export const receberMercadoria = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    const linhas = juntarLinhas(req.body?.itens);
    const obs = String(req.body?.observacao || '').trim().slice(0, 150);
    const r = await comTransacao(async conn => {
      const p = await carregarParceiro(conn, tenant, id);
      if (!Number(p.ativo)) throw new ErroConsignacao('Parceiro inativo.');
      const itens = await itensDoBanco(conn, tenant, id, linhas.map(l => l.idItem).sort((a, b) => a - b), true);
      const lote = Date.now();
      for (const l of linhas) {
        const item = itens.get(l.idItem)!;
        await lancarMovimentoEstoque(conn, {
          tenant, idItem: l.idItem, deposito: DEPOSITO, idParceiro: id, tipo: 'ENTRADA', origem: ORIGEM_RECEBIMENTO, idOrigem: lote,
          documento: `RECEBIMENTO ${p.nome}`.slice(0, 60), tipoRecurso: item.tipoRecurso, quantidade: l.quantidade, custoUnitario: l.custoUnitario,
          // o custo médio do físico é o nosso: só pega o custo do parceiro quando não temos nada próprio do item
          recalcularCustoMedio: item.nosso <= 0,
          observacao: `Mercadoria do parceiro ${p.nome}${obs ? ` · ${obs}` : ''}`,
        });
        await moverParteParceiro(conn, tenant, id, l.idItem, l.quantidade, l.custoUnitario);
      }
      return { lote, itens: linhas.length, valor: r2(linhas.reduce((a, l) => a + l.quantidade * l.custoUnitario, 0)) };
    });
    return res.status(201).json({ success: true, ...r });
  } catch (e) { return responderErro(res, e, 'Erro ao receber a mercadoria.'); }
};

/** POST /api/estoque/consignacao/parceiros/:id/retornos { itens: [{ idItem, quantidade }], observacao? }: devolve ao parceiro. */
export const devolverAoParceiro = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    const linhas = juntarLinhas(req.body?.itens);
    const obs = String(req.body?.observacao || '').trim().slice(0, 150);
    const r = await comTransacao(async conn => {
      const p = await carregarParceiro(conn, tenant, id);
      const itens = await itensDoBanco(conn, tenant, id, linhas.map(l => l.idItem).sort((a, b) => a - b), true);
      const lote = Date.now();
      let valor = 0;
      for (const l of linhas) {
        const item = itens.get(l.idItem)!;
        if (l.quantidade > item.doParceiro + 0.0001) throw new ErroConsignacao(`${item.nome}: só há ${item.doParceiro} do parceiro.`, 409);
        if (l.quantidade > item.total + 0.0001) throw new ErroConsignacao(`${item.nome}: só há ${item.total} na prateleira.`, 409);
        await lancarMovimentoEstoque(conn, {
          tenant, idItem: l.idItem, deposito: DEPOSITO, idParceiro: id, tipo: 'SAIDA', origem: ORIGEM_RETORNO, idOrigem: lote,
          documento: `RETORNO ${p.nome}`.slice(0, 60), tipoRecurso: item.tipoRecurso, quantidade: l.quantidade,
          custoUnitario: item.custoParceiro, observacao: `Devolvido ao parceiro ${p.nome}${obs ? ` · ${obs}` : ''}`,
        });
        await moverParteParceiro(conn, tenant, id, l.idItem, -l.quantidade);
        valor += l.quantidade * item.custoParceiro;
      }
      return { lote, itens: linhas.length, valor: r2(valor) };
    });
    return res.status(201).json({ success: true, ...r });
  } catch (e) { return responderErro(res, e, 'Erro ao devolver ao parceiro.'); }
};

// ---------------------------------------------------------------- troca de dono

/** GET /api/estoque/consignacao/parceiros/:id/troca-sugerida?direcao=&idCategoria= : itens da categoria (e de baixo) com saldo para trocar. */
export const trocaSugerida = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    await carregarParceiro(pool, tenant, id);
    const direcao = String(req.query.direcao || '').toUpperCase() as DirecaoTroca;
    const idCategoria = String(req.query.idCategoria || '');
    if (!idCategoria) throw new ErroConsignacao('Escolha a categoria.');
    const ids = idsComFilhas(await arvoreDe(tenant), idCategoria);
    const [rows]: any = await pool.execute(
      `${SELECT_ITENS} WHERE ic.tenant_id = ? AND COALESCE(f.categoria_id, cpd.categoria_id) IN (${ids.map(() => '?').join(',')}) ORDER BY nome`,
      [id, tenant, ...ids]);
    const itens = rows.map(itemDaLinha)
      .filter((i: any) => (direcao === 'DO_PARCEIRO' ? i.doParceiro : i.nosso) > 0)
      .map((i: any) => ({ ...i, quantidadeSugerida: direcao === 'DO_PARCEIRO' ? i.doParceiro : i.nosso }));
    return res.json(itens);
  } catch (e) { return responderErro(res, e, 'Erro ao montar a troca.'); }
};

/**
 * POST /api/estoque/consignacao/parceiros/:id/trocas { direcao, tipo?, itens: [{ idItem, quantidade, custoUnitario? }], observacao? }
 * Movimento entre as lojas, que entra na conta com o parceiro:
 * - TROCA: só muda o dono, fica na prateleira (o físico não muda; a parte do parceiro sobe ou desce). Vale o custo de quem entrega.
 * - ENTREGA: o nosso sai da prateleira para a loja dele (pelo nosso custo).
 * - COMPRA: o dele chega já como nosso (entra no nosso estoque pelo custo dele, informado na linha).
 */
export const registrarTroca = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    const direcao = String(req.body?.direcao || '').toUpperCase() as DirecaoTroca;
    const tipo = conferirTipoTroca(req.body?.tipo, direcao);
    const obs = String(req.body?.observacao || '').trim().slice(0, 255) || null;
    const r = await comTransacao(async conn => {
      const p = await carregarParceiro(conn, tenant, id);
      if (!Number(p.ativo)) throw new ErroConsignacao('Parceiro inativo.');
      const pedidas = juntarLinhas(req.body?.itens);
      const itens = await itensDoBanco(conn, tenant, id, pedidas.map(l => l.idItem).sort((a, b) => a - b), true);
      const disponiveis = new Map<number, DisponivelTroca>([...itens.values()].map(i => [i.idItem, {
        nosso: i.nosso, doParceiro: i.doParceiro, custoNosso: i.custoNosso, custoParceiro: i.custoParceiro, nome: i.nome,
      }]));
      const troca = linhasDaTroca(direcao, pedidas, disponiveis, tipo);
      const [cab]: any = await conn.execute(
        `INSERT INTO estoque_consignacao_trocas (tenant_id, id_parceiro, direcao, tipo, valor_total, observacao, operador) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [tenant, id, direcao, tipo, f4(troca.valorTotal), obs, operadorDe(req)]);
      const idTroca = Number(cab.insertId);
      for (const l of troca.linhas) {
        const item = itens.get(l.idItem)!;
        const [lin]: any = await conn.execute(
          `INSERT INTO estoque_consignacao_trocas_itens (tenant_id, id_troca, id_item, deposito, quantidade, custo_unitario, valor_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`, [tenant, idTroca, l.idItem, DEPOSITO, f4(l.quantidade), f4(l.custoUnitario), f4(l.valorTotal)]);
        const idLinha = Number(lin.insertId);
        if (tipo === 'ENTREGA' || tipo === 'COMPRA') {
          // a mercadoria sai (entrega) ou entra (compra) da prateleira, como nossa
          await lancarMovimentoEstoque(conn, {
            tenant, idItem: l.idItem, deposito: DEPOSITO, tipo: tipo === 'ENTREGA' ? 'SAIDA' : 'ENTRADA',
            origem: tipo === 'ENTREGA' ? ORIGEM_ENTREGA : ORIGEM_COMPRA, idOrigem: idTroca, idOrigemItem: idLinha,
            documento: `${tipo} ${idTroca} ${p.nome}`.slice(0, 60), tipoRecurso: item.tipoRecurso,
            quantidade: l.quantidade, custoUnitario: l.custoUnitario, registrarUltimoCusto: tipo === 'COMPRA',
            observacao: tipo === 'ENTREGA' ? `Entregue a ${p.nome} (passou a ser dele)` : `Comprado de ${p.nome} (passou a ser nosso)`,
          });
          continue;
        }
        // troca: sai de um dono e entra no outro; o físico (saldo) fica igual
        const de = direcao === 'PARA_PARCEIRO' ? null : id;
        const para = direcao === 'PARA_PARCEIRO' ? id : null;
        for (const [tipoMov, dono] of [['SAIDA', de], ['ENTRADA', para]] as const) {
          await conn.execute(
            `INSERT INTO estoque_movimentos
               (tenant_id, id_item, deposito, id_parceiro, tipo_movimento, origem, id_origem, id_origem_item, documento_origem, tipo_recurso,
                quantidade, custo_unitario, custo_total, saldo_anterior, saldo_posterior, observacao)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [tenant, l.idItem, DEPOSITO, dono, tipoMov, ORIGEM_TROCA, idTroca, idLinha, `TROCA ${idTroca}`, item.tipoRecurso || 'PRODUTO',
              f4(l.quantidade), f4(l.custoUnitario), f4(l.valorTotal), f4(item.total), f4(item.total),
              `Troca de dono: ${direcao === 'PARA_PARCEIRO' ? `nosso → ${p.nome}` : `${p.nome} → nosso`}`.slice(0, 255)]);
        }
        await moverParteParceiro(conn, tenant, id, l.idItem, direcao === 'PARA_PARCEIRO' ? l.quantidade : -l.quantidade, l.custoUnitario);
      }
      return { id: idTroca, itens: troca.linhas.length, valor: troca.valorTotal };
    });
    return res.status(201).json({ success: true, ...r });
  } catch (e) { return responderErro(res, e, 'Erro ao registrar o movimento.'); }
};

const carregarTrocas = async (tenant: number, idParceiro: number, comItens: boolean) => {
  const [trocas]: any = await pool.execute(
    `SELECT id_troca, direcao, tipo, valor_total, observacao, status, operador, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS criada
     FROM estoque_consignacao_trocas WHERE tenant_id = ? AND id_parceiro = ? ORDER BY id_troca DESC`, [tenant, idParceiro]);
  const itensDe = new Map<number, any[]>();
  if (comItens && trocas.length) {
    const [itens]: any = await pool.execute(
      `SELECT t.id_troca, t.id_item, t.quantidade, t.custo_unitario, t.valor_total,
              COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku, COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome, um.sigla AS unidade
       FROM estoque_consignacao_trocas_itens t
       JOIN itens_core ic ON ic.id_item = t.id_item
       LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = t.id_item AND cpd.tenant_id = t.tenant_id
       LEFT JOIN itens_unidades_medida um ON um.id_unidade = ic.id_unidade
       WHERE t.tenant_id = ? AND t.id_troca IN (${trocas.map(() => '?').join(',')}) ORDER BY t.id_troca_item`,
      [tenant, ...trocas.map((t: any) => t.id_troca)]);
    for (const i of itens) {
      const k = Number(i.id_troca);
      if (!itensDe.has(k)) itensDe.set(k, []);
      itensDe.get(k)!.push({ idItem: Number(i.id_item), sku: i.sku, nome: i.nome, unidade: i.unidade || 'un',
        quantidade: n(i.quantidade), custoUnitario: n(i.custo_unitario), valorTotal: n(i.valor_total) });
    }
  }
  return trocas.map((t: any) => ({
    id: Number(t.id_troca), direcao: t.direcao, tipo: t.tipo || 'TROCA', valorTotal: n(t.valor_total), observacao: t.observacao, status: t.status,
    operador: t.operador, criada: t.criada, ...(comItens ? { itens: itensDe.get(Number(t.id_troca)) || [] } : {}),
  }));
};

/** GET /api/estoque/consignacao/parceiros/:id/trocas */
export const listarTrocas = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    await carregarParceiro(pool, tenant, Number(req.params.id));
    return res.json(await carregarTrocas(tenant, Number(req.params.id), req.query.itens === '1'));
  } catch (e) { return responderErro(res, e, 'Erro ao listar as trocas.'); }
};

const carregarAcertos = async (tenant: number, idParceiro: number) => {
  const [rows]: any = await pool.execute(
    `SELECT id_acerto, DATE_FORMAT(data, '%Y-%m-%d') AS data, DATE_FORMAT(created_at, '%H:%i') AS hora, direcao, valor, forma, observacao, status, operador
     FROM estoque_consignacao_acertos WHERE tenant_id = ? AND id_parceiro = ? ORDER BY data DESC, id_acerto DESC`, [tenant, idParceiro]);
  return rows.map((a: any) => ({
    id: Number(a.id_acerto), data: a.data, hora: a.hora, direcao: a.direcao, valor: n(a.valor), forma: a.forma, observacao: a.observacao,
    status: a.status, operador: a.operador,
  }));
};

/**
 * Lançamentos da conta corrente com o parceiro (aba Conta e prestação de contas): repasse das vendas dele, pagamentos de
 * venda que entraram na conta dele, movimentos de mercadoria e pagamentos entre as lojas.
 */
const lancamentosDaConta = async (tenant: number, idParceiro: number, comItens: boolean) => {
  const [trocas, acertos, repasses, recebidos] = await Promise.all([
    carregarTrocas(tenant, idParceiro, comItens), carregarAcertos(tenant, idParceiro), carregarRepasses(tenant, idParceiro), carregarRecebidos(tenant, idParceiro),
  ]);
  const listaVendas = (vendas: Array<{ idVenda: number; aPrazo?: boolean }>, extra = '') =>
    `${vendas.length} ${vendas.length === 1 ? 'venda' : 'vendas'}${extra}: ${vendas.map(v => `${v.idVenda}${v.aPrazo ? ' (recebimento a prazo)' : ''}`).join(', ')}`.slice(0, 250);
  const lancamentos = [
    // repasse das vendas dele: o que é dele do que entrou no dia (à vista na venda; a prazo quando o cliente paga)
    ...repasses.lancamentos.map(l => ({
      chave: `v${l.dia}`, data: `${l.dia} 23:59`, origem: 'VENDA' as const, tipo: 'REPASSE', direcao: 'REPASSE', valor: l.valor, valido: true,
      id: 0, observacao: listaVendas(l.vendas), operador: '', vendas: l.vendas,
    })),
    // pagamentos de venda que entraram na conta dele (PIX/maquininha dele): ele recebeu o dinheiro todo, inclusive o nosso
    ...recebidos.map(l => ({
      chave: `r${l.dia}`, data: `${l.dia} 23:58`, origem: 'RECEBIDO' as const, tipo: 'RECEBIDO', direcao: 'RECEBIDO', valor: l.valor, valido: true,
      id: 0, observacao: listaVendas(l.vendas, ' pagas na conta dele'), operador: '', vendas: l.vendas.map(v => ({ ...v, aPrazo: false })),
    })),
    ...trocas.map((t: any) => ({
      chave: `m${String(t.id).padStart(8, '0')}`, data: t.criada, origem: 'MOVIMENTO' as const, tipo: t.tipo, direcao: t.direcao,
      valor: t.valorTotal, valido: t.status === 'CONCLUIDA', id: t.id, observacao: t.observacao, operador: t.operador, itens: t.itens,
    })),
    ...acertos.map((a: any) => ({
      chave: `a${String(a.id).padStart(8, '0')}`, data: `${a.data} ${a.hora}`, origem: 'ACERTO' as const, tipo: 'ACERTO', direcao: a.direcao,
      valor: a.valor, valido: a.status === 'VALIDO', id: a.id, observacao: a.observacao, operador: a.operador, forma: a.forma,
    })),
  ];
  return { lancamentos, trocas, acertos, repasses, recebidos };
};

/** Pagamentos de vendas (não canceladas) que entraram na conta do parceiro, por dia da venda. */
const carregarRecebidos = async (tenant: number, idParceiro: number) => {
  const [rows]: any = await pool.execute(
    `SELECT p.id_venda, DATE_FORMAT(v.created_at, '%Y-%m-%d') AS dia, SUM(p.valor - p.troco) AS valor
     FROM vendas_pedidos_pagamentos p JOIN vendas_pedidos v ON v.id_venda = p.id_venda
     WHERE p.tenant_id = ? AND p.id_parceiro_recebedor = ? AND v.status <> 'CANCELADA'
     GROUP BY p.id_venda, dia`, [tenant, idParceiro]);
  return recebidosPeloParceiro(rows.map((r: any) => ({ idVenda: Number(r.id_venda), dia: r.dia, valor: n(r.valor) })));
};

/**
 * GET /api/estoque/consignacao/parceiros/:id/conta : conta corrente com o parceiro. Extrato em ordem de data (movimentos de
 * mercadoria e pagamentos) com o saldo acumulado; saldo positivo = ele nos deve.
 */
export const contaDoParceiro = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const p = await carregarParceiro(pool, tenant, Number(req.params.id));
    const { lancamentos, repasses } = await lancamentosDaConta(tenant, Number(req.params.id), true);
    const conta = extratoDaConta(lancamentos);
    return res.json({ parceiro: parceiroDaLinha(p), ...conta, repassePendente: repasses.pendente });
  } catch (e) { return responderErro(res, e, 'Erro ao carregar a conta do parceiro.'); }
};

/** POST /api/estoque/consignacao/parceiros/:id/acertos { data, direcao: PAGAMOS | RECEBEMOS, valor, forma, observacao? } */
export const registrarAcerto = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    await carregarParceiro(pool, tenant, id);
    const a = lerAcerto(req.body);
    const [r]: any = await pool.execute(
      `INSERT INTO estoque_consignacao_acertos (tenant_id, id_parceiro, data, direcao, valor, forma, observacao, operador) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, id, a.data, a.direcao, f4(a.valor), a.forma, a.observacao, operadorDe(req)]);
    return res.status(201).json({ success: true, id: Number(r.insertId) });
  } catch (e) { return responderErro(res, e, 'Erro ao registrar o pagamento.'); }
};

/** PUT /api/estoque/consignacao/acertos/:idAcerto/estornar : pagamento lançado errado (fica no extrato, sem valer). */
export const estornarAcerto = async (req: Request, res: Response) => {
  try {
    const [r]: any = await pool.execute(
      `UPDATE estoque_consignacao_acertos SET status = 'ESTORNADO', operador = ? WHERE id_acerto = ? AND tenant_id = ? AND status = 'VALIDO'`,
      [operadorDe(req), Number(req.params.idAcerto), tenantDe(req)]);
    if (!r.affectedRows) throw new ErroConsignacao('Pagamento não encontrado ou já estornado.', 404);
    return res.json({ success: true });
  } catch (e) { return responderErro(res, e, 'Erro ao estornar o pagamento.'); }
};

/**
 * GET /api/estoque/consignacao/posicao?idParceiro= : o que é nosso e o que é do parceiro na prateleira, por categoria e item,
 * com o custo (nosso custo médio; o custo dele) e os totais.
 */
export const posicaoPorDono = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.query.idParceiro);
    const p = await carregarParceiro(pool, tenant, id);
    const [rows]: any = await pool.execute(
      `${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.tipo_recurso <> 'SERVICO' AND (COALESCE(es.quantidade_atual, 0) > 0 OR COALESCE(cs.quantidade, 0) > 0)
       ORDER BY categoria, nome`, [id, tenant]);
    const itens = rows.map(itemDaLinha).map((i: any) => ({ ...i, valorNosso: r2(Math.max(0, i.nosso) * i.custoNosso) }));
    return res.json({ parceiro: parceiroDaLinha(p), itens, ...posicaoPorCategoria(itens) });
  } catch (e) { return responderErro(res, e, 'Erro ao montar a posição por dono.'); }
};

/**
 * Vendas com mercadoria do parceiro e o que já entrou de cada uma: o total da venda (menos o devolvido), as parcelas a
 * prazo ativas e os recebimentos delas. O repasse conta quando o dinheiro entra (repassesDasVendas).
 */
export const carregarRepasses = async (tenant: number, idParceiro: number) => {
  const [vendas]: any = await pool.execute(
    `SELECT ci.id_venda, DATE_FORMAT(MIN(ci.created_at), '%Y-%m-%d %H:%i') AS data, SUM(ci.repasse) AS repasse,
            v.total_liquido, v.total_devolvido, v.total_taxas
     FROM vendas_consignacao_itens ci JOIN vendas_pedidos v ON v.id_venda = ci.id_venda
     WHERE ci.tenant_id = ? AND ci.id_parceiro = ? GROUP BY ci.id_venda, v.total_liquido, v.total_devolvido, v.total_taxas`, [tenant, idParceiro]);
  if (!vendas.length) return repassesDasVendas([]);
  const ids = vendas.map((v: any) => Number(v.id_venda));
  const marcas = ids.map(() => '?').join(',');
  const [prazos]: any = await pool.execute(
    `SELECT id_venda, SUM(valor) AS valor FROM financeiro_contas_receber
     WHERE tenant_id = ? AND id_venda IN (${marcas}) AND status <> 'CANCELADO' GROUP BY id_venda`, [tenant, ...ids]);
  const [baixas]: any = await pool.execute(
    `SELECT t.id_venda, DATE_FORMAT(b.created_at, '%Y-%m-%d') AS dia, SUM(b.valor) AS valor
     FROM financeiro_contas_receber_baixas b JOIN financeiro_contas_receber t ON t.id_titulo = b.id_titulo
     WHERE t.tenant_id = ? AND t.id_venda IN (${marcas}) AND t.status <> 'CANCELADO' AND b.estornado_em IS NULL
     GROUP BY t.id_venda, DATE_FORMAT(b.created_at, '%Y-%m-%d') ORDER BY dia`, [tenant, ...ids]);
  const prazoDe = new Map<number, number>(prazos.map((x: any) => [Number(x.id_venda), n(x.valor)]));
  return repassesDasVendas(vendas.map((v: any) => ({
    // o que entra de fato: o total menos o devolvido e as taxas (no Mercado Livre, o recebível é o líquido do pedido)
    idVenda: Number(v.id_venda), data: v.data, repasse: n(v.repasse), total: r2(n(v.total_liquido) - n(v.total_devolvido) - n(v.total_taxas)),
    prazo: prazoDe.get(Number(v.id_venda)) || 0,
    recebimentos: baixas.filter((b: any) => Number(b.id_venda) === Number(v.id_venda)).map((b: any) => ({ data: b.dia, valor: n(b.valor) })),
  })));
};

/**
 * GET /api/estoque/consignacao/parceiros/:id/prestacao?mes=AAAA-MM : prestação de contas do mês. As vendas dele (com
 * devoluções e cancelamentos), comissão e repasse; o repasse que entrou no mês (quando o dinheiro entrou) e o pendente a
 * prazo; a mercadoria recebida e devolvida, as trocas, os pagamentos; o saldo da conta e o estoque dele hoje.
 */
export const prestacaoDeContas = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    const p = await carregarParceiro(pool, tenant, id);
    const [[{ hoje }]]: any = await pool.execute(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hoje`);
    const { inicio, fim, mes } = periodoDaPrestacao(req.query as any, hoje);

    const [vendas]: any = await pool.execute(
      `SELECT ci.id_venda, ci.tipo, ci.quantidade, ci.valor_venda, ci.frete, ci.taxa, ci.base_comissao, ci.comissao, ci.repasse, ci.custo_parceiro,
              DATE_FORMAT(ci.created_at, '%Y-%m-%d %H:%i') AS quando, v.cliente_nome, um.sigla AS unidade,
              COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku, COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome
       FROM vendas_consignacao_itens ci
       JOIN vendas_pedidos v ON v.id_venda = ci.id_venda
       JOIN itens_core ic ON ic.id_item = ci.id_item
       LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ci.id_item AND cpd.tenant_id = ci.tenant_id
       LEFT JOIN itens_unidades_medida um ON um.id_unidade = ic.id_unidade
       WHERE ci.tenant_id = ? AND ci.id_parceiro = ? AND ci.competencia BETWEEN ? AND ?
       ORDER BY ci.created_at, ci.id_consignacao_item`, [tenant, id, inicio, fim]);
    const linhasVendas = vendas.map((v: any) => ({
      idVenda: Number(v.id_venda), tipo: v.tipo, quando: v.quando, cliente: v.cliente_nome, sku: v.sku, nome: v.nome, unidade: v.unidade || 'un',
      quantidade: n(v.quantidade), valorVenda: n(v.valor_venda), frete: n(v.frete), taxa: n(v.taxa), base: n(v.base_comissao),
      comissao: n(v.comissao), repasse: n(v.repasse), custoParceiro: n(v.custo_parceiro),
    }));
    const soma = (k: string) => r2(linhasVendas.reduce((a: number, l: any) => a + l[k], 0));

    const [mercadoria]: any = await pool.execute(
      `SELECT m.origem, m.tipo_movimento, m.id_item, SUM(m.quantidade) AS quantidade, SUM(m.custo_total) AS valor,
              COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku, COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome
       FROM estoque_movimentos m JOIN itens_core ic ON ic.id_item = m.id_item
       LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = m.id_item AND cpd.tenant_id = m.tenant_id
       WHERE m.tenant_id = ? AND m.id_parceiro = ? AND m.created_at BETWEEN ? AND ?
         AND m.origem IN ('CONSIGNACAO_RECEBIMENTO', 'ENTRADA_NFE', 'CORRECAO_NFE_ENTRADA', 'CORRECAO_NFE_ESTORNO', 'CONSIGNACAO_RETORNO',
                          'INVENTARIO', 'AJUSTE_MANUAL')
       GROUP BY m.origem, m.tipo_movimento, m.id_item, sku, nome ORDER BY nome`, [tenant, id, `${inicio} 00:00:00`, `${fim} 23:59:59`]);
    const linhaMerc = (m: any) => ({ sku: m.sku, nome: m.nome, quantidade: n(m.quantidade), valor: r2(n(m.valor)) });
    const ehAjuste = (m: any) => m.origem === 'INVENTARIO' || m.origem === 'AJUSTE_MANUAL';
    const recebida = mercadoria.filter((m: any) => !ehAjuste(m) && m.tipo_movimento === 'ENTRADA').map(linhaMerc);
    const devolvida = mercadoria.filter((m: any) => !ehAjuste(m) && m.tipo_movimento === 'SAIDA').map(linhaMerc);
    // diferenças de inventário/ajuste na parte dele: falta (negativa) ou sobra (positiva), pelo custo dele
    const ajustes = mercadoria.filter(ehAjuste).map((m: any) => {
      const l = linhaMerc(m);
      return m.tipo_movimento === 'SAIDA' ? { ...l, quantidade: -l.quantidade, valor: -l.valor } : l;
    });

    const { lancamentos, trocas, acertos, repasses, recebidos } = await lancamentosDaConta(tenant, id, false);
    const noMes = (d: string) => d.slice(0, 10) >= inicio && d.slice(0, 10) <= fim;
    const repasseNoMes = r2(repasses.lancamentos.filter(l => noMes(l.dia)).reduce((a, l) => a + l.valor, 0));
    const recebidosNoPeriodo = recebidos.filter(l => noMes(l.dia));

    // saldo da conta no início e no fim do período e hoje (o mesmo extrato da aba Conta)
    const conta = extratoDaConta(lancamentos);
    const antes = conta.linhas.filter(l => l.data.slice(0, 10) < inicio);
    const ateFim = conta.linhas.filter(l => l.data.slice(0, 10) <= fim);
    const [[est]]: any = await pool.execute(
      `SELECT COUNT(*) AS itens, COALESCE(SUM(quantidade), 0) AS quantidade, COALESCE(SUM(quantidade * custo_medio), 0) AS valor
       FROM estoque_consignacao_saldos WHERE tenant_id = ? AND id_parceiro = ? AND quantidade > 0`, [tenant, id]);

    return res.json({
      parceiro: parceiroDaLinha(p), mes, inicio, fim,
      vendas: {
        linhas: linhasVendas,
        totais: { valorVenda: soma('valorVenda'), frete: soma('frete'), taxa: soma('taxa'), base: soma('base'), comissao: soma('comissao'), repasse: soma('repasse') },
      },
      repasse: { entrouNoMes: repasseNoMes, pendenteAPrazo: repasses.pendente },
      // vendas pagas na conta dele no período (ele recebeu o dinheiro todo; o que não é dele ele nos deve)
      recebidoPeloParceiro: {
        total: r2(recebidosNoPeriodo.reduce((a, l) => a + l.valor, 0)),
        vendas: recebidosNoPeriodo.flatMap(l => l.vendas.map(v => ({ dia: l.dia, idVenda: v.idVenda, valor: v.valor }))),
      },
      mercadoria: { recebida, devolvida, ajustes },
      trocas: trocas.filter((t: any) => noMes(t.criada) && t.status === 'CONCLUIDA'),
      pagamentos: acertos.filter((a: any) => noMes(a.data) && a.status === 'VALIDO'),
      conta: {
        saldoInicio: antes.length ? antes[antes.length - 1].saldo : 0,
        saldoFimDoMes: ateFim.length ? ateFim[ateFim.length - 1].saldo : 0, saldoHoje: conta.saldo, aFavorDeHoje: conta.aFavorDe,
      },
      estoqueHoje: { itens: Number(est.itens), quantidade: n(est.quantidade), valor: r2(n(est.valor)) },
    });
  } catch (e) { return responderErro(res, e, 'Erro ao montar a prestação de contas.'); }
};
