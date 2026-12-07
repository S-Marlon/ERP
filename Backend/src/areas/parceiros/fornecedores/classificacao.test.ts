import assert from 'assert';
import { ehRegular, ErroClassificacao, lerClassificacao, motivoDispensaEcommerce, sugerirTornarRegular } from './classificacao';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('ler a classificação da tela', () => {
  assert.deepStrictEqual(lerClassificacao(''), { classificacao: 'REGULAR', canal: null });
  assert.deepStrictEqual(lerClassificacao('ocasional', 'Mercado Livre'), { classificacao: 'OCASIONAL', canal: null });
  assert.deepStrictEqual(lerClassificacao('e-commerce', ' Mercado Livre '), { classificacao: 'ECOMMERCE', canal: 'Mercado Livre' });
  assert.deepStrictEqual(lerClassificacao('ECOMMERCE', ''), { classificacao: 'ECOMMERCE', canal: null });
  assert.throws(() => lerClassificacao('vip'), ErroClassificacao);
});

teste('regular e sugestão de tornar regular', () => {
  assert.strictEqual(ehRegular(null), true);
  assert.strictEqual(ehRegular('REGULAR'), true);
  assert.strictEqual(ehRegular('OCASIONAL'), false);
  assert.strictEqual(sugerirTornarRegular('OCASIONAL', 2), false);
  assert.strictEqual(sugerirTornarRegular('ECOMMERCE', 3), true);
  assert.strictEqual(sugerirTornarRegular(null, 10), false);
});

teste('motivo da dispensa do e-commerce', () => {
  assert.strictEqual(motivoDispensaEcommerce('Mercado Livre'), 'Compra em e-commerce (Mercado Livre): paga no canal');
  assert.strictEqual(motivoDispensaEcommerce(null), 'Compra em e-commerce (loja virtual): paga no canal');
});
