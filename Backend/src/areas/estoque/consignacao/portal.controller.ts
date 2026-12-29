// Acesso do parceiro de consignação (Meus produtos): o usuário ligado a um parceiro (sistema_usuarios.id_parceiro) vê e
// cuida só dos produtos dele na nossa prateleira: preço de venda, custo de compra dele, ajuste e contagem, e a
// prestação de contas (vendas, comissão e repasse). Tudo que muda vai para a auditoria. Regras puras em portal.ts;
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
import { itensDeOutroDono, lerAjustesParceiro, lerPrecosParceiro, repasseDoPreco } from './portal';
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
