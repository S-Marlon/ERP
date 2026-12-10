import assert from 'assert';
import { compararItens, descricaoAlteracao, exigeMotivo, resumoDiferenca, semDiferenca, type LinhaHistorico } from './historicoPedido';

const l = (idItem: number, quantidade: number, preco: number, nome = `Item ${idItem}`, idUnidade: number | null = null): LinhaHistorico =>
  ({ idItem, idUnidade, nome, quantidade, preco, total: Math.round(quantidade * preco * 100) / 100 });

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('sem mudança', () => {
  const d = compararItens([l(1, 2, 10), l(2, 1, 5)], [l(2, 1, 5), l(1, 2, 10)]);
  assert.ok(semDiferenca(d));
  assert.strictEqual(resumoDiferenca(d), '');
});

teste('incluído, removido e alterado', () => {
  const d = compararItens([l(1, 2, 10), l(2, 1, 5), l(3, 4, 1)], [l(1, 1, 10), l(3, 4, 0.9), l(4, 1, 7)]);
  assert.deepStrictEqual(d.incluidos.map(i => i.idItem), [4]);
  assert.deepStrictEqual(d.removidos.map(i => i.idItem), [2]);
  assert.deepStrictEqual(d.alterados.map(i => [i.idItem, i.quantidadeAntes, i.quantidadeDepois, i.precoAntes, i.precoDepois]), [[1, 2, 1, 10, 10], [3, 4, 4, 1, 0.9]]);
  assert.strictEqual(resumoDiferenca(d), '1 item incluído, 1 removido, 2 alterados');
});

teste('mesmo item em unidades diferentes são linhas diferentes', () => {
  const d = compararItens([l(1, 1, 10, 'Mangueira', 5)], [l(1, 1, 10, 'Mangueira', 6)]);
  assert.strictEqual(d.incluidos.length, 1);
  assert.strictEqual(d.removidos.length, 1);
});

teste('linhas repetidas do mesmo item se juntam', () => {
  const d = compararItens([l(1, 1, 10), l(1, 1, 10)], [l(1, 2, 10)]);
  assert.ok(semDiferenca(d));
});

teste('descrição com o total', () => {
  const d = compararItens([l(1, 2, 10)], [l(1, 1, 10)]);
  assert.strictEqual(descricaoAlteracao('Alterado', d, 20, 10), 'Alterado: 1 alterado · R$ 20,00 → R$ 10,00');
  assert.strictEqual(descricaoAlteracao('Renegociado', compararItens([], []), 5, 5), 'Renegociado: itens sem mudança');
});

teste('motivo só com dinheiro recebido e mudança', () => {
  const mudou = compararItens([l(1, 2, 10)], [l(1, 1, 10)]);
  const igual = compararItens([l(1, 2, 10)], [l(1, 2, 10)]);
  assert.strictEqual(exigeMotivo(0, mudou, 20, 10), false);
  assert.strictEqual(exigeMotivo(50, mudou, 20, 10), true);
  assert.strictEqual(exigeMotivo(50, igual, 20, 20), false);
});
