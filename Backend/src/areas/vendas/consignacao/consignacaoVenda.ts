// Venda com mercadoria do parceiro (consignação): de quem sai o estoque, o rateio de frete e taxa pelas linhas, a parte
// do parceiro (base que entrou de fato, nossa comissão e o repasse a ele), o preço mínimo dele e o estorno na devolução.
// Regras puras, com teste. Ver docs/plano-consignacao.md (etapa 4).

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

export interface PartesDoItem {
  /** Físico total na prateleira (depósito de venda). */
  total: number;
  parceiros: Array<{ idParceiro: number; quantidade: number }>;
  /** Dono da categoria do item: a parte dele sai primeiro. Sem dono (null): sai primeiro a nossa. */
  primeiroParceiro: number | null;
}

/**
 * De quem sai a quantidade vendida. Com o item numa categoria do parceiro, sai primeiro a parte dele; senão, a nossa.
 * Acabando uma parte, o resto sai da outra; o que passar do físico (venda sem estoque) fica como nosso.
 * Muda `partes` (a próxima saída do mesmo item já vê o que sobrou).
 */
export const consumirSaida = (partes: PartesDoItem, quantidade: number): Array<{ idParceiro: number | null; quantidade: number }> => {
  const somaParceiros = partes.parceiros.reduce((a, p) => a + Math.max(0, p.quantidade), 0);
  let nosso = Math.max(0, r4(partes.total - somaParceiros));
  const ordem: Array<number | null> = partes.primeiroParceiro && partes.parceiros.some(p => p.idParceiro === partes.primeiroParceiro)
    ? [partes.primeiroParceiro, null, ...partes.parceiros.map(p => p.idParceiro).filter(id => id !== partes.primeiroParceiro)]
    : [null, ...partes.parceiros.map(p => p.idParceiro)];
  let resta = r4(quantidade);
  const saida = new Map<number | null, number>();
  for (const dono of ordem) {
    if (resta <= 0) break;
    const p = dono === null ? null : partes.parceiros.find(x => x.idParceiro === dono)!;
    const tem = dono === null ? nosso : Math.max(0, p!.quantidade);
    const tira = r4(Math.min(tem, resta));
    if (tira <= 0) continue;
    saida.set(dono, r4((saida.get(dono) || 0) + tira));
    if (dono === null) nosso = r4(nosso - tira); else p!.quantidade = r4(p!.quantidade - tira);
    resta = r4(resta - tira);
  }
  if (resta > 0) saida.set(null, r4((saida.get(null) || 0) + resta));
  partes.total = r4(partes.total - quantidade);
  return [...saida.entries()].map(([idParceiro, q]) => ({ idParceiro, quantidade: q }));
};

/** Rateia um valor pelos pesos, em centavos; a sobra do arredondamento vai para o maior peso. */
export const ratear = (pesos: number[], total: number): number[] => {
  const soma = pesos.reduce((a, p) => a + Math.max(0, p), 0);
  if (!pesos.length) return [];
  if (!(soma > 0) || !total) return pesos.map(() => 0);
  const partes = pesos.map(p => r2((total * Math.max(0, p)) / soma));
  const sobra = r2(total - partes.reduce((a, p) => a + p, 0));
  if (sobra) { const i = pesos.indexOf(Math.max(...pesos)); partes[i] = r2(partes[i] + sobra); }
  return partes;
};

/** Valor de uma linha de kit dividido entre os componentes pelo custo (sem custo: pela quantidade). */
export const valorDosComponentes = (valorLinha: number, componentes: Array<{ quantidade: number; custo: number }>) => {
  const porCusto = componentes.map(c => Math.max(0, c.custo) * Math.max(0, c.quantidade));
  return ratear(porCusto.some(v => v > 0) ? porCusto : componentes.map(c => Math.max(0, c.quantidade)), valorLinha);
};

export interface ParteParceiro {
  quantidade: number; valorVenda: number; frete: number; taxa: number; baseComissao: number;
  comissaoPct: number; comissao: number; repasse: number; custoParceiro: number;
}

/**
 * Parte do parceiro numa saída: a fração da quantidade dele sobre o valor da saída (já com desconto), o frete e a taxa
 * rateados. Base = valor + frete − taxa (o que entrou de fato); comissão = base × %; repasse = base − comissão.
 */
export const parteDoParceiro = (p: {
  valor: number; frete: number; taxa: number; quantidadeSaida: number; quantidadeParceiro: number; comissaoPct: number; custoUnitarioParceiro: number;
}): ParteParceiro => {
  const f = p.quantidadeSaida > 0 ? Math.min(1, p.quantidadeParceiro / p.quantidadeSaida) : 0;
  const valorVenda = r2(p.valor * f);
  const frete = r2(p.frete * f);
  const taxa = r2(p.taxa * f);
  const baseComissao = r2(valorVenda + frete - taxa);
  const comissao = r2(baseComissao * p.comissaoPct);
  return {
    quantidade: r4(p.quantidadeParceiro), valorVenda, frete, taxa, baseComissao, comissaoPct: p.comissaoPct, comissao,
    repasse: r2(baseComissao - comissao), custoParceiro: r2(p.custoUnitarioParceiro * p.quantidadeParceiro),
  };
};

/** Preço mínimo (por unidade base) do item do parceiro: custo dele com a margem mínima (margem sobre o preço). */
export const precoMinimoParceiro = (custoUnitario: number, margemMinima: number | null) =>
  (margemMinima === null || !(custoUnitario > 0) || margemMinima >= 1 ? null : r4(custoUnitario / (1 - margemMinima)));

/**
 * Estorno (devolução/cancelamento) da parte do parceiro numa linha: o que volta vai primeiro para o parceiro, até o que
 * ainda resta dele nesta linha (quantidades inteiras, sem dividir a peça); o resto da devolução é nosso.
 * `vendido`: as linhas VENDA dele nesta linha/item (somadas); `liquido`: o que ainda resta dele (vendido − estornos).
 * Os valores saem na proporção do que ele vendeu.
 */
export const estornoDaParte = (vendido: ParteParceiro, liquido: number, quantidadeVolta: number): ParteParceiro | null => {
  if (!(vendido.quantidade > 0) || !(liquido > 0) || !(quantidadeVolta > 0)) return null;
  const q = r4(Math.min(liquido, quantidadeVolta));
  const f = q / vendido.quantidade;
  const neg = (v: number) => -r2(v * f);
  return {
    quantidade: -q, valorVenda: neg(vendido.valorVenda), frete: neg(vendido.frete), taxa: neg(vendido.taxa),
    baseComissao: neg(vendido.baseComissao), comissaoPct: vendido.comissaoPct, comissao: neg(vendido.comissao),
    repasse: neg(vendido.repasse), custoParceiro: neg(vendido.custoParceiro),
  };
};
