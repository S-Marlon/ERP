import assert from 'assert';
import { colunasDosNumeros, estadoPeloSinal, grupoDaTela } from './regrasTela';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

t('kit de tela: colunas dos números', () => {
  assert.deepStrictEqual([0, 1, 3, 4, 5].map(colunasDosNumeros), [1, 1, 3, 4, 5]);
  assert.strictEqual(colunasDosNumeros(6), 3);   // 2 linhas de 3
  assert.strictEqual(colunasDosNumeros(8), 4);   // 2 linhas de 4
  assert.strictEqual(colunasDosNumeros(7), 4);
});

t('kit de tela: estado pelo sinal', () => {
  assert.strictEqual(estadoPeloSinal(10), 'ok');
  assert.strictEqual(estadoPeloSinal(-0.5), 'ruim');
  assert.strictEqual(estadoPeloSinal(0.001), '');
  assert.strictEqual(estadoPeloSinal(10, false), 'ruim');   // ex.: atrasado
});

t('kit de tela: grupo da tela', () => {
  const pai = { key: 'grp:financeiro', label: 'Financeiro', rota: '/financeiro/painel' };
  assert.deepStrictEqual(grupoDaTela({ item: { key: '/financeiro/pagar', label: 'Contas a Pagar' }, pai }), { titulo: 'Financeiro', rota: '/financeiro/painel' });
  assert.deepStrictEqual(grupoDaTela({ item: { key: '/x', label: 'X' }, pai: { key: 'grp:y', label: 'Y' } }), { titulo: 'Y', rota: null });
  assert.strictEqual(grupoDaTela({ item: { key: '/', label: 'Início' } }), null);
  assert.strictEqual(grupoDaTela(null), null);
});
