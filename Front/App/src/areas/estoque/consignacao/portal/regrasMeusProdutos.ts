// Acesso do parceiro (regras puras da tela Meus produtos): contas do que ele recebe e filtros da lista.
import type { ProdutoDoParceiro } from './portalApi';

const r2 = (v: number) => Math.round(v * 100) / 100;
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O que ele recebe por unidade vendida: o preço menos a comissão da loja. */
export const recebePorUnidade = (preco: number, comissaoPct: number) => r2(preco * (1 - comissaoPct));

/** O que sobra para ele por unidade (recebe − o que pagou); sem custo, null. */
export const ganhoPorUnidade = (preco: number | null, custoCompra: number | null, comissaoPct: number) =>
  preco === null || custoCompra === null ? null : r2(recebePorUnidade(preco, comissaoPct) - custoCompra);

/** Busca por SKU, nome ou categoria (sem acento) e "só com saldo". */
export const filtrarProdutos = (itens: ProdutoDoParceiro[], busca: string, soComSaldo: boolean) => {
  const termo = semAcento(busca.trim());
  return itens.filter(i => (!soComSaldo || i.quantidade > 0)
    && (!termo || semAcento(`${i.sku} ${i.nome} ${i.categoria || ''}`).includes(termo)));
};

/** Números da faixa: produtos, com saldo, valor em estoque (pelo custo dele) e valor de venda (pelo preço). */
export const resumoDosProdutos = (itens: ProdutoDoParceiro[]) => ({
  produtos: itens.length,
  comSaldo: itens.filter(i => i.quantidade > 0).length,
  valorCusto: r2(itens.reduce((s, i) => s + r2(Math.max(0, i.quantidade) * (i.custoCompra || 0)), 0)),
  valorVenda: r2(itens.reduce((s, i) => s + r2(Math.max(0, i.quantidade) * (i.preco || 0)), 0)),
  semPreco: itens.filter(i => !i.preco).length,
});

/** Contagem: só as linhas digitadas viram lançamento (vazio = não contou). */
export const linhasDaContagem = (contados: Record<number, number | null | undefined>) =>
  Object.entries(contados)
    .filter(([, v]) => v !== null && v !== undefined && Number.isFinite(v) && v >= 0)
    .map(([id, v]) => ({ idItem: Number(id), quantidade: Number(v) }));
