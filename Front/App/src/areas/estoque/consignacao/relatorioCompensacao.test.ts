import assert from 'assert';
import { htmlCompensacao, modeloCompensacao } from './relatorioCompensacao';
import type { Compensacao } from './consignacaoApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const sp = (s: string) => s.replace(/\s/g, ' ');

const parceiro = { id: 1, nome: 'Loja do Poço', cnpj: null, contato: null, chavePix: null, comissaoPct: 0.08, margemPadrao: 0.3, margemMinima: null, acertoFrequencia: 'MENSAL' as const, ativo: true, observacao: null };
const comp = (x: Partial<Compensacao>): Compensacao => ({
  parceiro, passamos: 5000, recebemos: 3200.5, diferenca: 1799.5, aFavorDe: 'NOS',
  trocas: [
    { id: 2, direcao: 'DO_PARCEIRO', valorTotal: 3200.5, observacao: null, status: 'CONCLUIDA', operador: 'ADM', criada: '2026-11-29 10:00',
      itens: [{ idItem: 9, sku: 'OL-68', nome: 'Óleo 68', unidade: 'LT', quantidade: 100, custoUnitario: 32.005, valorTotal: 3200.5 }] },
    { id: 1, direcao: 'PARA_PARCEIRO', valorTotal: 5000, observacao: null, status: 'CONCLUIDA', operador: 'ADM', criada: '2026-11-28 09:00',
      itens: [{ idItem: 3, sku: 'BB-1', nome: 'Bomba 1cv', unidade: 'PC', quantidade: 5, custoUnitario: 1000, valorTotal: 5000 }] },
    { id: 3, direcao: 'PARA_PARCEIRO', valorTotal: 99, observacao: null, status: 'ESTORNADA', operador: 'ADM', criada: '2026-11-29 11:00',
      itens: [{ idItem: 4, sku: 'X', nome: 'Estornada', unidade: 'PC', quantidade: 1, custoUnitario: 99, valorTotal: 99 }] },
  ],
  ...x,
});

teste('compensação: seções por direção, sem as estornadas, e quem deve a quem', () => {
  const m = modeloCompensacao(comp({}), 'ATIMANG');
  assert.deepStrictEqual(m.passamos.linhas.map(l => [l.troca, l.nome, l.quantidade]), [[1, 'Bomba 1cv', '5 PC']]);
  assert.deepStrictEqual(m.recebemos.linhas.map(l => [l.troca, l.data, l.nome]), [[2, '29/11/2026', 'Óleo 68']]);
  assert.strictEqual(sp(m.conclusao), 'Loja do Poço deve compensar R$ 1.799,50 a ATIMANG.');
  assert.strictEqual(sp(modeloCompensacao(comp({ diferenca: -10, aFavorDe: 'PARCEIRO' }), 'ATIMANG').conclusao), 'ATIMANG deve compensar R$ 10,00 a Loja do Poço.');
  assert.ok(modeloCompensacao(comp({ diferenca: 0, aFavorDe: null }), 'ATIMANG').conclusao.includes('nada a compensar'));
  const html = htmlCompensacao(comp({}), { nomeFantasia: 'ATIMANG' }, '29/11/2026');
  assert.ok(html.includes('Bomba 1cv') && html.includes('Óleo 68') && !html.includes('Estornada'));
});
