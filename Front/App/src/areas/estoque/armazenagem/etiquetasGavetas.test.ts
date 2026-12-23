import assert from 'assert';
import { etiquetasDasGavetas, folhasNecessarias, htmlEtiquetasGavetas, MODELOS_FOLHA, problemaDaFolha } from './etiquetasGavetas';
import type { Gaveta } from './armazenagemApi';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const item = (linha: number, coluna: number, sku: string, rotulo: string, andar = 1): Gaveta => ({
  linha, coluna, andar, dash: 8, forma: 'REDUCAO', situacao: 'ITEM', idRecipiente: null,
  item: { idItem: linha * 100 + coluna, sku, nome: 'NIPLE', rotulo, forma: 'REDUCAO', tipo: 'ADAPTADOR', estoque: 1, lados: 'M×M' },
});
const vaga: Gaveta = { linha: 1, coluna: 2, andar: 1, dash: 8, forma: 'RETO', situacao: 'RESERVADA', idRecipiente: null, vagaDescricao: 'Hylik X — a comprar', item: null };

teste('etiquetas: só os itens, na ordem do endereço, com a medida do mapa', () => {
  const e = etiquetasDasGavetas([item(2, 1, 'B', 'RED 1/2×3/8'), vaga, item(1, 3, 'A', 'RED 3/4×1/2')], 'ESTANTE');
  assert.deepStrictEqual(e, [
    { medida: 'RED M×M 3/4×1/2', sku: 'A', endereco: 'L1 C3' },
    { medida: 'RED M×M 1/2×3/8', sku: 'B', endereco: 'L2 C1' },
  ]);
  assert.strictEqual(etiquetasDasGavetas([item(1, 1, 'A', 'X 1', 2)], 'PRATELEIRA')[0].endereco, 'L1 C1 A2');
});

teste('etiquetas: folhas, pular as já usadas e a posição de cada uma', () => {
  const f = MODELOS_FOLHA[0];   // 5 × 13 = 65
  assert.strictEqual(folhasNecessarias(65, f), 1);
  assert.strictEqual(folhasNecessarias(65, f, 1), 2);
  assert.strictEqual(folhasNecessarias(0, f, 3), 0);
  const html = htmlEtiquetasGavetas([{ medida: 'M <1>', sku: 'S', endereco: 'L1 C1' }], f, { pular: 6, deslocXmm: 1 });
  // a 7ª posição é a 2ª coluna da 2ª linha
  assert.ok(html.includes("left:46.3mm;top:31.9mm"));
  assert.ok(html.includes('M &lt;1&gt;') && (html.match(/class="f"/g) || []).length === 1);
});

teste('etiquetas: confere se a folha cabe no A4', () => {
  for (const m of MODELOS_FOLHA) assert.strictEqual(problemaDaFolha(m), null, m.id);
  assert.ok(problemaDaFolha({ ...MODELOS_FOLHA[0], colunas: 6 })?.includes('passam da folha'));
  assert.ok(problemaDaFolha({ ...MODELOS_FOLHA[0], passoHorizontalMm: 30 })?.includes('passo'));
});
