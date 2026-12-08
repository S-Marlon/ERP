import assert from 'assert';
import { brl, brl0, brl4, brlOuTraco, dataBr, esc, hojeIso, pct, pct0 } from './formatar';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const sem = (t: string) => t.replace(/\s/g, ' '); // toLocaleString usa espaço fixo depois do R$

teste('dinheiro', () => {
  assert.strictEqual(sem(brl(1234.5)), 'R$ 1.234,50');
  assert.strictEqual(sem(brl(null)), 'R$ 0,00');
  assert.strictEqual(sem(brl(NaN)), 'R$ 0,00');
  assert.strictEqual(brlOuTraco(undefined), '—');
  assert.strictEqual(sem(brlOuTraco(0)), 'R$ 0,00');
  assert.strictEqual(sem(brl0(1234.5)), 'R$ 1.235');
  assert.strictEqual(sem(brl4(1.23456)), 'R$ 1,2346');
  assert.strictEqual(sem(brl4(2)), 'R$ 2,00');
});

teste('porcentagem', () => {
  assert.strictEqual(pct(0.1234), '12,3%');
  assert.strictEqual(pct(null), '—');
  assert.strictEqual(pct0(0.126), '13%');
  assert.strictEqual(pct0(undefined), '—');
});

teste('datas e HTML', () => {
  assert.match(hojeIso(), /^\d{4}-\d{2}-\d{2}$/);
  const d = new Date();
  assert.strictEqual(Number(hojeIso().slice(8, 10)), d.getDate());
  assert.strictEqual(dataBr('2026-12-08'), '08/12/2026');
  assert.strictEqual(dataBr('2026-12-08 10:30:00'), '08/12/2026');
  assert.strictEqual(dataBr(null), '—');
  assert.strictEqual(esc('<b>"A & B"</b>'), '&lt;b&gt;&quot;A &amp; B&quot;&lt;/b&gt;');
  assert.strictEqual(esc(null), '');
});
