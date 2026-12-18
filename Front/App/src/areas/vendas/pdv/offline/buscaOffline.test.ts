import assert from 'node:assert';
import { buscarClientesOffline, buscarItensOffline, casaBusca, ItemOffline, marcasOffline, PacoteOffline, regexMedidas } from './buscaOffline';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

const item = (id: number, nome: string, extra: Partial<ItemOffline> = {}): ItemOffline => ({
  id, name: nome, sku: `SKU-${id}`, category: '', categoryId: 10, brand: 'Hylik', unitOfMeasure: 'PC', salePrice: 10, minStock: 0, currentStock: 5,
  estoqueBase: 5, status: 'Ativo', idUnidadeVenda: 1, fatorConversao: 1, publicavel: true,
  unidades: [{ idUnidade: 1, sigla: 'PC', fator: 1, isBase: true, padraoPdv: true, permiteVenda: true, gtin: null, nomeExibicao: null, preco: 10, estoque: 5, faixas: [] }],
  busca: { skuRaiz: `IT-00${id}`, nomes: [nome], tags: [], gtins: [] }, ...extra,
});

const pacote: PacoteOffline = {
  geradoEm: '2026-12-16T12:00:00Z',
  categorias: [{ id: 10, nome: 'Terminais', pai: null }, { id: 11, nome: 'JIC', pai: 10 }, { id: 20, nome: 'Rolamentos', pai: null }],
  itens: [
    item(1, 'TERMINAL FÊMEA JIC 3/4"', { categoryId: 11, busca: { skuRaiz: 'IT-001', nomes: ['TERMINAL FÊMEA JIC 3/4"'], tags: ['hidraulica'], gtins: [] } }),
    item(2, 'ROLAMENTO 6205 | 25 mm x 52 mm x 15 mm', { categoryId: 20, brand: 'SKF', salePrice: 30, estoqueBase: 0, currentStock: 0 }),
    item(3, 'ROLAMENTO 6305 | 25 mm x 62 mm x 17 mm', { categoryId: 20, brand: 'SKF', status: 'Inativo' }),
    item(4, 'ABRAÇADEIRA', { publicavel: false }),
    item(5, 'MANGUEIRA R1 1/2"', {
      unidades: [
        { idUnidade: 1, sigla: 'M', fator: 1, isBase: true, padraoPdv: true, permiteVenda: true, gtin: null, nomeExibicao: null, preco: 20, estoque: 50, faixas: [] },
        { idUnidade: 9, sigla: 'RL', fator: 50, isBase: false, padraoPdv: false, permiteVenda: true, gtin: '7890000000001', nomeExibicao: null, preco: 900, estoque: 1, faixas: [] },
      ],
      busca: { skuRaiz: 'IT-005', nomes: ['MANGUEIRA R1 1/2"'], tags: [], gtins: ['7890000000001'] },
    }),
  ],
  clientes: [
    { id: 1, tipo: 'PF', nome: 'João da Silva', razaoSocial: null, documento: '123.456.789-09', telefone: '(35) 99999-1234' },
    { id: 2, tipo: 'PJ', nome: 'Poços Bombas', razaoSocial: 'POCOS BOMBAS LTDA', documento: '11.222.333/0001-81', telefone: null },
  ],
};

teste('busca: palavras em qualquer ordem, sem acento, SKU raiz e tag', () => {
  const ids = (t: string) => buscarItensOffline(pacote, { searchTerm: t, incluirNaoPublicaveis: true }).data.map(p => p.id);
  assert.deepStrictEqual(ids('jic femea'), [1]);
  assert.deepStrictEqual(ids('IT-005'), [5]);
  assert.deepStrictEqual(ids('hidraulica'), [1]);
  assert.deepStrictEqual(ids('rolamento'), [2, 3]);
});

teste('busca por medidas com espaço vazio (17 não casa com 117)', () => {
  assert.ok(regexMedidas('25 x x 15')!.test('rolamento 6205 | 25 mm x 52 mm x 15 mm'));
  assert.ok(casaBusca(pacote.itens[1], '25 mm x 52'));
  assert.ok(!casaBusca(pacote.itens[1], '25 x 62'));
  assert.strictEqual(regexMedidas('jic 3/4'), null);
});

teste('GTIN da embalagem: o item vem na unidade dela', () => {
  const r = buscarItensOffline(pacote, { searchTerm: '7890000000001' });
  assert.deepStrictEqual([r.data.length, r.data[0].unitOfMeasure, r.data[0].salePrice, r.data[0].currentStock], [1, 'RL', 900, 1]);
});

teste('filtros: categoria com as de baixo, marca, ativo, com estoque, publicável, página', () => {
  const ids = (f: object) => buscarItensOffline(pacote, f).data.map(p => p.id);
  assert.deepStrictEqual(ids({ category: '10', incluirNaoPublicaveis: true }), [4, 5, 1]);   // 10 e a JIC (11) embaixo dela
  assert.deepStrictEqual(ids({ category: 'JIC' }), [1]);
  assert.deepStrictEqual(ids({ brand: 'SKF' }), [2, 3]);
  assert.deepStrictEqual(ids({ brand: 'SKF', onlyActive: true }), [2]);
  assert.deepStrictEqual(ids({ brand: 'SKF', onlyInStock: true }), [3]);
  assert.ok(!ids({}).includes(4));                           // não publicável só com a opção
  const p = buscarItensOffline(pacote, { limit: 2, page: 2, incluirNaoPublicaveis: true });
  assert.deepStrictEqual([p.pagination.total, p.pagination.totalPages, p.data.length, p.pagination.hasPrevPage], [5, 3, 2, true]);
  assert.deepStrictEqual(ids({ sort: 'price_desc', brand: 'SKF' }), [2, 3]);
  // linha (filtro rápido): categorias de cima com as de baixo; várias somam
  assert.deepStrictEqual(ids({ linhas: [10] }), [5, 1]);
  assert.deepStrictEqual(ids({ linhas: [10, 20] }).sort(), [1, 2, 3, 5]);
  assert.deepStrictEqual(ids({ linhas: [20], brand: 'SKF', onlyActive: true }), [2]);
});

teste('clientes: nome sem acento, CPF e telefone pelos números', () => {
  assert.deepStrictEqual(buscarClientesOffline(pacote, 'joao').map(c => c.id), [1]);
  assert.deepStrictEqual(buscarClientesOffline(pacote, '9999').map(c => c.id), [1]);
  assert.deepStrictEqual(buscarClientesOffline(pacote, '11222333').map(c => c.id), [2]);
  assert.deepStrictEqual(buscarClientesOffline(pacote, 'pocos').map(c => c.id), [2]);
  assert.deepStrictEqual(marcasOffline(pacote), ['Hylik', 'SKF']);
});
