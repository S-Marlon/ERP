// Preço profissional (grupos de preço): API do cadastro dos grupos, regras e clientes.
import { API_URL } from '../../../shared/api/config';

const API = `${API_URL}/api/vendas/grupos-preco`;

export type AlvoRegra = 'TODOS' | 'CATEGORIA' | 'FAMILIA' | 'TAG' | 'ITEM';
export const ROTULO_ALVO: Record<AlvoRegra, string> = {
  TODOS: 'Todos os produtos', CATEGORIA: 'Categoria', FAMILIA: 'Família', TAG: 'Tag', ITEM: 'Item',
};

export interface RegraGrupo { idRegra?: number; alvo: AlvoRegra; idAlvo: number | null; desconto: number; aplicaAtacado: boolean; nomeAlvo?: string }
export interface GrupoPreco {
  idGrupo: number; nome: string; descricao: string; markupMinimo: number; ativo: boolean; clientes: number; regras: RegraGrupo[];
}
export interface ClienteDoGrupo { idPessoa: number; nome: string; desde: string; vendas: number; descontoDado: number }
export interface OpcoesGrupos {
  categorias: Array<{ id: number; nome: string }>;
  familias: Array<{ id: number; nome: string }>;
  tags: Array<{ id: number; nome: string; cor: string }>;
}

const requisitar = async <T>(url: string, init: RequestInit | undefined, erro: string): Promise<T> => {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d.error) throw new Error('Rota não encontrada: reinicie o backend.');
  if (!r.ok) throw new Error(d.error || erro);
  return d as T;
};
const json = (metodo: string, corpo: unknown): RequestInit => ({ method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });

export const gruposPrecoApi = {
  listar: () => requisitar<GrupoPreco[]>(`${API}?tenant_id=1`, undefined, 'Erro ao listar os grupos de preço.'),
  opcoes: () => requisitar<OpcoesGrupos>(`${API}/opcoes?tenant_id=1`, undefined, 'Erro ao carregar as opções.'),
  salvar: (g: Omit<GrupoPreco, 'idGrupo' | 'clientes'> & { idGrupo?: number }) =>
    requisitar<{ idGrupo: number }>(g.idGrupo ? `${API}/${g.idGrupo}?tenant_id=1` : `${API}?tenant_id=1`, json(g.idGrupo ? 'PUT' : 'POST', g), 'Erro ao salvar o grupo.'),
  excluir: (idGrupo: number) => requisitar(`${API}/${idGrupo}?tenant_id=1`, { method: 'DELETE' }, 'Erro ao excluir o grupo.'),
  clientes: (idGrupo: number) => requisitar<ClienteDoGrupo[]>(`${API}/${idGrupo}/clientes?tenant_id=1`, undefined, 'Erro ao listar os clientes do grupo.'),
  grupoDoCliente: (idPessoa: number) => requisitar<{ idGrupo: number; nome: string } | null>(`${API}/clientes/${idPessoa}?tenant_id=1`, undefined, 'Erro ao carregar o grupo do cliente.'),
  definirGrupo: (idPessoa: number, idGrupo: number | null) =>
    requisitar(`${API}/clientes/${idPessoa}?tenant_id=1`, json('PUT', { idGrupo }), 'Erro ao definir o grupo do cliente.'),
};
