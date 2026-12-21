import assert from 'assert';
import { colunaDeFuros, ehBin5, ehBin8, furosDaTorreGrande, endereco, formasDoMovel, furosDaPrateleira, gradeEf82, montarMapa, moverNaLista, rotuloDash } from './armazenagemRegras';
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

teste('altura da prateleira em furos: bandeja + torre mais alta de cada nível; a do topo fica em cima da bandeja', () => {
  const g = (linha: number, andar: number) => ({ linha, coluna: 1, andar, recipiente: null });
  const f = furosDaPrateleira([g(1, 1), g(1, 8), g(1, 3), g(2, 4), g(3, 2)]);
  // nível 1 (topo): só a bandeja que fecha a prateleira ocupa furo; a torre de 8 fica em cima ("o céu é o limite")
  assert.deepStrictEqual(f.niveis, [{ linha: 1, furos: 1, acima: 8 }, { linha: 2, furos: 5, acima: 0 }, { linha: 3, furos: 3, acima: 0 }]);
  assert.deepStrictEqual([f.total, f.sobram, f.cabemBins8], [9, 29, true]);   // 38 úteis (40 − 2 da limpeza)
  const cheia = furosDaPrateleira([1, 2, 3, 4, 5].map(l => g(l, 8)));   // 1 + 4 × 9 = 37: sobra 1, não cabe bin nº 8 (3)
  assert.deepStrictEqual([cheia.total, cheia.sobram, cheia.cabemBins8], [37, 1, false]);
  assert.strictEqual(furosDaPrateleira([1, 2, 3, 4].map(l => g(l, 8)).concat([g(5, 4)])).cabemBins8, true);   // 33: sobram 5
  // o nível dos bins nº 8: 1 caixa = 3 furos; 2 caixas (uma em cima da outra) = 5
  const bins = (andar: number, coluna = 1) => ({ linha: 3, coluna, andar, recipiente: 'Bin nº 8' });
  const umaCaixa = furosDaPrateleira([g(1, 8), g(2, 4), bins(1), bins(2), bins(7)]);
  assert.deepStrictEqual([umaCaixa.niveis[2], umaCaixa.total, umaCaixa.temBins8], [{ linha: 3, furos: 3, acima: 0 }, 9, true]);
  const duas = furosDaPrateleira([g(1, 8), g(2, 4), bins(1), bins(1, 2)]);
  assert.deepStrictEqual([duas.niveis[2], duas.total], [{ linha: 3, furos: 5, acima: 0 }, 11]);
  assert.ok(ehBin8('Bin nº 8') && !ehBin8('Gaveta bin nº 3'));
  // gavetas bin nº 5 (terminal de 1.1/2"): caixas lado a lado com várias peças; a fileira = bandeja + 2 furos
  const b5 = (andar: number, coluna = 1) => ({ linha: 2, coluna, andar, recipiente: 'Gaveta bin nº 5' });
  const comBin5 = furosDaPrateleira([g(1, 8), b5(1), b5(2), b5(3), b5(4), b5(1, 2)]);
  assert.deepStrictEqual(comBin5.niveis[1], { linha: 2, furos: 3, acima: 0 });
  assert.ok(ehBin5('Gaveta bin nº 5') && !ehBin5('Bin nº 8'));
  // torre grande (3/4" e 1"): 3 gavetas = 4 furos, 4 = 5
  const tg = (andar: number) => ({ linha: 2, coluna: 1, andar, recipiente: 'Gaveta da torre grande' });
  assert.deepStrictEqual(furosDaPrateleira([g(1, 8), tg(1), tg(2), tg(3), tg(4)]).niveis[1], { linha: 2, furos: 6, acima: 0 });
  assert.deepStrictEqual([1, 2, 3, 4].map(furosDaTorreGrande), [2, 3, 4, 5]);
  assert.deepStrictEqual(colunaDeFuros([g(1, 8), tg(1), tg(2), tg(3)]).trechos[1], { tipo: 'TORRE', furos: 4, linha: 2, grande: 3 });
});

teste('coluna de furos de cima para baixo: bandeja do topo (torre em cima), torre, bandeja, livres e os bins nº 8 no pé', () => {
  const g = (linha: number, andar: number, recipiente: string | null = null, coluna = 1) => ({ linha, coluna, andar, recipiente });
  const c = colunaDeFuros([g(1, 3), g(1, 8), g(2, 4), g(3, 1, 'Bin nº 8'), g(3, 1, 'Bin nº 8', 2)]);
  assert.deepStrictEqual(c.trechos, [
    { tipo: 'BANDEJA', furos: 1, linha: 1 },
    { tipo: 'TORRE', furos: 4, linha: 2 }, { tipo: 'BANDEJA', furos: 1, linha: 2 },
    { tipo: 'LIVRE', furos: 27, linha: null }, { tipo: 'BINS', furos: 5, linha: 3 }, { tipo: 'LIMPEZA', furos: 2, linha: null },
  ]);
  assert.deepStrictEqual([c.total, c.torre, c.bandejas, c.bins, c.livres, c.passou], [11, 4, 2, 5, 27, 0]);
  assert.deepStrictEqual(c.acima, { linha: 1, gavetas: 8 });
  // a fileira de bins nº 5 tem trecho próprio (2 furos), não conta como gaveta de torre
  const c5 = colunaDeFuros([g(1, 8), g(2, 4), g(3, 1, 'Gaveta bin nº 5'), g(3, 2, 'Gaveta bin nº 5'), g(3, 1, 'Gaveta bin nº 5', 2)]);
  assert.deepStrictEqual(c5.trechos.slice(3, 5), [{ tipo: 'BIN5', furos: 2, linha: 3 }, { tipo: 'BANDEJA', furos: 1, linha: 3 }]);
  assert.deepStrictEqual([c5.torre, c5.bin5, c5.total], [4, 2, 9]);
  assert.strictEqual(colunaDeFuros([1, 2, 3, 4, 5, 6].map(l => g(l, 8))).passou, 8);   // 1 + 5 × 9 = 46 de 38
});

teste('ordem dos modelos: subir, descer e mandar para o topo', () => {
  const l = ['a', 'b', 'c', 'd'];
  assert.deepStrictEqual(moverNaLista(l, 2, 1), ['a', 'c', 'b', 'd']);
  assert.deepStrictEqual(moverNaLista(l, 0, 1), ['b', 'a', 'c', 'd']);
  assert.deepStrictEqual(moverNaLista(l, 3, 0), ['d', 'a', 'b', 'c']);
  assert.strictEqual(moverNaLista(l, 0, -1), l);   // já no topo: não muda
  assert.deepStrictEqual(moverNaLista(l, 1, 99), ['a', 'c', 'd', 'b']);
});
