// Catálogo (núcleo do PIM): resumo do cadastro, exclusão de itens de teste e atributos de um item.
import { json, pedir } from '../../shared/api/cliente';

const API = '/api/catalogo';

export interface ResumoCatalogo {
  itens: { total: number; ativos: number; inativos: number; porTipo: Record<string, number> };
  publicacao: { itensVenda: number; publicaveis: number; foraDoPdv: number };
  cadastro: { semClassificacao: number; semFamilia: number; semPreco: number; semGtin: number };
  estrutura: { familias: { total: number; porStatus: Record<string, number> }; categorias: number; atributos: number; marcas: number };
  entradas: { aguardandoAprovacao: number; importadas30dias: number };
}

/** Saúde do cadastro em números (painel do catálogo). */
export const resumoCatalogo = () => pedir<ResumoCatalogo>(`${API}/resumo?tenant_id=1`, undefined, 'Erro ao carregar o resumo do catálogo.');

export interface ItemConferido { idItem: number; sku: string; nome: string; podeApagar: boolean; motivos: string[] }

/** Confere quais itens podem ser apagados (sem histórico) e por quê os outros não. */
export const conferirExclusao = (ids: number[]) =>
  pedir<{ itens: ItemConferido[] }>(`${API}/itens/exclusao/conferir?tenant_id=1`, json('POST', { ids }), 'Erro ao conferir os itens.');

/** Apaga de vez os itens livres; devolve os apagados e os que o backend segurou. */
export const apagarItens = (ids: number[]) =>
  pedir<{ apagados: ItemConferido[]; bloqueados: ItemConferido[] }>(`${API}/itens/exclusao?tenant_id=1`, json('POST', { ids }), 'Erro ao apagar os itens.');

/** Atributos de DNA e grade de um item (pelo SKU ou pelo id). */
export const atributosDoItem = (chave: string) =>
  pedir<{ atributos?: { dna?: unknown[]; grade?: unknown[] } }>(`${API}/${encodeURIComponent(chave)}/atributos`, undefined, 'Erro ao ler os atributos do item.');
