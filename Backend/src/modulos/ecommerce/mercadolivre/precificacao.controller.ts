// Preço e lucro no ML de um item do anúncio: lucro depois da tarifa, preço mínimo para o alvo, comparação com o
// mercado (produtos parecidos do catálogo, por unidade), diferença para o preço da loja e as faixas por quantidade.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { alvoEfetivo } from '../../../areas/compras/inteligente/margemAlvo';
import { carregarComposicoes, carregarDadosComponentes } from '../../../areas/catalogo/kits/kitsBanco';
import { custoDoKit } from '../../../areas/catalogo/kits/kits';
import { ItemAnuncio, normalizar, precoNoMl, resolverValor, saldoNaUnidade } from './anuncios';
import { formasDoItem, lerPrecos, lerQuantidades, precoPorUnidade, quantidadeDaLinha, siglaDoKit } from './formasVenda';
import { AnuncioCarregado, carregarAnuncios, responderErro, taxaMl } from './anuncios.controller';
import { tenantDe } from '../../../infra/requisicao';
import { avisosDaEscada, errosDasFaixas, lerFaixas, normalizarFaixas } from './faixasQuantidade';
import { faixasEfetivas } from './faixas.controller';
import { precosDaCurva } from './curvaPreco';
import { compararAtributos } from './catalogo';
import {
  classificarLucro, classificarPreco, conselhos, estatisticas, lucroNoMl, precoParaAlvo, Tarifa, unidadesDoProduto,
} from './precificacao';
import { ErroML, ml } from './mercadolivreApi';
import { acharLimiteTaxaFixa, alertasDePreco, avisosDeDegrau, Degrau19, LIMITE_FRETE_COMPRADOR, LIMITE_FRETE_GRATIS, precoQueEmpata, precoQueCompensaFrete, montarCenarios, quantidadesParaAnalise, resultadoVenda, valorNaTabelaDeFrete, vendedorPagaFrete } from './custosMl';
import { freteDoEnvio, freteGratisNoMl, freteRealNoMl, pesoCobrado, preferenciasEnvio } from './freteMl';
import { daPrejuizo, textoPrejuizo } from './travaPrejuizo';
import { custoEmbalagemNoLucro } from './configEmbalagem';
import { r2 } from '../../../infra/numeros';


/** Custo da unidade base do item (custo médio do estoque; sem ele, o gerencial). Kit: soma dos componentes. */
const custoBase = async (tenant: number, idItem: number) => {
  const kits = await carregarComposicoes(pool as any, tenant, [idItem]);
  const comps = kits.get(idItem);
  if (comps?.length) return custoDoKit(comps, await carregarDadosComponentes(pool as any, tenant, comps.map(c => c.idItem)));
  const [[r]]: any = await pool.execute(
    `SELECT COALESCE(NULLIF(es.custo_medio, 0), cpd.custo_gerencial, 0) AS custo
     FROM itens_core ic
     LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
     LEFT JOIN estoque_saldos_itens es ON es.id_item = ic.id_item AND es.tenant_id = ic.tenant_id AND es.deposito = 'VENDA'
     WHERE ic.id_item = ? AND ic.tenant_id = ?`,
    [idItem, tenant]
  );
  return Number(r?.custo) || 0;
};

// Mercado: produtos parecidos do catálogo (cache de 1 h por busca, a pesquisa faz várias chamadas)
const cacheMercado = new Map<string, { em: number; valor: Promise<any[]> }>();
const IGNORAR_NO_MERCADO = new Set(['UNITS_PER_PACK', 'UNITS_PER_PACKAGE', 'SALE_FORMAT', 'IS_KIT', 'COLOR', 'MAIN_COLOR', 'LENGTH_UNIT']);
type Referencia = Record<string, { valor: string; unidade: string | null } | null>;

/** Produto parecido o bastante para servir de referência: nenhuma medida diferente e o mesmo tipo (*_TYPE). */
const mesmoProduto = (p: any, ref: Referencia) => {
  const r = compararAtributos(p.attributes || [], ref, IGNORAR_NO_MERCADO);
  const tipoDiferente = r.conferir.some(x => (p.attributes || []).find((a: any) => (a.name || a.id) === x.nome && /_TYPE$/.test(a.id)));
  return r.diferentes.length === 0 && !tipoDiferente;
};

const pesquisarMercado = (tenant: number, dominio: string | null, q: string, meuVendedor: number | null, ref: Referencia) => {
  const chave = `${dominio}|${normalizar(q)}|${JSON.stringify(ref)}`;
  const guardado = cacheMercado.get(chave);
  if (guardado && Date.now() - guardado.em < 60 * 60 * 1000) return guardado.valor;
  const valor = (async () => {
    const r: any = await ml(tenant, 'GET', `/products/search?status=active&site_id=MLB&limit=20${dominio ? `&domain_id=${dominio}` : ''}&q=${encodeURIComponent(q.slice(0, 120))}`);
    const produtos = [];
    for (const p of r?.results || []) {
      if (!mesmoProduto(p, ref)) continue;
      const at = (id: string) => p.attributes?.find((a: any) => a.id === id)?.value_name;
      const det: any = await ml(tenant, 'GET', `/products/${p.id}`).catch(() => null);
      let preco: number | null = det?.buy_box_winner?.price ?? null;
      let fonte = 'ganhador';
      if (preco === null) {
        const ofertas: any = await ml(tenant, 'GET', `/products/${p.id}/items?limit=10`).catch(() => null);
        const deOutros = (ofertas?.results || []).filter((o: any) => !meuVendedor || Number(o.seller_id) !== meuVendedor);
        preco = deOutros.length ? Math.min(...deOutros.map((o: any) => Number(o.price))) : null;
        fonte = 'menor oferta';
      } else if (meuVendedor && Number(det?.buy_box_winner?.seller_id) === meuVendedor) {
        continue;   // a página que eu mesmo ganho não é referência de mercado
      }
      if (!(preco && preco > 0)) continue;
      const unidades = unidadesDoProduto(at('UNITS_PER_PACK') || at('UNITS_PER_PACKAGE'), p.name);
      produtos.push({ produtoId: p.id, nome: p.name, marca: at('BRAND') || null, unidades, preco: r2(preco), porUnidade: r2(preco / unidades), fonte });
    }
    return produtos;
  })();
  valor.catch(() => cacheMercado.delete(chave));
  cacheMercado.set(chave, { em: Date.now(), valor });
  return valor;
};

const cacheLimiteFixa = new Map<string, { em: number; valor: Promise<number | null> }>();

/** Tudo o que entra no custo de uma venda do item no ML: custo do ERP, alvo, tarifa, frete grátis (com o peso cobrado). */
export const contextoVenda = async (
  tenant: number, c: AnuncioCarregado, item: ItemAnuncio, op: { informado?: number | null; alvoPadrao?: number } = {}
) => {
  // o tipo vale o do ML quando o item já está publicado (o do ERP pode estar desatualizado)
  const mlb = c.noMl.get(item.idLinha)?.mlbId || null;
  const noMlEnvio = mlb ? await freteGratisNoMl(tenant, mlb) : null;
  const tipo: string = noMlEnvio?.tipo && ['gold_special', 'gold_pro'].includes(noMlEnvio.tipo) ? noMlEnvio.tipo : c.registro.tipo_anuncio;
  const informado = op.informado ?? null;
  // custo da unidade vendida no ML (pacote = custo base × fator)
  const fator = item.unidadeMl?.fator || 1;
  // com o interruptor ligado (aba Envio), a embalagem de envio da forma de venda entra no custo
  const custoEmbalagem = item.pacoteEnvio && await custoEmbalagemNoLucro(tenant) ? Number(item.pacoteEnvio.custo) || 0 : 0;
  const custo = r2((await custoBase(tenant, item.idItem)) * fator + custoEmbalagem);
  const [[fam]]: any = await pool.execute(
    `SELECT f.margem_minima FROM comercial_produtos_dados cpd LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
     WHERE cpd.id_item = ? AND cpd.tenant_id = ?`, [item.idItem, tenant]
  );
  const alvo = alvoEfetivo(fam?.margem_minima !== null && fam?.margem_minima !== undefined ? Number(fam.margem_minima) : null, op.alvoPadrao ?? 30);

  const tarifaDe = async (preco: number, tipoAnuncio = tipo): Promise<Tarifa> => {
    const t = await taxaMl(tenant, r2(preco), c.dados.categoriaMl!, tipoAnuncio);
    return { comissaoPct: t?.percentual ?? (tipoAnuncio === 'gold_pro' ? 17 : 12), fixa: t?.fixa ?? 0 };
  };

  // frete grátis: ligado no anúncio publicado (ou o padrão da conta), peso cobrado e o custo por valor de compra
  const pref = await preferenciasEnvio(tenant).catch(() => null);
  const freteGratis = noMlEnvio ? noMlEnvio.gratis : pref?.freteGratisPadrao ?? true;
  const logistica = noMlEnvio?.logistica || pref?.logistica || 'drop_off';
  const pacote = item.pacoteEnvio?.medidas && item.pacoteEnvio.pesoKg ? item.pacoteEnvio : null;
  const peso = pref ? await pesoCobrado(tenant, pacote
    ? { mlbId: mlb, pesoKg: pacote.pesoKg, medidasCm: pacote.medidas, fator: 1 }
    : { mlbId: mlb, pesoKg: item.pesoKg, medidasCm: item.medidasCm, fator }).catch(() => null) : null;
  const envioDe = (valorCompra: number, quantidade = 1, tipoAnuncio = tipo) =>
    (peso ? freteDoEnvio(tenant, { pesoG: peso.pesoG * quantidade, valorCompra, tipo: tipoAnuncio, logistica }) : Promise.resolve(null));
  /**
   * Frete que o vendedor paga numa compra (null quando não deu para saber), pela regra do ML: abaixo de R$ 79 com frete
   * grátis, o cheio (tabela de R$ 79); abaixo sem frete grátis, a tarifa de envio do item barato; de R$ 79 em diante, o da
   * faixa. Frete informado à mão vale só para o frete grátis.
   */
  const freteEstimadoDe = async (valorCompra: number, quantidade = 1, gratis = freteGratis) => {
    if (informado !== null) return vendedorPagaFrete(valorCompra, gratis) ? informado * quantidade : 0;
    return (await envioDe(valorNaTabelaDeFrete(valorCompra, gratis), quantidade))?.valor ?? null;
  };
  // mão dupla: anúncio publicado, no preço e no frete grátis que estão no ML, vale o frete que o ML mostra para ele
  const freteNoMl = mlb && informado === null ? await freteRealNoMl(tenant, mlb) : null;
  const usaFreteDoMl = (valorCompra: number, quantidade = 1, gratis = freteGratis) =>
    freteNoMl !== null && !!noMlEnvio && quantidade === 1 && gratis === noMlEnvio.gratis && Math.abs(valorCompra - noMlEnvio.preco) < 0.005;
  const freteDe = async (valorCompra: number, quantidade = 1, gratis = freteGratis) =>
    (usaFreteDoMl(valorCompra, quantidade, gratis) ? freteNoMl : freteEstimadoDe(valorCompra, quantidade, gratis));
  /** Lucro a um preço; `op` testa outro tipo de anúncio ou frete grátis ligado/desligado (cenários). */
  const avaliar = async (preco: number, op: { tipo?: string; gratis?: boolean } = {}) => {
    const frete = await freteDe(preco, 1, op.gratis ?? freteGratis);
    const l = lucroNoMl({ preco, custo, tarifa: await tarifaDe(preco, op.tipo ?? tipo), frete: frete ?? 0 });
    return { ...l, freteDesconhecido: frete === null, nivel: classificarLucro(custo > 0 ? l.lucroSobreCustoPct : null, alvo.alvoPct) };
  };
  /**
   * Menor preço que dá o alvo sobre o custo. Tarifa (taxa fixa de item barato) e frete mudam com o preço, então recalcula
   * até firmar e confere o resultado; no degrau da taxa fixa a conta oscila e o mínimo real é o próprio limite.
   * `op.alvoPct` 0 dá o menor preço sem prejuízo.
   */
  const precoAlvoDe = async (precoAtual: number, freteAtual: number, op: { tipo?: string; gratis?: boolean; alvoPct?: number } = {}) => {
    if (!(custo > 0)) return null;
    const alvoPct = op.alvoPct ?? alvo.alvoPct;
    const tipoA = op.tipo ?? tipo;
    const gratis = op.gratis ?? freteGratis;
    let p = precoAtual;
    let frete = freteAtual;
    for (let k = 0; k < 6; k++) {
      const n = precoParaAlvo({ custo, tarifa: await tarifaDe(p, tipoA), frete, alvoPct });
      if (n === null) return null;
      const f = (await freteDe(n, 1, gratis)) ?? frete;
      const firmou = Math.abs(n - p) < 0.005 && f === frete;
      p = n;
      frete = f;
      if (firmou) break;
    }
    const atinge = async (x: number) => ((await avaliar(x, { tipo: tipoA, gratis })).lucroSobreCustoPct ?? -Infinity) >= alvoPct - 0.05;
    const limite = await limiteTaxaFixa(tipoA);
    // acima do limite o lucro só cresce com o preço: se o limite já dá o alvo, ele é o mínimo
    if (limite !== null && p > limite && await atinge(limite)) return limite;
    if (await atinge(p)) return p;
    if (limite !== null && limite > p && await atinge(limite)) return limite;
    // ainda abaixo: sobe de 1 em 1% até atingir (casos raros de degrau)
    for (let x = p, k = 0; k < 60; k++) { x = r2(x * 1.01); if (await atinge(x)) return x; }
    return p;
  };
  /** Centavo exato em que a taxa fixa de item barato some (por categoria e tipo; guardado por 6 h). */
  const limiteTaxaFixa = (tipoA: string = tipo) => {
    const chave = `${tenant}|${c.dados.categoriaMl}|${tipoA}`;
    const g = cacheLimiteFixa.get(chave);
    if (g && Date.now() - g.em < 6 * 60 * 60 * 1000) return g.valor;
    const valor = acharLimiteTaxaFixa(async p => (await tarifaDe(p, tipoA)).fixa).catch(() => null);
    cacheLimiteFixa.set(chave, { em: Date.now(), valor });
    return valor;
  };
  /**
   * O degrau dos R$ 19 (só com o frete grátis desligado): o frete logo abaixo e a partir de R$ 19 e o preço, a partir de
   * R$ 19, que dá o lucro `lucroHoje`. null = frete grátis ligado ou frete desconhecido.
   */
  const degrau19 = async (lucroHoje: number): Promise<Degrau19 | null> => {
    if (freteGratis || informado !== null) return null;
    const [abaixo, acima, t19] = await Promise.all([freteEstimadoDe(r2(LIMITE_FRETE_COMPRADOR - 0.01), 1, false), freteEstimadoDe(LIMITE_FRETE_COMPRADOR, 1, false), tarifaDe(LIMITE_FRETE_COMPRADOR)]);
    if (abaixo === null || acima === null) return null;
    const empata = precoQueEmpata({ lucroAlvo: lucroHoje, custo, comissaoPct: t19.comissaoPct, fixa: t19.fixa, frete: acima });
    const lucroEm19 = lucroNoMl({ preco: LIMITE_FRETE_COMPRADOR, custo, tarifa: t19, frete: acima }).lucro;
    return { freteAbaixo: abaixo, freteAcima: acima, empataEm: empata === null ? null : Math.max(LIMITE_FRETE_COMPRADOR, empata), lucroEm19, lucroHoje };
  };
  /** Avisos de degrau no preço: taxa fixa (com o lucro no limite), R$ 19 (frete grátis ao comprador) e R$ 79. */
  const alertasDe = async (preco: number, l: { lucro: number; lucroSobreCustoPct: number | null; frete: number }) => {
    const limite = await limiteTaxaFixa();
    const fixa = (await tarifaDe(preco)).fixa;
    let taxaFixa: Parameters<typeof alertasDePreco>[0]['taxaFixa'] = null;
    if (limite !== null) {
      const noLimite = preco < limite ? await avaliar(limite) : null;
      taxaFixa = { limite, fixa, noLimite: noLimite ? { lucro: noLimite.lucro, pct: noLimite.lucroSobreCustoPct } : null };
    }
    let frete: Parameters<typeof alertasDePreco>[0]['frete'] = null;
    if (preco >= LIMITE_FRETE_GRATIS && preco <= LIMITE_FRETE_GRATIS * 1.15) {
      const ab = await avaliar(78.9);
      frete = { abaixo: ab.freteDesconhecido ? null : { lucro: ab.lucro, pct: ab.lucroSobreCustoPct }, freteHoje: l.frete, freteAcima: null, compensaAPartir: null };
    } else if (preco < LIMITE_FRETE_GRATIS && preco >= LIMITE_FRETE_GRATIS * 0.8 && (freteGratis || informado !== null)) {
      const acima = await freteDe(LIMITE_FRETE_GRATIS);
      const comissaoPct = (await tarifaDe(preco)).comissaoPct;
      frete = {
        abaixo: null, freteHoje: l.frete, freteAcima: acima,
        compensaAPartir: acima === null ? null : precoQueCompensaFrete({ preco, comissaoPct, freteHoje: l.frete, freteAcima: acima }),
      };
    }
    const d19 = preco < LIMITE_FRETE_COMPRADOR * 1.15 && preco >= LIMITE_FRETE_COMPRADOR * 0.7 ? await degrau19(l.lucro) : null;
    return alertasDePreco({ preco, lucro: l.lucro, pct: l.lucroSobreCustoPct, taxaFixa, frete, degrau19: d19 });
  };
  return { tipo, fator, custo, alvo, tarifaDe, envioDe, freteDe, freteEstimadoDe, freteNoMl, usaFreteDoMl, avaliar, precoAlvoDe, limiteTaxaFixa, alertasDe, degrau19, freteGratis, logistica, peso, noMlEnvio };
};

/** GET /anuncios/:id/itens/:idLinha/preco?simular=&frete=&alvoPadrao=30 */
export const analisarPreco = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    const item = c?.itens.find(i => i.idLinha === Number(req.params.idLinha));
    if (!c || !item) throw new ErroML('Item não encontrado no anúncio.', 404);
    if (!c.dados.categoriaMl) throw new ErroML('Escolha a categoria do ML primeiro: a tarifa depende dela.');
    // frete informado à mão vale para tudo; sem ele, o frete vem do ML para cada valor de compra
    const informado = req.query.frete !== undefined && req.query.frete !== '' ? Math.max(0, Number(req.query.frete) || 0) : null;
    const alvoPadrao = Math.min(1000, Math.max(0, Number(req.query.alvoPadrao) || 30));
    const ctx = await contextoVenda(tenant, c, item, { informado, alvoPadrao });
    const { tipo, fator, custo, alvo, tarifaDe, envioDe, freteDe, avaliar, freteGratis, logistica, peso, noMlEnvio } = ctx;
    // ?preco= analisa a outro preço (o do rascunho do editor) como se fosse o atual
    const precoAtual = Number(req.query.preco) > 0 ? r2(Number(req.query.preco)) : precoNoMl(item, c.dados.ajustePreco);
    const atual = await avaliar(precoAtual);
    const frete = atual.frete;
    const simular = Number(req.query.simular) > 0 ? Number(req.query.simular) : null;
    const simulado = simular ? await avaliar(simular) : null;
    const tarifaAtual = await tarifaDe(precoAtual);
    const precoAlvo = await ctx.precoAlvoDe(precoAtual, frete);

    // um envio com frete grátis ligado (abaixo de R$ 79 é o cheio, pela tabela de R$ 79) e a tarifa de envio sem ele
    const envioAtual = await envioDe(valorNaTabelaDeFrete(precoAtual, true));
    const envioSemGratis = precoAtual < LIMITE_FRETE_GRATIS ? await envioDe(precoAtual) : null;
    const [freteAbaixo, freteAcima] = await Promise.all([envioDe(valorNaTabelaDeFrete(78.9, freteGratis)), envioDe(Math.max(LIMITE_FRETE_GRATIS, precoAtual))]);
    const precoSemFixa = tarifaAtual.fixa > 0 ? await ctx.limiteTaxaFixa() : null;
    const alertas = await ctx.alertasDe(precoAtual, atual);
    const alertasSimulado = simulado && simular ? await ctx.alertasDe(simular, simulado) : [];
    const tarifas = { gold_special: await tarifaDe(precoAtual, 'gold_special'), gold_pro: await tarifaDe(precoAtual, 'gold_pro') };
    const freteSeGratis = informado ?? envioAtual?.valor ?? null;
    const freteSemGratis = informado !== null ? 0 : envioSemGratis?.valor ?? null;
    const cenarios = montarCenarios({ preco: precoAtual, custoUnit: custo, tarifas, frete: freteSeGratis, freteSemGratis, tipoAtual: tipo, freteGratisAtual: freteGratis })
      .map(x => ({ ...x, nivel: classificarLucro(custo > 0 ? x.lucroSobreCustoPct : null, alvo.alvoPct) }));
    // preço mínimo para o alvo em cada cenário (o frete grátis desligado só vale abaixo de R$ 79)
    for (const x of cenarios as (typeof cenarios[number] & { precoAlvo?: number | null })[]) {
      x.precoAlvo = await ctx.precoAlvoDe(precoAtual, x.frete, { tipo: x.tipo, gratis: x.freteGratis });
      if (!x.freteGratis && x.precoAlvo !== null && x.precoAlvo >= LIMITE_FRETE_GRATIS) x.precoAlvo = null;
    }
    const degraus = avisosDeDegrau({
      preco: precoAtual, comissaoPct: tarifaAtual.comissaoPct, freteGratis,
      freteAbaixo: informado ?? freteAbaixo?.valor ?? null, freteAcima: informado ?? freteAcima?.valor ?? null,
      tarifaFixa: 0, precoSemFixa,   // a taxa fixa vai nos alertas (com o limite exato e o lucro)
    });

    // quantas unidades vêm no anúncio: atributo do ML (unidades por pacote), unidade do ML, ou o título
    const atributoUnidades = (c.categoria?.atributos || []).find(a => /^UNITS_PER_PACK(AGE)?$/.test(a.id));
    const valorUnidades = atributoUnidades ? resolverValor(atributoUnidades, c.dados.atributos[atributoUnidades.id], item)?.valor : null;
    const unidades = Number(String(valorUnidades ?? '').replace(/\D/g, '')) > 1
      ? Number(String(valorUnidades).replace(/\D/g, ''))
      : fator > 1 ? fator : unidadesDoProduto(null, item.tituloMl || item.nome);
    const porUnidade = r2(precoAtual / unidades);

    // mercado: produtos parecidos do catálogo, no domínio da categoria
    let mercado: any = { produtos: [], estatisticas: null, mesmaMarca: null, erro: null };
    let marcaDoAnuncio: string | null = item.marca;
    try {
      const cat: any = await ml(tenant, 'GET', `/categories/${c.dados.categoriaMl}`);
      const [[conta]]: any = await pool.execute(`SELECT ml_user_id FROM modulo_ecommerce_mercadolivre_contas WHERE tenant_id = ?`, [tenant]);
      const ref: Referencia = Object.fromEntries((c.categoria?.atributos || []).map(a => {
        const v = resolverValor(a, c.dados.atributos[a.id], item);
        return [a.id, v ? { valor: v.valor, unidade: v.unidade } : null];
      }));
      const mlb = c.noMl.get(item.idLinha)?.mlbId;
      const noMl: any = mlb ? await ml(tenant, 'GET', `/items/${mlb}?attributes=catalog_product_id`).catch(() => null) : null;
      if (noMl?.catalog_product_id) {
        const prod: any = await ml(tenant, 'GET', `/products/${noMl.catalog_product_id}`).catch(() => null);
        for (const a of prod?.attributes || []) if (a?.value_name && !ref[a.id]) ref[a.id] = { valor: String(a.value_name), unidade: null };
      }
      const produtos = await pesquisarMercado(tenant, cat?.settings?.catalog_domain || null, item.tituloMl || item.nome, conta ? Number(conta.ml_user_id) : null, ref);
      marcaDoAnuncio = ref.BRAND?.valor || item.marca;
      const marca = normalizar(marcaDoAnuncio);
      // a régua: pacotes de tamanho parecido (metade ao dobro); kit grande sempre sai mais barato por unidade
      const parecidos = produtos.filter((p: any) => p.unidades >= unidades / 2 && p.unidades <= unidades * 2);
      const base = parecidos.length >= 3 ? parecidos : produtos;
      mercado = {
        produtos: [...produtos].sort((a, b) => a.porUnidade - b.porUnidade),
        estatisticas: estatisticas(base.map((p: any) => p.porUnidade)),
        regua: parecidos.length >= 3 ? 'PACOTE_PARECIDO' : 'TODOS',
        todos: estatisticas(produtos.map((p: any) => p.porUnidade)),
        mesmaMarca: estatisticas(produtos.filter((p: any) => marca && normalizar(p.marca) === marca).map((p: any) => p.porUnidade)),
        erro: null,
      };
    } catch (e: any) {
      mercado.erro = e?.message || 'Não deu para pesquisar o mercado.';
    }
    const posicao = classificarPreco(porUnidade, mercado.estatisticas);
    const precoMercado = mercado.estatisticas ? r2(mercado.estatisticas.mediana * unidades) : null;

    // por quantidade: preço da faixa, tarifa por unidade e um frete por envio (a compra maior pode passar do limite)
    const faixasAnuncio = faixasEfetivas(c, item) || [];   // a da forma; senão a do anúncio na unidade, nenhuma no kit
    const porQuantidade = [];
    for (const q of quantidadesParaAnalise(precoAtual, faixasAnuncio)) {
      const precoUnit = r2(precoAtual * (1 - q.desconto / 100));
      const freteQ = await freteDe(r2(precoUnit * q.quantidade), q.quantidade);
      const r = resultadoVenda({ precoUnit, quantidade: q.quantidade, custoUnit: custo, tarifa: await tarifaDe(precoUnit), frete: freteQ ?? 0 });
      porQuantidade.push({ ...r, desconto: q.desconto, faixa: faixasAnuncio.some(f => f.minimo === q.quantidade), freteDesconhecido: freteQ === null, nivel: classificarLucro(custo > 0 ? r.lucroSobreCustoPct : null, alvo.alvoPct) });
    }
    const faixas = porQuantidade.filter(x => x.faixa).map(x => ({ minimo: x.quantidade, desconto: x.desconto, preco: x.precoUnit, lucro: x.lucroPorUnidade, lucroSobreCustoPct: x.lucroSobreCustoPct, nivel: x.nivel }));
    return res.json({
      idItem: item.idItem, idLinha: item.idLinha, sku: item.sku, titulo: item.tituloMl || item.nome, marca: marcaDoAnuncio,
      unidades, unidadeMl: item.unidadeMl?.sigla || null, custo, custoBase: fator > 1 ? r2(custo / fator) : custo,
      alvo: { pct: alvo.alvoPct, origem: alvo.origem },
      tarifa: tarifaAtual, frete,
      envio: {
        gratis: freteGratis, obrigatorio: precoAtual >= LIMITE_FRETE_GRATIS, informado: informado !== null, logistica,
        noAnuncio: !!noMlEnvio, peso, envio: envioAtual, semGratis: envioSemGratis, limite: LIMITE_FRETE_GRATIS,
        acimaDoLimite: freteAcima, abaixoDoLimite: freteAbaixo,
        doMl: ctx.usaFreteDoMl(precoAtual) ? { valor: ctx.freteNoMl, estimado: await ctx.freteEstimadoDe(precoAtual) } : null,
      },
      cenarios, porQuantidade, degraus, alertas, alertasSimulado,
      atual, simulado, precoAlvo,
      loja: { preco: item.preco, difPct: item.preco > 0 ? r2((precoAtual / item.preco - 1) * 100) : null },
      mercado: { ...mercado, porUnidade, nivel: posicao.nivel, difMedianaPct: posicao.difMedianaPct, precoMercado },
      faixas,
      conselhos: conselhos({
        nivelLucro: custo > 0 ? atual.nivel : 'SEM_CUSTO', nivelPreco: posicao.nivel, difMedianaPct: posicao.difMedianaPct, precoAtual, precoAlvo,
        precoMercado, unidades, faixasNegativas: faixas.filter(f => f.lucro < 0).map(f => f.minimo),
        faixasAbaixoAlvo: faixas.filter(f => f.lucro >= 0 && f.nivel === 'BAIXO').map(f => f.minimo),
        mesmaMarcaMediana: mercado.mesmaMarca?.mediana ?? null, porUnidade, tarifaFixa: tarifaAtual.fixa, tarifaTotal: atual.tarifa,
        poucos: mercado.estatisticas && mercado.estatisticas.n < 3 ? { min: mercado.estatisticas.min, max: mercado.estatisticas.max, n: mercado.estatisticas.n } : null,
      }),
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao analisar o preço.');
  }
};

/**
 * Trava de prejuízo: o motivo, se a linha der prejuízo ao preço (o de hoje ou `op.preco`, com outro tipo de anúncio ou
 * frete grátis, se informados); null = dá lucro ou não dá para saber (sem custo no ERP).
 */
export const prejuizoDaLinha = async (
  tenant: number, c: AnuncioCarregado, item: ItemAnuncio, op: { preco?: number; tipo?: string; gratis?: boolean } = {}
): Promise<string | null> => {
  const preco = op.preco ?? precoNoMl(item, c.dados.ajustePreco);
  if (!(preco > 0) || !c.dados.categoriaMl) return null;
  const ctx = await contextoVenda(tenant, c, item);
  const l = await ctx.avaliar(preco, { tipo: op.tipo, gratis: op.gratis });
  if (!daPrejuizo(l)) return null;
  const precoMinimo = await ctx.precoAlvoDe(preco, l.frete, { tipo: op.tipo, gratis: op.gratis, alvoPct: 0 }).catch(() => null);
  return textoPrejuizo(item.sku, { preco, lucro: l.lucro, precoMinimo });
};

/** A trava nas linhas indicadas (em paralelo): os motivos das que dão prejuízo. */
export const prejuizosDasLinhas = async (
  tenant: number, c: AnuncioCarregado, itens: ItemAnuncio[], op: (i: ItemAnuncio) => { preco?: number; tipo?: string; gratis?: boolean } = () => ({})
) => (await Promise.all(itens.map(i => prejuizoDaLinha(tenant, c, i, op(i)).catch(() => null)))).filter((x): x is string => !!x);

/** Você recebe e lucro de cada item do anúncio ao preço de hoje (e o preço para o alvo). */
const financeiroDe = async (tenant: number, c: AnuncioCarregado) => {
  const itens = await Promise.all(c.itens.map(async item => {
    try {
      const ctx = await contextoVenda(tenant, c, item);
      const preco = precoNoMl(item, c.dados.ajustePreco);
      const l = await ctx.avaliar(preco);
      return {
        idItem: item.idItem, idLinha: item.idLinha, preco: l.preco, tarifa: l.tarifa, frete: l.frete, recebe: l.liquido, custo: l.custo, lucro: l.lucro,
        lucroSobreCustoPct: l.lucroSobreCustoPct, nivel: l.nivel, freteGratis: ctx.freteGratis, freteDesconhecido: l.freteDesconhecido, alvoPct: ctx.alvo.alvoPct,
        tipo: ctx.tipo, modoNoMl: !!ctx.noMlEnvio,   // tipo e frete grátis: lidos do ML quando publicado
        // frete lido do anúncio no ML (mão dupla) e o que o ERP estimava (diferença = regra do ML a revisar)
        freteDoMl: ctx.usaFreteDoMl(preco), freteEstimado: ctx.usaFreteDoMl(preco) ? await ctx.freteEstimadoDe(preco) : null,
        precoAlvo: await ctx.precoAlvoDe(preco, l.frete),
        alertas: await ctx.alertasDe(preco, l),
      };
    } catch {
      return null;
    }
  }));
  return { id: Number(c.registro.id), itens: itens.filter(Boolean) };
};

/** GET /anuncios/financeiro — quanto você recebe e o lucro de cada item ao preço de hoje (para a lista de anúncios). */
export const financeiroAnuncios = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const saida = [];
    for (const c of await carregarAnuncios(pool as any, tenant)) {
      if (c.dados.categoriaMl && c.itens.length) saida.push(await financeiroDe(tenant, c));
    }
    return res.json(saida);
  } catch (error) {
    return responderErro(res, error, 'Erro ao calcular o lucro dos anúncios.');
  }
};

/** GET /anuncios/:id/financeiro — o mesmo, de um anúncio (editor). */
export const financeiroAnuncio = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    if (!c) throw new ErroML('Anúncio não encontrado.', 404);
    return res.json(c.dados.categoriaMl && c.itens.length ? await financeiroDe(tenant, c) : { id: Number(c.registro.id), itens: [] });
  } catch (error) {
    return responderErro(res, error, 'Erro ao calcular o lucro do anúncio.');
  }
};

/**
 * GET /anuncios/:id/itens/:idLinha/formas?quantidades=1,2,10&precos=10:34.9 — o item vendido sozinho e em conjuntos:
 * preço, você recebe, lucro e preço para o alvo de cada forma (custo e peso × quantidade). A forma que ainda não tem
 * linha no anúncio é simulada (preço do ERP × quantidade, ou o informado em `precos`).
 */
export const formasDeVenda = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    const linha = c?.itens.find(i => i.idLinha === Number(req.params.idLinha));
    if (!c || !linha) throw new ErroML('Item não encontrado no anúncio.', 404);
    if (!c.dados.categoriaMl) throw new ErroML('Escolha a categoria do ML primeiro: a tarifa depende dela.');
    const doItem = c.itens.filter(i => i.idItem === linha.idItem);
    const base = doItem.find(i => !i.unidadeMl) || null;
    // preço de uma unidade: o da linha unitária, ou o do conjunto dividido
    const precoUnit = base ? precoNoMl(base, c.dados.ajustePreco) : r2(precoNoMl(linha, c.dados.ajustePreco) / quantidadeDaLinha(linha));
    const saldoBase = linha.unidadeMl ? linha.estoqueBase ?? 0 : linha.estoque;
    const precos = lerPrecos(req.query.precos);
    const formas = [];
    let custoUnidade: number | null = null;
    let alvoPct: number | null = null;
    for (const f of formasDoItem(doItem, lerQuantidades(req.query.quantidades))) {
      const q = f.quantidade;
      const item: ItemAnuncio = f.linha || {
        ...(base || linha), idLinha: -q, linhaAtiva: true, precoMl: null, preco: r2(precoUnit * q),
        unidadeMl: q === 1 ? null : { idUnidade: 0, sigla: siglaDoKit(q), nome: `Kit c/${q}`, fator: q, preco: null },
      };
      const ctx = await contextoVenda(tenant, c, item);
      const preco = precos.get(q) ?? (f.linha ? precoNoMl(f.linha, c.dados.ajustePreco) : r2(precoUnit * q));
      const l = await ctx.avaliar(preco);
      const precoAlvo = await ctx.precoAlvoDe(preco, l.frete);
      custoUnidade = custoUnidade ?? r2(ctx.custo / q);
      alvoPct = ctx.alvo.alvoPct;
      const m = f.linha ? c.noMl.get(f.linha.idLinha) : null;
      formas.push({
        quantidade: q, idLinha: f.linha?.idLinha ?? null, ativo: f.linha ? f.linha.linhaAtiva !== false : null,
        sigla: f.linha?.unidadeMl?.sigla ?? (q === 1 ? linha.siglaBase || 'UN' : siglaDoKit(q)), sku: f.linha?.sku ?? null,
        mlbId: m?.mlbId ?? null, status: m?.status ?? null, simulado: precos.has(q) || !f.linha,
        preco, porUnidade: precoPorUnidade(preco, q), tarifa: l.tarifa, frete: l.frete, freteDesconhecido: l.freteDesconhecido,
        recebe: l.liquido, custo: l.custo, lucro: l.lucro, lucroPorUnidade: r2(l.lucro / q), lucroSobreCustoPct: l.lucroSobreCustoPct, nivel: l.nivel,
        precoAlvo, precoAlvoPorUnidade: precoAlvo !== null ? precoPorUnidade(precoAlvo, q) : null,
        estoque: saldoNaUnidade(saldoBase, q),
      });
    }
    return res.json({ idItem: linha.idItem, sku: base?.sku || linha.sku, custoUnidade, alvoPct, formas });
  } catch (error) {
    return responderErro(res, error, 'Erro ao calcular as formas de venda.');
  }
};

/**
 * GET /anuncios/:id/itens/:idLinha/curva — o lucro em função do preço (com a tarifa e o frete do ML em cada preço), o
 * preço de hoje, o do alvo e os degraus do ML (taxa fixa do item barato e frete a partir de R$ 79).
 */
export const curvaDaLinha = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    if (!c) throw new ErroML('Anúncio não encontrado.', 404);
    const item = c.itens.find(i => i.idLinha === Number(req.params.idLinha));
    if (!item) throw new ErroML('Item não encontrado neste anúncio.', 404);
    if (!c.dados.categoriaMl) throw new ErroML('Escolha a categoria do ML antes: a tarifa depende dela.');
    const ctx = await contextoVenda(tenant, c, item);
    const atual = Number(req.query.preco) > 0 ? r2(Number(req.query.preco)) : precoNoMl(item, c.dados.ajustePreco);
    const lAtual = await ctx.avaliar(atual);
    const alvo = await ctx.precoAlvoDe(atual, lAtual.frete);
    const limiteTaxaFixa = await ctx.limiteTaxaFixa();
    const limiteFreteComprador = ctx.freteGratis ? null : LIMITE_FRETE_COMPRADOR;   // degrau a mais, com o frete grátis desligado
    const precos = precosDaCurva({ atual, custo: ctx.custo, alvo, marcas: [limiteTaxaFixa, limiteFreteComprador], limiteFrete: LIMITE_FRETE_GRATIS });
    const pontos: { preco: number; lucro: number; pct: number | null; nivel: string }[] = [];
    for (let k = 0; k < precos.length; k += 6) {
      const parte = await Promise.all(precos.slice(k, k + 6).map(async p => {
        const l = await ctx.avaliar(p);
        return { preco: p, lucro: l.lucro, pct: l.lucroSobreCustoPct, nivel: l.nivel };
      }));
      pontos.push(...parte);
    }
    return res.json({
      atual, alvo, alvoPct: ctx.alvo.alvoPct, custo: ctx.custo, limiteTaxaFixa, limiteFrete: LIMITE_FRETE_GRATIS, limiteFreteComprador,
      freteDesconhecido: lAtual.freteDesconhecido, pontos,
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao calcular a curva de preço.');
  }
};

/**
 * GET /anuncios/:id/itens/:idLinha/escada?faixas=3:4,5:6 — a escada da forma (a informada, ou a que vale hoje) com cada
 * degrau: quantidade (na unidade do anúncio), peças, preço, frete de um envio, lucro da compra e por unidade.
 */
export const escadaDaLinha = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    if (!c) throw new ErroML('Anúncio não encontrado.', 404);
    const item = c.itens.find(i => i.idLinha === Number(req.params.idLinha));
    if (!item) throw new ErroML('Item não encontrado neste anúncio.', 404);
    if (!c.dados.categoriaMl) throw new ErroML('Escolha a categoria do ML antes: a tarifa depende dela.');
    const informada = req.query.faixas !== undefined
      ? normalizarFaixas(String(req.query.faixas || '').split(',').filter(Boolean).map(p => { const [m, d] = p.split(':'); return { minimo: Number(m), desconto: Number(d) }; }))
      : null;
    const faixas = informada ?? faixasEfetivas(c, item) ?? [];
    const fator = item.unidadeMl?.fator || 1;
    const ctx = await contextoVenda(tenant, c, item);
    const preco = precoNoMl(item, c.dados.ajustePreco);
    let freteDesconhecido = false;
    const degraus = [];
    for (const f of [{ minimo: 1, desconto: 0 }, ...faixas]) {
      const precoUnit = r2(preco * (1 - f.desconto / 100));
      const frete = await ctx.freteDe(r2(precoUnit * f.minimo), f.minimo);
      if (frete === null) freteDesconhecido = true;
      const r = resultadoVenda({ precoUnit, quantidade: f.minimo, custoUnit: ctx.custo, tarifa: await ctx.tarifaDe(precoUnit), frete: frete ?? 0 });
      degraus.push({
        ...r, desconto: f.desconto, pecas: f.minimo * fator, precoPorPeca: r2(precoUnit / fator),
        nivel: classificarLucro(ctx.custo > 0 ? r.lucroSobreCustoPct : null, ctx.alvo.alvoPct),
      });
    }
    return res.json({
      idLinha: item.idLinha, fator, siglaBase: item.siglaBase || 'un', preco, alvoPct: ctx.alvo.alvoPct,
      propria: item.faixasProprias ?? null, doAnuncio: c.registro.faixas_quantidade === null || c.registro.faixas_quantidade === undefined ? null : lerFaixas(c.registro.faixas_quantidade),
      faixas, degraus, freteDesconhecido, erros: errosDasFaixas(faixas), avisos: avisosDaEscada(faixas, fator, item.siglaBase || 'un'),
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao calcular a escada.');
  }
};

/** GET /anuncios/:id/itens/:idLinha/simular?preco= — você recebe e lucro a um preço (para ver enquanto digita) e o preço do alvo. */
export const simularPreco = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [c] = await carregarAnuncios(pool as any, tenant, Number(req.params.id));
    const item = c?.itens.find(i => i.idLinha === Number(req.params.idLinha));
    if (!c || !item) throw new ErroML('Item não encontrado no anúncio.', 404);
    if (!c.dados.categoriaMl) throw new ErroML('Escolha a categoria do ML primeiro: a tarifa depende dela.');
    const ctx = await contextoVenda(tenant, c, item);
    const atual = precoNoMl(item, c.dados.ajustePreco);
    const preco = Number(req.query.preco) > 0 ? r2(Number(req.query.preco)) : atual;
    const l = await ctx.avaliar(preco);
    const lAtual = preco === atual ? l : await ctx.avaliar(atual);
    return res.json({
      preco: l.preco, tarifa: l.tarifa, frete: l.frete, recebe: l.liquido, custo: l.custo, lucro: l.lucro, lucroSobreCustoPct: l.lucroSobreCustoPct,
      nivel: l.nivel, freteDesconhecido: l.freteDesconhecido, alvoPct: ctx.alvo.alvoPct, precoAlvo: await ctx.precoAlvoDe(atual, lAtual.frete),
      alertas: await ctx.alertasDe(preco, l),
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao simular o preço.');
  }
};
