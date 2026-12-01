// Preço profissional (grupos de preço): cadastro dos grupos, das regras (onde vale e quanto) e dos clientes, o preço
// que o PDV mostra para o cliente do grupo e o resumo do desconto dado. A conta fica em gruposPreco.ts.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { operadorDe } from '../caixa/caixa.controller';
import { carregarTaxaPreco } from '../taxas/taxas.controller';
import { ALVOS, AlvoRegra, AlvosDoItem, categoriasAcima, RegraGrupo, regraDoItem } from './gruposPreco';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };
const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.headers['x-tenant-id'] || req.body?.tenant_id || 1);

export class ErroGrupoPreco extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const responderErro = (res: Response, e: any, padrao: string) => {
  if (e instanceof ErroGrupoPreco) return res.status(e.status).json({ error: e.message });
  if (e?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Já existe um grupo com esse nome (ou a regra está repetida).' });
  console.error(padrao, e);
  return res.status(500).json({ error: padrao, details: e?.message });
};

export interface GrupoDoCliente { idGrupo: number; nome: string; markupMinimo: number; regras: RegraGrupo[] }

const lerRegra = (r: any): RegraGrupo => ({
  idRegra: Number(r.id_regra), alvo: r.alvo as AlvoRegra, idAlvo: r.id_alvo === null ? null : Number(r.id_alvo),
  desconto: Number(r.desconto_percentual), aplicaAtacado: Boolean(Number(r.aplica_atacado)),
});

/** Grupo ativo do cliente com as regras (null: cliente sem grupo, consumidor final ou grupo desligado). */
export const carregarGrupoDoCliente = async (conn: Conn, tenant: number, idCliente: number | null | undefined): Promise<GrupoDoCliente | null> => {
  if (!idCliente) return null;
  const [[g]]: any = await conn.execute(
    `SELECT g.id_grupo, g.nome, g.markup_minimo FROM vendas_grupos_preco_clientes c
     INNER JOIN vendas_grupos_preco g ON g.id_grupo = c.id_grupo AND g.tenant_id = c.tenant_id
     WHERE c.tenant_id = ? AND c.id_pessoa = ? AND g.ativo = 1`, [tenant, idCliente]);
  if (!g) return null;
  const [regras]: any = await conn.execute(`SELECT * FROM vendas_grupos_preco_regras WHERE id_grupo = ? AND tenant_id = ?`, [g.id_grupo, tenant]);
  return { idGrupo: Number(g.id_grupo), nome: g.nome, markupMinimo: Number(g.markup_minimo), regras: regras.map(lerRegra) };
};

/** Família, categoria (com as de cima), tags (do item e da família) e custo da unidade base de cada item. */
export const alvosDosItens = async (conn: Conn, tenant: number, ids: number[]) => {
  const mapa = new Map<number, AlvosDoItem & { custoBase: number | null }>();
  if (!ids.length) return mapa;
  const marcas = ids.map(() => '?').join(',');
  const [itens]: any = await conn.execute(
    `SELECT ic.id_item, cpd.familia_id, COALESCE(f.categoria_id, cpd.categoria_id) AS categoria_id,
            COALESCE(NULLIF(cpd.custo_gerencial, 0), es.custo_medio) AS custo
     FROM itens_core ic
     LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
     LEFT JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = ic.tenant_id
     LEFT JOIN estoque_saldos_itens es ON es.id_item = ic.id_item AND es.tenant_id = ic.tenant_id AND es.deposito = 'VENDA'
     WHERE ic.tenant_id = ? AND ic.id_item IN (${marcas})`, [tenant, ...ids]);
  const [cats]: any = await conn.execute(`SELECT id, categoria_pai_id FROM comercial_categorias WHERE tenant_id = ?`, [tenant]);
  const pai = new Map<number, number | null>(cats.map((c: any) => [Number(c.id), c.categoria_pai_id === null ? null : Number(c.categoria_pai_id)]));
  const [tagsItem]: any = await conn.execute(`SELECT id_item, id_tag FROM comercial_tags_itens WHERE tenant_id = ? AND id_item IN (${marcas})`, [tenant, ...ids]);
  const familias = [...new Set(itens.map((i: any) => i.familia_id).filter(Boolean).map(Number))] as number[];
  const [tagsFam]: any = familias.length
    ? await conn.execute(`SELECT id_familia, id_tag FROM comercial_tags_familias WHERE tenant_id = ? AND id_familia IN (${familias.map(() => '?').join(',')})`, [tenant, ...familias])
    : [[]];
  for (const i of itens) {
    const idItem = Number(i.id_item);
    const idFamilia = i.familia_id ? Number(i.familia_id) : null;
    const tags = [
      ...tagsItem.filter((t: any) => Number(t.id_item) === idItem).map((t: any) => Number(t.id_tag)),
      ...tagsFam.filter((t: any) => idFamilia !== null && Number(t.id_familia) === idFamilia).map((t: any) => Number(t.id_tag)),
    ];
    mapa.set(idItem, {
      idItem, idFamilia, categorias: categoriasAcima(i.categoria_id ? Number(i.categoria_id) : null, pai), tags: [...new Set(tags)],
      custoBase: i.custo === null ? null : Number(i.custo),
    });
  }
  return mapa;
};

/**
 * Para cada item: a regra do grupo que vale e o piso por unidade base. Usado pela venda (servidor) e pelo PDV (tela).
 */
export const precosDoGrupo = async (conn: Conn, tenant: number, idCliente: number | null | undefined, ids: number[]) => {
  const grupo = await carregarGrupoDoCliente(conn, tenant, idCliente);
  const porItem = new Map<number, { regra: RegraGrupo; custoBase: number | null }>();
  if (!grupo || !grupo.regras.length || !ids.length) return { grupo, porItem, fatorTaxa: 1 };
  const [alvos, taxa] = await Promise.all([alvosDosItens(conn, tenant, ids), carregarTaxaPreco(conn as any, tenant)]);
  for (const [idItem, a] of alvos) {
    const regra = regraDoItem(grupo.regras, a);
    if (regra) porItem.set(idItem, { regra, custoBase: a.custoBase });
  }
  return { grupo, porItem, fatorTaxa: taxa.fator };
};

// GET /api/vendas/grupos-preco/cliente/:idCliente?ids=1,2 — o que o PDV aplica no carrinho desse cliente
export const grupoDoClienteParaPdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const ids = String(req.query.ids || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 500);
    const { grupo, porItem, fatorTaxa } = await precosDoGrupo(pool as any, tenant, Number(req.params.idCliente), ids);
    const itens: Record<number, { desconto: number; aplicaAtacado: boolean; pisoBase: number | null }> = {};
    for (const [idItem, { regra, custoBase }] of porItem) {
      itens[idItem] = {
        desconto: regra.desconto, aplicaAtacado: regra.aplicaAtacado,
        pisoBase: custoBase && custoBase > 0 && grupo ? Math.round(custoBase * grupo.markupMinimo * fatorTaxa * 10000) / 10000 : null,
      };
    }
    return res.json({ grupo: grupo ? { idGrupo: grupo.idGrupo, nome: grupo.nome } : null, itens });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar o preço profissional do cliente.');
  }
};

// ---------------------------------------------------------------------------------------------
// Cadastro
// ---------------------------------------------------------------------------------------------

/** Nome do alvo de cada regra (categoria, família, tag ou item) para a tela. */
const nomesDosAlvos = async (tenant: number, regras: RegraGrupo[]) => {
  const ids = (alvo: AlvoRegra) => [...new Set(regras.filter(r => r.alvo === alvo && r.idAlvo).map(r => r.idAlvo as number))];
  const nomes = new Map<string, string>();
  const buscar = async (alvo: AlvoRegra, sql: string) => {
    const lista = ids(alvo);
    if (!lista.length) return;
    const [rows]: any = await pool.query(sql, [tenant, lista]);
    for (const r of rows) nomes.set(`${alvo}:${r.id}`, r.nome);
  };
  await Promise.all([
    buscar('CATEGORIA', `SELECT id, nome FROM comercial_categorias WHERE tenant_id = ? AND id IN (?)`),
    buscar('FAMILIA', `SELECT id, nome FROM comercial_familias WHERE tenant_id = ? AND id IN (?)`),
    buscar('TAG', `SELECT id_tag AS id, nome FROM comercial_tags WHERE tenant_id = ? AND id_tag IN (?)`),
    buscar('ITEM', `SELECT ic.id_item AS id, CONCAT(COALESCE(NULLIF(cpd.sku_customizado, ''), ic.sku), ' · ', COALESCE(NULLIF(cpd.nome_comercial, ''), ic.nome_item)) AS nome
                    FROM itens_core ic LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
                    WHERE ic.tenant_id = ? AND ic.id_item IN (?)`),
  ]);
  return nomes;
};

// GET /api/vendas/grupos-preco — grupos com regras e quantos clientes têm
export const listarGrupos = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [grupos]: any = await pool.execute(
      `SELECT g.*, (SELECT COUNT(*) FROM vendas_grupos_preco_clientes c WHERE c.id_grupo = g.id_grupo) AS clientes
       FROM vendas_grupos_preco g WHERE g.tenant_id = ? ORDER BY g.nome`, [tenant]);
    const [regras]: any = await pool.execute(`SELECT * FROM vendas_grupos_preco_regras WHERE tenant_id = ? ORDER BY id_regra`, [tenant]);
    const todas = regras.map((r: any) => ({ ...lerRegra(r), idGrupo: Number(r.id_grupo) }));
    const nomes = await nomesDosAlvos(tenant, todas);
    return res.json(grupos.map((g: any) => ({
      idGrupo: Number(g.id_grupo), nome: g.nome, descricao: g.descricao || '', markupMinimo: Number(g.markup_minimo),
      ativo: Boolean(Number(g.ativo)), clientes: Number(g.clientes),
      regras: todas.filter((r: any) => r.idGrupo === Number(g.id_grupo)).map((r: any) => ({
        idRegra: r.idRegra, alvo: r.alvo, idAlvo: r.idAlvo, desconto: r.desconto, aplicaAtacado: r.aplicaAtacado,
        nomeAlvo: r.alvo === 'TODOS' ? 'Todos os produtos' : nomes.get(`${r.alvo}:${r.idAlvo}`) || `#${r.idAlvo} (não encontrado)`,
      })),
    })));
  } catch (e) {
    return responderErro(res, e, 'Erro ao listar os grupos de preço.');
  }
};

const lerGrupo = (b: any) => {
  const nome = String(b?.nome || '').trim().slice(0, 60);
  if (!nome) throw new ErroGrupoPreco('Informe o nome do grupo.');
  const markupMinimo = Number(b?.markupMinimo);
  if (!(markupMinimo >= 1)) throw new ErroGrupoPreco('O markup mínimo precisa ser 1 ou mais (1 = vender a preço de custo).');
  return { nome, descricao: String(b?.descricao || '').trim().slice(0, 255) || null, markupMinimo: markupMinimo.toFixed(4), ativo: b?.ativo === false ? 0 : 1 };
};

const lerRegras = (lista: unknown): RegraGrupo[] => {
  if (!Array.isArray(lista)) throw new ErroGrupoPreco('Regras inválidas.');
  const vistas = new Set<string>();
  return lista.map((bruta: any) => {
    const alvo = String(bruta?.alvo || '').toUpperCase() as AlvoRegra;
    if (!ALVOS.includes(alvo)) throw new ErroGrupoPreco(`Alvo inválido: ${bruta?.alvo}.`);
    const idAlvo = alvo === 'TODOS' ? null : Number(bruta?.idAlvo);
    if (alvo !== 'TODOS' && !(Number.isInteger(idAlvo) && (idAlvo as number) > 0)) throw new ErroGrupoPreco('Escolha a categoria, família, tag ou item de cada regra.');
    const desconto = Number(bruta?.desconto);
    if (!(desconto > 0 && desconto < 1)) throw new ErroGrupoPreco('O desconto de cada regra precisa ficar entre 0% e 100%.');
    const chave = `${alvo}:${idAlvo ?? 0}`;
    if (vistas.has(chave)) throw new ErroGrupoPreco('Há duas regras para o mesmo alvo.');
    vistas.add(chave);
    return { alvo, idAlvo, desconto: Math.round(desconto * 10000) / 10000, aplicaAtacado: bruta?.aplicaAtacado !== false };
  });
};

// POST /api/vendas/grupos-preco  ·  PUT /api/vendas/grupos-preco/:id — { nome, descricao, markupMinimo, ativo, regras }
export const salvarGrupo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const idGrupo = req.params.id ? Number(req.params.id) : null;
  const conn: any = await pool.getConnection();
  try {
    const g = lerGrupo(req.body);
    const regras = lerRegras(req.body?.regras ?? []);
    await conn.beginTransaction();
    let id = idGrupo;
    if (id) {
      const [r]: any = await conn.execute(
        `UPDATE vendas_grupos_preco SET nome = ?, descricao = ?, markup_minimo = ?, ativo = ?, operador = ? WHERE id_grupo = ? AND tenant_id = ?`,
        [g.nome, g.descricao, g.markupMinimo, g.ativo, operadorDe(req), id, tenant]);
      if (!r.affectedRows) throw new ErroGrupoPreco('Grupo não encontrado.', 404);
      await conn.execute(`DELETE FROM vendas_grupos_preco_regras WHERE id_grupo = ? AND tenant_id = ?`, [id, tenant]);
    } else {
      const [r]: any = await conn.execute(
        `INSERT INTO vendas_grupos_preco (tenant_id, nome, descricao, markup_minimo, ativo, operador) VALUES (?, ?, ?, ?, ?, ?)`,
        [tenant, g.nome, g.descricao, g.markupMinimo, g.ativo, operadorDe(req)]);
      id = Number(r.insertId);
    }
    for (const r of regras) {
      await conn.execute(
        `INSERT INTO vendas_grupos_preco_regras (tenant_id, id_grupo, alvo, id_alvo, desconto_percentual, aplica_atacado) VALUES (?, ?, ?, ?, ?, ?)`,
        [tenant, id, r.alvo, r.idAlvo, r.desconto.toFixed(4), r.aplicaAtacado ? 1 : 0]);
    }
    await conn.commit();
    return res.json({ idGrupo: id });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    return responderErro(res, e, 'Erro ao salvar o grupo de preço.');
  } finally {
    conn.release();
  }
};

// DELETE /api/vendas/grupos-preco/:id — tira o grupo, as regras e os clientes dele (as vendas feitas continuam com o registro)
export const excluirGrupo = async (req: Request, res: Response) => {
  try {
    const [r]: any = await pool.execute(`DELETE FROM vendas_grupos_preco WHERE id_grupo = ? AND tenant_id = ?`, [Number(req.params.id), tenantDe(req)]);
    if (!r.affectedRows) throw new ErroGrupoPreco('Grupo não encontrado.', 404);
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao excluir o grupo de preço.');
  }
};

// GET /api/vendas/grupos-preco/:id/clientes — clientes do grupo com o desconto que já levaram
export const clientesDoGrupo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [rows]: any = await pool.execute(
      `SELECT c.id_pessoa, pc.tipo_pessoa, pf.nome, pj.nome_fantasia, pj.razao_social, DATE_FORMAT(c.created_at, '%d/%m/%Y') AS desde,
              (SELECT COUNT(DISTINCT p.id_venda) FROM vendas_pedidos_itens i INNER JOIN vendas_pedidos p ON p.id_venda = i.id_venda
               WHERE p.tenant_id = c.tenant_id AND p.id_cliente = c.id_pessoa AND i.id_grupo_preco = c.id_grupo AND p.status = 'CONCLUIDA') AS vendas,
              (SELECT COALESCE(SUM((i.preco_sem_grupo - i.preco_tabela) * i.quantidade), 0) FROM vendas_pedidos_itens i
               INNER JOIN vendas_pedidos p ON p.id_venda = i.id_venda
               WHERE p.tenant_id = c.tenant_id AND p.id_cliente = c.id_pessoa AND i.id_grupo_preco = c.id_grupo AND p.status = 'CONCLUIDA') AS desconto_dado
       FROM vendas_grupos_preco_clientes c
       INNER JOIN pessoas_core pc ON pc.id_pessoa = c.id_pessoa
       LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
       LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa
       WHERE c.tenant_id = ? AND c.id_grupo = ?
       ORDER BY COALESCE(pf.nome, pj.nome_fantasia, pj.razao_social)`, [tenant, Number(req.params.id)]);
    return res.json(rows.map((r: any) => ({
      idPessoa: Number(r.id_pessoa), nome: r.tipo_pessoa === 'PJ' ? (r.nome_fantasia || r.razao_social || '') : (r.nome || ''),
      desde: r.desde, vendas: Number(r.vendas), descontoDado: Math.round(Number(r.desconto_dado) * 100) / 100,
    })));
  } catch (e) {
    return responderErro(res, e, 'Erro ao listar os clientes do grupo.');
  }
};

// PUT /api/vendas/grupos-preco/clientes/:idPessoa { idGrupo | null } — põe o cliente num grupo (troca o anterior) ou tira
export const definirGrupoDoCliente = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const idPessoa = Number(req.params.idPessoa);
  const idGrupo = req.body?.idGrupo ? Number(req.body.idGrupo) : null;
  try {
    const [[p]]: any = await pool.execute(`SELECT id_pessoa FROM pessoas_core WHERE id_pessoa = ? AND tenant_id = ? AND deleted_at IS NULL`, [idPessoa, tenant]);
    if (!p) throw new ErroGrupoPreco('Cliente não encontrado.', 404);
    if (!idGrupo) {
      await pool.execute(`DELETE FROM vendas_grupos_preco_clientes WHERE tenant_id = ? AND id_pessoa = ?`, [tenant, idPessoa]);
      return res.json({ success: true, idGrupo: null });
    }
    const [[g]]: any = await pool.execute(`SELECT id_grupo FROM vendas_grupos_preco WHERE id_grupo = ? AND tenant_id = ?`, [idGrupo, tenant]);
    if (!g) throw new ErroGrupoPreco('Grupo não encontrado.', 404);
    await pool.execute(
      `INSERT INTO vendas_grupos_preco_clientes (tenant_id, id_pessoa, id_grupo, operador) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_grupo = VALUES(id_grupo), operador = VALUES(operador), created_at = CURRENT_TIMESTAMP`,
      [tenant, idPessoa, idGrupo, operadorDe(req)]);
    return res.json({ success: true, idGrupo });
  } catch (e) {
    return responderErro(res, e, 'Erro ao definir o grupo do cliente.');
  }
};

// GET /api/vendas/grupos-preco/clientes/:idPessoa — grupo atual do cliente (para o cadastro)
export const grupoAtualDoCliente = async (req: Request, res: Response) => {
  try {
    const [[r]]: any = await pool.execute(
      `SELECT g.id_grupo, g.nome FROM vendas_grupos_preco_clientes c INNER JOIN vendas_grupos_preco g ON g.id_grupo = c.id_grupo
       WHERE c.tenant_id = ? AND c.id_pessoa = ?`, [tenantDe(req), Number(req.params.idPessoa)]);
    return res.json(r ? { idGrupo: Number(r.id_grupo), nome: r.nome } : null);
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar o grupo do cliente.');
  }
};

// GET /api/vendas/grupos-preco/opcoes — categorias, famílias e tags para montar as regras
export const opcoesGrupos = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [categorias]: any = await pool.execute(`SELECT id, nome, categoria_pai_id FROM comercial_categorias WHERE tenant_id = ? AND ativa = 1 ORDER BY nome`, [tenant]);
    const [familias]: any = await pool.execute(`SELECT id, nome FROM comercial_familias WHERE tenant_id = ? AND status <> 'INATIVO' ORDER BY nome`, [tenant]);
    const [tags]: any = await pool.execute(`SELECT id_tag, nome, cor FROM comercial_tags WHERE tenant_id = ? AND ativo = 1 ORDER BY nome`, [tenant]);
    // nome da categoria com o caminho (Rolamentos › Rígidos de esferas)
    const porId = new Map<number, any>(categorias.map((c: any) => [Number(c.id), c]));
    const caminho = (c: any): string => {
      const partes: string[] = [];
      let atual = c;
      for (let i = 0; atual && i < 6; i++) { partes.unshift(atual.nome); atual = atual.categoria_pai_id ? porId.get(Number(atual.categoria_pai_id)) : null; }
      return partes.join(' › ');
    };
    return res.json({
      categorias: categorias.map((c: any) => ({ id: Number(c.id), nome: caminho(c) })).sort((a: any, b: any) => a.nome.localeCompare(b.nome, 'pt-BR')),
      familias: familias.map((f: any) => ({ id: Number(f.id), nome: f.nome })),
      tags: tags.map((t: any) => ({ id: Number(t.id_tag), nome: t.nome, cor: t.cor })),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar as opções.');
  }
};
