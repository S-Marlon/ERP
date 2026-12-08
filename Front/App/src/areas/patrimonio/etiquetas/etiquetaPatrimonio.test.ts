import assert from 'assert';
import { etiquetaDoBem, inicioDaColuna, larguraDaLinha, lerRolo, montarLinhas, moduloDoCodigo, perfilDoRolo, ROLO_PADRAO } from './etiquetaPatrimonio';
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

teste('texto da etiqueta e código de barras cabem na etiqueta', () => {
  const e = etiquetaDoBem({ numero: 'pat-0012', proprietario: '  ' }, 'Loja Centro');
  assert.deepStrictEqual(e, { numero: 'PAT-0012', titulo: 'PATRIMÔNIO', rodape: 'Loja Centro' });
  assert.strictEqual(etiquetaDoBem({ numero: 'PAT-1', proprietario: 'Marlo' }, 'Loja').rodape, 'Marlo');
  const codigo = escolherCodigo(null, 'PAT-0012')!;
  // 39 mm − 1,5 mm de cada lado = 36 mm = 288 pontos: módulo de 2 pontos
  assert.strictEqual(moduloDoCodigo(codigo.modulos.length, 288), 2);
});
