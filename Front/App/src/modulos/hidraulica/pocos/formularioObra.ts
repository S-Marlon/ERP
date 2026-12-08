// Relatório técnico dentro da obra: as partes que aparecem conforme os serviços da obra (na ordem do trabalho) e o
// "Resultado: o poço", montado sozinho do que foi preenchido (vai para a ficha do poço ao concluir). Puro, com teste.
// O relatório avulso (Documentos) continua com todas as seções.
import { revestimentosDe } from './estruturaPoco';

type Dados = Record<string, any>;
const num = (v: unknown) => { const x = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };

/** Partes do formulário da obra, na ordem do trabalho (chaves das seções do relatório). */
export type ParteFormObra = 'perfuracao' | 'limpeza' | 'testeVazao' | 'bombeamento' | 'dadosPoco';
const ORDEM: ParteFormObra[] = ['perfuracao', 'limpeza', 'testeVazao', 'bombeamento', 'dadosPoco'];

/** Quais partes a obra mostra pelos serviços; "Outro" (ou nenhum serviço) mostra tudo. O Resultado, sempre. */
export const partesDaObra = (servicos: string[] | null | undefined): ParteFormObra[] => {
  const s = new Set(servicos || []);
  if (!s.size || s.has('OUTRO')) return [...ORDEM];
  const tem = (...x: string[]) => x.some(v => s.has(v));
  const usar: Record<ParteFormObra, boolean> = {
    perfuracao: tem('PERFURACAO'),
    limpeza: tem('PERFURACAO', 'LIMPEZA'),
    testeVazao: tem('PERFURACAO', 'LIMPEZA', 'TESTE_VAZAO'),
    bombeamento: tem('INSTALACAO', 'TROCA_BOMBA', 'MANUTENCAO'),
    dadosPoco: true,
  };
  return ORDEM.filter(p => usar[p]);
};

/** Grupos de ocorrência que fazem sentido para os serviços da obra. */
export const gruposDaObra = (servicos: string[] | null | undefined) => {
  const s = new Set(servicos || []);
  const todos = !s.size || s.has('OUTRO');
  return [
    ...(todos || s.has('PERFURACAO') ? ['PERFURACAO'] : []),
    'POCO', 'AGUA',
    ...(todos || ['INSTALACAO', 'TROCA_BOMBA', 'MANUTENCAO'].some(x => s.has(x)) ? ['BOMBA'] : []),
    'LOCAL',
  ] as ('PERFURACAO' | 'AGUA' | 'POCO' | 'BOMBA' | 'LOCAL')[];
};

type Grupo = ReturnType<typeof gruposDaObra>[number];
/** Onde cada grupo de ocorrência fica (a primeira parte que a obra tiver): o checklist junto do trabalho. */
const LUGAR: Record<Grupo, ParteFormObra[]> = {
  PERFURACAO: ['perfuracao'],
  POCO: ['perfuracao', 'limpeza', 'bombeamento', 'dadosPoco'],
  AGUA: ['limpeza', 'testeVazao', 'perfuracao', 'dadosPoco'],
  BOMBA: ['bombeamento', 'dadosPoco'],
  LOCAL: ['perfuracao', 'limpeza', 'testeVazao', 'bombeamento', 'dadosPoco'],
};
/** Os grupos de ocorrência de cada parte do formulário da obra. */
export const ocorrenciasPorParte = (servicos: string[] | null | undefined): Partial<Record<ParteFormObra, Grupo[]>> => {
  const partes = partesDaObra(servicos);
  const out: Partial<Record<ParteFormObra, Grupo[]>> = {};
  for (const g of gruposDaObra(servicos)) {
    const parte = LUGAR[g].find(x => partes.includes(x));
    if (parte) out[parte] = [...(out[parte] || []), g];
  }
  return out;
};

/**
 * O que a obra mede sem digitar de novo: profundidade = fundo da perfuração; diâmetro interno = o menor revestimento.
 * Devolve só o que mudou (para gravar no relatório, que é o que vai para a ficha do poço).
 */
export const derivadosDaObra = (d: Dados): Dados => {
  const out: Dados = {};
  const fundo = (d.perfuracoes || []).reduce((m: number, c: Dados) => Math.max(m, num(c?.perfAte)), 0);
  if (fundo > 0 && num(d.profundidade) !== fundo) out.profundidade = fundo;
  const menor = revestimentosDe(d).filter(r => r.diametro > 0).sort((a, b) => a.diametro - b.diametro)[0];
  if (menor) {
    const original = (d.revestimentos || []).find((r: Dados) => num(r?.revAte) === menor.ate && num(r?.revDe) === menor.de);
    if (original && (num(d.diametroInterno) !== num(original.revDiam) || (d.diamInternoUnidade || '"') !== (original.revDiamUnidade || '"'))) {
      out.diametroInterno = num(original.revDiam);
      out.diamInternoUnidade = original.revDiamUnidade || '"';
    }
  }
  return out;
};
