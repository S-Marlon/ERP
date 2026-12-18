// services/api/products.ts
// PDV no modelo novo (itens_core): backend em /api/vendas/pdv
import { Product } from '../../types/product.types';
import { API_URL } from '../../../../../shared/api/config';
import { ErroApi, json, pedir } from '../../../../../shared/api/cliente';
import { conexaoStore } from '../../offline/conexaoStore';
import { buscarClientesOffline, buscarItensOffline, marcasOffline, PacoteOffline } from '../../offline/buscaOffline';
import { clientesOffline } from '../../offline/clientesOffline';

/** Falhou por falta de conexão (sem resposta) ou o servidor não alcançou o banco (5xx)? */
const semServidor = (e: unknown) => e instanceof ErroApi && (e.status === 0 || e.status >= 500);
/** Modo offline: sem conexão e com a cópia guardada, responde com a cópia; senão, chama o servidor e, se ele não
 *  responder, marca offline e usa a cópia. */
const comCopia = async <T,>(online: () => Promise<T>, offline: (p: PacoteOffline) => T): Promise<T> => {
  const p = conexaoStore.pacote();
  if (p && conexaoStore.estaOffline()) return offline(p);
  try {
    return await online();
  } catch (e) {
    if (semServidor(e)) conexaoStore.marcarSemConexao();
    const copia = conexaoStore.pacote();
    if (copia && semServidor(e)) return offline(copia);
    throw e;
  }
};

const API_BASE_URL = `${API_URL}`;
const PDV_URL = `${API_BASE_URL}/api/vendas/pdv`;

export interface ProductsResponse {
  data: Product[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPrevPage?: boolean;
  };
}

export interface ProductFilters {
  searchTerm?: string;
  category?: string;
  page?: number;
  limit?: number;
  minPrice?: number;
  maxPrice?: number;
  minStock?: number;
  status?: string;
  brand?: string;
  /** Linha (filtro rápido): ids das categorias de cima; vale com as de baixo. */
  linhas?: number[];
  sort?: string;
  onlyInStock?: boolean;
  onlyActive?: boolean;
  // Provisório: mostra também itens que ainda não passam na regra de publicação
  incluirNaoPublicaveis?: boolean;
}

export const getPdvProducts = async (filters: ProductFilters = {}): Promise<ProductsResponse> => {
  try {
    const params = new URLSearchParams();
    if (filters.searchTerm) params.append('query', filters.searchTerm);
    if (filters.category && filters.category !== 'Todas') params.append('category', filters.category);
    if (filters.page) params.append('page', filters.page.toString());
    if (filters.limit) params.append('limit', filters.limit.toString());
    if (filters.minPrice !== undefined && filters.minPrice > 0) params.append('minPrice', filters.minPrice.toString());
    if (filters.maxPrice !== undefined && filters.maxPrice < 999999) params.append('maxPrice', filters.maxPrice.toString());
    if (filters.minStock !== undefined && filters.minStock >= 0) params.append('minStock', filters.minStock.toString());
    if (filters.onlyActive) params.append('status', 'Ativo');
    else if (filters.status && filters.status !== 'Todos') params.append('status', filters.status);
    if (filters.brand && filters.brand !== 'Todos') params.append('brand', filters.brand);
    if (filters.linhas?.length) params.append('linhas', filters.linhas.join(','));
    if (filters.sort) params.append('sort', filters.sort);
    if (filters.onlyInStock) params.append('onlyInStock', 'true');
    if (filters.incluirNaoPublicaveis) params.append('incluirNaoPublicaveis', 'true');

    const data = await comCopia<any>(() => pedir<any>(`${PDV_URL}/itens?${params.toString()}`, undefined, 'Erro ao buscar os itens.'),
      p => buscarItensOffline(p, filters));
    return {
      data: data.data || [],
      pagination: {
        total: data.pagination?.total || 0,
        page: data.pagination?.page || filters.page || 1,
        limit: data.pagination?.limit || filters.limit || 20,
        totalPages: data.pagination?.totalPages || 0,
        hasNextPage: data.pagination?.hasNextPage,
        hasPrevPage: data.pagination?.hasPrevPage
      }
    };
  } catch (error) {
    console.error('Error fetching products:', error);
    return {
      data: [],
      pagination: { total: 0, page: filters.page || 1, limit: filters.limit || 20, totalPages: 0 }
    };
  }
};

// Dados atualizados do item (estoque, preço, unidades e faixas)
export const getPdvProductDetail = async (productId: number | string): Promise<Product | null> => {
  // item que o backend não acha (ou recusa) = sem detalhe; sem conexão continua sendo erro
  const d = await comCopia<any>(
    () => pedir<any>(`${PDV_URL}/itens/${productId}`, undefined, 'Erro ao carregar o item.')
      .catch(e => { if (e instanceof ErroApi && e.status > 0 && e.status < 500) return null; throw e; }),
    p => ({ data: p.itens.find(i => String(i.id) === String(productId)) ?? null }));
  return d?.data || null;
};

export const getPdvBrands = async (): Promise<string[]> => {
  try {
    return await comCopia<any>(() => pedir<any>(`${PDV_URL}/marcas`, undefined, 'Erro ao carregar as marcas.'), marcasOffline);
  } catch (error) {
    console.error('Error fetching brands:', error);
    return ['Todos'];
  }
};

// Clientes do cadastro (papel CLIENTE/CONSUMIDOR) por nome, razão social, CPF ou CNPJ
export interface ClienteBusca {
  id: number;
  tipo: string;
  nome: string;
  razaoSocial: string | null;
  documento: string;
  telefone?: string | null;
  /** Cadastrado sem conexão: só neste computador até subir com a venda (id negativo). */
  offline?: boolean;
}

/** Cliente do balcão só com nome e telefone. 409 = telefone de outro cliente (vem em `cliente`, para usar o mesmo). */
export const cadastrarClienteRapido = async (nome: string, telefone: string, podeGuardarLocal = true): Promise<{ ok: true; cliente: ClienteBusca } | { ok: false; erro: string; cliente?: ClienteBusca }> => {
  // sem conexão: guarda neste computador (sobe com a venda; o servidor procura pelo telefone ou cadastra)
  const local = () => {
    const r = clientesOffline.incluir(nome, telefone);
    return 'erro' in r ? { ok: false as const, erro: String(r.erro) }
      : { ok: true as const, cliente: { id: r.cliente.id, tipo: 'PF', nome: r.cliente.nome, razaoSocial: null, documento: '', telefone: r.cliente.telefone, offline: true } };
  };
  if (podeGuardarLocal && conexaoStore.estaOffline()) return local();
  try {
    const d = await pedir<any>(`${PDV_URL}/clientes`, json('POST', { nome, telefone }), 'Erro ao cadastrar o cliente.',
      (m, s, det, corpo) => Object.assign(new ErroApi(m, s, det), { cliente: corpo?.cliente }));
    return { ok: true, cliente: { razaoSocial: null, ...d } };
  } catch (e: any) {
    if (podeGuardarLocal && semServidor(e)) { conexaoStore.marcarSemConexao(); return local(); }
    return { ok: false, erro: e.message, cliente: e.cliente ? { razaoSocial: null, ...e.cliente } : undefined };
  }
};

export const buscarClientesPdv = async (busca: string): Promise<ClienteBusca[]> => {
  try {
    return await comCopia(() => pedir<ClienteBusca[]>(`${PDV_URL}/clientes?busca=${encodeURIComponent(busca)}`, undefined, 'Erro ao buscar clientes.'),
      p => [...clientesOffline.buscar(busca).map(c => ({ ...c, offline: true })), ...buscarClientesOffline(p, busca)].slice(0, 20));
  } catch {
    return [];
  }
};

// Árvore de categorias do catálogo novo (para o filtro do PDV)
export interface CategoriaNo { value: string; title: string; children: CategoriaNo[] }

export const getArvoreCategoriasPdv = async (): Promise<CategoriaNo[]> => {
  try {
    const lista = await comCopia<any[]>(() => pedir<any[]>(`${API_BASE_URL}/api/catalogo/cadastros/categorias?tenant_id=1`, undefined, 'Erro ao carregar as categorias.'),
      p => p.categorias.map(c => ({ id: c.id, nome: c.nome, categoria_pai_id: c.pai, ativa: true })));
    const ativas = lista.filter(c => c.ativa !== false);
    const montar = (pai: string | null): CategoriaNo[] => ativas
      .filter(c => (c.categoria_pai_id ? String(c.categoria_pai_id) : null) === pai)
      .map(c => ({ value: String(c.id), title: c.nome, children: montar(String(c.id)) }));
    return montar(null);
  } catch {
    return [];
  }
};

