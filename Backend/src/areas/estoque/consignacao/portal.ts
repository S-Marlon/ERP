// Acesso do parceiro (regras puras): o parceiro de consignação cuida sozinho dos produtos dele que estão na nossa
// prateleira (preço de venda, custo de compra dele, ajuste e contagem). A loja só ganha a comissão na venda, então o
// custo do item para a loja (custo gerencial) acompanha o preço: repasse = preço × (1 − comissão). Tudo vai para a
// auditoria (sistema_auditoria). Banco em portal.controller.ts.
import { r2 } from '../../../infra/numeros';
import { ErroConsignacao } from './consignacao';

export interface PedidoPrecoParceiro { idItem: number; preco: number | null; custoCompra: number | null }
export interface PedidoAjusteParceiro { idItem: number; tipo: 'ENTRADA' | 'SAIDA' | 'CONTAGEM'; quantidade: number }

const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : NaN;
};

/** Custo do item para a loja (o que repassamos ao parceiro) a partir do preço: preço × (1 − comissão), 4 casas. */
export const repasseDoPreco = (preco: number, comissaoPct: number) => Math.round(preco * (1 - comissaoPct) * 10000) / 10000;

/** Preço e custo de compra: cada item uma vez, preço > 0 e custo ≥ 0; item sem mudança nenhuma é recusado. */
export const lerPrecosParceiro = (corpo: any): PedidoPrecoParceiro[] => {
  const lista: any[] = Array.isArray(corpo?.itens) ? corpo.itens : [];
  if (!lista.length) throw new ErroConsignacao('Nenhum item para salvar.');
  if (lista.length > 500) throw new ErroConsignacao('No máximo 500 itens por vez.');
  const vistos = new Set<number>();
  return lista.map(i => {
    const idItem = Number(i?.idItem);
    if (!Number.isInteger(idItem) || idItem <= 0) throw new ErroConsignacao('Item inválido.');
    if (vistos.has(idItem)) throw new ErroConsignacao('O mesmo item aparece mais de uma vez.');
    vistos.add(idItem);
    const preco = numero(i?.preco);
    const custoCompra = numero(i?.custoCompra);
    if (preco !== null && !(preco > 0)) throw new ErroConsignacao('O preço de venda precisa ser maior que zero.');
    if (custoCompra !== null && !(custoCompra >= 0)) throw new ErroConsignacao('O custo de compra não pode ser negativo.');
    if (preco === null && custoCompra === null) throw new ErroConsignacao('Informe o preço ou o custo.');
    return { idItem, preco: preco === null ? null : r2(preco), custoCompra: custoCompra === null ? null : Math.round(custoCompra * 10000) / 10000 };
  });
};

/** Ajuste ou contagem dos itens dele: motivo obrigatório; contagem aceita zero, entrada/saída precisam de quantidade. */
export const lerAjustesParceiro = (corpo: any): { motivo: string; contagem: boolean; itens: PedidoAjusteParceiro[] } => {
  const motivo = String(corpo?.motivo ?? '').replace(/\s+/g, ' ').trim();
  if (motivo.length < 3) throw new ErroConsignacao('Informe o motivo (fica na auditoria).');
  const contagem = Boolean(corpo?.contagem);
  const lista: any[] = Array.isArray(corpo?.itens) ? corpo.itens : [];
  if (!lista.length) throw new ErroConsignacao('Nenhum item informado.');
  const vistos = new Set<number>();
  const itens = lista.map(i => {
    const idItem = Number(i?.idItem);
    if (!Number.isInteger(idItem) || idItem <= 0) throw new ErroConsignacao('Item inválido.');
    if (vistos.has(idItem)) throw new ErroConsignacao('O mesmo item aparece mais de uma vez.');
    vistos.add(idItem);
    const tipo = (contagem ? 'CONTAGEM' : String(i?.tipo ?? '').toUpperCase()) as PedidoAjusteParceiro['tipo'];
    if (!['ENTRADA', 'SAIDA', 'CONTAGEM'].includes(tipo)) throw new ErroConsignacao('Escolha entrada, saída ou contagem.');
    const quantidade = Number(i?.quantidade);
    if (!Number.isFinite(quantidade) || quantidade < 0 || (tipo !== 'CONTAGEM' && quantidade === 0)) {
      throw new ErroConsignacao('Informe a quantidade (contagem pode ser zero).');
    }
    return { idItem, tipo, quantidade };
  });
  return { motivo: motivo.slice(0, 200), contagem, itens };
};

/** Só os produtos dele: devolve os ids que não são do parceiro (para recusar o pedido inteiro). */
export const itensDeOutroDono = (ids: number[], doParceiro: Set<number>) => ids.filter(id => !doParceiro.has(id));

// ------------------------------------------------------------------ cadastro e dados dos itens pelo parceiro
export interface ItemNovoParceiro {
  nome: string; idCategoria: number | null; idUnidade: number;
  preco: number | null; custoCompra: number | null; quantidade: number;
}
export interface DadosItemParceiro { nome: string; idCategoria: number | null }

const limparTexto = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const idOuNulo = (v: unknown) => { const x = Number(v); return Number.isInteger(x) && x > 0 ? x : null; };

/** Nome e categoria (o que o parceiro muda num item dele). */
export const lerDadosItemParceiro = (corpo: any): DadosItemParceiro => {
  const nome = limparTexto(corpo?.nome, 255);
  if (nome.length < 3) throw new ErroConsignacao('Informe o nome do produto (pelo menos 3 letras).');
  return { nome, idCategoria: idOuNulo(corpo?.idCategoria) };
};

/** Item novo: nome e unidade obrigatórios; preço, custo e quantidade de entrada opcionais. */
export const lerItemNovoParceiro = (corpo: any): ItemNovoParceiro => {
  const dados = lerDadosItemParceiro(corpo);
  const idUnidade = idOuNulo(corpo?.idUnidade);
  if (!idUnidade) throw new ErroConsignacao('Escolha a unidade (UN, MT, CX...).');
  const preco = numero(corpo?.preco);
  const custoCompra = numero(corpo?.custoCompra);
  const quantidade = numero(corpo?.quantidade) ?? 0;
  if (preco !== null && !(preco > 0)) throw new ErroConsignacao('O preço de venda precisa ser maior que zero.');
  if (custoCompra !== null && !(custoCompra >= 0)) throw new ErroConsignacao('O custo de compra não pode ser negativo.');
  if (!(quantidade >= 0)) throw new ErroConsignacao('A quantidade de entrada não pode ser negativa.');
  return {
    ...dados, idUnidade, preco: preco === null ? null : r2(preco),
    custoCompra: custoCompra === null ? null : Math.round(custoCompra * 10000) / 10000, quantidade,
  };
};

/**
 * SKU do item novo, na sequência dos itens dele: o prefixo mais usado nos SKUs "LETRAS-número" dos produtos dele
 * (ex.: JS-214 → JS-215, com o mesmo tanto de dígitos); sem nenhum, as iniciais do nome do parceiro.
 */
export const proximoSkuParceiro = (skusDoParceiro: string[], nomeParceiro: string, skusUsados: Set<string> = new Set()): string => {
  const conta = new Map<string, { n: number; maior: number; digitos: number }>();
  for (const s of skusDoParceiro) {
    const m = /^([A-Z]{1,6})-(\d{1,6})$/.exec(String(s || '').trim().toUpperCase());
    if (!m) continue;
    const c = conta.get(m[1]) || { n: 0, maior: 0, digitos: 3 };
    c.n++; c.maior = Math.max(c.maior, Number(m[2])); c.digitos = Math.max(c.digitos, m[2].length);
    conta.set(m[1], c);
  }
  const melhor = [...conta.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  const iniciais = nomeParceiro.normalize('NFD').replace(/[^A-Za-z\s]/g, '').split(/\s+/).filter(Boolean)
    .map(p => p[0]).join('').toUpperCase().slice(0, 3) || 'PAR';
  const prefixo = melhor ? melhor[0] : iniciais;
  const digitos = melhor ? melhor[1].digitos : 3;
  let numeroSku = (melhor ? melhor[1].maior : 0) + 1;
  let sku = `${prefixo}-${String(numeroSku).padStart(digitos, '0')}`;
  while (skusUsados.has(sku)) sku = `${prefixo}-${String(++numeroSku).padStart(digitos, '0')}`;
  return sku;
};
