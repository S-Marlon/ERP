import assert from 'assert';
import { colaDoMovel, partesDaVaga } from './colaArmazenagem';
import type { Gaveta } from './armazenagemApi';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const item = (linha: number, coluna: number, sku: string, rotulo: string, andar = 1, foto: string | null = null): Gaveta => ({
  linha, coluna, andar, dash: 20, forma: 'RETO', situacao: 'ITEM', idRecipiente: null,
  item: { idItem: linha * 100 + coluna * 10 + andar, sku, nome: `NIPLE DUPLO JIC ${rotulo}`, rotulo: `R ${rotulo}`, forma: 'RETO', tipo: 'ADAPTADOR', estoque: 3, lados: 'M×M', foto },
});
const vaga = (linha: number, coluna: number, d: string): Gaveta => ({ linha, coluna, andar: 1, dash: 20, forma: 'RETO', situacao: 'RESERVADA', idRecipiente: null, vagaDescricao: d, item: null });
const movel = { nome: 'Estante adaptadores JIC', tipo: 'ESTANTE', rosca: 'JIC', lugar: null };

teste('cola: desenho na posição da estante, vaga com o código e a lista na ordem', () => {
  const html = colaDoMovel(movel, [item(3, 3, '210J-24-24', '1.7/8'), vaga(3, 2, 'Lenz ADMJMJ-24-20 · Niple duplo JIC 1.7/8 × 1.5/8 — a comprar'), item(3, 1, '210J-20-20', '1.5/8')]);
  // a linha 3 tem as colunas 1, 2 e 3 nessa ordem
  const a = html.indexOf('210J-20-20'), b = html.indexOf('Lenz ADMJMJ-24-20'), c = html.indexOf('210J-24-24');
  assert.ok(a > 0 && a < b && b < c);
  assert.ok(html.includes('L3 C2') && !html.includes('L3 C2 A1'), 'estante não tem andar');
  assert.ok(!html.includes('— a comprar'), 'a vaga mostra só o fornecedor e o código');
  assert.ok(html.includes('M×M') && html.includes('JIC · 2 itens · 1 vaga a comprar'));
  const lista = html.slice(html.indexOf('Na ordem da arrumação'));
  assert.ok(lista.indexOf('210J-20-20') < lista.indexOf('210J-24-24') && !lista.includes('ADMJMJ'), 'a lista só tem os itens, na ordem');
});

teste('cola: prateleira com a torre de cima para baixo, foto só quando pedir, texto escapado', () => {
  const g = [item(1, 1, 'B', 'b', 2, '/f.jpg'), item(1, 1, 'A', 'a<x>', 1)];
  const html = colaDoMovel({ nome: 'Prateleira', tipo: 'PRATELEIRA', rosca: null, lugar: 'Parede' }, g);
  assert.ok(html.indexOf('L1 C1 A1') < html.indexOf('L1 C1 A2'));
  assert.ok(html.includes('a&lt;x&gt;') && !html.includes('a<x>'));
  assert.ok(!html.includes('<img'));
  assert.ok(colaDoMovel(movel, g, { fotos: true }).includes('<img src="/f.jpg"'));
});

teste('cola: a vaga mostra o código e a medida', () => {
  assert.deepStrictEqual(partesDaVaga('Lenz ADMJMJ-24-20 · Niple duplo JIC 1.7/8 × 1.5/8 — a comprar'), { codigo: 'Lenz ADMJMJ-24-20', medida: '1.7/8 × 1.5/8' });
  assert.deepStrictEqual(partesDaVaga('NPT M/M 2 x 1.1/2 - a comprar'), { codigo: 'NPT M/M 2 x 1.1/2 - a comprar', medida: '' });
});
