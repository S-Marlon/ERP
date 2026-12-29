import assert from 'assert';
import { filtrarProdutos, ganhoPorUnidade, linhasDaContagem, recebePorUnidade, resumoDosProdutos } from './regrasMeusProdutos';
import type { ProdutoDoParceiro } from './portalApi';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const item = (x: Partial<ProdutoDoParceiro>): ProdutoDoParceiro => ({
  idItem: 1, sku: 'JS-001', nome: 'Bomba', unidade: 'un', categoria: 'Bombas', idCategoria: null, preco: 100, repasse: 92, custoCompra: 60, quantidade: 2, naPrateleira: 2, foto: null, ...x,
});

t('meus produtos: recebe e ganha por unidade', () => {
  assert.equal(recebePorUnidade(100, 0.08), 92);
  assert.equal(recebePorUnidade(15, 0.08), 13.8);
  assert.equal(ganhoPorUnidade(100, 60, 0.08), 32);
  assert.equal(ganhoPorUnidade(100, null, 0.08), null);
  assert.equal(ganhoPorUnidade(null, 60, 0.08), null);
});

t('meus produtos: busca sem acento e só com saldo', () => {
  const l = [item({ idItem: 1, nome: 'Conexão soldável' }), item({ idItem: 2, nome: 'Bomba', quantidade: 0 })];
  assert.deepEqual(filtrarProdutos(l, 'conexao', false).map(i => i.idItem), [1]);
  assert.deepEqual(filtrarProdutos(l, '', true).map(i => i.idItem), [1]);
  assert.deepEqual(filtrarProdutos(l, 'bombas', false).map(i => i.idItem), [1, 2]);
});

t('meus produtos: resumo arredonda por linha e ignora saldo negativo', () => {
  const r = resumoDosProdutos([item({ quantidade: 3, custoCompra: 0.333, preco: 1.115 }), item({ idItem: 2, quantidade: -1, preco: null })]);
  assert.deepEqual(r, { produtos: 2, comSaldo: 1, valorCusto: 1, valorVenda: 3.35, semPreco: 1 });
});

t('meus produtos: contagem só com as linhas digitadas', () => {
  assert.deepEqual(linhasDaContagem({ 1: 5, 2: null, 3: 0, 4: undefined }), [{ idItem: 1, quantidade: 5 }, { idItem: 3, quantidade: 0 }]);
});
