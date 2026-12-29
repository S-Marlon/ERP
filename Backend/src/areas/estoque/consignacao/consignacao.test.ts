import assert from 'assert';
import {
  conferirTipoTroca, custoMedioAposEntrada, dividirAjuste, dadosDoXmlParaDono, sugerirDonoDaNota, donoDaCategoria, donoDoItem, ErroConsignacao, extratoDaConta, juntarLinhas, lerAcerto, lerParceiro, linhasDaTroca,
  partesDoItem, periodoDaPrestacao, posicaoPorCategoria, recebedorDoPagamento, recebidosPeloParceiro, repassesDasVendas,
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

teste('tipo do movimento: troca, entrega (nosso → ele) e compra (dele → nosso, com o custo dele)', () => {
  assert.strictEqual(conferirTipoTroca(undefined, 'PARA_PARCEIRO'), 'TROCA');
  assert.strictEqual(conferirTipoTroca('entrega', 'PARA_PARCEIRO'), 'ENTREGA');
  erro(() => conferirTipoTroca('ENTREGA', 'DO_PARCEIRO'), 'entrega');
  erro(() => conferirTipoTroca('COMPRA', 'PARA_PARCEIRO'), 'compra');
  erro(() => conferirTipoTroca('DOACAO', 'PARA_PARCEIRO'), 'Tipo');
  const disp = new Map([[1, { nosso: 0, doParceiro: 0, custoNosso: 0, custoParceiro: 0, nome: 'Óleo 68' }]]);
  assert.strictEqual(linhasDaTroca('DO_PARCEIRO', [{ idItem: 1, quantidade: 20, custoUnitario: 30 }], disp, 'COMPRA').valorTotal, 600);
  erro(() => linhasDaTroca('DO_PARCEIRO', [{ idItem: 1, quantidade: 20 }], disp, 'COMPRA'), 'Óleo 68: informe o custo');
  erro(() => linhasDaTroca('PARA_PARCEIRO', [{ idItem: 1, quantidade: 1 }], disp, 'ENTREGA'), 'só há 0');
});

teste('pagamento entre as lojas', () => {
  assert.deepStrictEqual(lerAcerto({ data: '2026-11-30', direcao: 'recebemos', valor: '150.456', forma: 'pix' }),
    { data: '2026-11-30', direcao: 'RECEBEMOS', valor: 150.46, forma: 'PIX', observacao: null });
  erro(() => lerAcerto({ data: '30/11/2026', direcao: 'PAGAMOS', valor: 1 }), 'data');
  erro(() => lerAcerto({ data: '2026-11-30', direcao: 'X', valor: 1 }), 'quem pagou');
  erro(() => lerAcerto({ data: '2026-11-30', direcao: 'PAGAMOS', valor: 0 }), 'valor');
});

teste('conta com o parceiro: extrato em ordem de data e saldo (positivo = ele nos deve)', () => {
  const l = (chave: string, data: string, origem: 'MOVIMENTO' | 'ACERTO', direcao: string, valor: number, valido = true) =>
    ({ chave, data, origem, tipo: origem === 'ACERTO' ? 'ACERTO' : 'TROCA', direcao, valor, valido });
  const e = extratoDaConta([
    l('m2', '2026-11-29 10:00', 'MOVIMENTO', 'DO_PARCEIRO', 3200.5),
    l('m1', '2026-11-28 09:00', 'MOVIMENTO', 'PARA_PARCEIRO', 5000),
    l('a1', '2026-11-30', 'ACERTO', 'RECEBEMOS', 1000),
    l('a2', '2026-11-30', 'ACERTO', 'PAGAMOS', 999, false),
  ]);
  assert.deepStrictEqual(e.linhas.map(x => [x.chave, x.efeito, x.saldo]), [['m1', 5000, 5000], ['m2', -3200.5, 1799.5], ['a1', -1000, 799.5], ['a2', 0, 799.5]]);
  assert.deepStrictEqual([e.passamos, e.recebemos, e.pagamos, e.recebidoDele, e.saldo, e.aFavorDe], [5000, 3200.5, 0, 1000, 799.5, 'NOS']);
  assert.strictEqual(extratoDaConta([l('a', '2026-11-30', 'ACERTO', 'RECEBEMOS', 10)]).aFavorDe, 'PARCEIRO');
  assert.strictEqual(extratoDaConta([]).aFavorDe, null);
});

teste('posição por dono, por categoria', () => {
  const p = posicaoPorCategoria([
    { categoria: 'Bombas', nosso: 0, doParceiro: 5, custoNosso: 900, custoParceiro: 1000 },
    { categoria: 'Óleos', nosso: 10, doParceiro: 0, custoNosso: 30, custoParceiro: 0 },
    { categoria: 'Óleos', nosso: -2, doParceiro: 1, custoNosso: 30, custoParceiro: 28 },
    { categoria: null, nosso: 1, doParceiro: 0, custoNosso: 5, custoParceiro: 0 },
  ]);
  assert.deepStrictEqual(p.categorias.map(g => [g.categoria, g.itens, g.qtdNosso, g.valorNosso, g.qtdParceiro, g.valorParceiro]),
    [['Bombas', 1, 0, 0, 5, 5000], ['Óleos', 2, 10, 300, 1, 28], ['Sem categoria', 1, 1, 5, 0, 0]]);
  assert.deepStrictEqual([p.valorNosso, p.valorParceiro], [305, 5028]);
});

teste('dono da nota de entrada: XML e sugestão', () => {
  const xml = '<NFe><emit><CNPJ>11111111000111</CNPJ></emit><dest><CNPJ>11222333000181</CNPJ><xNome>Loja</xNome></dest>'
    + '<det><prod><CFOP>5917</CFOP></prod></det><det><prod><CFOP>5102</CFOP></prod></det><det><prod><CFOP>5917</CFOP></prod></det></NFe>';
  assert.deepStrictEqual(dadosDoXmlParaDono(xml), { cnpjDestinatario: '11222333000181', cfops: ['5917', '5102'] });
  assert.deepStrictEqual(dadosDoXmlParaDono(null), { cnpjDestinatario: null, cfops: [] });
  const parceiros = [{ id: 7, nome: 'Loja do Poço', cnpj: '11222333000181', ativo: true }];
  const base = { cnpjDestinatario: null, cfops: [] as string[], donosDasLinhas: [] as Array<number | null>, parceiros };
  assert.strictEqual(sugerirDonoDaNota({ ...base, cnpjDestinatario: '11222333000181' })?.motivo, 'A nota foi emitida para o CNPJ de Loja do Poço.');
  assert.strictEqual(sugerirDonoDaNota({ ...base, cfops: ['5917'] })?.idParceiro, 7);
  assert.strictEqual(sugerirDonoDaNota({ ...base, cfops: ['5917'], parceiros: [...parceiros, { id: 8, nome: 'B', cnpj: null, ativo: true }] }), null);
  assert.strictEqual(sugerirDonoDaNota({ ...base, donosDasLinhas: [7, 7] })?.motivo, 'Todos os itens são de categorias de Loja do Poço.');
  assert.strictEqual(sugerirDonoDaNota({ ...base, donosDasLinhas: [7, null] }), null);
  assert.strictEqual(sugerirDonoDaNota({ ...base, cnpjDestinatario: '11222333000181', parceiros: [{ ...parceiros[0], ativo: false }] }), null);
});

teste('repasse das vendas: à vista no dia da venda, a prazo quando o cliente paga', () => {
  const r = repassesDasVendas([
    // à vista: repasse inteiro no dia
    { idVenda: 1, data: '2026-11-10 09:00', repasse: 92, total: 100, prazo: 0, recebimentos: [] },
    // metade a prazo: 46 no dia, 23 quando pagou a 1ª parcela (25 de 50), 23 pendentes
    { idVenda: 2, data: '2026-11-10 15:00', repasse: 92, total: 100, prazo: 50, recebimentos: [{ data: '2026-12-10', valor: 25 }] },
    // cancelada (repasse líquido zero): nada
    { idVenda: 3, data: '2026-11-11', repasse: 0, total: 100, prazo: 0, recebimentos: [] },
  ]);
  assert.deepStrictEqual(r.lancamentos.map(l => [l.dia, l.valor, l.vendas.length]), [['2026-11-10', 138, 2], ['2026-12-10', 23, 1]]);
  assert.strictEqual(r.pendente, 23);
});

teste('conta com as vendas: o repasse é dívida nossa com ele', () => {
  const e = extratoDaConta([
    { chave: 'm1', data: '2026-11-01 10:00', origem: 'MOVIMENTO', tipo: 'ENTREGA', direcao: 'PARA_PARCEIRO', valor: 500, valido: true },
    { chave: 'v1', data: '2026-11-10 23:59', origem: 'VENDA', tipo: 'REPASSE', direcao: 'REPASSE', valor: 138, valido: true },
  ]);
  assert.deepStrictEqual([e.repasses, e.saldo, e.aFavorDe], [138, 362, 'NOS']);
});

teste('ajuste com dono: falta do nosso primeiro, sobra de item só dele é dele, acerto do excesso', () => {
  const parc = (q: number) => [{ idParceiro: 7, quantidade: q }];
  // falta de 3 num item com 4 nossos e 5 dele: sai tudo do nosso
  assert.deepStrictEqual(dividirAjuste({ total: 9, parceiros: parc(5), tipo: 'SAIDA', quantidade: 3, contagem: true }),
    { acerto: [], pecas: [{ idParceiro: null, quantidade: 3 }] });
  // falta de 6: 4 nossos + 2 dele
  assert.deepStrictEqual(dividirAjuste({ total: 9, parceiros: parc(5), tipo: 'SAIDA', quantidade: 6, contagem: true }).pecas,
    [{ idParceiro: null, quantidade: 4 }, { idParceiro: 7, quantidade: 2 }]);
  // sobra numa contagem de item só dele: é dele; num item misto: nossa
  assert.deepStrictEqual(dividirAjuste({ total: 5, parceiros: parc(5), tipo: 'ENTRADA', quantidade: 1, contagem: true }).pecas, [{ idParceiro: 7, quantidade: 1 }]);
  assert.deepStrictEqual(dividirAjuste({ total: 9, parceiros: parc(5), tipo: 'ENTRADA', quantidade: 1, contagem: true }).pecas, [{ idParceiro: null, quantidade: 1 }]);
  // linha do parceiro (pela categoria ou marcada no item): a sobra da contagem é dele, mesmo sem saldo dele ou com parte nossa
  assert.deepStrictEqual(dividirAjuste({ total: 0, parceiros: [], tipo: 'ENTRADA', quantidade: 4, contagem: true, donoDaLinha: 4 }).pecas, [{ idParceiro: 4, quantidade: 4 }]);
  assert.deepStrictEqual(dividirAjuste({ total: 9, parceiros: parc(5), tipo: 'ENTRADA', quantidade: 1, contagem: true, donoDaLinha: 7 }).pecas, [{ idParceiro: 7, quantidade: 1 }]);
  assert.deepStrictEqual(dividirAjuste({ total: 0, parceiros: [], tipo: 'ENTRADA', quantidade: 4, contagem: false, donoDaLinha: 4 }).pecas, [{ idParceiro: null, quantidade: 4 }]);
  // entrada manual (não é contagem): nossa
  assert.deepStrictEqual(dividirAjuste({ total: 5, parceiros: parc(5), tipo: 'ENTRADA', quantidade: 1, contagem: false }).pecas, [{ idParceiro: null, quantidade: 1 }]);
  // contagem com a parte dele acima do físico (2 na prateleira, ele com 5): acerta 3 dele; a falta de 1 sai dele (nada nosso)
  assert.deepStrictEqual(dividirAjuste({ total: 2, parceiros: parc(5), tipo: 'SAIDA', quantidade: 1, contagem: true }),
    { acerto: [{ idParceiro: 7, quantidade: 3 }], pecas: [{ idParceiro: 7, quantidade: 1 }] });
  // consumo interno só do nosso
  erro(() => dividirAjuste({ total: 9, parceiros: parc(5), tipo: 'SAIDA', quantidade: 5, contagem: false, somenteNosso: true }), 'Só 4 é nosso');
});

teste('dono do item: marcado no item vence a categoria; sem nada é nosso', () => {
  const arvore = [{ id: '1', pai: null }, { id: '2', pai: '1' }, { id: '9', pai: null }];
  const donos = new Map([['1', 7]]);
  assert.deepStrictEqual(donoDoItem(null, arvore, donos, 2), { idParceiro: 7, origem: 'CATEGORIA' });
  assert.deepStrictEqual(donoDoItem(4, arvore, donos, 9), { idParceiro: 4, origem: 'ITEM' });
  assert.deepStrictEqual(donoDoItem(4, arvore, donos, 2), { idParceiro: 4, origem: 'ITEM' });
  assert.deepStrictEqual(donoDoItem(null, arvore, donos, 9), { idParceiro: null, origem: null });
  assert.deepStrictEqual(donoDoItem(undefined, arvore, donos, null), { idParceiro: null, origem: null });
});

teste('pagamento na conta do parceiro: só PIX, cartão ou transferência', () => {
  assert.strictEqual(recebedorDoPagamento('PIX', 4), 4);
  assert.strictEqual(recebedorDoPagamento('credito', '4'), 4);
  assert.strictEqual(recebedorDoPagamento('DINHEIRO', null), null);
  assert.strictEqual(recebedorDoPagamento('PIX', 0), null);
  erro(() => recebedorDoPagamento('DINHEIRO', 4), 'Só PIX');
  erro(() => recebedorDoPagamento('PRAZO', 4), 'Só PIX');
});

teste('conta: venda paga na conta do parceiro vira os 8% a nosso favor', () => {
  const rec = recebidosPeloParceiro([
    { idVenda: 10, dia: '2026-12-18 10:00', valor: 60 }, { idVenda: 10, dia: '2026-12-18 10:00', valor: 40 },
    { idVenda: 11, dia: '2026-12-19', valor: 50 }, { idVenda: 12, dia: '2026-12-19', valor: 0 },
  ]);
  assert.deepStrictEqual(rec, [
    { dia: '2026-12-18', valor: 100, vendas: [{ idVenda: 10, valor: 100 }] },
    { dia: '2026-12-19', valor: 50, vendas: [{ idVenda: 11, valor: 50 }] },
  ]);
  const l = (chave: string, data: string, origem: any, direcao: string, valor: number) => ({ chave, data, origem, tipo: origem, direcao, valor, valido: true });
  // venda de R$ 100 só de itens dele no PIX dele: recebido +100, repasse −92 → ele nos deve 8
  const so = extratoDaConta([l('r1', '2026-12-18 23:59', 'RECEBIDO', 'RECEBIDO', 100), l('v1', '2026-12-18 23:59', 'VENDA', 'REPASSE', 92)]);
  assert.deepStrictEqual([so.saldo, so.aFavorDe, so.recebidoPeloParceiro, so.repasses], [8, 'NOS', 100, 92]);
  // venda mista (R$ 100 dele + R$ 30 nossos) no PIX dele: ele nos deve 8 + 30
  assert.strictEqual(extratoDaConta([l('r1', '2026-12-18', 'RECEBIDO', 'RECEBIDO', 130), l('v1', '2026-12-18', 'VENDA', 'REPASSE', 92)]).saldo, 38);
  // na nossa conta: só o repasse → devemos 92
  assert.deepStrictEqual([extratoDaConta([l('v1', '2026-12-18', 'VENDA', 'REPASSE', 92)]).saldo], [-92]);
});

teste('período da prestação: semana ou mês', () => {
  assert.deepStrictEqual(periodoDaPrestacao({ inicio: '2026-12-14', fim: '2026-12-20' }, '2026-12-17'), { inicio: '2026-12-14', fim: '2026-12-20', mes: null });
  assert.deepStrictEqual(periodoDaPrestacao({ mes: '2026-02' }, '2026-12-17'), { inicio: '2026-02-01', fim: '2026-02-28', mes: '2026-02' });
  assert.deepStrictEqual(periodoDaPrestacao({}, '2026-12-17'), { inicio: '2026-12-01', fim: '2026-12-31', mes: '2026-12' });
  erro(() => periodoDaPrestacao({ inicio: '2026-12-20', fim: '2026-12-14' }, '2026-12-17'), 'antes do início');
});

teste('ajuste do próprio parceiro: entrada e saída só na parte dele', () => {
  const parc = [{ idParceiro: 7, quantidade: 5 }, { idParceiro: 8, quantidade: 2 }];
  // entrada: dele, mesmo com estoque nosso no item (antes ia para a loja)
  assert.deepStrictEqual(dividirAjuste({ total: 10, parceiros: parc, tipo: 'ENTRADA', quantidade: 4, contagem: false, doParceiro: 7 }),
    { acerto: [], pecas: [{ idParceiro: 7, quantidade: 4 }] });
  // entrada de quem ainda não tem saldo no item
  assert.deepStrictEqual(dividirAjuste({ total: 0, parceiros: [], tipo: 'ENTRADA', quantidade: 2, contagem: false, doParceiro: 9 }).pecas, [{ idParceiro: 9, quantidade: 2 }]);
  // saída: da parte dele (antes saía primeiro do nosso)
  assert.deepStrictEqual(dividirAjuste({ total: 10, parceiros: parc, tipo: 'SAIDA', quantidade: 3, contagem: false, doParceiro: 7 }).pecas, [{ idParceiro: 7, quantidade: 3 }]);
  assert.throws(() => dividirAjuste({ total: 10, parceiros: parc, tipo: 'SAIDA', quantidade: 6, contagem: false, doParceiro: 7 }), /Só 5/);
});
