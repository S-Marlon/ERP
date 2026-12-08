import assert from 'assert';
import { derivadosDaObra, gruposDaObra, partesDaObra } from './formularioObra';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('formulário da obra: partes pelos serviços, na ordem do trabalho', () => {
  assert.deepStrictEqual(partesDaObra(['PERFURACAO', 'INSTALACAO']), ['perfuracao', 'limpeza', 'testeVazao', 'bombeamento', 'diagnostico', 'dadosPoco']);
  assert.deepStrictEqual(partesDaObra(['LIMPEZA']), ['limpeza', 'testeVazao', 'diagnostico', 'dadosPoco']);
  assert.deepStrictEqual(partesDaObra(['TROCA_BOMBA']), ['bombeamento', 'diagnostico', 'dadosPoco']);
  assert.deepStrictEqual(partesDaObra(['TESTE_VAZAO']), ['testeVazao', 'diagnostico', 'dadosPoco']);
  assert.strictEqual(partesDaObra(['OUTRO']).length, 6);
  assert.strictEqual(partesDaObra([]).length, 6);
  assert.deepStrictEqual(gruposDaObra(['LIMPEZA']), ['POCO', 'AGUA', 'LOCAL']);
  assert.deepStrictEqual(gruposDaObra(['PERFURACAO', 'INSTALACAO']), ['PERFURACAO', 'POCO', 'AGUA', 'BOMBA', 'LOCAL']);
});

teste('formulário da obra: profundidade e diâmetro saem da perfuração e do revestimento', () => {
  const d = {
    perfuracoes: [{ perfDe: 0, perfAte: 48, perfDiam: 6 }, { perfDe: 48, perfAte: 60, perfDiam: 5 }],
    revestimentos: [
      { revDe: 0, revAte: 37, revDiam: 5, revDiamUnidade: '"' },
      { revDe: 0, revAte: 45, revDiam: 4, revDiamUnidade: '"', revTipo: 'INTERNO' },
    ],
    profundidade: 50, diametroInterno: 5,
  };
  assert.deepStrictEqual(derivadosDaObra(d), { profundidade: 60, diametroInterno: 4, diamInternoUnidade: '"' });
  assert.deepStrictEqual(derivadosDaObra({ ...d, profundidade: 60, diametroInterno: 4, diamInternoUnidade: '"' }), {}, 'nada mudou');
  assert.deepStrictEqual(derivadosDaObra({ profundidade: 80 }), {}, 'sem perfuração na obra: fica o que está');
});
