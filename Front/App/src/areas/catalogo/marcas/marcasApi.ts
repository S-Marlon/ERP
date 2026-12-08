// Marcas do catálogo: o que cada marca vende (com estoque, preço e margem) e a troca da marca de um item.
import { json, pedir } from '../../../shared/api/cliente';

const API = '/api/catalogo/marcas';

export interface ItemMarca {
  idItem: number; sku: string; nome: string; unidade: string | null; categoria: string | null; receita: number; lucro: number; margem: number | null;
  quantidade: number; vendas: number; estoque: number; valorEstoque: number; custoUnitario: number; precoVenda: number; coberturaDias: number | null;
  ultimaVenda: string | null; situacao: string; classeVenda: string; classeEstoque: string | null; xyz: string | null; recomendacao: string | null;
  decisaoCompra: string | null; pelaFamilia: boolean;
}
export interface ProdutosDaMarca {
  marca: { id: number; nome: string }; dias: number; diasDeHistorico: number; inativos: number;
  totais: { itens: number; vendidos: number; receita: number; lucro: number; estoque: number; parado: number }; itens: ItemMarca[];
}

/** Produtos da marca nos últimos `dias` (vendas, lucro, estoque, curva e o que fazer). */
export const produtosDaMarca = (id: string, dias: number) =>
  pedir<ProdutosDaMarca>(`${API}/${id}/produtos?dias=${dias}`, undefined, 'Erro ao carregar os produtos da marca.');

/** Liga o item a outra marca (ou a nenhuma). */
export const trocarMarcaDoItem = (idItem: number, idMarca: number | null) =>
  pedir<unknown>(`${API}/itens/${idItem}`, json('PUT', { idMarca }), 'Erro ao trocar a marca.');
