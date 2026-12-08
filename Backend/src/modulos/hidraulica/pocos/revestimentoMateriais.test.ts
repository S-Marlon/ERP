import assert from 'assert';
import { consumoDosRevestimentos, LinhaVinculada, MaterialCadastro, planoRevestimentos, qtdDoRevestimento } from './revestimentoMateriais';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

const barra6: MaterialCadastro = { idMaterial: 1, nome: 'Tubo geomecânico 4" (barra)', unidade: 'un', comprimentoM: 6 };
const porMetro: MaterialCadastro = { idMaterial: 2, nome: 'Tubo PN 80 125 mm', unidade: 'm', comprimentoM: 6 };

teste('revestimento: quantidade em barras ou metros, na unidade do material', () => {
  // obra 7: 9 tubos de 4" no revestimento interno (o informado vale mais que o trecho)
  assert.strictEqual(qtdDoRevestimento({ revDe: 0, revAte: 45, revQtd: 9, revQtdUnidade: 'BARRAS' }, barra6), 9);
  assert.strictEqual(qtdDoRevestimento({ revDe: 0, revAte: 45 }, barra6), 8, 'sem quantidade: pelo trecho (45 m / 6 m = 8 barras)');
  assert.strictEqual(qtdDoRevestimento({ revQtd: 50, revQtdUnidade: 'M' }, barra6), 9, '50 m em barras de 6 m = 9');
  assert.strictEqual(qtdDoRevestimento({ revDe: 0, revAte: 37 }, porMetro), 37);
  assert.strictEqual(qtdDoRevestimento({ revQtd: 7, revQtdUnidade: 'BARRAS' }, porMetro), 42, '7 barras de 6 m = 42 m');
  assert.strictEqual(qtdDoRevestimento({ revDe: 10, revAte: 10 }, barra6), 0);
  assert.strictEqual(qtdDoRevestimento({ revDe: 0, revAte: 30 }, { unidade: 'un', comprimentoM: null }), 0, 'sem comprimento da barra: informe a quantidade');
});

teste('revestimento: o que entra como material da obra', () => {
  const catalogo = new Map([[1, barra6], [2, porMetro]]);
  const c = consumoDosRevestimentos({ revestimentos: [
    { revChave: 'a', revTipo: 'EXTERNO', revDe: 0, revAte: 37, revIdMaterial: 2 },
    { revChave: 'b', revTipo: 'INTERNO', revDe: 0, revAte: 45, revIdMaterial: 1, revQtd: 9, revQtdUnidade: 'BARRAS' },
    { revChave: 'c', revDe: 0, revAte: 20 },                       // sem material: não entra
    { revDe: 0, revAte: 20, revIdMaterial: 1 },                     // sem chave: não dá para acompanhar
  ] }, catalogo);
  assert.deepStrictEqual(c, [
    { chave: 'a', idMaterial: 2, quantidade: 37, observacao: 'Relatório técnico: revestimento 0–37 m' },
    { chave: 'b', idMaterial: 1, quantidade: 9, observacao: 'Relatório técnico: revestimento interno 0–45 m' },
  ]);
});

teste('revestimento: inserir, atualizar e tirar em Materiais da obra', () => {
  const consumo = [
    { chave: 'a', idMaterial: 2, quantidade: 37, observacao: 'x' },
    { chave: 'b', idMaterial: 1, quantidade: 9, observacao: 'y' },   // trocou o material (era 2)
    { chave: 'n', idMaterial: 1, quantidade: 3, observacao: 'z' },   // novo
  ];
  const linhas = new Map<number, LinhaVinculada>([
    [10, { idLinha: 10, idMaterial: 2, cobradaAParte: false }],
    [11, { idLinha: 11, idMaterial: 2, cobradaAParte: false }],
    [12, { idLinha: 12, idMaterial: 1, cobradaAParte: false }],      // revestimento que saiu do relatório
    [13, { idLinha: 13, idMaterial: 1, cobradaAParte: true }],       // saiu, mas já cobrado à parte: fica
  ]);
  const p = planoRevestimentos(consumo, { a: 10, b: 11, x: 12, y: 13, z: 99 }, linhas);
  assert.deepStrictEqual(p.atualizar.map(u => [u.idLinha, u.c.chave]), [[10, 'a']]);
  assert.deepStrictEqual(p.inserir.map(c => c.chave), ['b', 'n']);
  assert.deepStrictEqual(p.remover.sort(), [11, 12]);
});
