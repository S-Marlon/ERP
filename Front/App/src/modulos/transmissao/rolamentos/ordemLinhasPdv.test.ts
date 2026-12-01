import { codigoDoRolamento, linhaDoProduto, ordenarPorLinha, ProdutoLinha } from './ordemLinhasPdv';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`ordemLinhasPdv: ${msg}`); };
const p = (id: number, name: string, brand: string, categoryId = 66): ProdutoLinha => ({ id, name, brand, categoryId, sku: '' });

assert(codigoDoRolamento({ name: 'ROLAMENTO 6202-2RS/C3 | 15 mm x 35 mm x 11 mm | FAG' }) === '6202', '6202');
assert(codigoDoRolamento({ name: 'ROLAMENTO UC207-20 | 31,75 mm | GTOP-GBR' }) === 'UC207-20', 'UC207-20');
assert(codigoDoRolamento({ name: 'ROLAMENTO SS608-2RS | 8 mm | GTOP-GBR' }) === 'SS608', 'SS608');
assert(codigoDoRolamento({ name: 'Rolamento qualquer', sku: '6205-ZZ/GTOPGBR' }) === '6205', 'pelo SKU');
console.log('código do rolamento: ok');

const subs = new Set([66]);
const marcas = new Map<string, 1 | 2>([['FAG', 1], ['TIMKEN', 1], ['GTOP-GBR', 2]]);
const linha = (x: ProdutoLinha) => linhaDoProduto(x, subs, marcas);
assert(linha(p(1, 'X', 'FAG')) === 1 && linha(p(1, 'X', 'gtop-gbr')) === 2, 'linha pela marca');
assert(linha(p(1, 'X', 'GTOP-GBR', 80)) === null && linha(p(1, 'X', 'SEM')) === null, 'fora dos rolamentos ou marca sem linha');
console.log('linha do produto: ok');

// Busca "6202": a GTOP vinha antes (ordem por nome/preço); a FAG sobe para o começo do código
const lista = [
  p(1, 'CORREIA A-40', 'X', 90),
  p(2, 'ROLAMENTO 6202-2RS | GTOP-GBR', 'GTOP-GBR'),
  p(3, 'ROLAMENTO 6202-ZZ | GTOP-GBR', 'GTOP-GBR'),
  p(4, 'ROLAMENTO 6202-2RS/C3 | FAG', 'FAG'),
  p(5, 'ROLAMENTO 6203-ZZ | GTOP-GBR', 'GTOP-GBR'),
  p(6, 'ROLAMENTO 6203-2RS/C3 | FAG', 'FAG'),
];
assert(ordenarPorLinha(lista, linha).map(x => x.id).join() === '1,4,2,3,6,5', `ordem ${ordenarPorLinha(lista, linha).map(x => x.id)}`);
assert(ordenarPorLinha([lista[0], lista[2]], linha).map(x => x.id).join() === '1,3', 'nada a reordenar');
console.log('1ª linha primeiro: ok');
