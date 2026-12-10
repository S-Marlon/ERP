import { aplicarBaixa, diasDeAtraso, distribuirRecebimento, estornarBaixa, faixasDeAtraso, pontualidade, situacaoDoCliente, gerarParcelas, ordemDeQuitacao, situacaoTitulo, validarCredito } from './receber';

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};
const falha = (fn: () => unknown, msg: string, trecho?: string) => {
  try { fn(); } catch (e) { if (trecho && !String((e as Error).message).includes(trecho)) throw new Error(`${msg}: ${(e as Error).message}`); return; }
  throw new Error(msg);
};
const hoje = new Date(2026, 9, 3); // 03/10/2026

// Critério da fase 2: R$ 300 em 3x -> 3 parcelas de 100, a cada 30 dias
let p = gerarParcelas(300, 3, hoje);
assert(p.length === 3 && p.every(x => x.valor === 100), 'três parcelas de 100');
assert(p[0].vencimento === '2026-11-02' && p[1].vencimento === '2026-12-02' && p[2].vencimento === '2027-01-01', `vencimentos ${p.map(x => x.vencimento)}`);
assert(p[2].parcela === 3 && p[2].totalParcelas === 3, 'numeração');

// Centavos que sobram vão na primeira; soma confere
p = gerarParcelas(100, 3, hoje, 15, '2026-10-10');
assert(p[0].valor === 33.34 && p[1].valor === 33.33 && p[2].valor === 33.33, `centavos ${p.map(x => x.valor)}`);
assert(p[0].vencimento === '2026-10-10' && p[1].vencimento === '2026-10-25', 'primeiro vencimento e intervalo');
assert(gerarParcelas(50, 1, hoje, 30, '2026-10-03')[0].vencimento === '2026-10-03', 'vencimento hoje é aceito');
falha(() => gerarParcelas(100, 0, hoje), 'zero parcelas');
falha(() => gerarParcelas(100, 2, hoje, 30, '2026-10-02'), 'vencimento no passado', 'antes de hoje');
falha(() => gerarParcelas(100, 2, hoje, 30, '2026-02-30'), 'data inválida');
falha(() => gerarParcelas(0, 2, hoje), 'valor zero');

// Crédito
validarCredito(null, 500, 1000);
validarCredito({ limite: null, bloqueado: false }, 500, 1000);
validarCredito({ limite: 1000, bloqueado: false }, 600, 400);
falha(() => validarCredito({ limite: 1000, bloqueado: false }, 600, 400.01), 'passa do limite', 'disponível R$ 400.00');
falha(() => validarCredito({ limite: null, bloqueado: true }, 0, 1, 'João'), 'bloqueado', 'João está bloqueado');

// Baixas
let b = aplicarBaixa(100, 0, 40, 'dinheiro', 'ABERTO');
assert(b.valorPago === 40 && b.status === 'ABERTO' && b.forma === 'DINHEIRO', 'baixa parcial');
b = aplicarBaixa(100, 40, 60, 'PIX', 'ABERTO');
assert(b.valorPago === 100 && b.status === 'PAGO', 'baixa quita');
falha(() => aplicarBaixa(100, 40, 60.01, 'PIX', 'ABERTO'), 'passa do saldo', 'saldo da parcela (R$ 60.00)');
falha(() => aplicarBaixa(100, 100, 1, 'PIX', 'PAGO'), 'parcela paga');
falha(() => aplicarBaixa(100, 0, 10, 'PRAZO', 'ABERTO'), 'prazo não quita prazo');
const e = estornarBaixa(100, 100, 60);
assert(e.valorPago === 40 && e.status === 'ABERTO', 'estorno reabre');

// Situação
assert(situacaoTitulo('ABERTO', '2026-10-02', hoje) === 'VENCIDO', 'vencido');
assert(situacaoTitulo('ABERTO', '2026-10-03', hoje) === 'VENCE_HOJE', 'vence hoje');
assert(situacaoTitulo('ABERTO', '2026-10-04', hoje) === 'A_VENCER', 'a vencer');
assert(situacaoTitulo('PAGO', '2026-01-01', hoje) === 'PAGO', 'pago');
assert(diasDeAtraso('2026-09-23', hoje) === 10 && diasDeAtraso('2026-10-10', hoje) === 0, 'dias de atraso');

// Conta do cliente: recebimento solto, mais antigas primeiro, sem prazo por último
const tits = [
  { idTitulo: 3, vencimento: null, saldo: 50 },
  { idTitulo: 2, vencimento: '2026-11-10', saldo: 30 },
  { idTitulo: 1, vencimento: '2026-10-01', saldo: 20 },
  { idTitulo: 4, vencimento: '2026-11-10', saldo: 0 },
];
assert(ordemDeQuitacao(tits).map(t => t.idTitulo).join() === '1,2,4,3', 'ordem de quitação');
let ab = distribuirRecebimento(tits, 35);
assert(JSON.stringify(ab) === JSON.stringify([{ idTitulo: 1, valor: 20, quita: true }, { idTitulo: 2, valor: 15, quita: false }]), 'abate as mais antigas');
ab = distribuirRecebimento(tits, 100);
assert(ab.length === 3 && ab.every(a => a.quita), 'quita tudo');
falha(() => distribuirRecebimento(tits, 100.01), 'acima da dívida', 'passa do que o cliente deve');
falha(() => distribuirRecebimento(tits, 0), 'zero', 'maior que zero');
assert(aplicarBaixa(100, 0, 10, 'SINAL', 'ABERTO', true).forma === 'SINAL', 'crédito do cliente na baixa');
falha(() => aplicarBaixa(100, 0, 10, 'SINAL', 'ABERTO'), 'crédito só pela conta');

console.log('receber: ok');

// Inadimplência
{
  const hoje = new Date(2026, 11, 10);
  const f = faixasDeAtraso([
    { vencimento: null, saldo: 5 }, { vencimento: '2026-12-10', saldo: 10 }, { vencimento: '2026-12-01', saldo: 20 },
    { vencimento: '2026-10-20', saldo: 30 }, { vencimento: '2026-09-20', saldo: 40 }, { vencimento: '2026-01-01', saldo: 50.5 },
    { vencimento: '2026-01-01', saldo: 0 },
  ], hoje);
  assert(JSON.stringify(f) === JSON.stringify({ semPrazo: 5, aVencer: 10, ate30: 20, ate60: 30, ate90: 40, mais90: 50.5, vencido: 140.5, maiorAtraso: 343 }), 'faixas de atraso');
  assert(situacaoDoCliente(0) === 'EM_DIA' && situacaoDoCliente(30) === 'ATRASADO' && situacaoDoCliente(31) === 'INADIMPLENTE', 'situação do cliente');
  const p = pontualidade([
    { vencimento: '2026-11-10', pagoEm: '2026-11-10' }, { vencimento: '2026-11-10', pagoEm: '2026-11-15' },
    { vencimento: '2026-10-10', pagoEm: '2026-10-25 10:00' }, { vencimento: null, pagoEm: '2026-10-01' }, { vencimento: '2026-10-01', pagoEm: null },
  ]);
  assert(JSON.stringify(p) === JSON.stringify({ parcelas: 3, emDia: 1, atrasadas: 2, mediaAtraso: 10, maiorAtraso: 15 }), 'pontualidade');
  console.log('inadimplência: ok');
}
