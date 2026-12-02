import assert from 'assert';
import { contaMetragem, contaSaldo, ehCheque } from './contaSaldoObra';
import type { FormaRecebimento, ParcelaObra, RecebimentoObra, ResumoCobranca } from './obrasApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const NOMES = { DINHEIRO: 'Dinheiro', PIX: 'PIX', DEBITO: 'Débito', CREDITO: 'Crédito', TRANSFERENCIA: 'Transferência', CHEQUE: 'Cheque', BOLETO: 'Boleto' } as Record<FormaRecebimento, string>;

teste('conta da metragem: contratado + excedente = perfurado', () => {
  assert.deepStrictEqual(contaMetragem(60, 120, 280), { contratadoM: 60, perfuradoM: 120, excedenteM: 60, valorExcedente: 16800, faltou: false });
  assert.strictEqual(contaMetragem(60, 120, null)!.valorExcedente, null, 'sem preço do metro, só os metros');
  assert.deepStrictEqual(contaMetragem(60, 55, 280), { contratadoM: 60, perfuradoM: 55, excedenteM: 0, valorExcedente: null, faltou: true });
  assert.strictEqual(contaMetragem(null, 120, 280), null);
});

const parcela = (p: Partial<ParcelaObra>): ParcelaObra => ({
  idParcela: 1, idObra: 5, tipo: 'SALDO', parcela: 1, totalParcelas: 1, descricao: null, vencimento: null, valor: 0, valorPago: 0, saldo: 0,
  status: 'ABERTO', situacao: 'A_VENCER', diasAtraso: 0, ...p,
});
const receb = (forma: FormaRecebimento, valor: number, estornado = false): RecebimentoObra => ({
  idRecebimento: 1, idParcela: 1, parcela: null, forma, valor, observacao: null, operador: 'ADM', em: '2026-12-02', estornadoEm: estornado ? '2026-12-02' : null, estornoMotivo: null,
});

teste('conta do saldo: obra, recebido por forma, cheques a compensar e o que falta', () => {
  // obra da Elevcom: 18.000 + 16.800 de excedente; sinal 10.000 no PIX; 3 cheques de 3.500 a compensar
  const resumo: ResumoCobranca = { contratado: 18000, adicionaisAprovados: 16800, adicionaisPendentes: 0, total: 34800, sinal: 10000, sinalPago: true, recebido: 10000, aReceber: 24800, parcelado: 20500, semParcela: 14300 };
  const parcelas = [
    parcela({ tipo: 'SINAL', valor: 10000, valorPago: 10000, saldo: 0, status: 'PAGO' }),
    ...[1, 2, 3].map(i => parcela({ parcela: i, totalParcelas: 3, descricao: `Obra 5 · saldo ${i}/3 · cheque nº 00012${i} Itaú`, valor: 3500, saldo: 3500 })),
  ];
  const s = contaSaldo(resumo, [receb('PIX', 10000), receb('DINHEIRO', 500, true)], parcelas, NOMES);
  assert.deepStrictEqual(s.recebidoPorForma, [{ rotulo: 'PIX', valor: 10000 }], 'estornado não conta');
  assert.deepStrictEqual(s.chequesACompensar, { valor: 10500, quantidade: 3 });
  assert.deepStrictEqual(s.outrasParcelas, { valor: 0, quantidade: 0 });
  assert.deepStrictEqual([s.valorObra, s.semParcela, s.falta, s.quitado], [34800, 14300, 24800, false]);
  // tudo pago
  const pago = contaSaldo({ ...resumo, recebido: 34800, aReceber: 0, semParcela: 0 }, [receb('PIX', 10000), receb('CHEQUE', 24800)], [], NOMES);
  assert.deepStrictEqual([pago.falta, pago.quitado, pago.excesso], [0, true, 0]);
  assert.deepStrictEqual(pago.recebidoPorForma.map(x => x.rotulo), ['Cheque', 'PIX'], 'a forma com mais valor primeiro');
  // recebeu a mais
  assert.strictEqual(contaSaldo({ ...resumo, recebido: 35000 }, [], [], NOMES).excesso, 200);
  assert.ok(ehCheque({ descricao: 'Obra 5 · saldo 1/3 · Cheque 12 BB' }) && !ehCheque({ descricao: 'Obra 5 · saldo' }));
});
