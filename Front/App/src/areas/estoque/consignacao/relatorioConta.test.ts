import assert from 'assert';
import { conclusaoDaConta, descricaoLinha, htmlConta, htmlPosicao, htmlPrestacao, nomeDoMes, nomeDoPeriodo } from './relatorioConta';
import type { ContaParceiro, PosicaoDono, PrestacaoContas } from './consignacaoApi';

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
    parceiro, passamos: 5000, recebemos: 3200.5, pagamos: 0, recebidoDele: 1000, repasses: 0, repassePendente: 0, recebidoPeloParceiro: 0, saldo: 799.5, aFavorDe: 'NOS',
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

teste('repasse na conta e prestação de contas do mês', () => {
  assert.strictEqual(descricaoLinha({ tipo: 'REPASSE', direcao: 'REPASSE' }, 'X'), 'Repasse das vendas de X (o que é dele do que entrou)');
  assert.strictEqual(nomeDoMes('2026-11'), 'novembro de 2026');
  const p: PrestacaoContas = {
    parceiro, mes: '2026-11', inicio: '2026-11-01', fim: '2026-11-30',
    vendas: {
      linhas: [
        { idVenda: 136, tipo: 'VENDA', quando: '2026-11-29 10:00', cliente: 'C', sku: 'BB-1', nome: 'Bomba 1cv', unidade: 'PC', quantidade: 1, valorVenda: 5000, frete: 0, taxa: 300, base: 4700, comissao: 376, repasse: 4324, custoParceiro: 3000 },
        { idVenda: 136, tipo: 'DEVOLUCAO', quando: '2026-11-30 10:00', cliente: 'C', sku: 'BB-1', nome: 'Bomba 1cv', unidade: 'PC', quantidade: -1, valorVenda: -5000, frete: 0, taxa: -300, base: -4700, comissao: -376, repasse: -4324, custoParceiro: -3000 },
      ],
      totais: { valorVenda: 0, frete: 0, taxa: 0, base: 0, comissao: 0, repasse: 0 },
    },
    repasse: { entrouNoMes: 0, pendenteAPrazo: 25.3 },
    recebidoPeloParceiro: { total: 0, vendas: [] },
    mercadoria: { recebida: [{ sku: 'BB-1', nome: 'Bomba 1cv', quantidade: 5, valor: 15000 }], devolvida: [], ajustes: [{ sku: 'BB-1', nome: 'Bomba 1cv', quantidade: -1, valor: -3000 }] },
    trocas: [], pagamentos: [], conta: { saldoInicio: 0, saldoFimDoMes: -75.9, saldoHoje: -75.9, aFavorDeHoje: 'PARCEIRO' },
    estoqueHoje: { itens: 1, quantidade: 4, valor: 12000 },
  };
  const h = sp(htmlPrestacao(p, { nomeFantasia: 'ATIMANG' }, '30/11/2026'));
  assert.ok(h.includes('PRESTAÇÃO DE CONTAS · NOVEMBRO DE 2026') && h.includes('(Devolução)') && h.includes('ATIMANG deve R$ 75,90 a Loja do Poço')
    && h.includes('R$ 25,30') && h.includes('Mercadoria dele que chegou') && h.includes('Diferenças de inventário'));
});

teste('prestação da semana com vendas pagas na conta dele', () => {
  assert.strictEqual(descricaoLinha({ tipo: 'RECEBIDO', direcao: 'RECEBIDO' }, 'X'), 'Vendas pagas na conta de X (ele recebeu o dinheiro todo)');
  assert.strictEqual(nomeDoPeriodo({ mes: null, inicio: '2026-12-14', fim: '2026-12-20' }), '14/12 a 20/12/2026');
  assert.strictEqual(nomeDoPeriodo({ mes: null, inicio: '2026-12-28', fim: '2027-01-03' }), '28/12/2026 a 03/01/2027');
  assert.strictEqual(nomeDoPeriodo({ mes: '2026-12', inicio: '2026-12-01', fim: '2026-12-31' }), 'dezembro de 2026');
  const p: PrestacaoContas = {
    parceiro, mes: null, inicio: '2026-12-14', fim: '2026-12-20',
    vendas: { linhas: [], totais: { valorVenda: 100, frete: 0, taxa: 0, base: 100, comissao: 8, repasse: 92 } },
    repasse: { entrouNoMes: 92, pendenteAPrazo: 0 },
    recebidoPeloParceiro: { total: 100, vendas: [{ dia: '2026-12-18', idVenda: 300, valor: 100 }] },
    mercadoria: { recebida: [], devolvida: [], ajustes: [] },
    trocas: [], pagamentos: [], conta: { saldoInicio: 0, saldoFimDoMes: 8, saldoHoje: 8, aFavorDeHoje: 'NOS' },
    estoqueHoje: { itens: 0, quantidade: 0, valor: 0 },
  };
  const h = sp(htmlPrestacao(p, { nomeFantasia: 'ATIMANG' }, '20/12/2026'));
  assert.ok(h.includes('PRESTAÇÃO DE CONTAS · 14/12 A 20/12/2026') && h.includes('Acerto do período: Loja do Poço deve R$ 8,00 a ATIMANG')
    && h.includes('Vendas pagas na conta de Loja do Poço') && h.includes('R$ 100,00'));
});
