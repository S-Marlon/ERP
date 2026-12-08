import assert from 'assert';
import { equipeDaAgenda, listaDaEquipe, textoDaEquipe } from './equipeObra';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('equipe do relatório: texto ↔ lista', () => {
  assert.deepStrictEqual(listaDaEquipe('João, Pedro;  joão , Sonda 1,'), ['João', 'Pedro', 'Sonda 1']);
  assert.deepStrictEqual(listaDaEquipe(null), []);
  assert.strictEqual(textoDaEquipe(['João', 'Sonda 1', 'joão']), 'João, Sonda 1');
});

teste('equipe do relatório: a escalada na agenda da obra', () => {
  const agenda = [
    { situacao: 'REALIZADO', equipe: [{ nome: 'João' }, { nome: 'Pedro' }], equipamentos: [{ nome: 'Sonda Prominas', tipo: 'SONDA' }, { nome: 'Caminhão 1', tipo: 'CAMINHAO' }] },
    { situacao: 'AGENDADO', equipe: [{ nome: 'João' }, { nome: 'Carlos' }], equipamentos: [{ nome: 'Compressor', tipo: 'COMPRESSOR' }] },
    { situacao: 'CANCELADO', equipe: [{ nome: 'Zé' }], equipamentos: [] },
  ];
  assert.deepStrictEqual(equipeDaAgenda(agenda, ['SONDA', 'COMPRESSOR']), ['João', 'Pedro', 'Carlos', 'Sonda Prominas', 'Compressor']);
  assert.deepStrictEqual(equipeDaAgenda(agenda), ['João', 'Pedro', 'Carlos', 'Sonda Prominas', 'Caminhão 1', 'Compressor']);
});
