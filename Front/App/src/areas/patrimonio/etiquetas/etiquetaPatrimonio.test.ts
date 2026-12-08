import assert from 'assert';
import { etiquetaDoBem, etiquetasDosBens, inicioDaColuna, larguraDaLinha, lerOpcoes, lerRolo, limitarNome, MAX_NOME_ETIQUETA, montarLinhas, moduloDoCodigo, perfilDoRolo, ROLO_PADRAO } from './etiquetaPatrimonio';
import { cabecalhoPrn } from '../../../shared/core/impressao/prnBitmap';
import { escolherCodigo } from '../../../shared/core/impressao/codigoBarras';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('rolo de 2 colunas 39 × 19,5 mm', () => {
  assert.strictEqual(larguraDaLinha(ROLO_PADRAO), 78.4);
  assert.strictEqual(inicioDaColuna(ROLO_PADRAO, 1), 39.4);
  const p = perfilDoRolo(ROLO_PADRAO);
  assert.strictEqual(p.larguraMm, 78.4);
  // q = 627 pontos arredondado para múltiplo de 8; altura 19,5 mm = 156 pontos; gap 3 mm = 24
  assert.ok(cabecalhoPrn(p).includes('q624\nQ156,24\n'));
});

teste('rolo guardado com valor estranho volta ao padrão', () => {
  assert.deepStrictEqual(lerRolo(null), ROLO_PADRAO);
  const r = lerRolo({ larguraMm: 'x', colunas: 9, vaoColunasMm: 2, girar180: 'sim' });
  assert.strictEqual(r.larguraMm, 39);
  assert.strictEqual(r.colunas, 4);
  assert.strictEqual(r.vaoColunasMm, 2);
  assert.strictEqual(r.girar180, true);
});

teste('etiquetas nas linhas: completa a última, pula posições e repete cópias', () => {
  assert.deepStrictEqual(montarLinhas(['a', 'b', 'c'], 2), [['a', 'b'], ['c', null]]);
  assert.deepStrictEqual(montarLinhas(['a', 'b'], 2, { pular: 1 }), [[null, 'a'], ['b', null]]);
  assert.deepStrictEqual(montarLinhas(['a'], 2, { copias: 3 }), [['a', 'a'], ['a', null]]);
  assert.deepStrictEqual(montarLinhas([], 2, { pular: 1 }), []);
});

const bem = { idAtivo: 7, numero: 'pat-0012', descricao: 'EXPOSITOR P/CORDAS RIOMAR GRANDE', proprietario: '  ', quantidade: 1 };
const sem = { mostrarNome: false, porUnidade: false };

teste('texto da etiqueta e código de barras cabem na etiqueta', () => {
  assert.deepStrictEqual(etiquetaDoBem(bem, 'Loja Centro', sem), { numero: 'PAT-0012', titulo: 'PATRIMÔNIO', nome: '', rodape: 'Loja Centro' });
  assert.strictEqual(etiquetaDoBem({ ...bem, proprietario: 'Marlo' }, 'Loja', sem).rodape, 'Marlo');
  const codigo = escolherCodigo(null, 'PAT-0012')!;
  // 39 mm − 1,5 mm de cada lado = 36 mm = 288 pontos: módulo de 2 pontos
  assert.strictEqual(moduloDoCodigo(codigo.modulos.length, 288), 2);
});

teste('nome do bem: cortado no fim da palavra, editável e sempre no limite', () => {
  assert.strictEqual(limitarNome('EXPOSITOR P/CORDAS RIOMAR GRANDE'), 'EXPOSITOR P/CORDAS');
  assert.strictEqual(limitarNome('  CAIXA   BIN  N5 '), 'CAIXA BIN N5');
  assert.strictEqual(limitarNome('PARAFUSADEIRAELETRICABOSCHGSR12V'), 'PARAFUSADEIRAELETRICABOS');
  assert.ok(limitarNome('x'.repeat(40)).length === MAX_NOME_ETIQUETA);
  const com = { mostrarNome: true, porUnidade: false };
  assert.strictEqual(etiquetaDoBem(bem, 'Loja', com).nome, 'EXPOSITOR P/CORDAS');
  assert.strictEqual(etiquetaDoBem(bem, 'Loja', { ...com, nomes: { 7: 'EXPOSITOR CORDAS GDE' } }).nome, 'EXPOSITOR CORDAS GDE');
  assert.strictEqual(etiquetaDoBem(bem, 'Loja', { ...com, nomes: { 7: 'Y'.repeat(30) } }).nome.length, MAX_NOME_ETIQUETA);
});

teste('uma etiqueta por unidade, numerada 1/N', () => {
  const bins = { ...bem, idAtivo: 8, numero: 'PAT-0020', quantidade: 3, proprietario: 'Loja' };
  const e = etiquetasDosBens([bem, bins], 'Loja', { mostrarNome: false, porUnidade: true });
  assert.deepStrictEqual(e.map(x => `${x.numero} ${x.rodape}`), ['PAT-0012 Loja', 'PAT-0020 1/3 · Loja', 'PAT-0020 2/3 · Loja', 'PAT-0020 3/3 · Loja']);
  assert.strictEqual(etiquetasDosBens([bins], 'Loja', sem).length, 1);
});

teste('opções guardadas: nome editado no limite, lixo ignorado', () => {
  assert.deepStrictEqual(lerOpcoes(null), { mostrarNome: true, porUnidade: false, nomes: {} });
  const o = lerOpcoes({ mostrarNome: false, porUnidade: true, nomes: { 3: 'Z'.repeat(40), x: 'a', 4: 5 } });
  assert.strictEqual(o.nomes![3].length, MAX_NOME_ETIQUETA);
  assert.deepStrictEqual(Object.keys(o.nomes!), ['3']);
  assert.strictEqual(o.porUnidade, true);
});
