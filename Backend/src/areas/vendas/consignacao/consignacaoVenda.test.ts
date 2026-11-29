import assert from 'assert';
import { consumirSaida, estornoDaParte, parteDoParceiro, precoMinimoParceiro, ratear, valorDosComponentes } from './consignacaoVenda';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('de quem sai: nosso primeiro, ou o parceiro dono da categoria primeiro', () => {
  const p = () => ({ total: 10, parceiros: [{ idParceiro: 7, quantidade: 6 }], primeiroParceiro: null as number | null });
  assert.deepStrictEqual(consumirSaida(p(), 3), [{ idParceiro: null, quantidade: 3 }]);
  assert.deepStrictEqual(consumirSaida(p(), 6), [{ idParceiro: null, quantidade: 4 }, { idParceiro: 7, quantidade: 2 }]);
  const dele = { ...p(), primeiroParceiro: 7 };
  assert.deepStrictEqual(consumirSaida(dele, 8), [{ idParceiro: 7, quantidade: 6 }, { idParceiro: null, quantidade: 2 }]);
  // o que sobrou vale para a próxima saída do mesmo item
  assert.deepStrictEqual(consumirSaida(dele, 2), [{ idParceiro: null, quantidade: 2 }]);
  // venda sem estoque: o que passa do físico fica como nosso
  assert.deepStrictEqual(consumirSaida({ total: 2, parceiros: [{ idParceiro: 7, quantidade: 2 }], primeiroParceiro: 7 }, 5),
    [{ idParceiro: 7, quantidade: 2 }, { idParceiro: null, quantidade: 3 }]);
  // sem parceiro: tudo nosso
  assert.deepStrictEqual(consumirSaida({ total: 5, parceiros: [], primeiroParceiro: null }, 1), [{ idParceiro: null, quantidade: 1 }]);
});

teste('rateio de frete e taxa pelas linhas e valor do kit pelos componentes', () => {
  assert.deepStrictEqual(ratear([100, 200, 0], 30), [10, 20, 0]);
  assert.deepStrictEqual(ratear([1, 1, 1], 10), [3.34, 3.33, 3.33]);
  assert.deepStrictEqual(ratear([], 10), []);
  assert.deepStrictEqual(ratear([0, 0], 10), [0, 0]);
  assert.deepStrictEqual(valorDosComponentes(150, [{ quantidade: 1, custo: 20 }, { quantidade: 2, custo: 20 }]), [50, 100]);
  assert.deepStrictEqual(valorDosComponentes(100, [{ quantidade: 1, custo: 0 }, { quantidade: 3, custo: 0 }]), [25, 75]);
});

teste('parte do parceiro: base que entrou, comissão 8% e repasse', () => {
  // item dele de R$ 5.000 no cartão com R$ 300 de taxa: base 4.700, comissão 376, repasse 4.324
  assert.deepStrictEqual(parteDoParceiro({ valor: 5000, frete: 0, taxa: 300, quantidadeSaida: 1, quantidadeParceiro: 1, comissaoPct: 0.08, custoUnitarioParceiro: 3000 }),
    { quantidade: 1, valorVenda: 5000, frete: 0, taxa: 300, baseComissao: 4700, comissaoPct: 0.08, comissao: 376, repasse: 4324, custoParceiro: 3000 });
  // saída mista: 2 de 5 eram dele; frete soma
  const p = parteDoParceiro({ valor: 1000, frete: 50, taxa: 20, quantidadeSaida: 5, quantidadeParceiro: 2, comissaoPct: 0.08, custoUnitarioParceiro: 100 });
  assert.deepStrictEqual([p.valorVenda, p.frete, p.taxa, p.baseComissao, p.comissao, p.repasse, p.custoParceiro], [400, 20, 8, 412, 32.96, 379.04, 200]);
});

teste('preço mínimo do parceiro', () => {
  assert.strictEqual(precoMinimoParceiro(85, 0.15), 100);
  assert.strictEqual(precoMinimoParceiro(85, null), null);
  assert.strictEqual(precoMinimoParceiro(0, 0.15), null);
});

teste('estorno da parte: volta primeiro para o parceiro, até o que resta dele', () => {
  const vendido = { quantidade: 4, valorVenda: 400, frete: 20, taxa: 8, baseComissao: 412, comissaoPct: 0.08, comissao: 32.96, repasse: 379.04, custoParceiro: 200 };
  // linha de 10 (4 eram dele); voltam 2: os 2 são dele
  const e = estornoDaParte(vendido, 4, 2)!;
  assert.deepStrictEqual([e.quantidade, e.valorVenda, e.baseComissao, e.comissao, e.repasse], [-2, -200, -206, -16.48, -189.52]);
  // voltam 7: só 4 eram dele (o resto é nosso)
  assert.strictEqual(estornoDaParte(vendido, 4, 7)!.quantidade, -4);
  // já houve estorno de 2: só os 2 que restam
  assert.strictEqual(estornoDaParte(vendido, 2, 10)!.quantidade, -2);
  assert.strictEqual(estornoDaParte(vendido, 0, 10), null);
});
