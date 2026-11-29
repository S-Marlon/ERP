// Consignação (mercadoria do parceiro na nossa prateleira): cadastro do parceiro e acordo, dono de cada categoria,
// estoque do parceiro (recebimento por contagem e retorno), troca de dono e a compensação das trocas.
// O total físico continua em estoque_saldos_itens (depósito VENDA); a parte do parceiro fica em estoque_consignacao_saldos.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { carregarArvore } from '../../catalogo/categorias/herancaCategorias';
import { lancarMovimentoEstoque } from '../depositos';
import {
  conferirTipoTroca, custoMedioAposEntrada, DirecaoTroca, DisponivelTroca, donoDaCategoria, ErroConsignacao, extratoDaConta, juntarLinhas,
  lerAcerto, lerParceiro, linhasDaTroca, ORIGEM_COMPRA, ORIGEM_ENTREGA, ORIGEM_RECEBIMENTO, ORIGEM_RETORNO, ORIGEM_TROCA, partesDoItem,
  posicaoPorCategoria,
} from './consignacao';

const DEPOSITO = 'VENDA' as const;
const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.headers['x-tenant-id'] || req.body?.tenant_id || 1);
const operadorDe = (req: Request) => String(req.body?.operador || req.query.operador || '').trim().slice(0, 60) || 'ADM';
const f4 = (v: number) => Number(v || 0).toFixed(4);
const n = (v: unknown) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;

const responderErro = (res: Response, error: any, padrao: string) => {
  if (error instanceof ErroConsignacao) return res.status(error.status).json({ error: error.message });
  console.error(padrao, error);
  return res.status(500).json({ error: padrao, details: error?.message });
};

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

// Parte do parceiro: trava, soma (entrada com custo médio) ou tira (saída)
const moverParteParceiro = async (conn: any, tenant: number, idParceiro: number, idItem: number, delta: number, custoEntrada = 0) => {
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
 * GET /api/estoque/consignacao/parceiros/:id/conta : conta corrente com o parceiro. Extrato em ordem de data (movimentos de
 * mercadoria e pagamentos) com o saldo acumulado; saldo positivo = ele nos deve.
 */
export const contaDoParceiro = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const p = await carregarParceiro(pool, tenant, Number(req.params.id));
    const [trocas, acertos] = await Promise.all([carregarTrocas(tenant, Number(req.params.id), true), carregarAcertos(tenant, Number(req.params.id))]);
    const conta = extratoDaConta([
      ...trocas.map((t: any) => ({
        chave: `m${String(t.id).padStart(8, '0')}`, data: t.criada, origem: 'MOVIMENTO' as const, tipo: t.tipo, direcao: t.direcao,
        valor: t.valorTotal, valido: t.status === 'CONCLUIDA', id: t.id, observacao: t.observacao, operador: t.operador, itens: t.itens,
      })),
      ...acertos.map((a: any) => ({
        chave: `a${String(a.id).padStart(8, '0')}`, data: `${a.data} ${a.hora}`, origem: 'ACERTO' as const, tipo: 'ACERTO', direcao: a.direcao,
        valor: a.valor, valido: a.status === 'VALIDO', id: a.id, observacao: a.observacao, operador: a.operador, forma: a.forma,
      })),
    ]);
    return res.json({ parceiro: parceiroDaLinha(p), ...conta });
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
