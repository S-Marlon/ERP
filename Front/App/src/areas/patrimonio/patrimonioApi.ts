// Patrimônio: API e tipos. Backend em Backend/src/areas/patrimonio (regras em patrimonio.ts).
import { API_URL } from '../../shared/api/config';
import { operadorAtual } from '../vendas/caixa/caixaApi';

const API = `${API_URL}/api/patrimonio`;

export type Categoria = 'FERRAMENTA_MAQUINA' | 'MOVEL_EXPOSITOR' | 'INFORMATICA' | 'INSTALACAO' | 'OUTROS';
export type Estado = 'NOVO' | 'BOM' | 'REGULAR' | 'RUIM';
export type Situacao = 'A_CONFERIR' | 'EM_USO' | 'PARADO' | 'MANUTENCAO' | 'BAIXADO';
export type Origem = 'NF' | 'LEVANTAMENTO' | 'APORTE' | 'DOACAO';
export type Criterio = 'NOVO_DEPRECIADO' | 'MERCADO_USADO' | 'NF' | 'INFORMADO';

export interface Ativo {
  idAtivo: number; numero: string; descricao: string; categoria: Categoria; marcaModelo: string | null; numeroSerie: string | null; quantidade: number;
  local: string | null; estado: Estado; situacao: Situacao; proprietario: string | null; origem: Origem; dataAquisicao: string | null;
  dataAquisicaoEstimada: boolean; valorAquisicao: number | null; idItem: number | null; itemSku: string | null; observacao: string | null;
  baixaEm: string | null; baixaMotivo: string | null; operador: string; valorAtual: number | null; avaliadoEm: string | null; criterioAtual: Criterio | null; avaliacoes: number;
}
export interface Avaliacao {
  idAvaliacao: number; dataAvaliacao: string; criterio: Criterio; valorNovo: number | null; fatorEstado: number | null; fatorIdade: number | null;
  valorSugerido: number | null; valor: number; fonte: string | null; motivo: string | null; operador: string;
}
export interface Totais {
  bens: number; valor: number; semValor: number;
  porProprietario: Array<{ proprietario: string; bens: number; valor: number; semValor: number }>;
  porCategoria: Array<{ categoria: Categoria; rotulo: string; bens: number; valor: number }>;
}
export interface NotaDoItem { numero: string | null; chave: string | null; dataEmissao: string | null; fornecedor: string | null }
export interface ItemSemFicha {
  idItem: number; sku: string; nome: string; quantidade: number; custoMedio: number; nomeNaNota: string | null; categoriaSugerida: Categoria; nf: NotaDoItem | null;
}
export interface ItemImportar { idItem: number; descricao: string; categoria: Categoria; proprietario: string | null; local: string | null; estado: Estado }
export interface PainelPatrimonio { ativos: Ativo[]; totais: Totais; itensSemFicha: ItemSemFicha[]; proprietarios: string[]; locais: string[] }
export type AtivoForm = Partial<Omit<Ativo, 'idAtivo' | 'numero' | 'valorAtual' | 'avaliadoEm' | 'criterioAtual' | 'avaliacoes' | 'itemSku' | 'operador'>>;
export type AvaliacaoForm = Partial<Omit<Avaliacao, 'idAvaliacao' | 'operador'>>;

const pedir = async <T,>(url: string, init?: RequestInit, erro = 'Erro no patrimônio.'): Promise<T> => {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d.error) throw new Error('Rota não encontrada: reinicie o backend (rs).');
  if (!r.ok) throw new Error(d.error || erro);
  return d as T;
};
const corpo = (metodo: string, dados: unknown): RequestInit => ({
  method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(dados as object), operador: operadorAtual() }),
});

export const patrimonioApi = {
  painel: () => pedir<PainelPatrimonio>(API),
  ativo: (id: number) => pedir<Ativo & { historico: Avaliacao[] }>(`${API}/ativos/${id}`),
  criar: (a: AtivoForm & { avaliacao?: AvaliacaoForm }) => pedir<{ idAtivo: number; numero: string }>(`${API}/ativos`, corpo('POST', a), 'Erro ao cadastrar o bem.'),
  salvar: (id: number, a: AtivoForm) => pedir(`${API}/ativos/${id}`, corpo('PUT', a), 'Erro ao salvar o bem.'),
  excluir: (id: number) => pedir(`${API}/ativos/${id}`, { method: 'DELETE' }, 'Erro ao excluir o bem.'),
  avaliar: (id: number, a: AvaliacaoForm) => pedir(`${API}/ativos/${id}/avaliacoes`, corpo('POST', a), 'Erro ao gravar a avaliação.'),
  excluirAvaliacao: (id: number) => pedir(`${API}/avaliacoes/${id}`, { method: 'DELETE' }, 'Erro ao excluir a avaliação.'),
  importarDeposito: (itens: ItemImportar[]) => pedir<{ criados: string[] }>(`${API}/importar-deposito`, corpo('POST', { itens }), 'Erro ao trazer os itens.'),
};
