import assert from 'assert';
import { colunaDeFuros, ehBin8, endereco, formasDoMovel, furosDaPrateleira, gradeEf82, montarMapa, rotuloDash } from './armazenagemRegras';
import type { Gaveta, Recipiente } from './armazenagemApi';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('rótulo da bitola e endereço', () => {
  assert.strictEqual(rotuloDash(6), '−6 · 3/8"');
  assert.strictEqual(rotuloDash(24), '−24 · 1.1/2"');
  assert.strictEqual(rotuloDash(null), 'sem medida');
  assert.strictEqual(endereco({ linha: 2, coluna: 3, andar: 1 }, true), 'L2 C3 A1');
  assert.strictEqual(endereco({ linha: 2, coluna: 3, andar: 1 }, false), 'L2 C3');
});

teste('mapa: linhas, torres e andares em ordem', () => {
  const g = (linha: number, coluna: number, andar: number, dash: number | null): Gaveta =>
    ({ linha, coluna, andar, dash, forma: null, situacao: 'LIVRE', idRecipiente: null, item: null });
  const mapa = montarMapa([g(2, 1, 2, 6), g(1, 1, 1, 4), g(2, 1, 1, 6), g(2, 2, 1, 8)]);
  assert.deepStrictEqual(mapa.map(l => l.linha), [1, 2]);
  assert.strictEqual(mapa[1].rotulo, '−6 · 3/8" + −8 · 1/2"');
  assert.deepStrictEqual(mapa[1].colunas[0].gavetas.map(x => x.andar), [1, 2]);
});

teste('EF82: 82 gavetas com os modelos pelo nome', () => {
  const r = (id: number, nome: string): Recipiente => ({ idRecipiente: id, nome, tipo: 'BIN', larguraMm: null, profundidadeMm: null, alturaMm: null, observacao: null, ativo: true });
  const grade = gradeEf82([r(1, 'Vonder nº 3'), r(2, 'Marcon nº 3'), r(3, 'Marcon nº 5'), r(4, 'Marcon nº 7')]);
  assert.strictEqual(grade.reduce((s, l) => s + l.quantidade, 0), 82);
  assert.deepStrictEqual(grade.map(l => l.idRecipiente), [2, 2, 2, 3, 3, 3, 4]);
  assert.deepStrictEqual(gradeEf82([]).map(l => l.idRecipiente), [null, null, null, null, null, null, null]);
});

teste('ordem das formas: gravada ou padrão', () => {
  assert.deepStrictEqual(formasDoMovel(null, 'TERMINAIS'), ['MACHO', 'MACHO_90', 'FEMEA_RETA', 'FEMEA_45', 'FEMEA_90']);
  assert.deepStrictEqual(formasDoMovel('FEMEA_90,MACHO,xx', 'TERMINAIS'), ['FEMEA_90', 'MACHO']);
});

teste('altura da prateleira em furos: bandeja + torre mais alta de cada nível, de 40', () => {
  const g = (linha: number, andar: number) => ({ linha, andar });
  const f = furosDaPrateleira([g(1, 1), g(1, 8), g(1, 3), g(2, 4), g(3, 2)]);
  assert.deepStrictEqual(f.niveis, [{ linha: 1, furos: 9 }, { linha: 2, furos: 5 }, { linha: 3, furos: 3 }]);
  assert.deepStrictEqual([f.total, f.sobram, f.cabemBins8], [17, 23, true]);
  const cheia = furosDaPrateleira([1, 2, 3, 4].map(l => g(l, 8)));   // 4 níveis de 9 = 36: sobram 4, os bins nº 8 não cabem
  assert.deepStrictEqual([cheia.total, cheia.sobram, cheia.cabemBins8], [36, 4, false]);
  // o nível dos bins nº 8 do pé conta 5 furos, com quantas peças tiver
  const bins = (andar: number) => ({ linha: 3, andar, recipiente: 'Bin nº 8' });
  const comBins = furosDaPrateleira([g(1, 8), g(2, 4), bins(1), bins(2), bins(7)]);
  assert.deepStrictEqual([comBins.niveis[2], comBins.total, comBins.temBins8], [{ linha: 3, furos: 5 }, 19, true]);
  assert.ok(ehBin8('Bin nº 8') && !ehBin8('Gaveta bin nº 3'));
});

teste('coluna de furos de cima para baixo: torre, bandeja, livres e os bins nº 8 no pé', () => {
  const g = (linha: number, andar: number, recipiente: string | null = null) => ({ linha, andar, recipiente });
  const c = colunaDeFuros([g(1, 3), g(1, 8), g(2, 4), g(3, 1, 'Bin nº 8'), g(3, 2, 'Bin nº 8')]);
  assert.deepStrictEqual(c.trechos, [
    { tipo: 'TORRE', furos: 8, linha: 1 }, { tipo: 'BANDEJA', furos: 1, linha: 1 },
    { tipo: 'TORRE', furos: 4, linha: 2 }, { tipo: 'BANDEJA', furos: 1, linha: 2 },
    { tipo: 'LIVRE', furos: 21, linha: null }, { tipo: 'BINS', furos: 5, linha: 3 },
  ]);
  assert.deepStrictEqual([c.total, c.torre, c.bandejas, c.bins, c.livres, c.passou], [19, 12, 2, 5, 21, 0]);
  assert.strictEqual(colunaDeFuros([1, 2, 3, 4, 5].map(l => g(l, 8))).passou, 5);   // 5 níveis de 9 = 45
});
