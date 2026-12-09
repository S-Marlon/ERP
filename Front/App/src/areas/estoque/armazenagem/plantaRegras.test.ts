import assert from 'assert';
import { arrumacaoInicial, BlocoPlanta, dentroDaSala, dividirFaces, faceNaPlanta, encaixar, ilhasDeMeias, juntarComMoveis, lerPlanta, modulosDasTorres, mudarTipoNaPlanta, problemasDaPlanta, proximaRotacao, tamanhoDoBloco } from './plantaRegras';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('planta: tamanho pela rotação e pelos módulos de 92 × 30', () => {
  assert.deepStrictEqual(tamanhoDoBloco({ modulos: 2, rotacao: 0 }), { w: 184, h: 30 });
  assert.deepStrictEqual(tamanhoDoBloco({ modulos: 2, rotacao: 270 }), { w: 30, h: 184 });
  assert.strictEqual(proximaRotacao(270), 0);
  assert.deepStrictEqual(tamanhoDoBloco({ modulos: 1, rotacao: 0, tipo: 'ILHA' }), { w: 92, h: 40 });
  assert.deepStrictEqual(tamanhoDoBloco({ modulos: 1, rotacao: 90, tipo: 'MEIA_ILHA' }), { w: 20, h: 92 });
  assert.strictEqual(encaixar(93), 95);
});

teste('planta: sobreposição, fora da sala e o arrasto preso na sala', () => {
  const sala = { largura: 300, profundidade: 200 };
  const a: BlocoPlanta = { idMovel: 1, x: 0, y: 0, modulos: 1, rotacao: 0 };
  const encostado: BlocoPlanta = { idMovel: 2, x: 92, y: 0, modulos: 1, rotacao: 0 };
  const emCima: BlocoPlanta = { idMovel: 3, x: 50, y: 10, modulos: 1, rotacao: 0 };
  const fora: BlocoPlanta = { idMovel: 4, x: 250, y: 100, modulos: 1, rotacao: 0 };
  const p = problemasDaPlanta([a, encostado, emCima, fora], sala);
  assert.deepStrictEqual([p.get(1), p.get(2), p.get(3), p.get(4)], [['em cima de #3'], ['em cima de #3'], ['em cima de #1', 'em cima de #2'], ['fora da sala']]);
  assert.deepStrictEqual(dentroDaSala(fora, sala), { ...fora, x: 208 });
});

teste('planta: duas meias ilhas de costas formam a ilha de 40', () => {
  const cima: BlocoPlanta = { idMovel: 1, x: 100, y: 100, modulos: 1, rotacao: 180, tipo: 'MEIA_ILHA' };   // frente para cima
  const baixo: BlocoPlanta = { idMovel: 2, x: 100, y: 120, modulos: 1, rotacao: 0, tipo: 'MEIA_ILHA' };    // frente para baixo
  assert.deepStrictEqual(ilhasDeMeias([cima, baixo]), [{ a: 1, b: 2, ret: { x: 100, y: 100, w: 92, h: 40 } }]);
  assert.deepStrictEqual(ilhasDeMeias([{ ...cima, rotacao: 0 }, baixo]), []);              // as duas frentes para baixo: não é ilha
  assert.deepStrictEqual(ilhasDeMeias([cima, { ...baixo, y: 125 }]), []);                  // separadas: não é ilha
  const esq: BlocoPlanta = { idMovel: 3, x: 0, y: 0, modulos: 2, rotacao: 90, tipo: 'MEIA_ILHA' };
  const dir: BlocoPlanta = { idMovel: 4, x: 20, y: 50, modulos: 1, rotacao: 270, tipo: 'MEIA_ILHA' };
  assert.deepStrictEqual(ilhasDeMeias([dir, esq]).map(i => [i.a, i.b, i.ret.w, i.ret.h]), [[3, 4, 40, 184]]);
});

teste('planta: arrumação inicial em fileiras com corredor e móvel novo depois do salvo', () => {
  const b = arrumacaoInicial([1, 2, 3, 4], { largura: 200, profundidade: 500 });
  assert.deepStrictEqual(b.map(x => [x.x, x.y]), [[0, 0], [92, 0], [0, 110], [92, 110]]);
  const j = juntarComMoveis([{ idMovel: 1, x: 10, y: 20, modulos: 1, rotacao: 90 }], [1, 7], { largura: 600, profundidade: 400 });
  assert.deepStrictEqual(j.map(x => [x.idMovel, x.x, x.y]), [[1, 10, 20], [7, 0, 192]]);   // 20 + 92 + corredor 80
  assert.strictEqual(lerPlanta('lixo'), null);
  assert.deepStrictEqual(lerPlanta('{"blocos":[{"idMovel":3,"x":"5","rotacao":45}]}')!.blocos, [{ idMovel: 3, x: 5, y: 0, modulos: 1, rotacao: 0, tipo: 'PAREDE' }]);
});

teste('planta: face do móvel no mapa (ilha, meia ilha com par) e as torres divididas ao meio', () => {
  const blocos: BlocoPlanta[] = [
    { idMovel: 1, x: 100, y: 100, modulos: 1, rotacao: 180, tipo: 'MEIA_ILHA' },
    { idMovel: 2, x: 100, y: 120, modulos: 1, rotacao: 0, tipo: 'MEIA_ILHA' },
    { idMovel: 3, x: 300, y: 0, modulos: 1, rotacao: 0, tipo: 'ILHA' },
    { idMovel: 4, x: 0, y: 300, modulos: 1, rotacao: 0, tipo: 'MEIA_ILHA' },
    { idMovel: 5, x: 400, y: 300, modulos: 1, rotacao: 0 },
  ];
  const p = { blocos };
  assert.deepStrictEqual([1, 2, 3, 4, 5, 9].map(id => faceNaPlanta(p, id)), [
    { tipo: 'MEIA_ILHA', face: 'A', par: 2 }, { tipo: 'MEIA_ILHA', face: 'B', par: 1 }, { tipo: 'ILHA' },
    { tipo: 'MEIA_ILHA', face: null, par: null }, null, null,
  ]);
  assert.strictEqual(faceNaPlanta(null, 1), null);
  assert.deepStrictEqual(dividirFaces([1, 2, 3, 4, 5]), [[1, 2, 3], [4, 5]]);
  assert.deepStrictEqual(dividirFaces([1]), [[1], []]);
});

teste('planta: tipo mudado pelo cartão do móvel (entra na planta se ainda não estava)', () => {
  const p = mudarTipoNaPlanta(null, 7, 'ILHA', [3, 7]);
  assert.deepStrictEqual(p.blocos.map(b => [b.idMovel, b.tipo ?? 'PAREDE']), [[3, 'PAREDE'], [7, 'ILHA']]);
  const q = mudarTipoNaPlanta({ sala: { largura: 600, profundidade: 400 }, blocos: [{ idMovel: 3, x: 50, y: 60, modulos: 1, rotacao: 90 }] }, 3, 'MEIA_ILHA', [3]);
  assert.deepStrictEqual(q.blocos, [{ idMovel: 3, x: 50, y: 60, modulos: 1, rotacao: 90, tipo: 'MEIA_ILHA' }]);
});

teste('planta: prateleira de 10 torres por nível ocupa 2 módulos (o salvo com 1 cresce)', () => {
  assert.deepStrictEqual([null, 5, 6, 10].map(modulosDasTorres), [1, 1, 2, 2]);
  const j = juntarComMoveis([{ idMovel: 29, x: 0, y: 0, modulos: 1, rotacao: 0 }], [29, 30], { largura: 600, profundidade: 400 }, id => (id === 29 || id === 30 ? 2 : 1));
  assert.deepStrictEqual(j.map(b => [b.idMovel, b.modulos]), [[29, 2], [30, 2]]);
});
