import assert from 'assert';
import { htmlRecibo, mensagemCobranca, ordemDeQuitacao, previaAbatimento } from './contaClienteRegras';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

const tits = [
  { idTitulo: 3, vencimento: null, saldo: 50 },
  { idTitulo: 2, vencimento: '2026-11-10', saldo: 30 },
  { idTitulo: 1, vencimento: '2026-10-01', saldo: 20 },
];

teste('ordem: mais antiga primeiro, sem prazo por último', () => {
  assert.deepStrictEqual(ordemDeQuitacao(tits).map(t => t.idTitulo), [1, 2, 3]);
});

teste('prévia do abatimento', () => {
  assert.deepStrictEqual(previaAbatimento(tits, 35), [{ idTitulo: 1, valor: 20, quita: true }, { idTitulo: 2, valor: 15, quita: false }]);
  assert.strictEqual(previaAbatimento(tits, 0).length, 0);
  assert.strictEqual(previaAbatimento(tits, 500).reduce((a, x) => a + x.valor, 0), 100);
});

teste('recibo escapa o nome e mostra o crédito usado', () => {
  const h = htmlRecibo({ empresa: 'Loja', cliente: 'Zé <b>', data: '10/12/2026', operador: 'ADM', rotuloForma: f => f,
    linhas: [{ descricao: 'Venda 1', idVenda: 1, vencimento: null, forma: 'PIX', valor: 10, quitou: true }],
    recebido: 10, usadoCredito: 5, devidoAntes: 20, devidoDepois: 5 });
  assert.ok(h.includes('Zé &lt;b&gt;'));
  assert.ok(h.includes('do crédito que tinha na loja'));
});

teste('mensagem de cobrança', () => {
  const parcelas = [
    { descricao: 'Venda 10 - parcela 1/2', parcela: 1, totalParcelas: 2, vencimento: '2026-11-30', saldo: 100, diasAtraso: 10, codigoBarras: '23790123016000000005325000456704189280000010000' },
    { descricao: null, parcela: 2, totalParcelas: 2, vencimento: '2026-12-30', saldo: 50.5, diasAtraso: 0 },
  ];
  const m = mensagemCobranca({ empresa: 'Loja', cliente: 'Roger Silva', parcelas, hoje: '2026-12-10' });
  assert.ok(m.startsWith('Olá, Roger! Aqui é da Loja. Consta em aberto'));
  assert.ok(m.includes('venceu em 30/11/2026 (10 dias)'));
  assert.ok(m.includes('Boleto: 23790.12301 60000.000053 25000.456704 1 89280000010000'));
  assert.ok(m.includes('Total: R$ 100,00') && !m.includes('Parcela 2/2'));
  const lembrete = mensagemCobranca({ empresa: 'Loja', cliente: 'Roger', parcelas: [parcelas[1]], hoje: '2026-12-10' });
  assert.ok(lembrete.includes('lembrar') && lembrete.includes('Parcela 2/2: R$ 50,50, vence em 30/12/2026'));
});
