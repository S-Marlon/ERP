import assert from 'assert';
import { itensDeOutroDono, lerAjustesParceiro, lerDadosItemParceiro, lerItemNovoParceiro, lerPrecosParceiro, proximoSkuParceiro, repasseDoPreco } from './portal';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const erro = (f: () => unknown, trecho: string) => {
  try { f(); } catch (e) { assert.ok((e as Error).message.includes(trecho), `esperava "${trecho}", veio ${(e as Error).message}`); return; }
  assert.fail(`esperava erro "${trecho}"`);
};

teste('parceiro: repasse acompanha o preço (comissão da loja sai do preço)', () => {
  assert.strictEqual(repasseDoPreco(100, 0.08), 92);
  assert.strictEqual(repasseDoPreco(15, 0.08), 13.8);
  assert.strictEqual(repasseDoPreco(10.99, 0.08), 10.1108);
});

teste('parceiro: preço e custo conferidos', () => {
  assert.deepStrictEqual(lerPrecosParceiro({ itens: [{ idItem: 5, preco: '15.555' }, { idItem: 6, custoCompra: 3.12345 }] }),
    [{ idItem: 5, preco: 15.56, custoCompra: null }, { idItem: 6, preco: null, custoCompra: 3.1235 }]);
  erro(() => lerPrecosParceiro({ itens: [] }), 'Nenhum item');
  erro(() => lerPrecosParceiro({ itens: [{ idItem: 5, preco: 0 }] }), 'maior que zero');
  erro(() => lerPrecosParceiro({ itens: [{ idItem: 5, custoCompra: -1 }] }), 'negativo');
  erro(() => lerPrecosParceiro({ itens: [{ idItem: 5 }] }), 'Informe o preço');
  erro(() => lerPrecosParceiro({ itens: [{ idItem: 5, preco: 1 }, { idItem: 5, preco: 2 }] }), 'mais de uma vez');
});

teste('parceiro: ajuste e contagem pedem motivo; contagem aceita zero', () => {
  assert.deepStrictEqual(lerAjustesParceiro({ motivo: ' quebrou ', itens: [{ idItem: 1, tipo: 'saida', quantidade: 2 }] }),
    { motivo: 'quebrou', contagem: false, itens: [{ idItem: 1, tipo: 'SAIDA', quantidade: 2 }] });
  assert.deepStrictEqual(lerAjustesParceiro({ motivo: 'Contagem de dezembro', contagem: true, itens: [{ idItem: 1, quantidade: 0 }] }).itens,
    [{ idItem: 1, tipo: 'CONTAGEM', quantidade: 0 }]);
  erro(() => lerAjustesParceiro({ motivo: '', itens: [{ idItem: 1, tipo: 'ENTRADA', quantidade: 1 }] }), 'motivo');
  erro(() => lerAjustesParceiro({ motivo: 'chegou', itens: [{ idItem: 1, tipo: 'ENTRADA', quantidade: 0 }] }), 'quantidade');
  erro(() => lerAjustesParceiro({ motivo: 'chegou', itens: [{ idItem: 1, tipo: 'TROCA', quantidade: 1 }] }), 'Escolha');
});

teste('parceiro: só os produtos dele', () => {
  assert.deepStrictEqual(itensDeOutroDono([1, 2, 3], new Set([1, 3])), [2]);
  assert.deepStrictEqual(itensDeOutroDono([1], new Set([1])), []);
});

teste('parceiro: SKU do item novo segue a sequência dele', () => {
  assert.strictEqual(proximoSkuParceiro(['JS-001', 'JS-214', 'VRV-BRASF-32', 'JS-009'], 'JS Poços'), 'JS-215');
  assert.strictEqual(proximoSkuParceiro(['JS-099'], 'JS Poços', new Set(['JS-100'])), 'JS-101');
  assert.strictEqual(proximoSkuParceiro([], 'Bombas Silva Ltda'), 'BSL-001');
  assert.strictEqual(proximoSkuParceiro(['AB-0007'], 'X'), 'AB-0008', 'mantém os dígitos');
});

teste('parceiro: item novo e dados do item', () => {
  const i = lerItemNovoParceiro({ nome: '  Bomba   submersa 1cv ', idUnidade: 1, preco: '1500', custoCompra: 900.123456, quantidade: 2 });
  assert.deepStrictEqual(i, { nome: 'Bomba submersa 1cv', idCategoria: null, idUnidade: 1, preco: 1500, custoCompra: 900.1235, quantidade: 2 });
  assert.strictEqual(lerItemNovoParceiro({ nome: 'Tubo', idUnidade: 8 }).quantidade, 0);
  erro(() => lerItemNovoParceiro({ nome: 'Tubo' }), 'unidade');
  erro(() => lerItemNovoParceiro({ nome: 'Tubo', idUnidade: 1, preco: 0 }), 'maior que zero');
  erro(() => lerItemNovoParceiro({ nome: 'Tubo', idUnidade: 1, quantidade: -1 }), 'negativa');
  erro(() => lerDadosItemParceiro({ nome: 'ab' }), 'nome');
  assert.strictEqual(lerDadosItemParceiro({ nome: 'Tubo', idCategoria: '55' }).idCategoria, 55);
});
