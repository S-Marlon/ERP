import assert from 'assert';
import { contarPorFiltro, passaNoFiltro, rotuloClassificacao } from './classificacaoFornecedor';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('rótulo da classificação', () => {
  assert.strictEqual(rotuloClassificacao({ classificacao: 'ECOMMERCE', canal: 'Mercado Livre' }), 'E-commerce · Mercado Livre');
  assert.strictEqual(rotuloClassificacao({ classificacao: 'ECOMMERCE', canal: null }), 'E-commerce');
  assert.strictEqual(rotuloClassificacao({ classificacao: 'OCASIONAL', canal: null }), 'Ocasional');
});

teste('filtro da lista de fornecedores', () => {
  assert.strictEqual(passaNoFiltro(undefined, 'REGULARES'), true);
  assert.strictEqual(passaNoFiltro('OCASIONAL', 'REGULARES'), false);
  assert.strictEqual(passaNoFiltro('ECOMMERCE', 'OUTROS'), true);
  assert.strictEqual(passaNoFiltro('REGULAR', 'OUTROS'), false);
  assert.strictEqual(passaNoFiltro('OCASIONAL', 'TODOS'), true);
  assert.deepStrictEqual(contarPorFiltro([{ classificacao: 'REGULAR' }, {}, { classificacao: 'ECOMMERCE' }]), { REGULARES: 2, OUTROS: 1, TODOS: 3 });
});
