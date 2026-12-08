import assert from 'assert';
import { f4, nulo, r2, r4 } from './numeros';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('arredondamento de dinheiro e de 4 casas', () => {
  assert.strictEqual(r2(1.005), 1.01);
  assert.strictEqual(r2(10.235), 10.24);
  assert.strictEqual(r2(0.1 + 0.2), 0.3);
  assert.strictEqual(r2(-1.005), -1);
  assert.strictEqual(r4(1.00005), 1.0001);
  assert.strictEqual(r4(2 / 3), 0.6667);
});

teste('texto de 4 casas e número ou null', () => {
  assert.strictEqual(f4(1.5), '1.5000');
  assert.strictEqual(f4(NaN), '0.0000');
  assert.strictEqual(nulo(null), null);
  assert.strictEqual(nulo(undefined), null);
  assert.strictEqual(nulo('2,5'.replace(',', '.')), 2.5);
  assert.strictEqual(nulo(0), 0);
});
