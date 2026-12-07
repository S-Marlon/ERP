import assert from 'assert';
import { aplicarDestinoNasLinhas, aplicarEntradaRapida, contarLinhas, escolhasIniciais, situacaoDaLinha } from './entradaRapida';
import { lerPredefinicoes, resumoPredefinicoes, temPredefinicao, tipoDoDestino } from '../fila/predefinicoes';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

// Cadastro falso: marca o rascunho com o tipo
const cadastrar = (item: any, tipo: string) => ({
  mapeamento: { mode: 'DRAFT', draftIdentity: { tipo_recurso: tipo, nome_interno: item.descricao } },
  skuSugerido: `LINHA-${item.nItem}`, nomeItemSugerido: item.descricao, mappedId: `LINHA-${item.nItem}`,
});

const semVinculo = { tempId: 'a', nItem: 1, descricao: 'CADEIRA', quantidade: 4, receivedQuantity: 4, tipoRecurso: 'PRODUTO', isConfirmed: false };
const vinculadoVenda = { tempId: 'b', nItem: 2, descricao: 'GRAXA', quantidade: 2, receivedQuantity: 2, tipoRecurso: 'PRODUTO', produtoIdSistema: 10, mappedId: 10, mapeamento: { mode: 'EXISTING_DIRECT' } };
const vinculadoConsumo = { tempId: 'c', nItem: 3, descricao: 'PAPEL', quantidade: 10, receivedQuantity: 10, tipoRecurso: 'CONSUMO', produtoIdSistema: 11, mappedId: 11, mapeamento: { mode: 'EXISTING_DIRECT' } };

teste('situação das linhas', () => {
  assert.strictEqual(situacaoDaLinha(semVinculo), 'NOVO');
  assert.strictEqual(situacaoDaLinha(vinculadoVenda), 'PRODUTO_VENDA');
  assert.strictEqual(situacaoDaLinha(vinculadoConsumo), 'CADASTRADO');
  assert.deepStrictEqual(contarLinhas([semVinculo, vinculadoVenda, vinculadoConsumo]), { rapidas: 2, produtoVenda: 1 });
});

teste('pré-definição da fila cadastra só as linhas sem vínculo', () => {
  const r = aplicarDestinoNasLinhas([semVinculo, vinculadoVenda], 'PATRIMONIO', cadastrar);
  assert.strictEqual(r.aplicadas, 1);
  assert.strictEqual(r.itens[0].tipoRecurso, 'ATIVO');
  assert.strictEqual(r.itens[0].mapeamento.draftIdentity.tipo_recurso, 'ATIVO');
  assert.strictEqual(r.itens[0].isConfirmed, false);
  assert.strictEqual(r.itens[1], vinculadoVenda);
});

teste('escolhas iniciais e entrada rápida', () => {
  const itens = [semVinculo, vinculadoVenda, vinculadoConsumo];
  const e = escolhasIniciais(itens, 'PATRIMONIO');
  assert.deepStrictEqual(Object.keys(e), ['a', 'c']);
  assert.strictEqual(e.c.destino, 'ALMOXARIFADO');
  e.a = { destino: 'ALMOXARIFADO', recebida: 3, conferido: true };
  const r = aplicarEntradaRapida(itens, e, cadastrar);
  assert.strictEqual(r.changed.length, 2);
  const a = r.itens[0];
  assert.strictEqual(a.tipoRecurso, 'CONSUMO');
  assert.strictEqual(a.receivedQuantity, 3);
  assert.strictEqual(a.difference, -1);
  assert.strictEqual(a.isConfirmed, true);
  assert.strictEqual(r.itens[1], vinculadoVenda);
  assert.strictEqual(r.itens[2].isConfirmed, true);
  assert.strictEqual(r.itens[2].mapeamento.mode, 'EXISTING_DIRECT');
});

teste('item novo com outro tipo é recadastrado; mesmo tipo mantém o cadastro', () => {
  const novo = { ...semVinculo, ...cadastrar(semVinculo, 'ATIVO'), tipoRecurso: 'ATIVO', mapeamento: { mode: 'DRAFT', draftIdentity: { tipo_recurso: 'ATIVO', familia_id: 5 } } };
  const mesmo = aplicarEntradaRapida([novo], { a: { destino: 'PATRIMONIO', recebida: 4, conferido: true } }, cadastrar);
  assert.strictEqual(mesmo.itens[0].mapeamento.draftIdentity.familia_id, 5);
  const outro = aplicarEntradaRapida([novo], { a: { destino: 'ALMOXARIFADO', recebida: 4, conferido: true } }, cadastrar);
  assert.strictEqual(outro.itens[0].mapeamento.draftIdentity.tipo_recurso, 'CONSUMO');
});

teste('pré-definições da fila', () => {
  assert.strictEqual(tipoDoDestino('PATRIMONIO'), 'ATIVO');
  assert.strictEqual(tipoDoDestino('CONFERIR'), null);
  const p = lerPredefinicoes(JSON.stringify({ itens: 'ALMOXARIFADO', fornecedor: 'ECOMMERCE', canal: ' Mercado Livre ' }));
  assert.deepStrictEqual(p, { itens: 'ALMOXARIFADO', fornecedor: 'ECOMMERCE', canal: 'Mercado Livre' });
  assert.deepStrictEqual(resumoPredefinicoes(p), ['Itens: Almoxarifado', 'Fornecedor novo: e-commerce (Mercado Livre)']);
  assert.deepStrictEqual(lerPredefinicoes('lixo'), { itens: 'CONFERIR', fornecedor: 'PERGUNTAR', canal: null });
  assert.deepStrictEqual(lerPredefinicoes(JSON.stringify({ itens: 'X', fornecedor: 'OCASIONAL', canal: 'ML' })), { itens: 'CONFERIR', fornecedor: 'OCASIONAL', canal: null });
  assert.strictEqual(temPredefinicao(lerPredefinicoes(null)), false);
});
