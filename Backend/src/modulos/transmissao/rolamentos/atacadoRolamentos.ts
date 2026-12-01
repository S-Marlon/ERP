// Atacado dos rolamentos: degraus de desconto sobre o preço de varejo (ex.: a partir de 4 un -5%, a partir de 10 un -10%).
// Desconto sobre o varejo (e não markup sobre o custo) mantém a 2ª linha na mesma proporção da 1ª em qualquer
// quantidade: com markup fixo, a 2ª linha (varejo ancorado na 1ª, ~6x o custo) despencaria no atacado e voltaria a
// parecer suspeita, enquanto a 1ª (varejo ~2,3x) quase não teria desconto. Regra pura, sem banco.

export interface NivelDesconto { quantidade: number; desconto: number } // desconto: 0,05 = 5%
/**
 * Degraus por linha: a 1ª linha tem pouco markup (~2,3x) e não aguenta o desconto da 2ª (5 a 10x); com o mesmo
 * desconto, a 1ª linha caía no piso e o preço profissional não tinha mais o que dar.
 */
export interface RegraAtacado {
  primeira: NivelDesconto[];
  segunda: NivelDesconto[];
  markupMinimo: number; // o atacado nunca fica abaixo de custo x markupMinimo (com a taxa embutida)
}

export const ATACADO_PADRAO: RegraAtacado = {
  primeira: [{ quantidade: 4, desconto: 0.05 }, { quantidade: 10, desconto: 0.1 }],
  segunda: [{ quantidade: 4, desconto: 0.05 }, { quantidade: 10, desconto: 0.1 }],
  markupMinimo: 1.5,
};

/** Quantidades a partir de 2, crescentes e sem repetir; desconto entre 0 e 90%. */
const normalizarNiveis = (lista: unknown): NivelDesconto[] => {
  const vistos = new Set<number>();
  return (Array.isArray(lista) ? lista : [])
    .map((n: any) => ({ quantidade: Math.floor(Number(n?.quantidade)), desconto: Number(n?.desconto) }))
    .filter(n => n.quantidade >= 2 && n.desconto > 0 && n.desconto <= 0.9)
    .sort((a, b) => a.quantidade - b.quantidade)
    .filter(n => (vistos.has(n.quantidade) ? false : (vistos.add(n.quantidade), true)));
};

/**
 * Junta com o padrão. Regra antiga (um só `niveis` para as duas linhas): os degraus dela ficam na 2ª linha e a
 * 1ª começa com o padrão (o desconto alto não cabe na margem da 1ª linha).
 */
export const normalizarAtacado = (salva: (Partial<RegraAtacado> & { niveis?: NivelDesconto[] }) | null | undefined): RegraAtacado => {
  const s = salva || {};
  const antiga = !s.primeira && !s.segunda && Array.isArray(s.niveis);
  return {
    primeira: s.primeira ? normalizarNiveis(s.primeira) : ATACADO_PADRAO.primeira,
    segunda: s.segunda ? normalizarNiveis(s.segunda) : antiga ? normalizarNiveis(s.niveis) : ATACADO_PADRAO.segunda,
    markupMinimo: Number(s.markupMinimo) > 0 ? Number(s.markupMinimo) : ATACADO_PADRAO.markupMinimo,
  };
};

/** Degraus da linha do item (sem linha definida: os da 1ª, que são os mais cuidadosos). */
export const niveisDaLinha = (regra: RegraAtacado, linha: 1 | 2 | null) => (linha === 2 ? regra.segunda : regra.primeira);

export interface FaixaAtacadoPlanejada {
  quantidadeMinima: number;
  quantidadeMaxima: number | null;
  desconto: number;          // desconto efetivo sobre o varejo
  preco: number;
  markup: number;            // preço / (custo x taxa), como nas faixas do catálogo
  limitado: boolean;         // subiu até o markup mínimo
}

export interface PlanoAtacado {
  erro: string | null;
  varejoQuantidadeMaxima: number | null;
  faixas: FaixaAtacadoPlanejada[];
  avisos: string[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Faixas de atacado para um varejo e custo. Desconto que levaria abaixo do markup mínimo para no mínimo; degrau que
 * não fica mais barato que o anterior (custo alto) sai, com aviso.
 */
export const planejarAtacado = (
  precoVarejo: number | null, custo: number | null, fatorTaxa: number, regra: RegraAtacado, linha: 1 | 2 | null = null,
): PlanoAtacado => {
  const vazio = (erro: string): PlanoAtacado => ({ erro, varejoQuantidadeMaxima: null, faixas: [], avisos: [] });
  if (!precoVarejo || precoVarejo <= 0) return vazio('Sem preço de varejo.');
  if (!custo || custo <= 0) return vazio('Sem custo: lance o custo para conferir o lucro do atacado.');
  const base = custo * (fatorTaxa || 1);
  const minimo = r2(base * regra.markupMinimo);
  const avisos: string[] = [];
  const faixas: FaixaAtacadoPlanejada[] = [];
  let anterior = precoVarejo;
  for (const n of niveisDaLinha(regra, linha)) {
    let preco = r2(precoVarejo * (1 - n.desconto));
    let limitado = false;
    if (preco < minimo) { preco = minimo; limitado = true; }
    if (preco >= anterior - 0.005) {
      avisos.push(`A partir de ${n.quantidade} un: sem espaço para desconto (o mínimo é ${minimo.toFixed(2).replace('.', ',')}).`);
      continue;
    }
    faixas.push({ quantidadeMinima: n.quantidade, quantidadeMaxima: null, desconto: r4(1 - preco / precoVarejo), preco, markup: r4(preco / base), limitado });
    anterior = preco;
  }
  faixas.forEach((f, i) => { f.quantidadeMaxima = faixas[i + 1] ? faixas[i + 1].quantidadeMinima - 1 : null; });
  return { erro: null, varejoQuantidadeMaxima: faixas.length ? faixas[0].quantidadeMinima - 1 : null, faixas, avisos };
};

/** O atacado gravado já é o planejado? (mesmas quantidades e preços) */
export const atacadoIgual = (atual: Array<{ quantidade: number; preco: number }>, plano: FaixaAtacadoPlanejada[]) =>
  atual.length === plano.length
  && [...atual].sort((a, b) => a.quantidade - b.quantidade).every((a, i) => a.quantidade === plano[i].quantidadeMinima && Math.abs(a.preco - plano[i].preco) < 0.005);
