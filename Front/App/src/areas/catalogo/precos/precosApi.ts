// Preços do catálogo: painel de preços (situação de cada item) e taxa da maquininha embutida no preço.
import type React from 'react';
import { json, pedir } from '../../../shared/api/cliente';

const API = '/api/catalogo/precos';

export type Nivel = 'critico' | 'atencao';
export interface ItemPreco {
  idItem: number;
  sku: string;
  nome: string;
  familia: string | null;
  unidadeBase: string | null;
  estoqueVenda: number;
  custoGerencial: number | null;
  custoMedio: number | null;
  ultimoCusto: number | null;
  precoVarejo: number | null;
  variacaoUltimoPct: number | null;
  margemPct: number | null;
  markupVarejo: number | null;
  // custo × markup = preço sem taxa; + taxa = preço que o markup manda
  composicao: { custo: number; markup: number; semTaxa: number; valorTaxa: number; esperado: number; taxaEmbutida: number | null } | null;
  conferenciaTaxa: 'OK' | 'TAXA_ANTIGA' | 'SEM_TAXA' | 'FORA_DO_MARKUP' | null;
  faixasAtacado: number;
  unidadesVenda: number;
  situacoes: string[];
}
export interface RespostaPainel {
  data: ItemPreco[];
  pagination: { page: number; limit: number; total: number };
  resumo: { itensVenda: number; margemMedia: number | null; comMargem: number; porSituacao: Record<string, number> };
  situacoes: Record<string, { label: string; nivel: Nivel }>;
  taxa?: { percentual: number; fator: number };
}

export interface FiltroPainel { situacao?: string | null; busca?: string; ids?: number[]; page: number; limit: number }

/** Painel de preços (itens, resumo por situação e a taxa). Com limit 1 serve só para o resumo. */
export const painelPrecos = (f: FiltroPainel) => {
  const qs = new URLSearchParams({ tenant_id: '1', page: String(f.page), limit: String(f.limit) });
  if (f.ids?.length) qs.set('ids', f.ids.join(','));
  if (f.situacao) qs.set('situacao', f.situacao);
  if (f.busca) qs.set('busca', f.busca);
  return pedir<RespostaPainel>(`${API}/painel?${qs}`, undefined, 'Erro ao carregar o painel de preços.');
};

/** Quantos itens em cada situação (ex.: CUSTO_DEFASADO) ou null quando o painel não responde. */
export const resumoSituacoes = () => painelPrecos({ page: 1, limit: 1 }).then(d => d.resumo?.porSituacao ?? null).catch(() => null);

export interface FaixaPrevia {
  idFaixa: number; sigla: string; tipo: string; quantidadeMinima: number; markup: number;
  precoAtual: number; precoNovo: number; variacaoPct: number | null; margemAtual: number | null; margemNova: number | null;
  taxaEmbutida?: number | null;
}
export interface ItemPrevia { idItem: number; sku: string; nome: string; custo: number; faixas: FaixaPrevia[] }

/** Prévia de embutir a taxa da maquininha nos preços (só esses itens ou todos). */
export const previaTaxa = (ids?: number[] | null) =>
  pedir<{ taxaPercentual: number; itens: ItemPrevia[] }>(`${API}/taxa/previa${ids?.length ? `?ids=${ids.join(',')}` : ''}`, undefined, 'Erro na prévia.');

/** Aplica a taxa nos itens escolhidos; devolve quantos itens e faixas mudaram. */
export const aplicarTaxa = (ids: React.Key[]) =>
  pedir<{ itens: number; faixas: number }>(`${API}/taxa/aplicar`, json('POST', { ids }), 'Erro ao aplicar.');
