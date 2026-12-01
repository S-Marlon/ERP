// Preço da 2ª linha ancorado no da 1ª linha do mesmo código. Barata demais (6202 GTOP a R$ 4,64 ao lado do FAG a
// R$ 18,35), a 2ª linha deixa o cliente desconfiado e não serve de alternativa; o certo é oferecer a 1ª linha e, se o
// cliente achar caro, a 2ª por volta de 70% do preço dela (uns R$ 12,90 no 6202). Regra pura, sem banco.

export interface RegraPrecoLinhas {
  fatorAlvo: number;           // preço sugerido da 2ª = referência da 1ª x fator (0,70 = 70%)
  fatorMinimo: number;         // abaixo disso a 2ª está barata demais (cliente desconfia)
  fatorMaximo: number;         // acima disso a 2ª está perto demais da 1ª (não é alternativa)
  markupMinimo: number;        // a sugestão nunca fica abaixo de custo x markupMinimo
  markupMaximo: number | null; // nem acima de custo x markupMaximo (null/0 = sem limite)
  arredondamento: number;      // passo do preço sugerido (0,10 = arredonda para R$ 0,10)
  ignorados: number[];         // itens com preço próprio (ex.: 608 ABEC de skate)
  /** Código sem 1ª linha: a sugestão da 2ª é custo x este markup (null = o típico da 2ª linha, mediana dos itens na faixa) */
  markupSemReferencia: number | null;
}

export const REGRA_PADRAO: RegraPrecoLinhas = {
  fatorAlvo: 0.7, fatorMinimo: 0.6, fatorMaximo: 0.85, markupMinimo: 1.6, markupMaximo: 8, arredondamento: 0.1, ignorados: [],
  markupSemReferencia: null,
};

/** Junta a regra salva com o padrão, corrigindo valores fora do lugar. */
export const normalizarRegra = (salva: Partial<RegraPrecoLinhas> | null | undefined): RegraPrecoLinhas => {
  const r = { ...REGRA_PADRAO, ...(salva || {}) };
  const num = (v: unknown, padrao: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : padrao);
  const fatorAlvo = Math.min(num(r.fatorAlvo, REGRA_PADRAO.fatorAlvo), 1);
  return {
    fatorAlvo,
    fatorMinimo: Math.min(num(r.fatorMinimo, REGRA_PADRAO.fatorMinimo), fatorAlvo),
    fatorMaximo: Math.min(Math.max(num(r.fatorMaximo, REGRA_PADRAO.fatorMaximo), fatorAlvo), 1),
    markupMinimo: num(r.markupMinimo, REGRA_PADRAO.markupMinimo),
    markupMaximo: Number(r.markupMaximo) > 0 ? Number(r.markupMaximo) : null,
    arredondamento: num(r.arredondamento, REGRA_PADRAO.arredondamento),
    ignorados: [...new Set((Array.isArray(r.ignorados) ? r.ignorados : []).map(Number).filter(n => Number.isInteger(n) && n > 0))],
    markupSemReferencia: Number(r.markupSemReferencia) >= 1 ? Number(r.markupSemReferencia) : null,
  };
};

export interface ItemPrecoLinha {
  idItem: number;
  sku: string;
  nome: string | null;
  codigo: string;          // código do rolamento (família "Rolamento 6202")
  vedacao: string;         // ABERTO, 2RS, RS, ZZ, Z
  linha: 1 | 2;
  marca: string | null;
  preco: number | null;    // preço de venda (varejo) atual
  custo: number | null;
  estoque: number;
  /** Subcategoria (tipo do rolamento: rígido, cônico, UC...): o markup típico compara itens do mesmo tipo */
  categoria?: number | null;
}

export type SituacaoSegunda = 'OK' | 'MUITO_BARATA' | 'PERTO_DEMAIS' | 'ACIMA_DA_PRIMEIRA' | 'SEM_REFERENCIA' | 'SEM_PRECO' | 'IGNORADO';

export interface AnaliseSegunda extends ItemPrecoLinha {
  referencia: { idItem: number; sku: string; marca: string | null; preco: number; mesmaVedacao: boolean } | null;
  proporcao: number | null;          // preço atual / preço da referência
  sugerido: number | null;
  proporcaoSugerida: number | null;
  markupAtual: number | null;
  markupSugerido: number | null;
  limitadoPor: 'MARKUP_MINIMO' | 'MARKUP_MAXIMO' | null;
  situacao: SituacaoSegunda;
  /** De onde veio a sugestão: o preço da 1ª linha do código ou, sem ela, o markup típico da 2ª linha */
  sugestaoPor: 'PRIMEIRA' | 'MARKUP_TIPICO' | null;
}

export interface GrupoCodigo {
  codigo: string;
  primeira: ItemPrecoLinha[];
  segunda: AnaliseSegunda[];
  menorPrimeira: number | null;
  menorSegunda: number | null;
}

/** Vedação pelo SKU legível (6202-2RS-C3/FAG → 2RS; UC204-12/GTOPGBR → ABERTO). */
export const vedacaoDoSku = (sku: string, codigo: string): string => {
  const corpo = String(sku || '').split('/')[0].toUpperCase().trim();
  const cod = String(codigo || '').toUpperCase().trim();
  const resto = cod && corpo.startsWith(cod) ? corpo.slice(cod.length) : corpo;
  const achada = resto.split(/[-\s]+/).find(t => ['2RS', 'RS', 'ZZ', 'Z'].includes(t));
  return achada || 'ABERTO';
};

/** Código do rolamento pelo nome da família ("Rolamento 6202" → 6202). */
export const codigoDaFamilia = (nomeFamilia: string) => String(nomeFamilia || '').replace(/^\s*rolamento\s+/i, '').trim().toUpperCase();

const centavos = (v: number) => Math.round(v * 100) / 100;
const arredondar = (v: number, passo: number) => centavos(Math.round(v / passo) * passo);
const temPreco = (i: ItemPrecoLinha): i is ItemPrecoLinha & { preco: number } => i.preco !== null && i.preco > 0;

/** Referência da 1ª linha para um item da 2ª: a mais barata com a mesma vedação; sem ela, a mais barata do código. */
export const referenciaDaPrimeira = (item: ItemPrecoLinha, primeira: ItemPrecoLinha[]) => {
  const comPreco = primeira.filter(temPreco).sort((a, b) => a.preco - b.preco);
  const mesma = comPreco.find(p => p.vedacao === item.vedacao);
  const ref = mesma || comPreco[0];
  return ref ? { idItem: ref.idItem, sku: ref.sku, marca: ref.marca, preco: ref.preco, mesmaVedacao: Boolean(mesma) } : null;
};

/** Preço sugerido da 2ª linha: referência x fator, arredondado, dentro dos limites de markup sobre o custo. */
export const sugerirPreco = (precoReferencia: number, custo: number | null, regra: RegraPrecoLinhas) => {
  let sugerido = arredondar(precoReferencia * regra.fatorAlvo, regra.arredondamento);
  let limitadoPor: AnaliseSegunda['limitadoPor'] = null;
  if (custo !== null && custo > 0) {
    if (regra.markupMaximo && sugerido > custo * regra.markupMaximo) {
      sugerido = arredondar(custo * regra.markupMaximo, regra.arredondamento);
      limitadoPor = 'MARKUP_MAXIMO';
    }
    const minimo = custo * regra.markupMinimo;
    if (sugerido < minimo - 0.001) {
      // sobe até o passo seguinte para não ficar abaixo do mínimo
      sugerido = centavos(Math.ceil(minimo / regra.arredondamento - 1e-9) * regra.arredondamento);
      limitadoPor = 'MARKUP_MINIMO';
    }
  }
  return { sugerido, limitadoPor };
};

export const analisarSegunda = (item: ItemPrecoLinha, primeira: ItemPrecoLinha[], regra: RegraPrecoLinhas): AnaliseSegunda => {
  const referencia = referenciaDaPrimeira(item, primeira);
  const custo = item.custo !== null && item.custo > 0 ? item.custo : null;
  const markupAtual = custo && item.preco ? centavos(item.preco / custo) : null;
  const base: AnaliseSegunda = {
    ...item, referencia, proporcao: null, sugerido: null, proporcaoSugerida: null, markupAtual, markupSugerido: null, limitadoPor: null,
    situacao: 'SEM_REFERENCIA', sugestaoPor: null,
  };
  if (regra.ignorados.includes(item.idItem)) return { ...base, situacao: 'IGNORADO' };
  if (!referencia) return base;

  const { sugerido, limitadoPor } = sugerirPreco(referencia.preco, custo, regra);
  const proporcao = item.preco ? Math.round((item.preco / referencia.preco) * 10000) / 10000 : null;
  const comSugestao = {
    ...base, proporcao, sugerido, limitadoPor, sugestaoPor: 'PRIMEIRA' as const,
    proporcaoSugerida: Math.round((sugerido / referencia.preco) * 10000) / 10000,
    markupSugerido: custo ? centavos(sugerido / custo) : null,
  };
  if (!item.preco || item.preco <= 0) return { ...comSugestao, situacao: 'SEM_PRECO' };
  let situacao: SituacaoSegunda = 'OK';
  if (item.preco >= referencia.preco) situacao = 'ACIMA_DA_PRIMEIRA';
  else if (proporcao! > regra.fatorMaximo) situacao = 'PERTO_DEMAIS';
  // Barata demais, a não ser que já esteja no teto de markup (não dá para subir mais)
  else if (proporcao! < regra.fatorMinimo && item.preco < sugerido - 0.005) situacao = 'MUITO_BARATA';
  return { ...comSugestao, situacao };
};

const mediana = (v: number[]) => {
  if (!v.length) return null;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

/** Markup típico da 2ª linha: mediana do markup dos itens que estão na faixa em relação à 1ª linha. */
export const markupTipicoSegunda = (analisados: AnaliseSegunda[]) => {
  const m = mediana(analisados.filter(s => s.situacao === 'OK' && s.markupAtual !== null).map(s => s.markupAtual as number));
  return m === null ? null : centavos(m);
};

/**
 * Markup típico para um item: a mediana dos itens da 2ª linha na faixa do mesmo tipo (subcategoria) e de custo
 * parecido (os 5 mais próximos em proporção de custo). O markup cai com o custo: o geral, puxado pelos rolamentos
 * pequenos, deixaria o 6208 acima do 6206 de 1ª linha. Menos de 3 do mesmo tipo: null (usa o geral).
 */
export const markupDosVizinhos = (item: { custo: number | null; categoria?: number | null; idItem: number }, analisados: AnaliseSegunda[], k = 5) => {
  if (!item.custo || item.custo <= 0) return null;
  const custo = item.custo;
  const doTipo = analisados.filter(s => s.situacao === 'OK' && s.markupAtual !== null && s.custo && s.custo > 0
    && s.idItem !== item.idItem && (s.categoria ?? null) === (item.categoria ?? null));
  if (doTipo.length < 3) return null;
  const perto = doTipo.sort((a, b) => Math.abs(Math.log(a.custo! / custo)) - Math.abs(Math.log(b.custo! / custo))).slice(0, k);
  const m = mediana(perto.map(s => s.markupAtual as number));
  return m === null ? null : centavos(m);
};

/**
 * Código sem 1ª linha: sugere custo x markup típico (dentro dos limites de markup). Muito abaixo disso (a mesma
 * proporção de "barata demais" da regra) fica como barata demais; senão continua "sem 1ª linha", com a sugestão.
 */
export const sugerirSemReferencia = (s: AnaliseSegunda, markup: number | null, regra: RegraPrecoLinhas): AnaliseSegunda => {
  if (s.situacao !== 'SEM_REFERENCIA' || !markup || !s.custo || s.custo <= 0) return s;
  const alvo = regra.markupMaximo ? Math.min(markup, regra.markupMaximo) : markup;
  const sugerido = arredondar(s.custo * Math.max(alvo, regra.markupMinimo), regra.arredondamento);
  const barata = s.preco !== null && s.preco > 0 && s.preco < sugerido * (regra.fatorMinimo / regra.fatorAlvo) - 0.005;
  return {
    ...s, sugerido, markupSugerido: centavos(sugerido / s.custo), sugestaoPor: 'MARKUP_TIPICO',
    situacao: !s.preco || s.preco <= 0 ? 'SEM_PRECO' : barata ? 'MUITO_BARATA' : 'SEM_REFERENCIA',
  };
};

/** Agrupa por código e analisa cada item da 2ª linha contra a 1ª linha do mesmo código. */
export const analisarPrecosLinhas = (itens: ItemPrecoLinha[], regra: RegraPrecoLinhas): { grupos: GrupoCodigo[]; markupTipico: number | null } => {
  const porCodigo = new Map<string, ItemPrecoLinha[]>();
  for (const i of itens) porCodigo.set(i.codigo, [...(porCodigo.get(i.codigo) || []), i]);
  const menor = (l: ItemPrecoLinha[]) => {
    const precos = l.filter(temPreco).map(i => i.preco);
    return precos.length ? Math.min(...precos) : null;
  };
  const grupos = [...porCodigo.entries()]
    .map(([codigo, lista]) => {
      const primeira = lista.filter(i => i.linha === 1).sort((a, b) => (a.preco ?? 0) - (b.preco ?? 0));
      const segunda = lista.filter(i => i.linha === 2).map(i => analisarSegunda(i, primeira, regra)).sort((a, b) => (a.preco ?? 0) - (b.preco ?? 0));
      return { codigo, primeira, segunda, menorPrimeira: menor(primeira), menorSegunda: menor(lista.filter(i => i.linha === 2)) };
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  const naFaixa = grupos.flatMap(g => g.segunda);
  const markupTipico = markupTipicoSegunda(naFaixa);
  for (const g of grupos) {
    g.segunda = g.segunda.map(s => sugerirSemReferencia(s, regra.markupSemReferencia ?? markupDosVizinhos(s, naFaixa) ?? markupTipico, regra));
  }
  return { grupos, markupTipico };
};
