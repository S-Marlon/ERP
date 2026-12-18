import assert from 'assert';
import { idsDaArvore, linhasDisponiveis } from './linhasPdv';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('linhas do PDV: só as que existem no catálogo', () => {
  const arvore = [{ value: 1, children: [{ value: 9, children: [{ value: 40 }] }] }, { value: 55 }, { value: 63 }];
  assert.deepStrictEqual(idsDaArvore(arvore), [1, 9, 40, 55, 63]);
  const l = linhasDisponiveis(idsDaArvore(arvore));
  assert.deepStrictEqual(l.map(x => [x.chave, x.categorias]), [['INDUSTRIAL', [1]], ['PREDIAL', [55, 63]]]);
  assert.deepStrictEqual(linhasDisponiveis([]), []);
});
