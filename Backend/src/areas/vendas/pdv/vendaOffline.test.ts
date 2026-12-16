import assert from 'node:assert';
import { lerVendaOffline, textoConferir } from './vendaOffline';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('venda offline: código UUID e hora local no formato do banco', () => {
  assert.strictEqual(lerVendaOffline({}), null);
  const agora = new Date(2026, 11, 16, 15, 0, 0);
  const v = lerVendaOffline({ offline: { codigo: '1B4E28BA-2FA1-11D2-883F-0016D3CCA427', feitaEm: new Date(2026, 11, 16, 14, 5, 9).toISOString() } }, agora);
  assert.deepStrictEqual(v, { codigo: '1b4e28ba-2fa1-11d2-883f-0016d3cca427', feitaEm: '2026-12-16 14:05:09' });
  // relógio adiantado: fica a hora de agora
  assert.strictEqual(lerVendaOffline({ offline: { codigo: '1b4e28ba-2fa1-11d2-883f-0016d3cca427', feitaEm: new Date(2026, 11, 17).toISOString() } }, agora)!.feitaEm, '2026-12-16 15:00:00');
  assert.throws(() => lerVendaOffline({ offline: { codigo: 'abc', feitaEm: agora.toISOString() } }), /código/);
  assert.throws(() => lerVendaOffline({ offline: { codigo: '1b4e28ba-2fa1-11d2-883f-0016d3cca427', feitaEm: 'ontem' } }), /hora/);
});

teste('o que conferir: sem repetir e cabendo em 255', () => {
  assert.strictEqual(textoConferir([]), null);
  assert.strictEqual(textoConferir(['Estoque negativo: X', ' ', 'Estoque negativo: X', 'Sem senha']), 'Estoque negativo: X | Sem senha');
  assert.strictEqual(textoConferir(['a'.repeat(300)])!.length, 255);
});
