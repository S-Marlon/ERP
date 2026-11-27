import assert from 'assert';
import { descricoesDoBanco, lerDescricoesSecoes, lerPrazoEntrega } from './textosOrcamento';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('prazo de entrega', () => {
  assert.strictEqual(lerPrazoEntrega('  10 dias úteis  '), '10 dias úteis');
  assert.strictEqual(lerPrazoEntrega(''), null);
  assert.strictEqual(lerPrazoEntrega(null), null);
  assert.strictEqual(lerPrazoEntrega('x'.repeat(150))!.length, 100);
});

teste('descrições das seções', () => {
  assert.strictEqual(lerDescricoesSecoes({ Mangueiras: ' Montadas e testadas ', Conexões: '  ', Outros: 5 }), '{"Mangueiras":"Montadas e testadas"}');
  assert.strictEqual(lerDescricoesSecoes({}), null);
  assert.strictEqual(lerDescricoesSecoes(['a']), null);
  assert.strictEqual(lerDescricoesSecoes('texto'), null);
  assert.deepStrictEqual(descricoesDoBanco('{"Mangueiras":"Montadas"}'), { Mangueiras: 'Montadas' });
  assert.deepStrictEqual(descricoesDoBanco('quebrado'), {});
  assert.deepStrictEqual(descricoesDoBanco(null), {});
});
