// Tela Rolamentos › 1ª x 2ª linha: regras puras de exibição (filtros, resumo e leitura de cada código).
import type { AnaliseSegunda, GrupoCodigo, SituacaoSegunda } from './rolamentosApi';

export const SITUACOES: Record<SituacaoSegunda, { rotulo: string; cor: string; ajustar: boolean; dica: string }> = {
  MUITO_BARATA: { rotulo: 'Barata demais', cor: 'red', ajustar: true, dica: 'Tão longe da 1ª linha que o cliente desconfia da qualidade.' },
  PERTO_DEMAIS: { rotulo: 'Perto da 1ª', cor: 'orange', ajustar: true, dica: 'Quase o preço da 1ª linha: não serve de alternativa mais em conta.' },
  ACIMA_DA_PRIMEIRA: { rotulo: 'Acima da 1ª', cor: 'volcano', ajustar: true, dica: 'Igual ou mais cara que a 1ª linha.' },
  SEM_PRECO: { rotulo: 'Sem preço', cor: 'magenta', ajustar: true, dica: 'Item sem preço de venda.' },
  OK: { rotulo: 'Na faixa', cor: 'green', ajustar: false, dica: 'Dentro da faixa combinada em relação à 1ª linha.' },
  SEM_REFERENCIA: { rotulo: 'Sem 1ª linha', cor: 'default', ajustar: false, dica: 'Não há 1ª linha deste código: a sugestão vem do markup típico da 2ª linha (o preço atual está perto dele).' },
  IGNORADO: { rotulo: 'Preço próprio', cor: 'purple', ajustar: false, dica: 'Fora da regra (ex.: 608 ABEC de skate).' },
};

export type FiltroSegunda = 'AJUSTAR' | 'TODOS' | 'SEM_REFERENCIA' | 'IGNORADO';

export const linhasSegunda = (grupos: GrupoCodigo[], filtro: FiltroSegunda): AnaliseSegunda[] => {
  const todas = grupos.flatMap(g => g.segunda);
  if (filtro === 'TODOS') return todas;
  if (filtro === 'AJUSTAR') return todas.filter(s => SITUACOES[s.situacao].ajustar);
  return todas.filter(s => s.situacao === filtro);
};

export const contarSituacoes = (grupos: GrupoCodigo[]) => {
  const c = {} as Record<SituacaoSegunda, number>;
  for (const s of grupos.flatMap(g => g.segunda)) c[s.situacao] = (c[s.situacao] || 0) + 1;
  return c;
};

export type LeituraCodigo = 'AS_DUAS' | 'SO_PRIMEIRA' | 'SO_SEGUNDA';
export const leituraDoCodigo = (g: GrupoCodigo): LeituraCodigo =>
  g.primeira.length && g.segunda.length ? 'AS_DUAS' : g.primeira.length ? 'SO_PRIMEIRA' : 'SO_SEGUNDA';

export const OBSERVACAO: Record<LeituraCodigo, string> = {
  AS_DUAS: '',
  SO_PRIMEIRA: 'Sem 2ª linha: se o cliente achar caro, não há alternativa mais em conta.',
  SO_SEGUNDA: 'Sem 1ª linha: a loja não tem a opção de qualidade para oferecer primeiro.',
};

/** Proporção e markup de um preço digitado (para mostrar ao lado do campo). */
export const conferirPreco = (preco: number | null, s: Pick<AnaliseSegunda, 'referencia' | 'custo'>) => ({
  proporcao: preco && s.referencia ? preco / s.referencia.preco : null,
  markup: preco && s.custo ? preco / s.custo : null,
});

export const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
export const real = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const vezes = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}x`);
