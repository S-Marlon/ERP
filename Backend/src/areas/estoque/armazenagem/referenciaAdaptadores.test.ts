import assert from 'assert';
import { classificar, ItemArmazenagem, montarEstante, montarPrateleira, PosicaoExistente, RegraMovel, restoDaSequencia, roscaPrincipal } from './armazenagem';
import { ehVagaDoCatalogo } from './catalogoReferencia';
import { FamiliaHylik } from './catalogoAdaptadores';
import { chaveDosLados, familiaDoItem, linhasDaFamilia, referenciasAdaptadores, tamanhoDaPeca, vagasDoCatalogo } from './referenciaAdaptadores';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const adaptador = (id: number, nome: string, lados: Array<[string, string]>): ItemArmazenagem => ({
  idItem: id, sku: `A${id}`, nome, categoria: null,
  atributos: lados.map(([r, v], i) => ({ codigo: `rosca_${r.toLowerCase()}${i ? '_2' : ''}`, nome: `Rosca ${r}${i ? ' 2' : ''}`, valor: v })),
});
const NIPLE: FamiliaHylik = {
  nome: 'Niple duplo JIC', roscas: ['JIC', 'JIC'], doItem: /^NIPLE DUPLO JIC/,
  itens: 'HAMJ04MJ04 7/16 7/16, HAMJ06MJ04 9/16 7/16, HAMJ06MJ06 9/16 9/16, HAMJ08MJ06 3/4 9/16, HAMJ08MJ08 3/4 3/4, HAMJ12MJ12 1.1/16 1.1/16',
};
const NPT_JIC: FamiliaHylik = {
  nome: 'Adaptador reto macho NPT × macho JIC', roscas: ['NPT', 'JIC'], doItem: /RETO MACHO NPT X MACHO JIC/,
  itens: 'HAMN04MJ06 1/4 9/16, HAMN06MJ06 3/8 9/16, HAMN08MJ08 1/2 3/4, HAMN6MJ6 3/8 9/16',
};
const TEE: FamiliaHylik = { nome: 'Tee macho JIC', roscas: ['JIC', 'JIC', 'JIC'], doItem: /^TEE MACHO JIC(?! COM)/, itens: 'HAMJ04MJ04MJ04 7/16 7/16 7/16, HAMJ06MJ06MJ06 9/16 9/16 9/16' };

const loja = [
  adaptador(1, 'NIPLE DUPLO JIC - 9/16"-18 X 9/16"-18', [['JIC', '9/16"-18'], ['JIC', '9/16"-18']]),
  adaptador(2, 'NIPLE DUPLO JIC - 3/4"-16 X 3/4"-16', [['JIC', '3/4"-16'], ['JIC', '3/4"-16']]),
  adaptador(3, 'ADAPTADOR RETO MACHO NPT X MACHO JIC - 3/8"-18 X 9/16"-18', [['NPT', '3/8"-18'], ['JIC', '9/16"-18']]),
  adaptador(4, 'TEE MACHO JIC - 9/16"-18', [['JIC', '9/16"-18']]),
].map(classificar);

teste('linhas do catálogo: pontas pela tabela, dash de cada rosca, chave sem a ordem', () => {
  const l = linhasDaFamilia(NPT_JIC);
  assert.deepStrictEqual(l[0].lados.map(x => [x.rosca, x.dash]), [['NPT', 4], ['JIC', 6]]);
  assert.deepStrictEqual([l[0].forma, l[0].tamanho, chaveDosLados(l[0].lados)], ['REDUCAO', 6, 'JIC:6|NPT:4']);
  assert.strictEqual(chaveDosLados(l[1].lados), chaveDosLados(l[3].lados));   // HAMN06MJ06 e HAMN6MJ6: o site repete a peça
  assert.strictEqual(linhasDaFamilia(NIPLE)[0].forma, 'RETO');
  assert.strictEqual(tamanhoDaPeca([{ dash: 116 }, { dash: 6 }]), 6);   // a ponta métrica não conta no tamanho
});

teste('filtro: só a família que a loja tem, todas as medidas dela que faltam', () => {
  const refs = referenciasAdaptadores(loja, [NIPLE, NPT_JIC, TEE, { ...NIPLE, nome: 'Outra', doItem: /^NADA/ }]);
  // niple: loja tem −6×−6 e −8×−8; entram todas as outras medidas da família (2026-12-21: não só a faixa da loja)
  assert.deepStrictEqual(refs.filter(r => r.familia === 'Niple duplo JIC').map(r => r.codigo), ['HAMJ04MJ04', 'HAMJ06MJ04', 'HAMJ08MJ06', 'HAMJ12MJ12']);
  // NPT × JIC: loja tem 3/8 × 9/16: faltam 1/4 × 9/16 e 1/2 × 3/4; o repetido com as pontas trocadas não volta
  assert.deepStrictEqual(refs.filter(r => r.familia === NPT_JIC.nome).map(r => r.codigo), ['HAMN04MJ06', 'HAMN08MJ08']);
  assert.deepStrictEqual(refs.filter(r => r.familia === 'Tee macho JIC').map(r => r.codigo), ['HAMJ04MJ04MJ04']);
  assert.strictEqual(familiaDoItem(loja[2], [NIPLE, NPT_JIC]), NPT_JIC.nome);
});

teste('vagas na estante e na prateleira: junto da família, logo depois do item da mesma medida', () => {
  const itens = loja.map(c => ({ ...c, familia: familiaDoItem(c, [NIPLE, NPT_JIC, TEE]) }));
  const vagas = vagasDoCatalogo(itens, [NIPLE, NPT_JIC]);
  assert.match(vagas[0].descricao, /^Hylik HAMJ04MJ04 · Niple duplo JIC 7\/16 × 7\/16 — a comprar$/);
  const estante: RegraMovel = { tipo: 'ESTANTE', rosca: 'JIC', conteudo: 'ADAPTADORES', exclusivo: true, ordemFormas: null };
  const grade: PosicaoExistente[] = [1, 2, 3].flatMap(linha => Array.from({ length: 4 }, (_, c) => ({ linha, coluna: c + 1, andar: 1, situacao: 'LIVRE' as const, idItem: null, idRecipiente: null })));
  const p = montarEstante(estante, itens, grade, vagas);
  const fila = (l: number) => p.posicoes.filter(x => x.linha === l && x.situacao !== 'LIVRE').sort((a, b) => a.coluna - b.coluna)
    .map(x => (x.idItem ? `item ${x.idItem}` : String(x.vagaDescricao).split(' ')[1]));
  // modelo por modelo (2026-12-21): os niples pela bitola, a vaga logo depois do item da mesma medida; os modelos
  // seguem um depois do outro, de linha em linha, sem buraco (o NPT × JIC continua na linha 2, o tee na 3)
  assert.deepStrictEqual(fila(1), ['HAMJ04MJ04', 'HAMJ06MJ04', 'item 1', 'HAMJ08MJ06']);
  assert.deepStrictEqual(fila(2), ['item 2', 'HAMJ12MJ12', 'HAMN04MJ06', 'item 3']);
  assert.deepStrictEqual(fila(3), ['HAMN08MJ08', 'item 4']);
  assert.deepStrictEqual(p.linhas.map(l => l.rotulo), ['Niple duplo JIC', 'Niple duplo JIC + Adaptador reto macho NPT × macho JIC', 'Adaptador reto macho NPT × macho JIC + Tee macho JIC']);
  assert.strictEqual(p.linhas[0].usadas, 1);   // a vaga não conta como item
  // sequência: a vaga que coube na primeira estante não vai para a seguinte
  const resto = restoDaSequencia([{ movel: estante, grade }], itens, vagas);
  assert.deepStrictEqual([resto.itens.length, resto.vagas.length], [0, 0]);
  const pequena = grade.slice(0, 4);   // uma linha só: o resto dos niples, o NPT × JIC e o tee seguem para a próxima estante
  const resto2 = restoDaSequencia([{ movel: estante, grade: pequena }], itens, vagas);
  assert.deepStrictEqual([resto2.itens.map(c => c.idItem).sort(), resto2.vagas.map(v => v.codigo)], [[2, 3, 4], ['HAMJ12MJ12', 'HAMN04MJ06', 'HAMN08MJ08']]);
  // prateleira: torre por modelo, vaga do catálogo como gaveta reservada
  const pr = montarPrateleira({ ...estante, tipo: 'PRATELEIRA', porTorre: 8 }, itens, [], null, [], vagas);
  assert.strictEqual(pr.posicoes.filter(x => x.situacao === 'RESERVADA').length, 6);
});

teste('linha nova e conversores: entram inteiros, o conversor vai para o JIC e a vaga é refeita pela montagem', () => {
  const todas = vagasDoCatalogo([]);   // loja sem nenhum item: só as famílias de linha nova
  const conv = todas.filter(v => v.descricao.startsWith('Conversor '));
  assert.strictEqual(conv.length, 54);
  assert.ok(conv.every(v => roscaPrincipal(v.lados) === 'JIC' && v.forma === 'RETO'));
  const orfs8 = conv.find(v => v.codigo === 'CV-ORFS-1316')!;
  assert.deepStrictEqual(orfs8.lados.map(l => [l.rosca, l.dash]), [['JIC', 8], ['ORFS', 8]]);
  assert.strictEqual(orfs8.descricao, 'Conversor CV-ORFS-1316 · Macho JIC × fêmea giratória ORFS 3/4 × 13/16 — a comprar');
  assert.ok(ehVagaDoCatalogo(orfs8.descricao));
  const principal = (v: { lados: Array<{ rosca: string }> }) => roscaPrincipal(v.lados)!;
  assert.strictEqual(todas.filter(v => principal(v).startsWith('SAE')).length, 36);   // os adaptadores de flange
  const din = todas.filter(v => principal(v).startsWith('DKO'));
  assert.strictEqual(din.length, 153);
  // o reto métrico DIN × macho BSP fica na DIN; a prateleira DIN vai pela rosca métrica (sem o limite de 2")
  assert.strictEqual(principal(din.find(v => v.codigo === 'HAUMA6M12MB004')!), 'DKO_L');
  const pr = montarPrateleira({ tipo: 'PRATELEIRA', rosca: 'DKO_L,DKO_S', conteudo: 'ADAPTADORES', exclusivo: true, ordemFormas: null, porTorre: 8 }, [], [], null, [], din);
  assert.strictEqual(pr.posicoes.length, 153);
  assert.deepStrictEqual(pr.linhas.slice(0, 2).map(l => l.rotulo), ['M12', 'M14']);
});
