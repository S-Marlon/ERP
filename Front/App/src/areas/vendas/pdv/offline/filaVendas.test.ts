import assert from 'node:assert';
import { EntradaFila, ehMovimento, entradaMovimento, formasForaDoOffline, htmlViasFiado, novoCodigo, numeroOffline, ordemDeEnvio, pararEnvio } from './filaVendas';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('código único (UUID v4) e número do comprovante', () => {
  const a = novoCodigo(), b = novoCodigo();
  assert.ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(a) && a !== b);
  assert.strictEqual(numeroOffline('1b4e28ba-2fa1-41d2-883f-0016d3cca427'), 'OFF-1B4E28BA');
});

teste('formas sem conexão: sinal não', () => {
  assert.deepStrictEqual(formasForaDoOffline(['DINHEIRO', 'PIX', 'CREDITO', 'PRAZO']), []);
  assert.deepStrictEqual(formasForaDoOffline(['DINHEIRO', 'ADIANTAMENTO', 'ADIANTAMENTO']), ['ADIANTAMENTO']);
});

teste('envio: a mais antiga primeiro; para sem conexão ou caixa fechado, segue nos outros erros', () => {
  const e = (codigo: string, feitaEm: string) => ({ codigo, feitaEm } as EntradaFila);
  assert.deepStrictEqual(ordemDeEnvio([e('b', '2026-12-16T15:00:00Z'), e('a', '2026-12-16T14:00:00Z')]).map(x => x.codigo), ['a', 'b']);
  assert.ok(pararEnvio(0) && pararEnvio(503) && pararEnvio(409, 'CAIXA_FECHADO'));
  assert.ok(!pararEnvio(400) && !pararEnvio(409));
});

const dadosVia = () => ({
  numero: '1', feitaEm: '2026-12-16T14:00:00', operador: 'ADM', total: 10, valorFiado: 10, cliente: { nome: 'Ana' },
  itens: [{ codigo: 'X', nome: 'ITEM', quantidade: 1, unidade: 'UN', preco: 10 }],
});

teste('fiado: duas vias com assinatura e os itens (nota de offline só na venda sem conexão)', () => {
  const h = htmlViasFiado({
    numero: 'OFF-1B4E28BA', feitaEm: '2026-12-16T14:00:00', operador: 'ADM', total: 30, valorFiado: 30,
    cliente: { nome: 'João <Silva>', documento: '123.456.789-09', telefone: '(35) 99999-1234' },
    itens: [{ codigo: 'JIC-12', nome: 'TERMINAL JIC', quantidade: 2, unidade: 'PC', preco: 15 }],
  });
  assert.strictEqual(h.match(/Assinatura do cliente/g)!.length, 2);
  assert.ok(h.includes('1ª via · fica na loja') && h.includes('2ª via · cliente'));
  assert.ok(h.includes('João &lt;Silva&gt;') && h.includes('TERMINAL JIC') && h.includes('R$\u00a030,00'));
  assert.ok(!h.includes('sem conexão'));
  assert.ok(htmlViasFiado({ ...dadosVia(), offline: true }).includes('Feita sem conexão'));
});

teste('sangria/suprimento sem conexão entra na mesma fila, na ordem', () => {
  const m = entradaMovimento('SANGRIA', 50.456, '  depósito  ', 'Ana', '11111111-1111-4111-8111-111111111111', new Date('2026-12-18T10:00:00Z'));
  assert.deepStrictEqual([m.tipo, m.movimento, m.resumo.cliente, m.resumo.total, m.situacao], ['MOVIMENTO', { tipo: 'SANGRIA', valor: 50.46, motivo: 'depósito' }, 'Sangria', 50.46, 'PENDENTE']);
  assert.ok(ehMovimento(m));
  const venda = { codigo: 'v', feitaEm: '2026-12-18T09:00:00Z' } as EntradaFila;
  assert.ok(!ehMovimento(venda));                       // vendas guardadas antes não têm tipo
  assert.deepStrictEqual(ordemDeEnvio([m, venda]).map(e => e.codigo), ['v', m.codigo]);
});
