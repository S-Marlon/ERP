import assert from 'assert';
import { conclusaoDaConta, descricaoLinha, htmlConta, htmlPosicao } from './relatorioConta';
import type { ContaParceiro, PosicaoDono } from './consignacaoApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const sp = (s: string) => s.replace(/\s/g, ' ');

const parceiro = { id: 1, nome: 'Loja do Poço', cnpj: null, contato: null, chavePix: null, comissaoPct: 0.08, margemPadrao: 0.3, margemMinima: null, acertoFrequencia: 'MENSAL' as const, ativo: true, observacao: null };

teste('descrição de cada linha da conta', () => {
  assert.strictEqual(descricaoLinha({ tipo: 'TROCA', direcao: 'PARA_PARCEIRO' }, 'X'), 'Troca de dono: nosso → X');
  assert.strictEqual(descricaoLinha({ tipo: 'TROCA', direcao: 'DO_PARCEIRO' }, 'X'), 'Troca de dono: X → nosso');
  assert.strictEqual(descricaoLinha({ tipo: 'ENTREGA', direcao: 'PARA_PARCEIRO' }, 'X'), 'Entregue a X (saiu da nossa prateleira)');
  assert.strictEqual(descricaoLinha({ tipo: 'COMPRA', direcao: 'DO_PARCEIRO' }, 'X'), 'Comprado de X (entrou como nosso)');
  assert.strictEqual(descricaoLinha({ tipo: 'ACERTO', direcao: 'RECEBEMOS', forma: 'PIX' }, 'X'), 'X nos pagou (PIX)');
  assert.strictEqual(descricaoLinha({ tipo: 'ACERTO', direcao: 'PAGAMOS', forma: 'MERCADORIA' }, 'X'), 'Pagamos a X (mercadoria)');
});

teste('quem deve a quem', () => {
  assert.strictEqual(sp(conclusaoDaConta({ saldo: 799.5, aFavorDe: 'NOS' }, 'ATIMANG', 'X')), 'X deve R$ 799,50 a ATIMANG.');
  assert.strictEqual(sp(conclusaoDaConta({ saldo: -10, aFavorDe: 'PARCEIRO' }, 'ATIMANG', 'X')), 'ATIMANG deve R$ 10,00 a X.');
  assert.ok(conclusaoDaConta({ saldo: 0, aFavorDe: null }, 'A', 'X').includes('zerada'));
});

teste('impressões da conta e da posição', () => {
  const conta: ContaParceiro = {
    parceiro, passamos: 5000, recebemos: 3200.5, pagamos: 0, recebidoDele: 1000, saldo: 799.5, aFavorDe: 'NOS',
    linhas: [
      { chave: 'm1', data: '2026-11-28 09:00', origem: 'MOVIMENTO', tipo: 'ENTREGA', direcao: 'PARA_PARCEIRO', valor: 5000, valido: true, efeito: 5000, saldo: 5000,
        id: 1, observacao: 'bombas', operador: 'ADM', itens: [{ idItem: 3, sku: 'BB-1', nome: 'Bomba 1cv', unidade: 'PC', quantidade: 5, custoUnitario: 1000, valorTotal: 5000 }] },
      { chave: 'a1', data: '2026-11-30 10:00', origem: 'ACERTO', tipo: 'ACERTO', direcao: 'RECEBEMOS', valor: 1000, valido: true, efeito: -1000, saldo: 4000,
        id: 1, observacao: null, operador: 'ADM', forma: 'PIX' },
    ],
  };
  const h = htmlConta(conta, { nomeFantasia: 'ATIMANG' }, '30/11/2026');
  assert.ok(h.includes('Bomba 1cv') && h.includes('Loja do Poço nos pagou (PIX)') && sp(h).includes('Loja do Poço deve R$ 799,50 a ATIMANG.'));
  const pos: PosicaoDono = {
    parceiro, valorNosso: 300, valorParceiro: 5000,
    categorias: [{ categoria: 'Bombas', itens: 1, qtdNosso: 0, valorNosso: 0, qtdParceiro: 5, valorParceiro: 5000 }],
    itens: [{ idItem: 3, sku: 'BB-1', nome: 'Bomba 1cv', unidade: 'PC', idCategoria: 1, categoria: 'Bombas', total: 5, nosso: 0, doParceiro: 5, deTodosParceiros: 5,
      inconsistente: false, custoNosso: 0, custoParceiro: 1000, valorParceiro: 5000, valorNosso: 0 }],
  };
  const hp = htmlPosicao(pos, { nomeFantasia: 'ATIMANG' }, '30/11/2026');
  assert.ok(hp.includes('Bomba 1cv') && sp(hp).includes('R$ 5.000,00'));
});
