// PDV · modo offline: a busca de itens e clientes na cópia guardada no navegador (o pacote que o servidor manda em
// /api/vendas/pdv/pacote-offline). Faz o mesmo que a busca do servidor (buscaPdv.ts no backend): cada palavra em
// qualquer ordem no SKU, no SKU raiz, nos nomes ou numa tag; GTIN exato; medidas com espaço vazio ("17 mm x x 10mm").
// Puro, sem rede, com teste.
import type { Product } from '../types/product.types';
import type { ProductFilters, ProductsResponse, ClienteBusca } from '../services/api/products';

export interface UnidadeOffline {
  idUnidade: number; sigla: string; fator: number; isBase: boolean; padraoPdv: boolean; permiteVenda: boolean;
  gtin: string | null; nomeExibicao: string | null; preco: number; estoque: number; faixas: unknown[];
}
export interface ItemOffline extends Product {
  ehKit?: boolean;
  unidades: UnidadeOffline[];
  busca: { skuRaiz: string; nomes: string[]; tags: string[]; gtins: string[] };
}
export interface PacoteOffline {
  geradoEm: string;
  itens: ItemOffline[];
  categorias: Array<{ id: number; nome: string; pai: number | null }>;
  clientes: ClienteBusca[];
}

/** Minúsculo, sem acento e com × virando x (o banco compara assim: utf8mb4_unicode_ci). */
export const normalizar = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/×/g, 'x');

const formatarMedida = (texto: string) => {
  const n = Number(texto.replace(',', '.'));
  return Number.isFinite(n) ? n.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : null;
};
/** Medidas digitadas (17 x 35 x 10, 17 mm x x 10mm) -> expressão que acha no nome; null se não é busca de medidas. */
export const regexMedidas = (busca: string): RegExp | null => {
  const t = busca.toLowerCase().replace(/×|\*/g, 'x').trim();
  if (!/\d/.test(t) || !t.includes('x')) return null;
  if (!/^[\d\s.,]*(mm)?\s*(x[\d\s.,]*(mm)?\s*){1,2}$/.test(t)) return null;
  const partes = t.replace(/mm/g, '').split('x').map(p => p.trim());
  const segmentos = partes.map(p => (p ? formatarMedida(p) : null));
  if (segmentos.some((s, i) => partes[i] && !s)) return null;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const corpo = segmentos.map(s => (s ? esc(`${s} mm`) : '.*')).join(esc(' x '));
  // a primeira medida informada começa logo depois de "| " (17 não pode casar com 117)
  return new RegExp(`${segmentos[0] ? esc('| ') : ''}${corpo}`.replace(/(\.\*)+/g, '.*'));
};

/** O item passa na busca digitada? */
export const casaBusca = (item: ItemOffline, busca: string) => {
  const termo = busca.trim();
  if (!termo) return true;
  if (item.busca.gtins.includes(termo)) return true;
  const medidas = regexMedidas(termo);
  if (medidas) return item.busca.nomes.some(n => medidas.test(normalizar(n)));
  const campos = [item.sku, item.busca.skuRaiz, ...item.busca.nomes].map(normalizar);
  const tags = item.busca.tags.map(normalizar);
  return normalizar(termo).split(/\s+/).filter(Boolean).slice(0, 8)
    .every(p => campos.some(c => c.includes(p)) || tags.some(t => t.includes(p.replace(/\s+/g, ' '))));
};

/** A categoria e todas as de baixo dela (pelo id ou pelo nome). */
const categoriasDe = (pacote: PacoteOffline, categoria: string) => {
  const ids = new Set(pacote.categorias.filter(c => String(c.id) === categoria || normalizar(c.nome) === normalizar(categoria)).map(c => c.id));
  let cresceu = true;
  while (cresceu) {
    cresceu = false;
    for (const c of pacote.categorias) if (c.pai !== null && ids.has(c.pai) && !ids.has(c.id)) { ids.add(c.id); cresceu = true; }
  }
  return ids;
};

/** Bipou o GTIN de uma embalagem: o item vem nessa unidade (preço e estoque dela). */
const naUnidadeDoGtin = (item: ItemOffline, busca: string): ItemOffline => {
  const u = item.unidades.find(x => x.gtin && x.gtin === busca);
  if (!u || u.idUnidade === item.idUnidadeVenda) return item;
  return { ...item, idUnidadeVenda: u.idUnidade, unitOfMeasure: u.sigla, fatorConversao: u.fator, salePrice: u.preco, currentStock: u.estoque, barcode: u.gtin ?? item.barcode };
};

/** A mesma resposta de GET /api/vendas/pdv/itens, só que na cópia local. */
export const buscarItensOffline = (pacote: PacoteOffline, f: ProductFilters = {}): ProductsResponse => {
  const busca = String(f.searchTerm || '').trim();
  const page = Math.max(1, f.page || 1);
  const limit = Math.min(500, Math.max(1, f.limit || 20));
  const status = f.onlyActive ? 'Ativo' : f.status;
  const cats = f.category && f.category !== 'Todas' ? categoriasDe(pacote, f.category) : null;
  const daLinha = f.linhas?.length ? new Set(f.linhas.flatMap(id => [...categoriasDe(pacote, String(id))])) : null;
  let lista = pacote.itens.filter(i => {
    if (!casaBusca(i, busca)) return false;
    if (cats && !(i.categoryId != null && cats.has(i.categoryId))) return false;
    if (daLinha && !(i.categoryId != null && daLinha.has(i.categoryId))) return false;
    if (f.brand && f.brand !== 'Todos' && i.brand !== f.brand) return false;
    if (status === 'Ativo' && i.status !== 'Ativo') return false;
    if (status === 'Inativo' && i.status === 'Ativo') return false;
    const estoque = Number(i.estoqueBase) || 0;
    if (f.onlyInStock && !(estoque > 0 || (i.ehKit && i.podeVenderSemEstoque))) return false;
    if (f.minStock !== undefined && f.minStock > 0 && estoque < f.minStock) return false;
    if (!f.incluirNaoPublicaveis && i.publicavel === false) return false;
    if (f.minPrice !== undefined && f.minPrice > 0 && i.salePrice < f.minPrice) return false;
    if (f.maxPrice !== undefined && f.maxPrice > 0 && f.maxPrice < 999999 && i.salePrice > f.maxPrice) return false;
    return true;
  }).map(i => (busca ? naUnidadeDoGtin(i, busca) : i));
  const exato = (p: Product) => (busca && (p.barcode === busca || String(p.sku).toLowerCase() === busca.toLowerCase()) ? 0 : 1);
  const comparar: Record<string, (a: Product, b: Product) => number> = {
    price_asc: (a, b) => a.salePrice - b.salePrice,
    price_desc: (a, b) => b.salePrice - a.salePrice,
    stock_desc: (a, b) => (Number(b.estoqueBase) || 0) - (Number(a.estoqueBase) || 0),
    name_asc: (a, b) => a.name.localeCompare(b.name),
  };
  lista = [...lista].sort((a, b) => exato(a) - exato(b) || (comparar[f.sort || 'name_asc'] || comparar.name_asc)(a, b));
  const total = lista.length, totalPages = Math.ceil(total / limit);
  return {
    data: lista.slice((page - 1) * limit, page * limit),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
};

/** Clientes do cadastro na cópia local: nome, razão social, CPF/CNPJ ou telefone (3+ números); até 20. */
export const buscarClientesOffline = (pacote: PacoteOffline, busca: string): ClienteBusca[] => {
  const termo = normalizar(busca.trim()), digitos = busca.replace(/\D/g, '');
  return pacote.clientes.filter(c => !termo
    || [c.nome, c.razaoSocial ?? ''].some(n => normalizar(n).includes(termo))
    || (digitos.length >= 3 && [c.documento, c.telefone ?? ''].some(d => String(d).replace(/\D/g, '').includes(digitos))))
    .sort((a, b) => a.nome.localeCompare(b.nome)).slice(0, 20);
};

/** Marcas dos itens da cópia, em ordem. */
export const marcasOffline = (pacote: PacoteOffline) => [...new Set(pacote.itens.map(i => i.brand).filter((m): m is string => !!m))].sort((a, b) => a.localeCompare(b));
