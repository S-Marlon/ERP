import assert from 'assert';
import { nomeSugerido, PagamentoDaNota, precisaAvisar, resumoDoPagamento, textoDestinatario } from './destinatarioNota';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const base: PagamentoDaNota = {
  destinatario: { tipo: 'CPF', documento: '12345678909', nome: 'FULANO' }, daLoja: false, origem: 'LOJA', nome: null,
  idParceiro: null, valorNota: 150, editavel: true, reembolso: null,
};

teste('quando avisar', () => {
  assert.strictEqual(precisaAvisar(base), true);
  assert.strictEqual(precisaAvisar({ ...base, daLoja: true }), false);
  assert.strictEqual(precisaAvisar({ ...base, daLoja: null }), false);
  assert.strictEqual(precisaAvisar({ ...base, daLoja: true, origem: 'SOCIO', nome: 'X' }), true);
  assert.strictEqual(precisaAvisar(null), false);
});

teste('textos', () => {
  assert.ok(textoDestinatario(base.destinatario).startsWith('CPF 123.456.789-09'));
  assert.strictEqual(textoDestinatario(null), 'sem destinatário');
  assert.strictEqual(resumoDoPagamento({ ...base, origem: 'SOCIO', nome: 'Marlon' }), 'Paga pelo sócio Marlon: aporte do sócio, sem conta a pagar.');
  const r = resumoDoPagamento({ ...base, origem: 'TERCEIRO', nome: 'João', reembolso: { idTitulo: 1, favorecido: 'João', valor: 150, vencimento: '2026-12-20', status: 'ABERTO' } });
  assert.ok(r.startsWith('Paga por João (terceiro): reembolso de R$'), r);
  assert.ok(r.endsWith('vence 20/12/2026.'), r);
  assert.strictEqual(nomeSugerido(base), 'FULANO');
  assert.strictEqual(nomeSugerido({ ...base, destinatario: { tipo: 'CNPJ', documento: '1', nome: 'EMPRESA' } }), '');
});
