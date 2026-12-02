import assert from 'assert';
import { previaParcelas, somarMeses } from './previaParcelas';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const hoje = new Date(2026, 11, 2);

teste('prévia das parcelas (igual ao backend)', () => {
  // três cheques de 3.500 para todo dia 15
  assert.deepStrictEqual(previaParcelas(10500, 3, hoje, '2027-01-15', true).map(p => `${p.vencimento}=${p.valor}`),
    ['2027-01-15=3500', '2027-02-15=3500', '2027-03-15=3500']);
  // a cada 30 dias, como antes (escorrega)
  assert.deepStrictEqual(previaParcelas(300, 3, hoje, '2027-01-15', false).map(p => p.vencimento), ['2027-01-15', '2027-02-14', '2027-03-16']);
  // sobra dos centavos na 1ª; dia 31 vira o último dia do mês
  assert.deepStrictEqual(previaParcelas(100, 3, hoje, '2027-01-31', true).map(p => `${p.vencimento}=${p.valor}`), ['2027-01-31=33.34', '2027-02-28=33.33', '2027-03-31=33.33']);
  assert.strictEqual(previaParcelas(100, 1, hoje, null, true)[0].vencimento, '2027-01-02');
  assert.strictEqual(previaParcelas(100, 1, hoje, null, false)[0].vencimento, '2027-01-01');
  assert.deepStrictEqual(previaParcelas(0, 3, hoje, null, true), []);
  assert.strictEqual(somarMeses(new Date(2027, 0, 31), 1).getDate(), 28);
});
