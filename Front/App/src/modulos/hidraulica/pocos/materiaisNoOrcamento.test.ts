import assert from 'assert';
import { materiaisParaOrcamento, precoDeVenda } from './materiaisNoOrcamento';
import { linhaItem, type LinhaMaterialObra } from './obrasApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const linha = (x: Partial<LinhaMaterialObra>): LinhaMaterialObra => ({
  idLinha: 1, idObra: 9, idMaterial: 1, descricao: 'Material', unidade: 'un', categoria: 'OUTRO', qtdPrevista: 1, qtdUsada: null, custoUnitario: 0,
  totalPrevisto: 0, totalReal: null, precoVenda: null, idAdicional: null, adicionalSituacao: null, adicionalValor: null, observacao: null, ...x,
});

teste('materiais no orçamento: preço de venda (cadastro ou custo + margem)', () => {
  assert.deepStrictEqual(precoDeVenda({ precoVenda: 1200, custoUnitario: 600 }, 100), { valor: 1200, pelaMargem: false });
  assert.deepStrictEqual(precoDeVenda({ precoVenda: null, custoUnitario: 600 }, 100), { valor: 1200, pelaMargem: true });
  assert.deepStrictEqual(precoDeVenda({ precoVenda: 0, custoUnitario: 33.33 }, 50), { valor: 50, pelaMargem: true });
});

teste('materiais no orçamento: uma linha por material, sem o custo', () => {
  const r = materiaisParaOrcamento([
    linha({ descricao: 'Bomba submersa 1 CV', categoria: 'BOMBA', qtdPrevista: 1, qtdUsada: 1, custoUnitario: 600, precoVenda: 1200 }),
    linha({ descricao: 'Tubo geomecânico 6"', categoria: 'TUBO', unidade: 'm', qtdPrevista: 60, qtdUsada: 54, custoUnitario: 40 }),
    linha({ descricao: 'Cabo 4 mm', categoria: 'CABO', unidade: 'm', qtdPrevista: 70, custoUnitario: 5 }),
    linha({ descricao: 'Filtro', qtdPrevista: 0 }),
    linha({ descricao: 'Pré-filtro', custoUnitario: 80, idAdicional: 3, adicionalSituacao: 'APROVADO' }),
    linha({ descricao: 'Luva  6"', custoUnitario: 10 }),
  ], 100, [linhaItem({ grupo: 'MATERIAL', descricao: 'luva 6"', quantidade: 1, unidade: 'un', valorUnitario: 25, opcional: false })]);
  assert.deepStrictEqual(r.itens.map(i => [i.grupo, i.descricao, i.quantidade, i.unidade, i.valorUnitario, i.valorTotal]), [
    ['BOMBA', 'Bomba submersa 1 CV', 1, 'un', 1200, 1200],
    ['MATERIAL', 'Tubo geomecânico 6"', 54, 'm', 80, 4320],   // usado, não o previsto; custo 40 + 100%
    ['MATERIAL', 'Cabo 4 mm', 70, 'm', 10, 700],              // sem uso lançado: o previsto
  ]);
  assert.deepStrictEqual([r.pelaMargem, r.repetidos, r.cobradosAParte], [2, 1, 1]);
  assert.ok(r.itens.every(i => !('custoUnitario' in i)), 'o custo não vai para o orçamento');
});
