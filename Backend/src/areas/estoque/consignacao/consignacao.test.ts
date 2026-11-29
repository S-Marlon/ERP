import assert from 'assert';
import {
  compensacaoDasTrocas, custoMedioAposEntrada, donoDaCategoria, ErroConsignacao, juntarLinhas, lerParceiro, linhasDaTroca, partesDoItem,
} from './consignacao';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const erro = (fn: () => void, trecho: string) => assert.throws(fn, (e: any) => e instanceof ErroConsignacao && e.message.includes(trecho));

teste('cadastro do parceiro e acordo', () => {
  const p = lerParceiro({ nome: ' Loja do Poço ', cnpj: '11.222.333/0001-81', comissaoPct: 0.08, margemPadrao: 0.3, margemMinima: 0.15 });
  assert.deepStrictEqual([p.nome, p.cnpj, p.comissaoPct, p.margemPadrao, p.margemMinima, p.acertoFrequencia, p.ativo],
    ['Loja do Poço', '11222333000181', 0.08, 0.3, 0.15, 'MENSAL', true]);
  erro(() => lerParceiro({ nome: '', comissaoPct: 0.08 }), 'nome');
  erro(() => lerParceiro({ nome: 'X', cnpj: '11111111111111', comissaoPct: 0.08 }), 'CNPJ');
  erro(() => lerParceiro({ nome: 'X' }), 'comissão');
  erro(() => lerParceiro({ nome: 'X', comissaoPct: 0.8 }), 'Comissão');
  erro(() => lerParceiro({ nome: 'X', comissaoPct: 0.08, margemPadrao: 0.2, margemMinima: 0.3 }), 'mínima');
  erro(() => lerParceiro({ nome: 'X', comissaoPct: 0.08, acertoFrequencia: 'ANUAL' }), 'Frequência');
});

teste('dono da categoria: próprio, herdado da de cima ou nosso', () => {
  const arvore = [{ id: '1', pai: null }, { id: '2', pai: '1' }, { id: '3', pai: '2' }, { id: '9', pai: null }];
  const donos = new Map([['1', 7]]);
  assert.deepStrictEqual(donoDaCategoria(arvore, donos, 1), { idParceiro: 7, herdado: false, deCategoria: '1' });
  assert.deepStrictEqual(donoDaCategoria(arvore, donos, '3'), { idParceiro: 7, herdado: true, deCategoria: '1' });
  assert.deepStrictEqual(donoDaCategoria(arvore, donos, '9'), { idParceiro: null, herdado: false, deCategoria: null });
  assert.deepStrictEqual(donoDaCategoria(arvore, donos, null).idParceiro, null);
  // ciclo não trava
  assert.strictEqual(donoDaCategoria([{ id: 'a', pai: 'b' }, { id: 'b', pai: 'a' }], new Map(), 'a').idParceiro, null);
});

teste('partes do item: nosso = total − parceiros', () => {
  assert.deepStrictEqual(partesDoItem(8, [{ quantidade: 5 }]), { total: 8, doParceiro: 5, nosso: 3, inconsistente: false });
  assert.deepStrictEqual(partesDoItem(2, [{ quantidade: 5 }]), { total: 2, doParceiro: 5, nosso: 0, inconsistente: true });
  assert.strictEqual(partesDoItem(4, []).nosso, 4);
});

teste('custo médio do parceiro e linhas', () => {
  assert.strictEqual(custoMedioAposEntrada(0, 0, 10, 12.5), 12.5);
  assert.strictEqual(custoMedioAposEntrada(10, 10, 10, 20), 15);
  assert.deepStrictEqual(juntarLinhas([{ idItem: 1, quantidade: 2, custoUnitario: 5 }, { idItem: 1, quantidade: 3 }]),
    [{ idItem: 1, quantidade: 5, custoUnitario: 5 }]);
  erro(() => juntarLinhas([]), 'Sem itens');
  erro(() => juntarLinhas([{ idItem: 1, quantidade: 0 }]), 'maior que zero');
});

teste('troca de dono: pelo custo de quem entrega, sem passar do disponível', () => {
  const disp = new Map([[1, { nosso: 4, doParceiro: 2, custoNosso: 100, custoParceiro: 90, nome: 'Bomba 1cv' }]]);
  const para = linhasDaTroca('PARA_PARCEIRO', [{ idItem: 1, quantidade: 3 }], disp);
  assert.deepStrictEqual(para, { linhas: [{ idItem: 1, quantidade: 3, custoUnitario: 100, valorTotal: 300 }], valorTotal: 300 });
  const de = linhasDaTroca('DO_PARCEIRO', [{ idItem: 1, quantidade: 2 }], disp);
  assert.strictEqual(de.valorTotal, 180);
  erro(() => linhasDaTroca('DO_PARCEIRO', [{ idItem: 1, quantidade: 3 }], disp), 'Bomba 1cv: só há 2');
  erro(() => linhasDaTroca('PARA_PARCEIRO', [{ idItem: 2, quantidade: 1 }], disp), 'só há 0');
});

teste('compensação: passamos − recebemos', () => {
  assert.deepStrictEqual(compensacaoDasTrocas([
    { direcao: 'PARA_PARCEIRO', valorTotal: 5000 }, { direcao: 'DO_PARCEIRO', valorTotal: 3200.5 }, { direcao: 'DO_PARCEIRO', valorTotal: 999, status: 'ESTORNADA' },
  ]), { passamos: 5000, recebemos: 3200.5, diferenca: 1799.5, aFavorDe: 'NOS' });
  assert.strictEqual(compensacaoDasTrocas([{ direcao: 'DO_PARCEIRO', valorTotal: 10 }]).aFavorDe, 'PARCEIRO');
  assert.strictEqual(compensacaoDasTrocas([]).aFavorDe, null);
});
