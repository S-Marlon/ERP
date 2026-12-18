// PDV no modelo novo: itens_core + comercial_produtos_dados + estoque_saldos_itens + unidades/faixas de venda.
// Devolve o mesmo formato de produto que a tela do PDV já consome (id, sku, name, salePrice, currentStock...).
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { reservasPorItem } from '../pedidos/pedidosFaturados.controller';
import { filtroBusca } from './buscaPdv';
import { avaliarPublicacaoItens } from '../../catalogo/produtos/publicacaoProdutos';
import { carregarArvore } from '../../catalogo/categorias/herancaCategorias';
import { FaixaPdv, faixaParaQuantidade, resolverPrecoPdv, UnidadeVendaPdv } from './precoPdv';
import { aplicarKitsNasLinhasPdv } from '../../catalogo/kits/kitsBanco';
import { ErroVenda } from './vendaPdv';
import { validarClienteRapido } from './clienteRapido';
import { memoriaPorCarimbo } from '../../../infra/memoriaCatalogo';
import { equivalentesDe, normalizarValor, ordenarParaBalcao } from '../../estoque/curvaAbc/equivalencias';
import { tenantDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };


const numero = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export const SELECT_ITENS = `
  SELECT ic.id_item, ic.sku AS sku_core, ic.nome_item, ic.status, ic.tipo_recurso, ic.id_unidade AS id_unidade_base,
         um.sigla AS sigla_base,
         cpd.sku_customizado, cpd.nome_comercial, cpd.preco_venda, cpd.custo_gerencial,
         COALESCE(cpd.pode_vender_sem_estoque, 0) AS pode_vender_sem_estoque,
         COALESCE(f.categoria_id, cpd.categoria_id) AS categoria_id, cat.nome AS categoria_nome,
         mar.nome AS marca_nome,
         COALESCE(es.quantidade_atual, 0) AS estoque_base, COALESCE(es.custo_medio, 0) AS custo_medio, es.localizacao,
         -- Foto do item (principal, senão da galeria); sem foto própria, a foto principal da família
         COALESCE((SELECT a.url_anexo FROM itens_anexos a
           WHERE a.id_item = ic.id_item AND a.tenant_id = ic.tenant_id AND a.tipo_anexo IN ('IMAGEM_PRINCIPAL', 'FOTO_GALERIA')
           ORDER BY a.tipo_anexo = 'IMAGEM_PRINCIPAL' DESC, a.ordem LIMIT 1), NULLIF(TRIM(f.imagem), '')) AS imagem_url,
         (SELECT GROUP_CONCAT(DISTINCT cp.nome SEPARATOR ', ') FROM estoque_consignacao_saldos cs
           JOIN estoque_consignacao_parceiros cp ON cp.id_parceiro = cs.id_parceiro
           WHERE cs.tenant_id = ic.tenant_id AND cs.id_item = ic.id_item AND cs.deposito = 'VENDA' AND cs.quantidade > 0) AS consignado_de
  FROM itens_core ic
  LEFT JOIN itens_unidades_medida um ON um.id_unidade = ic.id_unidade
  LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
  LEFT JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = ic.tenant_id
  LEFT JOIN comercial_categorias cat ON cat.id = COALESCE(f.categoria_id, cpd.categoria_id) AND cat.tenant_id = ic.tenant_id
  LEFT JOIN comercial_marcas mar ON mar.id = cpd.id_marca AND mar.tenant_id = ic.tenant_id
  LEFT JOIN estoque_saldos_itens es ON es.id_item = ic.id_item AND es.tenant_id = ic.tenant_id AND es.deposito = 'VENDA'`;
/** Só o FROM (com os mesmos apelidos) do SELECT_ITENS: a busca filtra no banco e devolve id + estoque. */
const FROM_ITENS = SELECT_ITENS.slice(SELECT_ITENS.lastIndexOf('FROM itens_core ic'));

// Unidades de venda (e fator para a base) e faixas de preço dos itens
export const carregarPrecos = async (conn: Conn, tenant: number, itens: any[]) => {
  const unidadesPorItem = new Map<number, UnidadeVendaPdv[]>();
  const faixasPorItem = new Map<number, FaixaPdv[]>();
  if (itens.length === 0) return { unidadesPorItem, faixasPorItem };
  const ids = itens.map(i => Number(i.id_item));
  const marcadores = ids.map(() => '?').join(',');

  const [unidades] = await conn.execute(
    `SELECT cuv.id_item, cuv.id_unidade, um.sigla, cuv.padrao_pdv, cuv.permite_venda, cuv.gtin, cuv.nome_exibicao,
            (cuv.id_unidade = ic.id_unidade) AS is_base,
            CASE WHEN cuv.id_unidade = ic.id_unidade THEN 1 ELSE conv.fator_conversao END AS fator
     FROM comercial_unidades_venda cuv
     INNER JOIN itens_core ic ON ic.id_item = cuv.id_item
     INNER JOIN itens_unidades_medida um ON um.id_unidade = cuv.id_unidade
     LEFT JOIN itens_unidades_conversao conv
            ON conv.id_item = cuv.id_item AND conv.id_unidade_derivada = cuv.id_unidade AND conv.tenant_id = cuv.tenant_id
     WHERE cuv.tenant_id = ? AND cuv.id_item IN (${marcadores})`,
    [tenant, ...ids]
  );
  for (const u of unidades as any[]) {
    const id = Number(u.id_item);
    if (!unidadesPorItem.has(id)) unidadesPorItem.set(id, []);
    unidadesPorItem.get(id)!.push({
      idUnidade: Number(u.id_unidade),
      sigla: u.sigla,
      fator: Number(u.fator) > 0 ? Number(u.fator) : 1,
      isBase: Boolean(Number(u.is_base)),
      padraoPdv: Boolean(Number(u.padrao_pdv)),
      permiteVenda: Boolean(Number(u.permite_venda)),
      gtin: u.gtin || null,
      nomeExibicao: u.nome_exibicao || null,
    });
  }
  // Item sem configuração comercial vende na unidade base
  for (const item of itens) {
    const id = Number(item.id_item);
    if (!unidadesPorItem.has(id) && item.id_unidade_base) {
      unidadesPorItem.set(id, [{
        idUnidade: Number(item.id_unidade_base), sigla: item.sigla_base || 'UN', fator: 1, isBase: true,
        padraoPdv: true, permiteVenda: true, gtin: null, nomeExibicao: null,
      }]);
    }
  }

  const [faixas] = await conn.execute(
    `SELECT id_item, id_unidade, tipo_faixa, ordem, quantidade_minima, quantidade_maxima, preco_unitario
     FROM comercial_precos_faixas WHERE tenant_id = ? AND id_item IN (${marcadores}) ORDER BY ordem`,
    [tenant, ...ids]
  );
  for (const f of faixas as any[]) {
    const id = Number(f.id_item);
    if (!faixasPorItem.has(id)) faixasPorItem.set(id, []);
    faixasPorItem.get(id)!.push({
      idUnidade: Number(f.id_unidade),
      tipoFaixa: String(f.tipo_faixa),
      ordem: Number(f.ordem),
      quantidadeMinima: Number(f.quantidade_minima),
      quantidadeMaxima: f.quantidade_maxima === null ? null : Number(f.quantidade_maxima),
      precoUnitario: Number(f.preco_unitario),
    });
  }
  return { unidadesPorItem, faixasPorItem };
};

// Monta o produto no formato da tela do PDV
const montarProduto = (
  item: any,
  unidades: UnidadeVendaPdv[],
  faixas: FaixaPdv[],
  publicacao: { publicavel: boolean; motivos: string[] } | undefined,
  idUnidadePreferida?: number | null
) => {
  const preco = resolverPrecoPdv(unidades, faixas, item.preco_venda !== null ? Number(item.preco_venda) : null, idUnidadePreferida);
  const fator = preco.unidade?.fator || 1;
  const estoqueBase = Number(item.estoque_base) || 0;
  const custoBase = Number(item.custo_medio) > 0 ? Number(item.custo_medio) : Number(item.custo_gerencial) || 0;
  const gtin = preco.unidade?.gtin || unidades.find(u => u.gtin)?.gtin || '';
  const ativo = String(item.status || 'ATIVO').toUpperCase() === 'ATIVO';

  return {
    id: Number(item.id_item),
    sku: item.sku_customizado || item.sku_core,
    barcode: gtin,
    name: item.nome_comercial || item.nome_item,
    status: ativo ? 'Ativo' : 'Inativo',
    category: item.categoria_nome || '',
    categoryId: item.categoria_id ? Number(item.categoria_id) : null,
    brand: item.marca_nome || '',
    // Quantidades e preço na unidade de venda sugerida
    unitOfMeasure: preco.unidade?.sigla || item.sigla_base || '',
    salePrice: preco.preco,
    costPrice: Number((custoBase * fator).toFixed(4)),
    currentStock: Number((estoqueBase / fator).toFixed(4)),
    minStock: 0,
    isStockLow: estoqueBase <= 0,
    pictureUrl: item.imagem_url || null,
    location: item.localizacao || '',
    // Consignação: parceiro(s) dono(s) de parte do saldo (selo no PDV)
    consignadoDe: item.consignado_de || null,
    // Modelo novo
    idUnidadeVenda: preco.unidade?.idUnidade ?? null,
    fatorConversao: fator,
    estoqueBase,
    unidadeBase: item.sigla_base || '',
    origemPreco: preco.origem,
    temAtacado: preco.temAtacado,
    // Menor preço de atacado da unidade sugerida (ex.: 10+ por R$ 9,29)
    atacado: (() => {
      const f = faixas
        .filter(x => x.idUnidade === preco.unidade?.idUnidade && x.tipoFaixa === 'ATACADO' && x.precoUnitario > 0)
        .sort((a, b) => a.precoUnitario - b.precoUnitario)[0];
      return f ? { quantidadeMinima: f.quantidadeMinima, preco: f.precoUnitario } : null;
    })(),
    // Todas as faixas de atacado da unidade sugerida, da menor quantidade para a maior (cartaz de atacado)
    atacadoFaixas: faixas
      .filter(x => x.idUnidade === preco.unidade?.idUnidade && x.tipoFaixa === 'ATACADO' && x.precoUnitario > 0)
      .sort((a, b) => a.quantidadeMinima - b.quantidadeMinima)
      .map(x => ({ quantidadeMinima: x.quantidadeMinima, quantidadeMaxima: x.quantidadeMaxima, preco: x.precoUnitario })),
    podeVenderSemEstoque: Boolean(Number(item.pode_vender_sem_estoque)) || String(item.tipo_recurso).toUpperCase() === 'SERVICO',
    tipoRecurso: String(item.tipo_recurso || 'PRODUTO').toUpperCase(),
    // Kit: estoque = quantos dá para montar com os componentes (a venda baixa os componentes)
    ehKit: Boolean(Number(item.eh_kit)),
    kitConfiguravel: Boolean(Number(item.kit_configuravel)),
    publicavel: publicacao?.publicavel ?? true,
    motivosPublicacao: publicacao?.motivos ?? [],
  };
};

// ------------------------------------------------------------------ catálogo do PDV em memória
// O que muda pouco (itens, unidades e faixas de preço, publicação, árvore de categorias, quais são kits) fica na memória
// do servidor e só é relido quando alguma tabela do catálogo muda (CHECKSUM TABLE, ~20 ms). A cada busca vão ao banco só
// os ids que passam no filtro e o estoque deles, fresco. Antes, toda busca trazia o catálogo inteiro do banco remoto.
const TABELAS_CATALOGO = [
  'itens_core', 'comercial_produtos_dados', 'comercial_familias', 'comercial_categorias', 'comercial_marcas', 'comercial_unidades_venda',
  'itens_unidades_conversao', 'itens_unidades_medida', 'comercial_precos_faixas', 'itens_anexos', 'itens_composicoes',
  'atributos_comercial_valores', 'atributos_core_entidades', 'atributos_comercial', 'atributos_comercial_unidades',
];
interface CatalogoPdv {
  linhas: Map<number, any>; kits: Set<number>; arvore: Awaited<ReturnType<typeof carregarArvore>>;
  publicacao: Map<number, any>; precos: Awaited<ReturnType<typeof carregarPrecos>>;
}

const montarCatalogo = async (tenant: number): Promise<CatalogoPdv> => {
  const [rows]: any = await pool.execute(`${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.tipo_recurso IN ('PRODUTO', 'SERVICO')`, [tenant]);
  const ids = rows.map((r: any) => Number(r.id_item));
  const [publicacao, precos, arvore, [kits]] = await Promise.all([
    ids.length ? avaliarPublicacaoItens(pool as any, tenant, ids) : Promise.resolve(new Map()),
    carregarPrecos(pool as any, tenant, rows),
    carregarArvore(pool as any, tenant),
    pool.execute(`SELECT DISTINCT id_item_pai FROM itens_composicoes WHERE tenant_id = ? AND tipo_relacao = 'KIT'`, [tenant]) as Promise<any>,
  ]);
  return { linhas: new Map(rows.map((r: any) => [Number(r.id_item), r])), kits: new Set(kits.map((k: any) => Number(k.id_item_pai))), arvore, publicacao, precos };
};

const memoriaPdv = memoriaPorCarimbo<CatalogoPdv>(TABELAS_CATALOGO);
/** O catálogo do PDV, da memória se nada mudou; `forcar` relê (ex.: a busca achou um item que a memória não tem). */
const catalogoPdv = (tenant: number, forcar = false) => memoriaPdv(String(tenant), () => montarCatalogo(tenant), forcar);

/**
 * GET /api/vendas/pdv/itens
 * query, category (nome ou id; inclui subcategorias), brand, status, minStock, onlyInStock, minPrice, maxPrice,
 * sort (name_asc | price_asc | price_desc | stock_desc), page, limit,
 * incluirNaoPublicaveis=true (provisório: mostra também os itens que não passam na publicação)
 */
export const listarItensPdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const busca = String(req.query.query || '').trim();
    const categoria = String(req.query.category || '').trim();
    // Linha (filtro rápido do PDV): ids das categorias de cima, separados por vírgula; vale com as de baixo
    const linhas = String(req.query.linhas || '').split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x));
    const marca = String(req.query.brand || '').trim();
    const status = String(req.query.status || '').trim();
    const minStock = numero(req.query.minStock);
    const onlyInStock = req.query.onlyInStock === 'true';
    const minPrice = numero(req.query.minPrice);
    const maxPrice = numero(req.query.maxPrice);
    const sort = String(req.query.sort || 'name_asc');
    const incluirNaoPublicaveis = req.query.incluirNaoPublicaveis === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 20));

    // Produtos e serviços (ex.: prensagem avulsa); serviço não controla estoque
    const where: string[] = [`ic.tenant_id = ?`, `ic.tipo_recurso IN ('PRODUTO', 'SERVICO')`];
    const params: any[] = [tenant];

    if (busca) {
      // Palavras em qualquer ordem, GTIN exato e medidas com espaço vazio ("17 mm x x 10mm")
      const filtro = filtroBusca(busca);
      where.push(filtro.sql);
      params.push(...filtro.params);
    }

    let catalogo = await catalogoPdv(tenant);
    if (categoria && categoria !== 'Todas') {
      const arvore = catalogo.arvore;
      const raizes = arvore.filter(c => String(c.id) === categoria || String(c.nome || '').toLowerCase() === categoria.toLowerCase());
      const ids = new Set(raizes.map(c => String(c.id)));
      let cresceu = true;
      while (cresceu) {
        cresceu = false;
        for (const c of arvore) {
          if (c.pai !== null && ids.has(String(c.pai)) && !ids.has(String(c.id))) { ids.add(String(c.id)); cresceu = true; }
        }
      }
      if (ids.size === 0) return res.json({ data: [], pagination: { page, limit, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false } });
      where.push(`COALESCE(f.categoria_id, cpd.categoria_id) IN (${[...ids].map(() => '?').join(',')})`);
      params.push(...ids);
    }
    if (linhas.length) {
      const ids = new Set(linhas);
      for (let cresceu = true; cresceu;) {
        cresceu = false;
        for (const c of catalogo.arvore) {
          if (c.pai !== null && ids.has(String(c.pai)) && !ids.has(String(c.id))) { ids.add(String(c.id)); cresceu = true; }
        }
      }
      where.push(`COALESCE(f.categoria_id, cpd.categoria_id) IN (${[...ids].map(() => '?').join(',')})`);
      params.push(...ids);
    }

    if (marca && marca !== 'Todos') { where.push('mar.nome = ?'); params.push(marca); }
    if (status === 'Ativo') where.push(`ic.status = 'ATIVO'`);
    if (status === 'Inativo') where.push(`ic.status <> 'ATIVO'`);
    // Kit não tem saldo próprio: passa no SQL e é filtrado depois pelo estoque possível
    const ehKitSql = `EXISTS (SELECT 1 FROM itens_composicoes k WHERE k.id_item_pai = ic.id_item AND k.tenant_id = ic.tenant_id AND k.tipo_relacao = 'KIT')`;
    if (onlyInStock) where.push(`(COALESCE(es.quantidade_atual, 0) > 0 OR ${ehKitSql})`);
    if (minStock !== undefined && minStock > 0) { where.push(`(COALESCE(es.quantidade_atual, 0) >= ? OR ${ehKitSql})`); params.push(minStock); }

    // no banco só o filtro: ids e o estoque de agora; o resto vem do catálogo em memória
    const [[achados], reservas]: any = await Promise.all([
      pool.execute(
        `SELECT ic.id_item, COALESCE(es.quantidade_atual, 0) AS estoque_base, COALESCE(es.custo_medio, 0) AS custo_medio, es.localizacao
         ${FROM_ITENS} WHERE ${where.join(' AND ')}`, params),
      // reservado para pedidos faturados ainda não entregues: não aparece como disponível no balcão
      reservasPorItem(pool, tenant),
    ]);
    if (achados.some((a: any) => !catalogo.linhas.has(Number(a.id_item)))) catalogo = await catalogoPdv(tenant, true);
    const rows = achados.filter((a: any) => catalogo.linhas.has(Number(a.id_item)))
      .map((a: any) => {
        const reservado = reservas.get(Number(a.id_item)) || 0;
        return { ...catalogo.linhas.get(Number(a.id_item)), estoque_base: Math.round((Number(a.estoque_base) - reservado) * 10000) / 10000, estoque_reservado: reservado,
          custo_medio: a.custo_medio, localizacao: a.localizacao };
      });
    // kit: o estoque é quantos dá para montar com os componentes de agora
    await aplicarKitsNasLinhasPdv(pool as any, tenant, rows.filter((r: any) => catalogo.kits.has(Number(r.id_item))));
    const itens = rows.filter((i: any) => !Number(i.eh_kit)
      || ((!onlyInStock || Number(i.estoque_base) > 0 || Number(i.pode_vender_sem_estoque)) && (!(minStock && minStock > 0) || Number(i.estoque_base) >= minStock)));

    const { publicacao, precos } = catalogo;

    let produtos: ReturnType<typeof montarProduto>[] = itens.map((item: any) => {
      const id = Number(item.id_item);
      const unidades = precos.unidadesPorItem.get(id) || [];
      // Bipou o GTIN de uma embalagem: o item vem nessa unidade
      const unidadeDoGtin = busca ? unidades.find(u => u.gtin === busca)?.idUnidade : undefined;
      return montarProduto(item, unidades, precos.faixasPorItem.get(id) || [], publicacao.get(id), unidadeDoGtin);
    });

    if (!incluirNaoPublicaveis) produtos = produtos.filter(p => p.publicavel);
    if (minPrice !== undefined && minPrice > 0) produtos = produtos.filter(p => p.salePrice >= minPrice);
    if (maxPrice !== undefined && maxPrice > 0) produtos = produtos.filter(p => p.salePrice <= maxPrice);

    const exato = (p: any) => (busca && (p.barcode === busca || String(p.sku).toLowerCase() === busca.toLowerCase()) ? 0 : 1);
    const comparar: Record<string, (a: any, b: any) => number> = {
      price_asc: (a, b) => a.salePrice - b.salePrice,
      price_desc: (a, b) => b.salePrice - a.salePrice,
      stock_desc: (a, b) => b.estoqueBase - a.estoqueBase,
      name_asc: (a, b) => a.name.localeCompare(b.name),
    };
    produtos.sort((a, b) => exato(a) - exato(b) || (comparar[sort] || comparar.name_asc)(a, b));

    const total = produtos.length;
    const totalPages = Math.ceil(total / limit);
    return res.json({
      data: produtos.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
    });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao listar itens do PDV');
  }
};

/** Unidades de venda do item com preço (faixa de 1 un. ou cadastro × fator), estoque e faixas: o que o carrinho usa. */
const unidadesDoProduto = (item: any, unidades: UnidadeVendaPdv[], faixas: FaixaPdv[]) => {
  const precoCadastro = item.preco_venda !== null && item.preco_venda !== undefined ? Number(item.preco_venda) : 0;
  return unidades.filter(u => u.permiteVenda).map(u => {
    const faixa = faixaParaQuantidade(faixas, u.idUnidade, 1);
    return {
      ...u,
      preco: faixa ? faixa.precoUnitario : Number((precoCadastro * u.fator).toFixed(4)),
      estoque: Number(((Number(item.estoque_base) || 0) / u.fator).toFixed(4)),
      faixas: faixas.filter(f => f.idUnidade === u.idUnidade),
    };
  });
};

/**
 * GET /api/vendas/pdv/pacote-offline — cópia do que o PDV precisa para vender sem conexão (modo offline): todos os
 * itens no formato do detalhe (com unidades e faixas), o texto da busca (SKU raiz, nomes, tags), os clientes e as
 * categorias. O PDV baixa ao abrir e de tempos em tempos e guarda no navegador.
 */
export const pacoteOfflinePdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const catalogo = await catalogoPdv(tenant);
    const [[saldos], reservas, [tags], [clientes]]: any = await Promise.all([
      pool.execute(`SELECT id_item, quantidade_atual, custo_medio, localizacao FROM estoque_saldos_itens WHERE tenant_id = ? AND deposito = 'VENDA'`, [tenant]),
      reservasPorItem(pool, tenant),
      pool.execute(
        `SELECT DISTINCT cpd.id_item, tg.slug FROM comercial_tags tg
         JOIN comercial_produtos_dados cpd ON cpd.tenant_id = tg.tenant_id
         WHERE tg.tenant_id = ? AND tg.ativo = 1
           AND (EXISTS (SELECT 1 FROM comercial_tags_itens tgi WHERE tgi.id_tag = tg.id_tag AND tgi.id_item = cpd.id_item)
             OR EXISTS (SELECT 1 FROM comercial_tags_familias tgf WHERE tgf.id_tag = tg.id_tag AND tgf.id_familia = cpd.familia_id))`, [tenant]),
      pool.execute(
        `SELECT DISTINCT c.id_pessoa, c.tipo_pessoa, pf.nome, pf.cpf, pj.razao_social, pj.nome_fantasia, pj.cnpj,
                (SELECT ct.telefone FROM pessoas_contatos ct WHERE ct.id_cliente = c.id_pessoa AND ct.deleted_at IS NULL
                 ORDER BY ct.principal DESC, ct.id_contato LIMIT 1) AS telefone
         FROM pessoas_core c
         INNER JOIN pessoas_papeis_atribuido pa ON pa.id_cliente = c.id_pessoa
         INNER JOIN pessoas_papeis_definicao pd ON pd.id_cliente_papel = pa.id_cliente_papel AND pd.codigo IN ('CLIENTE', 'CONSUMIDOR')
         LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
         LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa
         WHERE c.tenant_id = ? AND c.deleted_at IS NULL AND c.status = 'ATIVO'`, [tenant]),
    ]);
    const saldo = new Map<number, any>((saldos as any[]).map(s => [Number(s.id_item), s]));
    const tagsDe = new Map<number, string[]>();
    for (const t of tags as any[]) tagsDe.set(Number(t.id_item), [...(tagsDe.get(Number(t.id_item)) ?? []), String(t.slug)]);
    const rows = [...catalogo.linhas.values()].map((l: any) => {
      const id = Number(l.id_item), s = saldo.get(id), reservado = reservas.get(id) || 0;
      return { ...l, estoque_base: Math.round(((Number(s?.quantidade_atual) || 0) - reservado) * 10000) / 10000, estoque_reservado: reservado,
        custo_medio: s?.custo_medio ?? 0, localizacao: s?.localizacao ?? null };
    });
    await aplicarKitsNasLinhasPdv(pool as any, tenant, rows.filter((r: any) => catalogo.kits.has(Number(r.id_item))));
    const itens = rows.map((item: any) => {
      const id = Number(item.id_item);
      const unidades = catalogo.precos.unidadesPorItem.get(id) || [];
      const faixas = catalogo.precos.faixasPorItem.get(id) || [];
      return {
        ...montarProduto(item, unidades, faixas, catalogo.publicacao.get(id)),
        unidades: unidadesDoProduto(item, unidades, faixas),
        // só para a busca offline (o mesmo que a busca do servidor olha)
        busca: { skuRaiz: item.sku_core || '', nomes: [item.nome_item, item.nome_comercial].filter(Boolean), tags: tagsDe.get(id) ?? [], gtins: unidades.map(u => u.gtin).filter(Boolean) },
      };
    });
    return res.json({
      geradoEm: new Date().toISOString(),
      itens,
      categorias: catalogo.arvore.map((c: any) => ({ id: Number(c.id), nome: String(c.nome || ''), pai: c.pai === null || c.pai === undefined ? null : Number(c.pai) })),
      clientes: (clientes as any[]).map(r => ({
        id: Number(r.id_pessoa), tipo: r.tipo_pessoa,
        nome: r.tipo_pessoa === 'PJ' ? (r.nome_fantasia || r.razao_social || '') : (r.nome || ''),
        razaoSocial: r.razao_social || null, documento: r.tipo_pessoa === 'PJ' ? (r.cnpj || '') : (r.cpf || ''), telefone: r.telefone || null,
      })),
    });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao montar a cópia do PDV para o modo offline');
  }
};

/**
 * GET /api/vendas/pdv/itens/:idItem — dados atualizados para o carrinho, com todas as unidades e faixas
 */
export const detalheItemPdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const idItem = Number(req.params.idItem);
    const [rows] = await pool.execute(`${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.id_item = ?`, [tenant, idItem]);
    const item = (await aplicarKitsNasLinhasPdv(pool as any, tenant, rows as any[]))[0];
    if (!item) return res.status(404).json({ error: 'Item não encontrado.' });

    const [publicacao, precos] = await Promise.all([
      avaliarPublicacaoItens(pool as any, tenant, [idItem]),
      carregarPrecos(pool as any, tenant, [item]),
    ]);
    const unidades = precos.unidadesPorItem.get(idItem) || [];
    const faixas = precos.faixasPorItem.get(idItem) || [];
    const idUnidade = numero(req.query.idUnidade);
    const produto = montarProduto(item, unidades, faixas, publicacao.get(idItem), idUnidade);
    return res.json({ data: { ...produto, unidades: unidadesDoProduto(item, unidades, faixas) } });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao carregar item do PDV');
  }
};

/**
 * GET /api/vendas/pdv/itens/:idItem/equivalentes — itens que servem para a mesma coisa (mesma categoria e mesmos valores
 * nos atributos marcados como "define equivalência", ex.: bomba 0,75 HP 220 V), no formato de produto do PDV, para o
 * balcão oferecer outro quando o pedido está sem estoque ("sem Ebara: tem Tetis"). Ordem: com estoque, o que é para
 * escoar (não recomprar), o preferido, os outros, pelo menor preço.
 */
export const equivalentesItemPdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const idItem = Number(req.params.idItem);
  try {
    const [[alvo]]: any = await pool.execute(
      `SELECT COALESCE(f.categoria_id, cpd.categoria_id) AS categoria_id FROM comercial_produtos_dados cpd
       LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
       WHERE cpd.tenant_id = ? AND cpd.id_item = ?`, [tenant, idItem]);
    if (!alvo || alvo.categoria_id === null) return res.json({ data: [], criterio: null, motivo: 'SEM_CATEGORIA' });
    const [valores]: any = await pool.execute(
      `SELECT v.id_entidade AS id_item, v.atributo_id, a.nome AS atributo, COALESCE(NULLIF(v.valor_texto, ''), v.valor_decimal, v.valor_numero, o.valor) AS valor
       FROM comercial_produtos_dados cpd
       LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
       INNER JOIN atributos_comercial_valores v ON v.id_entidade = cpd.id_item AND v.tenant_id = cpd.tenant_id AND v.tipo_entidade = 'produto'
       INNER JOIN atributos_comercial a ON a.id = v.atributo_id AND a.define_equivalencia = 1
       LEFT JOIN atributos_comercial_opcoes o ON o.id = v.opcao_id
       WHERE cpd.tenant_id = ? AND COALESCE(f.categoria_id, cpd.categoria_id) = ?`, [tenant, alvo.categoria_id]);
    const porItem = new Map<number, { idItem: number; categoriaId: number; atributos: Map<number, string> }>();
    const rotulos: string[] = [];
    for (const v of valores) {
      if (v.valor === null || String(v.valor).trim() === '') continue;
      const id = Number(v.id_item);
      if (!porItem.has(id)) porItem.set(id, { idItem: id, categoriaId: Number(alvo.categoria_id), atributos: new Map() });
      porItem.get(id)!.atributos.set(Number(v.atributo_id), normalizarValor(v.valor));
      if (id === idItem) rotulos.push(`${v.atributo} ${String(v.valor).trim()}`);
    }
    const doAlvo = porItem.get(idItem);
    if (!doAlvo) return res.json({ data: [], criterio: null, motivo: 'SEM_ATRIBUTO' });
    const ids = equivalentesDe(doAlvo, [...porItem.values()]).map(x => x.idItem);
    if (!ids.length) return res.json({ data: [], criterio: rotulos.join(' · '), motivo: 'SEM_EQUIVALENTE' });

    const ph = ids.map(() => '?').join(',');
    const [[achados], reservas, [decisoes]]: any = await Promise.all([
      pool.execute(
        `SELECT ic.id_item, COALESCE(es.quantidade_atual, 0) AS estoque_base, COALESCE(es.custo_medio, 0) AS custo_medio, es.localizacao
         ${FROM_ITENS} WHERE ic.tenant_id = ? AND ic.status = 'ATIVO' AND ic.id_item IN (${ph})`, [tenant, ...ids]),
      reservasPorItem(pool, tenant),
      pool.execute(`SELECT id_item, decisao_compra FROM comercial_produtos_dados WHERE tenant_id = ? AND id_item IN (${ph})`, [tenant, ...ids]),
    ]);
    let catalogo = await catalogoPdv(tenant);
    if (achados.some((a: any) => !catalogo.linhas.has(Number(a.id_item)))) catalogo = await catalogoPdv(tenant, true);
    const rows = achados.filter((a: any) => catalogo.linhas.has(Number(a.id_item))).map((a: any) => {
      const reservado = reservas.get(Number(a.id_item)) || 0;
      return { ...catalogo.linhas.get(Number(a.id_item)), estoque_base: Math.round((Number(a.estoque_base) - reservado) * 10000) / 10000, custo_medio: a.custo_medio, localizacao: a.localizacao };
    });
    await aplicarKitsNasLinhasPdv(pool as any, tenant, rows.filter((r: any) => catalogo.kits.has(Number(r.id_item))));
    const decisao = new Map<number, string | null>(decisoes.map((d: any) => [Number(d.id_item), d.decisao_compra || null]));
    const produtos = rows.map((item: any) => {
      const id = Number(item.id_item);
      const p = montarProduto(item, catalogo.precos.unidadesPorItem.get(id) || [], catalogo.precos.faixasPorItem.get(id) || [], catalogo.publicacao.get(id));
      return { ...p, decisaoCompra: decisao.get(id) ?? null, estoque: p.currentStock, preco: p.salePrice };
    }).filter((p: any) => p.publicavel);
    return res.json({ data: ordenarParaBalcao(produtos).map(({ estoque, preco, ...p }: any) => p), criterio: rotulos.join(' · '), motivo: null });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao buscar equivalentes');
  }
};

/**
 * GET /api/vendas/pdv/etiquetas?ids=1,2,3 — dados de etiqueta (preço da unidade padrão do PDV, GTIN,
 * menor preço de atacado dessa unidade e localização), no mesmo formato de produto do PDV.
 */
/** Dados de etiqueta (mesmo preço/unidade/GTIN do PDV) de uma lista de itens — usado também pelo aviso de etiqueta desatualizada. */
export const dadosParaEtiqueta = async (conn: Conn, tenant: number, ids: number[]) => {
  const saida: ReturnType<typeof montarProduto>[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const lote = ids.slice(i, i + 500);
    const [rows] = await conn.execute(
      `${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.id_item IN (${lote.map(() => '?').join(',')})`,
      [tenant, ...lote]
    );
    const itens = await aplicarKitsNasLinhasPdv(conn, tenant, rows as any[]);
    const precos = await carregarPrecos(conn, tenant, itens);
    for (const item of itens) {
      const id = Number(item.id_item);
      saida.push(montarProduto(item, precos.unidadesPorItem.get(id) || [], precos.faixasPorItem.get(id) || [], undefined));
    }
  }
  return saida;
};

export const itensParaEtiqueta = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const ids = [...new Set(String(req.query.ids || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 500);
    if (ids.length === 0) return res.json({ data: [] });
    return res.json({ data: await dadosParaEtiqueta(pool as any, tenant, ids) });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao carregar dados de etiqueta');
  }
};

/**
 * GET /api/vendas/pdv/clientes?busca= — clientes (papel CLIENTE/CONSUMIDOR) por nome, razão social, fantasia, CPF ou CNPJ.
 * Documento comparado só pelos dígitos (o cadastro tem CNPJ com e sem máscara).
 */
export const buscarClientesPdv = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const busca = String(req.query.busca || '').trim();
    const digitos = busca.replace(/\D/g, '');
    const params: any[] = [tenant];
    let filtro = '';
    if (busca) {
      const termo = `%${busca}%`;
      // números: CPF/CNPJ ou telefone (o cliente do balcão costuma ter só o telefone)
      filtro = `AND (pf.nome LIKE ? OR pj.razao_social LIKE ? OR pj.nome_fantasia LIKE ?
                ${digitos.length >= 3 ? `OR REPLACE(REPLACE(REPLACE(COALESCE(pf.cpf, pj.cnpj, ''), '.', ''), '-', ''), '/', '') LIKE ?
                OR EXISTS (SELECT 1 FROM pessoas_contatos ct WHERE ct.id_cliente = c.id_pessoa AND ct.deleted_at IS NULL
                           AND REPLACE(REPLACE(REPLACE(REPLACE(ct.telefone, '(', ''), ')', ''), '-', ''), ' ', '') LIKE ?)` : ''})`;
      params.push(termo, termo, termo);
      if (digitos.length >= 3) params.push(`%${digitos}%`, `%${digitos}%`);
    }
    const [rows] = await pool.execute(
      `SELECT DISTINCT c.id_pessoa, c.tipo_pessoa, pf.nome, pf.cpf, pj.razao_social, pj.nome_fantasia, pj.cnpj,
              (SELECT ct.telefone FROM pessoas_contatos ct WHERE ct.id_cliente = c.id_pessoa AND ct.deleted_at IS NULL
               ORDER BY ct.principal DESC, ct.id_contato LIMIT 1) AS telefone
       FROM pessoas_core c
       INNER JOIN pessoas_papeis_atribuido pa ON pa.id_cliente = c.id_pessoa
       INNER JOIN pessoas_papeis_definicao pd ON pd.id_cliente_papel = pa.id_cliente_papel AND pd.codigo IN ('CLIENTE', 'CONSUMIDOR')
       LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
       LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa
       WHERE c.tenant_id = ? AND c.deleted_at IS NULL AND c.status = 'ATIVO' ${filtro}
       ORDER BY COALESCE(pf.nome, pj.nome_fantasia, pj.razao_social)
       LIMIT 20`,
      params
    );
    return res.json((rows as any[]).map(r => ({
      id: Number(r.id_pessoa),
      tipo: r.tipo_pessoa,
      nome: r.tipo_pessoa === 'PJ' ? (r.nome_fantasia || r.razao_social || '') : (r.nome || ''),
      razaoSocial: r.razao_social || null,
      documento: r.tipo_pessoa === 'PJ' ? (r.cnpj || '') : (r.cpf || ''),
      telefone: r.telefone || null,
    })));
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao buscar clientes');
  }
};

/** Cliente que já tem este telefone (só números), ou null. */
export const clientePorTelefone = async (conn: Conn, tenant: number, digitos: string) => {
  const [[existe]]: any = await conn.execute(
    `SELECT c.id_pessoa, COALESCE(pf.nome, pj.nome_fantasia, pj.razao_social) AS nome, c.tipo_pessoa, COALESCE(pf.cpf, pj.cnpj, '') AS documento, ct.telefone
     FROM pessoas_contatos ct
     INNER JOIN pessoas_core c ON c.id_pessoa = ct.id_cliente AND c.tenant_id = ? AND c.deleted_at IS NULL
     LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
     LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa
     WHERE ct.deleted_at IS NULL AND REPLACE(REPLACE(REPLACE(REPLACE(ct.telefone, '(', ''), ')', ''), '-', ''), ' ', '') = ?
     LIMIT 1`,
    [tenant, digitos]
  );
  return existe
    ? { id: Number(existe.id_pessoa), nome: String(existe.nome || ''), tipo: existe.tipo_pessoa, documento: existe.documento || '', telefone: existe.telefone }
    : null;
};

/** Grava o cliente rápido (PF com nome e telefone, papel consumidor). Dentro da transação de quem chama. */
export const gravarClienteRapido = async (conn: Conn, tenant: number, c: ReturnType<typeof validarClienteRapido>, observacao = 'Cadastro rápido no PDV (só nome e telefone)') => {
  const [[papel]]: any = await conn.execute(`SELECT id_cliente_papel FROM pessoas_papeis_definicao WHERE codigo = 'CONSUMIDOR' LIMIT 1`);
  const [ins]: any = await conn.execute(
    `INSERT INTO pessoas_core (tenant_id, tipo_pessoa, status, observacoes) VALUES (?, 'PF', 'ATIVO', ?)`, [tenant, observacao]);
  const id = Number(ins.insertId);
  await conn.execute(`INSERT INTO pessoas_pf (id_cliente, tenant_id, nome, cpf, created_at) VALUES (?, ?, ?, NULL, NOW())`, [id, tenant, c.nome]);
  await conn.execute(
    `INSERT INTO pessoas_contatos (id_cliente, tenant_id, nome_contato, tipo, telefone, principal, whatsapp, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, NOW())`,
    [id, tenant, c.nome, c.celular ? 'CELULAR' : 'FIXO', c.digitos, c.celular ? 1 : 0]
  );
  await conn.execute(
    `INSERT INTO pessoas_papeis_atribuido (tenant_id, id_cliente, id_cliente_papel, created_at) VALUES (?, ?, ?, NOW())`,
    [tenant, id, Number(papel?.id_cliente_papel) || 1]
  );
  return { id, nome: c.nome, tipo: 'PF', documento: '', telefone: c.telefone };
};

/**
 * POST /api/vendas/pdv/clientes { nome, telefone } — cliente do balcão só com nome e telefone (para vender a prazo).
 * Telefone já cadastrado em outro cliente: 409 com esse cliente, para usar o mesmo em vez de duplicar.
 */
export const cadastrarClienteRapido = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const conn: any = await pool.getConnection();
  try {
    const c = validarClienteRapido(req.body);
    const existe = await clientePorTelefone(conn, tenant, c.digitos);
    if (existe) {
      return res.status(409).json({ error: `Este telefone já é do cliente ${existe.nome}.`, codigo: 'TELEFONE_CADASTRADO', cliente: existe });
    }
    await conn.beginTransaction();
    const novo = await gravarClienteRapido(conn, tenant, c);
    await conn.commit();
    return res.status(201).json(novo);
  } catch (error: any) {
    await conn.rollback().catch(() => undefined);
    if (error instanceof ErroVenda) return res.status(error.status).json({ error: error.message });
    return responderErro(res, error, 'Erro ao cadastrar o cliente.');
  } finally {
    conn.release();
  }
};

// GET /api/vendas/pdv/categorias — nomes das categorias ativas (a busca por nome inclui as subcategorias)
export const categoriasPdv = async (req: Request, res: Response) => {
  try {
    const [rows] = await pool.execute(
      `SELECT DISTINCT nome FROM comercial_categorias WHERE tenant_id = ? AND ativa = 1 ORDER BY nome`,
      [tenantDe(req)]
    );
    return res.json(['Todas', ...(rows as any[]).map(r => r.nome)]);
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao buscar categorias');
  }
};

// GET /api/vendas/pdv/marcas — marcas com itens
export const marcasPdv = async (req: Request, res: Response) => {
  try {
    const [rows] = await pool.execute(
      `SELECT DISTINCT mar.nome FROM comercial_marcas mar
       INNER JOIN comercial_produtos_dados cpd ON cpd.id_marca = mar.id AND cpd.tenant_id = mar.tenant_id
       WHERE mar.tenant_id = ? ORDER BY mar.nome`,
      [tenantDe(req)]
    );
    return res.json(['Todos', ...(rows as any[]).map(r => r.nome)]);
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao buscar marcas');
  }
};
