// Acesso do parceiro de consignação (Meus produtos): o usuário ligado a um parceiro (sistema_usuarios.id_parceiro) vê e
// cuida só dos produtos dele na nossa prateleira: preço de venda, custo de compra dele, ajuste e contagem, e a
// prestação de contas (vendas, comissão e repasse), o cadastro de item novo (nome, categoria, unidade, preço, custo e a
// quantidade que trouxe), o nome/categoria e a foto dos itens dele. Tudo que muda vai para a auditoria. Regras puras em portal.ts;
// a trava que fecha o resto da loja para ele está em areas/sistema/usuarios/travaDoParceiro.ts.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { responderErro } from '../../../infra/erros';
import { f4, r2 } from '../../../infra/numeros';
import { tenantDe, usuarioDe } from '../../../infra/requisicao';
import { aplicarPrecosLote } from '../../catalogo/precos/precosLote.controller';
import { executarAjustes } from '../estoqueItens.controller';
import { parceiroDoUsuario } from '../../sistema/usuarios/travaDoParceiro';
import { LinhaAuditoria, registrarAuditoria } from '../../sistema/auditoria/auditoria';
import { donosDosItens } from './consignacaoBanco';
import { ErroConsignacao } from './consignacao';
import { itensDeOutroDono, lerAjustesParceiro, lerDadosItemParceiro, lerItemNovoParceiro, lerPrecosParceiro, proximoSkuParceiro, repasseDoPreco } from './portal';
import { skuSequencial } from '../../compras/staging/penteFino';
import { enviarArquivoAnexo } from '../../catalogo/produtos/produtoDetalhe.controller';
import { prestacaoDeContas } from './consignacao.controller';

const DEPOSITO = 'VENDA';
const n = (v: unknown) => Number(v) || 0;

/**
 * Quem está usando e de qual parceiro. Dois caminhos: (1) o usuário da loja ligado a um parceiro (sistema_usuarios.id_parceiro);
 * (2) qualquer usuário ativo da empresa do próprio parceiro no ERP (estoque_consignacao_parceiros.id_empresa_parceira, ex.: a
 * JS Poços), que cuida dos itens dele de dentro da empresa dele, sem entrar na loja. Os dados são sempre os da loja
 * (`tenant`); o usuário e o operador são os de quem pediu.
 */
const contexto = async (req: Request) => {
  const tenantPedido = tenantDe(req);
  const idUsuario = usuarioDe(req);
  let tenant = tenantPedido;
  let idParceiro = await parceiroDoUsuario(req);
  if (!idParceiro && idUsuario) {
    const [[ligado]]: any = await pool.execute(
      `SELECT tenant_id, id_parceiro FROM estoque_consignacao_parceiros WHERE id_empresa_parceira = ? AND ativo = 1 ORDER BY id_parceiro LIMIT 1`, [tenantPedido]);
    if (ligado) { tenant = Number(ligado.tenant_id); idParceiro = Number(ligado.id_parceiro); }
  }
  if (!idParceiro) throw new ErroConsignacao('Este acesso é do parceiro: escolha no topo o usuário do parceiro.', 403);
  const [[u]]: any = await pool.execute(`SELECT nome FROM sistema_usuarios WHERE id_usuario = ? AND tenant_id = ? AND ativo = 1`, [idUsuario, tenantPedido]);
  if (!u) throw new ErroConsignacao('Escolha no topo quem está usando (clique no nome do usuário).', 403);
  const [[p]]: any = await pool.execute(
    `SELECT id_parceiro, nome, comissao_pct FROM estoque_consignacao_parceiros WHERE tenant_id = ? AND id_parceiro = ? AND ativo = 1`, [tenant, idParceiro]);
  if (!p) throw new ErroConsignacao('Parceiro não encontrado ou desativado.', 404);
  return { tenant, idParceiro, idUsuario, operador: String(u.nome).slice(0, 60), parceiro: { id: idParceiro, nome: String(p.nome), comissaoPct: n(p.comissao_pct) } };
};

const SELECT_ITENS = `
  SELECT ic.id_item, COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku,
         COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome, um.sigla AS unidade,
         COALESCE(f.categoria_id, cpd.categoria_id) AS id_categoria, cat.nome AS categoria,
         cpd.preco_venda, cpd.custo_gerencial, COALESCE(es.quantidade_atual, 0) AS total,
         COALESCE(cs.quantidade, 0) AS dele, cs.custo_medio AS custo_compra, NULLIF(TRIM(f.imagem), '') AS foto_familia
  FROM itens_core ic
  LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
  LEFT JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = ic.tenant_id
  LEFT JOIN comercial_categorias cat ON cat.id = COALESCE(f.categoria_id, cpd.categoria_id)
  LEFT JOIN itens_unidades_medida um ON um.id_unidade = ic.id_unidade
  LEFT JOIN estoque_saldos_itens es ON es.tenant_id = ic.tenant_id AND es.id_item = ic.id_item AND es.deposito = '${DEPOSITO}'
  LEFT JOIN estoque_consignacao_saldos cs ON cs.tenant_id = ic.tenant_id AND cs.id_item = ic.id_item AND cs.deposito = '${DEPOSITO}' AND cs.id_parceiro = ?
  WHERE ic.tenant_id = ? AND ic.tipo_recurso <> 'SERVICO'`;

/** Foto de cada item, como no PDV: a principal, senão a primeira da galeria (sem foto própria, a da família). */
const fotosDosItens = async (conn: any, tenant: number, ids: number[]) => {
  const fotos = new Map<number, string>();
  if (!ids.length) return fotos;
  const [rows]: any = await conn.query(
    `SELECT id_item, url_anexo FROM itens_anexos
     WHERE tenant_id = ? AND id_item IN (?) AND tipo_anexo IN ('IMAGEM_PRINCIPAL', 'FOTO_GALERIA')
     ORDER BY id_item, tipo_anexo = 'IMAGEM_PRINCIPAL' DESC, ordem`, [tenant, ids]);
  for (const r of rows) if (!fotos.has(Number(r.id_item)) && r.url_anexo) fotos.set(Number(r.id_item), r.url_anexo);
  return fotos;
};

/** Os produtos do parceiro: a linha é dele (marcado no item ou pela categoria) ou ele tem saldo no item. */
const itensDoParceiro = async (conn: any, tenant: number, idParceiro: number, ids?: number[]) => {
  const filtro = ids?.length ? ` AND ic.id_item IN (${ids.map(() => '?').join(',')})` : '';
  const [rows]: any = await conn.execute(`${SELECT_ITENS}${filtro} ORDER BY nome`, [idParceiro, tenant, ...(ids || [])]);
  const donos = await donosDosItens(conn, tenant, rows.map((r: any) => ({ idItem: Number(r.id_item), idCategoria: r.id_categoria ? Number(r.id_categoria) : null })));
  const dele = (rows as any[]).filter(r => {
    const d = donos.get(Number(r.id_item));
    return d?.dono?.idParceiro === idParceiro || (d?.partes || []).some(p => p.idParceiro === idParceiro && p.quantidade > 0);
  });
  const fotos = await fotosDosItens(conn, tenant, dele.map(r => Number(r.id_item)));
  return dele
    .map(r => ({
      foto: fotos.get(Number(r.id_item)) || r.foto_familia || null,
      idItem: Number(r.id_item), sku: r.sku, nome: r.nome, unidade: r.unidade || 'un', categoria: r.categoria || null,
      idCategoria: r.id_categoria ? Number(r.id_categoria) : null,
      preco: r.preco_venda === null ? null : n(r.preco_venda), repasse: r.custo_gerencial === null ? null : n(r.custo_gerencial),
      custoCompra: r.custo_compra === null ? null : n(r.custo_compra), quantidade: n(r.dele), naPrateleira: n(r.total),
    }));
};

/** Confere que todos os itens do pedido são do parceiro (senão recusa tudo). */
const soDoParceiro = async (conn: any, tenant: number, idParceiro: number, ids: number[]) => {
  const itens = await itensDoParceiro(conn, tenant, idParceiro, ids);
  const fora = itensDeOutroDono(ids, new Set(itens.map(i => i.idItem)));
  if (fora.length) throw new ErroConsignacao(`Item que não é do parceiro: ${fora.join(', ')}.`, 403);
  return new Map(itens.map(i => [i.idItem, i]));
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

/** GET /api/estoque/consignacao/portal → { parceiro, itens } */
export const meusProdutos = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    return res.json({ parceiro: c.parceiro, operador: c.operador, itens: await itensDoParceiro(pool, c.tenant, c.idParceiro) });
  } catch (e) { return responderErro(res, e, 'Erro ao carregar os produtos do parceiro.'); }
};

/**
 * POST /api/estoque/consignacao/portal/precos { itens: [{ idItem, preco?, custoCompra? }] }
 * Preço novo grava as faixas pela precificação de sempre, com o custo da loja = repasse (preço × (1 − comissão)).
 * Custo de compra é o dele (parte dele no estoque). Tudo na auditoria.
 */
export const salvarPrecosParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const pedidos = lerPrecosParceiro(req.body);
    const r = await comTransacao(async conn => {
      const antes = await soDoParceiro(conn, c.tenant, c.idParceiro, pedidos.map(p => p.idItem));
      const auditoria: LinhaAuditoria[] = [];
      const base = { tenant: c.tenant, idUsuario: c.idUsuario, operador: c.operador, idParceiro: c.idParceiro };
      const comPreco = pedidos.filter(p => p.preco !== null && Math.abs((p.preco as number) - (antes.get(p.idItem)!.preco ?? -1)) >= 0.005);
      if (comPreco.length) {
        const gravado = await aplicarPrecosLote(conn, c.tenant, comPreco.map(p => ({
          idItem: p.idItem, preco: p.preco, custo: repasseDoPreco(p.preco as number, c.parceiro.comissaoPct), markup: null, unidade: null,
        })));
        const falhou = gravado.resultados.find(x => !x.ok);
        if (falhou) throw new ErroConsignacao(`${antes.get(falhou.idItem)?.nome || `Item ${falhou.idItem}`}: ${falhou.erro}`);
        for (const p of comPreco) auditoria.push({ ...base, acao: 'PRECO', idEntidade: p.idItem, antes: antes.get(p.idItem)!.preco, depois: p.preco });
      }
      for (const p of pedidos) {
        if (p.custoCompra === null) continue;
        const anterior = antes.get(p.idItem)!.custoCompra;
        if (anterior !== null && Math.abs(anterior - p.custoCompra) < 0.00005) continue;
        await conn.execute(
          `INSERT INTO estoque_consignacao_saldos (tenant_id, id_item, deposito, id_parceiro, quantidade, custo_medio) VALUES (?, ?, ?, ?, 0, ?)
           ON DUPLICATE KEY UPDATE custo_medio = VALUES(custo_medio)`, [c.tenant, p.idItem, DEPOSITO, c.idParceiro, f4(p.custoCompra)]);
        auditoria.push({ ...base, acao: 'CUSTO', idEntidade: p.idItem, antes: anterior, depois: p.custoCompra });
      }
      await registrarAuditoria(conn, auditoria);
      return { alterados: auditoria.length };
    });
    return res.json({ ...r, itens: await itensDoParceiro(pool, c.tenant, c.idParceiro) });
  } catch (e) { return responderErro(res, e, 'Erro ao salvar os preços do parceiro.'); }
};

/**
 * POST /api/estoque/consignacao/portal/ajustes { motivo, contagem?, itens: [{ idItem, tipo, quantidade }] }
 * Entrada, saída ou contagem (quantidade na prateleira) dos itens dele, pelo ajuste de sempre (divide por dono).
 */
export const ajustarEstoqueParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const d = lerAjustesParceiro(req.body);
    const r = await comTransacao(async conn => {
      const itens = await soDoParceiro(conn, c.tenant, c.idParceiro, d.itens.map(i => i.idItem));
      const feito = await executarAjustes(conn, c.tenant, {
        origem: d.contagem ? 'INVENTARIO' : 'AJUSTE_MANUAL', deposito: DEPOSITO,
        motivo: `${d.motivo} · parceiro: ${c.operador}`, itens: d.itens,
        doParceiro: c.idParceiro, // entrada e saída na parte dele (a contagem já divide pelo dono da linha)
      });
      const linhas: LinhaAuditoria[] = feito.resultados.filter((x: any) => x.lancado).map((x: any) => ({
        tenant: c.tenant, idUsuario: c.idUsuario, operador: c.operador, idParceiro: c.idParceiro,
        acao: d.contagem ? 'CONTAGEM' : 'AJUSTE', idEntidade: Number(x.idItem),
        antes: r2(n(x.saldoAnterior)), depois: r2(n(x.saldo)), observacao: `${d.motivo} · ${feito.documento}`,
      }));
      await registrarAuditoria(conn, linhas);
      return { lancados: linhas.length, semDiferenca: feito.resultados.length - linhas.length, itens: itens.size };
    });
    return res.status(201).json({ ...r, produtos: await itensDoParceiro(pool, c.tenant, c.idParceiro) });
  } catch (e) { return responderErro(res, e, 'Erro ao lançar o ajuste do parceiro.'); }
};

/** O que foi mudado nos produtos do parceiro pelo acesso dele (os últimos 300), para ele e para a loja. */
const historicoDoParceiro = async (tenant: number, idParceiro: number) => {
  const [rows]: any = await pool.execute(
    `SELECT a.id_auditoria, a.acao, a.id_entidade, a.antes, a.depois, a.observacao, a.operador,
            DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i') AS quando,
            COALESCE(NULLIF(TRIM(cpd.sku_customizado), ''), ic.sku) AS sku, COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome
     FROM sistema_auditoria a
     LEFT JOIN itens_core ic ON ic.id_item = a.id_entidade AND ic.tenant_id = a.tenant_id
     LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = a.id_entidade AND cpd.tenant_id = a.tenant_id
     WHERE a.tenant_id = ? AND a.id_parceiro = ? AND a.entidade = 'ITEM'
     ORDER BY a.id_auditoria DESC LIMIT 300`, [tenant, idParceiro]);
  return (rows as any[]).map(r => ({
    id: Number(r.id_auditoria), acao: r.acao, idItem: Number(r.id_entidade), sku: r.sku || null, nome: r.nome || null,
    antes: r.antes, depois: r.depois, observacao: r.observacao || null, operador: r.operador, quando: r.quando,
  }));
};

/** GET /api/estoque/consignacao/portal/auditoria → o que foi mudado nos produtos dele (os últimos 300). */
export const auditoriaDoParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    return res.json(await historicoDoParceiro(c.tenant, c.idParceiro));
  } catch (e) { return responderErro(res, e, 'Erro ao carregar a auditoria do parceiro.'); }
};

/** GET /api/estoque/consignacao/parceiros/:id/auditoria → a loja acompanha o que o parceiro mudou pelo acesso dele. */
export const auditoriaParceiroNaLoja = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const id = Number(req.params.id);
    const [[p]]: any = await pool.execute(`SELECT 1 FROM estoque_consignacao_parceiros WHERE tenant_id = ? AND id_parceiro = ?`, [tenant, id]);
    if (!p) throw new ErroConsignacao('Parceiro não encontrado.', 404);
    return res.json(await historicoDoParceiro(tenant, id));
  } catch (e) { return responderErro(res, e, 'Erro ao carregar o histórico do parceiro.'); }
};

/** GET /api/estoque/consignacao/portal/prestacao?mes= ou ?de=&ate= → a prestação de contas dele (a mesma da loja). */
export const prestacaoDoParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    req.params.id = String(c.idParceiro);
    req.headers['x-tenant-id'] = String(c.tenant); // pedido da empresa do parceiro: a prestação é a da loja
    return prestacaoDeContas(req, res);
  } catch (e) { return responderErro(res, e, 'Erro ao carregar a prestação de contas.'); }
};

// ------------------------------------------------------------------ cadastro e dados dos itens pelo parceiro
/** Categorias da loja com o caminho (ex.: "Hidráulica › Bombas"), para o parceiro escolher onde o item aparece no PDV. */
const categoriasDaLoja = async (tenant: number) => {
  const [rows]: any = await pool.execute(`SELECT id, nome, categoria_pai_id FROM comercial_categorias WHERE tenant_id = ? AND ativa = 1`, [tenant]);
  const porId = new Map<number, any>((rows as any[]).map(r => [Number(r.id), r]));
  const caminho = (id: number): string => {
    const nomes: string[] = [];
    for (let c = porId.get(id), passos = 0; c && passos < 10; c = c.categoria_pai_id ? porId.get(Number(c.categoria_pai_id)) : undefined, passos++) {
      nomes.unshift(String(c.nome));
    }
    return nomes.join(' › ');
  };
  return (rows as any[]).map(r => ({ id: Number(r.id), nome: caminho(Number(r.id)) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

const categoriaValida = async (conn: any, tenant: number, idCategoria: number | null) => {
  if (!idCategoria) return;
  const [[c]]: any = await conn.execute(`SELECT 1 FROM comercial_categorias WHERE tenant_id = ? AND id = ? AND ativa = 1`, [tenant, idCategoria]);
  if (!c) throw new ErroConsignacao('Categoria não encontrada.', 404);
};

/** GET /api/estoque/consignacao/portal/cadastro → { unidades, categorias, categoriaPadrao, proximoSku } */
export const cadastroDoParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const [[unidades], [padrao], categorias, itens] = await Promise.all([
      pool.execute(`SELECT id_unidade, sigla, descricao FROM itens_unidades_medida WHERE tenant_id = ? AND ativa = 1 ORDER BY sigla`, [c.tenant]) as any,
      pool.execute(`SELECT id_categoria FROM estoque_consignacao_categorias WHERE tenant_id = ? AND id_parceiro = ? ORDER BY id_categoria LIMIT 1`, [c.tenant, c.idParceiro]) as any,
      categoriasDaLoja(c.tenant),
      itensDoParceiro(pool, c.tenant, c.idParceiro),
    ]);
    return res.json({
      unidades: (unidades as any[]).map(u => ({ id: Number(u.id_unidade), sigla: u.sigla, descricao: u.descricao })),
      categorias, categoriaPadrao: padrao[0] ? Number(padrao[0].id_categoria) : null,
      proximoSku: proximoSkuParceiro(itens.map(i => i.sku), c.parceiro.nome),
    });
  } catch (e) { return responderErro(res, e, 'Erro ao carregar o cadastro do parceiro.'); }
};

/**
 * POST /api/estoque/consignacao/portal/itens { nome, idCategoria, idUnidade, preco?, custoCompra?, quantidade? }
 * Item novo do parceiro no catálogo da loja: SKU na sequência dos dele (ex.: JS-215), marcado como dele, aparece no PDV.
 * Preço pela precificação de sempre (custo da loja = repasse); a quantidade entra como ajuste de entrada (parte dele).
 */
export const criarItemParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const d = lerItemNovoParceiro(req.body);
    const criado = await comTransacao(async conn => {
      await categoriaValida(conn, c.tenant, d.idCategoria);
      const [[u]]: any = await conn.execute(`SELECT 1 FROM itens_unidades_medida WHERE tenant_id = ? AND id_unidade = ? AND ativa = 1`, [c.tenant, d.idUnidade]);
      if (!u) throw new ErroConsignacao('Unidade não encontrada.', 404);
      const [[padrao]]: any = await conn.execute(
        `SELECT id_categoria FROM estoque_consignacao_categorias WHERE tenant_id = ? AND id_parceiro = ? ORDER BY id_categoria LIMIT 1`, [c.tenant, c.idParceiro]);
      const idCategoria = d.idCategoria ?? (padrao ? Number(padrao.id_categoria) : null);
      // SKU: a sequência dos itens dele, sem repetir nenhum SKU da loja
      const dele = await itensDoParceiro(conn, c.tenant, c.idParceiro);
      const prefixo = proximoSkuParceiro(dele.map(i => i.sku), c.parceiro.nome).split('-')[0];
      const [usados]: any = await conn.execute(
        `SELECT sku_customizado FROM comercial_produtos_dados WHERE tenant_id = ? AND sku_customizado LIKE ?`, [c.tenant, `${prefixo}-%`]);
      const sku = proximoSkuParceiro(dele.map(i => i.sku), c.parceiro.nome, new Set((usados as any[]).map(x => String(x.sku_customizado).toUpperCase())));

      const [ins]: any = await conn.execute(
        `INSERT INTO itens_core (tenant_id, sku, nome_item, tipo_recurso, status, id_unidade) VALUES (?, ?, ?, 'PRODUTO', 'ATIVO', ?)`,
        [c.tenant, `TMP-PARC-${Date.now()}`, d.nome, d.idUnidade]);
      const idItem = Number(ins.insertId);
      await conn.execute(`UPDATE itens_core SET sku = ? WHERE id_item = ?`, [skuSequencial('IT', idItem), idItem]);
      await conn.execute(
        `INSERT INTO comercial_produtos_dados (tenant_id, id_item, sku_customizado, nome_comercial, categoria_id, exibir_no_pdv, descricao_comercial)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [c.tenant, idItem, sku, d.nome, idCategoria, `Cadastrado por ${c.parceiro.nome}`.slice(0, 255)]);
      await conn.execute(`INSERT INTO estoque_consignacao_itens (tenant_id, id_item, id_parceiro, operador) VALUES (?, ?, ?, ?)`,
        [c.tenant, idItem, c.idParceiro, c.operador]);

      const base = { tenant: c.tenant, idUsuario: c.idUsuario, operador: c.operador, idParceiro: c.idParceiro };
      const auditoria: LinhaAuditoria[] = [{ ...base, acao: 'CADASTRO', idEntidade: idItem, antes: null, depois: `${sku} · ${d.nome}` }];
      if (d.preco !== null) {
        const gravado = await aplicarPrecosLote(conn, c.tenant, [{
          idItem, preco: d.preco, custo: repasseDoPreco(d.preco, c.parceiro.comissaoPct), markup: null, unidade: null,
        }]);
        const falhou = gravado.resultados.find(x => !x.ok);
        if (falhou) throw new ErroConsignacao(`Preço: ${falhou.erro}`);
        auditoria.push({ ...base, acao: 'PRECO', idEntidade: idItem, antes: null, depois: d.preco });
      }
      if (d.quantidade > 0) {
        // contagem (de 0 para a quantidade): a sobra entra em nome do dono da linha, o parceiro (uma entrada simples
        // em item sem saldo dele iria para a loja)
        const feito = await executarAjustes(conn, c.tenant, {
          origem: 'INVENTARIO', deposito: DEPOSITO, motivo: `Item novo cadastrado pelo parceiro · ${c.operador}`,
          itens: [{ idItem, tipo: 'CONTAGEM', quantidade: d.quantidade }],
        });
        auditoria.push({ ...base, acao: 'AJUSTE', idEntidade: idItem, antes: 0, depois: d.quantidade, observacao: `Item novo · ${feito.documento}` });
      }
      if (d.custoCompra !== null) {
        await conn.execute(
          `INSERT INTO estoque_consignacao_saldos (tenant_id, id_item, deposito, id_parceiro, quantidade, custo_medio) VALUES (?, ?, ?, ?, 0, ?)
           ON DUPLICATE KEY UPDATE custo_medio = VALUES(custo_medio)`, [c.tenant, idItem, DEPOSITO, c.idParceiro, f4(d.custoCompra)]);
        auditoria.push({ ...base, acao: 'CUSTO', idEntidade: idItem, antes: null, depois: d.custoCompra });
      }
      await registrarAuditoria(conn, auditoria);
      return { idItem, sku };
    });
    return res.status(201).json({ ...criado, itens: await itensDoParceiro(pool, c.tenant, c.idParceiro) });
  } catch (e) { return responderErro(res, e, 'Erro ao cadastrar o item do parceiro.', { duplicado: 'Já existe um item com esse SKU. Tente de novo.' }); }
};

/** PUT /api/estoque/consignacao/portal/itens/:id { nome, idCategoria } — o nome (como aparece no PDV) e a categoria. */
export const salvarDadosItemParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const idItem = Number(req.params.id);
    const d = lerDadosItemParceiro(req.body);
    await comTransacao(async conn => {
      await soDoParceiro(conn, c.tenant, c.idParceiro, [idItem]);
      await categoriaValida(conn, c.tenant, d.idCategoria);
      const [[antes]]: any = await conn.execute(
        `SELECT COALESCE(NULLIF(TRIM(cpd.nome_comercial), ''), ic.nome_item) AS nome, cpd.categoria_id
         FROM itens_core ic LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
         WHERE ic.tenant_id = ? AND ic.id_item = ?`, [c.tenant, idItem]);
      await conn.execute(
        `INSERT INTO comercial_produtos_dados (tenant_id, id_item, nome_comercial, categoria_id) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE nome_comercial = VALUES(nome_comercial), categoria_id = VALUES(categoria_id)`,
        [c.tenant, idItem, d.nome, d.idCategoria]);
      const base = { tenant: c.tenant, idUsuario: c.idUsuario, operador: c.operador, idParceiro: c.idParceiro, idEntidade: idItem };
      const linhas: LinhaAuditoria[] = [];
      if (antes?.nome !== d.nome) linhas.push({ ...base, acao: 'DADOS', antes: antes?.nome ?? null, depois: d.nome, observacao: 'Nome' });
      const catAntes = antes?.categoria_id ? Number(antes.categoria_id) : null;
      if (catAntes !== d.idCategoria) {
        // no histórico vai o nome da categoria (o id não diz nada a quem lê)
        const [nomes]: any = await conn.query(`SELECT id, nome FROM comercial_categorias WHERE tenant_id = ? AND id IN (?)`, [c.tenant, [catAntes ?? 0, d.idCategoria ?? 0]]);
        const nomeDe = (id: number | null) => (id ? (nomes as any[]).find(x => Number(x.id) === id)?.nome ?? `Categoria ${id}` : null);
        linhas.push({ ...base, acao: 'DADOS', antes: nomeDe(catAntes), depois: nomeDe(d.idCategoria), observacao: 'Categoria' });
      }
      await registrarAuditoria(conn, linhas);
    });
    return res.json({ itens: await itensDoParceiro(pool, c.tenant, c.idParceiro) });
  } catch (e) { return responderErro(res, e, 'Erro ao salvar os dados do item.'); }
};

/**
 * POST /api/estoque/consignacao/portal/itens/:id/foto { nome, conteudo (base64) } — foto principal do item dele, pelo
 * mesmo envio do catálogo (a anterior vai para a galeria). Vai para a auditoria.
 */
export const enviarFotoItemParceiro = async (req: Request, res: Response) => {
  try {
    const c = await contexto(req);
    const idItem = Number(req.params.id);
    await soDoParceiro(pool, c.tenant, c.idParceiro, [idItem]);
    const nome = String(req.body?.nome || 'foto').slice(0, 120);
    req.params.id_item = String(idItem);
    req.headers['x-tenant-id'] = String(c.tenant); // a foto é do item da loja
    req.body = { nome: req.body?.nome, conteudo: req.body?.conteudo, tipo: 'IMAGEM_PRINCIPAL' };
    await enviarArquivoAnexo(req, res);
    // só registra se a foto foi gravada (o envio do catálogo já respondeu)
    if (res.statusCode < 400) {
      await registrarAuditoria(pool, [{ tenant: c.tenant, idUsuario: c.idUsuario, operador: c.operador, idParceiro: c.idParceiro,
        acao: 'FOTO', idEntidade: idItem, antes: null, depois: nome }]).catch(e => console.error('Auditoria da foto do parceiro', e));
    }
    return;
  } catch (e) { return responderErro(res, e, 'Erro ao enviar a foto do item.'); }
};

