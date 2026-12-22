import assert from 'assert';
import {
  aceitaItem, classificar, dashDaRosca, dashNoMovel, dashNominal, enderecoTexto, formaDoItem, ItemArmazenagem, medidaBase,
  montarEstante, montarPrateleira, ehMovelDeNivelUnico, ehBin5, ehBin8, ehGavetaGrande, furosDaTorreGrande, furosDoPlano, furosDosBins8, FUROS_PRATELEIRA, ordemDasFormas, linhaDoTerminal, ehMangueiraOuCapa, roscaPrincipal, restoDaSequencia, rotuloRosca, PosicaoExistente, polegadas, RegraMovel, rotuloDash, validarGrade, validarMovel, ehVolumoso, ficaNoMovelDoPar, ficaPelaBitola, ficaNoMovelSemLinha, ehMovelDeBitolasGrandes, vaiParaOsBins, ehMovelDeTampoes, ficaPeloTampao, cortarPelaEstante, formasQueJuntam, descricaoReferencia, ladosDoNome, modeloDoItem, modeloPeloNome, validarOrdemModelos,
  CaixaRolamento, lerCodigoRolamento, lerSeries, montarRolamentos, niveisRolamentos, rotuloNivelRolamentos,
} from './armazenagem';
import { ehVagaDoCatalogo, referenciasDaRosca } from './catalogoReferencia';
import { familiaDoItem, vagasDoCatalogo } from './referenciaAdaptadores';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const terminal = (id: number, nome: string, mang: string, rosca: string, valor: string, angulo = 'RETO'): ItemArmazenagem => ({
  idItem: id, sku: `T${id}`, nome, categoria: null, atributos: [
    { codigo: 'terminal_mangueira', nome: 'Mangueira', valor: mang },
    { codigo: `rosca_${rosca.toLowerCase()}`, nome: `Rosca ${rosca}`, valor },
    { codigo: 'terminal_angulo', nome: 'Ângulo', valor: angulo },
  ],
});
const adaptador = (id: number, nome: string, lados: Array<[string, string]>): ItemArmazenagem => ({
  idItem: id, sku: `A${id}`, nome, categoria: null,
  atributos: lados.map(([r, v], i) => ({ codigo: `rosca_${r.toLowerCase()}${i ? '_2' : ''}`, nome: `Rosca ${r}${i ? ' 2' : ''}`, valor: v })),
});

teste('medidas em polegadas', () => {
  assert.strictEqual(medidaBase('1.1/16"-12'), '1.1/16');
  assert.strictEqual(medidaBase('3/4"'), '3/4');
  assert.strictEqual(polegadas('1.1/16"-12'), 1.0625);
  assert.strictEqual(polegadas('2"'), 2);
  assert.strictEqual(polegadas('abc'), null);
});

teste('dash da mangueira e das roscas', () => {
  assert.strictEqual(dashNominal('3/8"'), 6);
  assert.strictEqual(dashNominal('1.1/4"'), 20);
  assert.strictEqual(dashNominal('2"'), 32);
  assert.strictEqual(dashDaRosca('JIC', '9/16"-18'), 6);
  assert.strictEqual(dashDaRosca('JIC', '1.5/16"-12'), 16);
  assert.strictEqual(dashDaRosca('ORB', '7/16"-20'), 4);
  assert.strictEqual(dashDaRosca('ORFS', '11/16"-16'), 6);
  assert.strictEqual(dashDaRosca('NPT', '1/2"-14'), 8);
  assert.strictEqual(dashDaRosca('BSP', '3/4"-14'), 12);
  assert.strictEqual(dashDaRosca('METRICA', 'M22x1.5'), 122);   // métrica: 100 + mm
  assert.strictEqual(rotuloDash(122), 'M22');
  assert.strictEqual(rotuloDash(6), '−6 · 3/8"');
  assert.strictEqual(rotuloDash(20), '−20 · 1.1/4"');
  assert.strictEqual(rotuloDash(null), 'sem medida');
});

teste('forma pelo nome', () => {
  assert.strictEqual(formaDoItem('TERMINAL PRENSÁVEL JIC 37° MACHO - 7/16"-20', 'TERMINAL', 'RETO', false), 'MACHO');
  assert.strictEqual(formaDoItem('TERMINAL PRENSÁVEL BSP 60° FÊMEA GIRATÓRIA RETA', 'TERMINAL', 'RETO', false), 'FEMEA_RETA');
  assert.strictEqual(formaDoItem('TERMINAL FÊMEA JIC 90°', 'TERMINAL', '90°', false), 'FEMEA_90');
  assert.strictEqual(formaDoItem('TERMINAL FÊMEA BSP 90° COMPACTO', 'TERMINAL', '90°', false), 'FEMEA_90_COMPACTA');
  assert.strictEqual(formaDoItem('TERMINAL FÊMEA JIC', 'TERMINAL', '45°', false), 'FEMEA_45');
  assert.strictEqual(formaDoItem('NIPLE DUPLO JIC - 7/16"-20 X 7/16"-20', 'ADAPTADOR', null, false), 'RETO');
  assert.strictEqual(formaDoItem('ADAPTADOR RETO MACHO JIC X FÊMEA JIC', 'ADAPTADOR', null, true), 'REDUCAO');
  assert.strictEqual(formaDoItem('BUCHA DE REDUÇÃO NPT', 'ADAPTADOR', null, false), 'REDUCAO');
  assert.strictEqual(formaDoItem('COTOVELO 90° MACHO JIC X MACHO JIC', 'ADAPTADOR', null, false), 'COTOVELO_90');
  assert.strictEqual(formaDoItem('COTOVELO 45° JIC', 'ADAPTADOR', null, false), 'COTOVELO_45');
  assert.strictEqual(formaDoItem('TEE JIC FÊMEA GIRATÓRIA CENTRAL', 'ADAPTADOR', null, false), 'TEE');
  assert.strictEqual(formaDoItem('BUJÃO JIC', 'ADAPTADOR', null, false), 'TAMPAO');
});

teste('classificar terminal e adaptador', () => {
  const t = classificar(terminal(1, 'TERMINAL PRENSÁVEL JIC 37° MACHO', '3/8"', 'JIC', '9/16"-18'));
  assert.strictEqual(t.tipo, 'TERMINAL');
  assert.strictEqual(t.dashMangueira, 6);
  assert.strictEqual(t.roscas[0].dash, 6);
  assert.strictEqual(t.rotulo, 'M 9/16');
  const a = classificar(adaptador(2, 'ADAPTADOR RETO MACHO ORB X MACHO JIC', [['ORB', '9/16"-18'], ['JIC', '3/4"-16']]));
  assert.strictEqual(a.tipo, 'ADAPTADOR');
  assert.strictEqual(a.forma, 'REDUCAO');
  assert.deepStrictEqual(a.roscas.map(r => r.rosca), ['ORB', 'JIC']);
  assert.strictEqual(a.rotulo, 'RED 9/16×3/4');
});

const prateleiraJic: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'JIC', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null };
const estanteJic: RegraMovel = { tipo: 'ESTANTE', rosca: 'JIC', conteudo: 'ADAPTADORES', exclusivo: true, ordemFormas: null };

teste('móvel exclusivo recusa outra rosca e outro conteúdo', () => {
  const bsp = classificar(terminal(3, 'TERMINAL FÊMEA BSP', '3/8"', 'BSP', '3/8"-19'));
  assert.deepStrictEqual(aceitaItem(prateleiraJic, bsp), { ok: false, motivo: 'o móvel é exclusivo de JIC' });
  const ad = classificar(adaptador(4, 'NIPLE DUPLO JIC', [['JIC', '9/16"-18'], ['JIC', '9/16"-18']]));
  assert.strictEqual(aceitaItem(prateleiraJic, ad).ok, false);
  assert.strictEqual(aceitaItem(estanteJic, ad).ok, true);
  // adaptador ORB x JIC entra na estante JIC (tem JIC de um lado)
  const orb = classificar(adaptador(5, 'ADAPTADOR RETO MACHO ORB X MACHO JIC', [['ORB', '7/16"-20'], ['JIC', '7/16"-20']]));
  assert.strictEqual(aceitaItem(estanteJic, orb).ok, true);
  assert.strictEqual(dashNoMovel(estanteJic, orb), 4);
  // redução: o lado maior da rosca do móvel
  const red = classificar(adaptador(6, 'ADAPTADOR RETO', [['JIC', '7/16"-20'], ['JIC', '9/16"-18']]));
  assert.strictEqual(dashNoMovel(estanteJic, red), 6);
});

teste('ordem das formas: padrão, gravada e o resto no fim', () => {
  assert.deepStrictEqual(ordemDasFormas(null, 'TERMINAIS').slice(0, 5), ['MACHO', 'MACHO_90', 'FEMEA_RETA', 'FEMEA_45', 'FEMEA_90']);
  assert.deepStrictEqual(ordemDasFormas('FEMEA_90,MACHO', 'TERMINAIS').slice(0, 2), ['FEMEA_90', 'MACHO']);
  assert.strictEqual(ordemDasFormas('FEMEA_90,MACHO', 'TERMINAIS').length, 19);
});

teste('prateleira: nível por bitola, torre por forma, gavetas pela mangueira e pela rosca', () => {
  const itens = [
    terminal(10, 'TERMINAL FÊMEA JIC 90°', '3/8"', 'JIC', '9/16"-18', '90°'),
    terminal(11, 'TERMINAL JIC MACHO', '3/8"', 'JIC', '9/16"-18'),
    terminal(12, 'TERMINAL FÊMEA JIC RETA', '3/8"', 'JIC', '3/4"-16'),
    terminal(13, 'TERMINAL JIC MACHO', '1/4"', 'JIC', '7/16"-20'),
    terminal(14, 'TERMINAL FÊMEA BSP', '1/4"', 'BSP', '1/4"-19'),
  ].map(classificar);
  const p = montarPrateleira(prateleiraJic, itens, []);
  const lugar = (id: number) => { const x = p.posicoes.find(q => q.idItem === id)!; return `${x.linha}.${x.coluna}.${x.andar}`; };
  assert.strictEqual(lugar(13), '1.1.1');            // #01 (1/4") em cima, torre do macho
  assert.strictEqual(lugar(11), '2.1.1');            // #02 (3/8"): torre do macho
  assert.strictEqual(lugar(12), '2.2.1');            // torre da fêmea reta
  assert.strictEqual(lugar(10), '2.3.1');            // torre da fêmea 90° (sem 45° nesta prateleira)
  assert.deepStrictEqual(p.sobras.map(s => s.idItem), [14]);   // BSP não entra na prateleira JIC
  assert.deepStrictEqual(p.linhas.map(l => l.rotulo), ['−4 · 1/4"', '−6 · 3/8"']);
  // com gavetas por torre: uma forma por torre enquanto couber nas torres do nível (não mistura macho e fêmea à toa)
  const emT = (plano: ReturnType<typeof montarPrateleira>) => (id: number) => { const q = plano.posicoes.find(x => x.idItem === id)!; return `${q.linha}.${q.coluna}.${q.andar}`; };
  assert.deepStrictEqual([11, 12, 10].map(emT(montarPrateleira({ ...prateleiraJic, porTorre: 3, porLinha: 5 }, itens, []))), ['2.1.1', '2.2.1', '2.3.1']);
  // o nível precisa de 3 torres e só tem 2: junta só uma forma, fêmea com fêmea (a 90° sobe na torre da reta; macho sozinho)
  assert.deepStrictEqual([11, 12, 10].map(emT(montarPrateleira({ ...prateleiraJic, porTorre: 3, porLinha: 2 }, itens, []))), ['2.1.1', '2.2.1', '2.2.2']);
  // só 1 torre: junta as três
  assert.deepStrictEqual([11, 12, 10].map(emT(montarPrateleira({ ...prateleiraJic, porTorre: 3, porLinha: 1 }, itens, []))), ['2.1.1', '2.1.2', '2.1.3']);
  // torre de 2: as duas fêmeas juntas na torre seguinte (no nível de baixo), o macho sozinho
  assert.deepStrictEqual([11, 12, 10].map(emT(montarPrateleira({ ...prateleiraJic, porTorre: 2, porLinha: 1 }, itens, []))), ['2.1.1', '3.1.1', '3.1.2']);
  // torres por nível (largura do móvel): a terceira torre da bitola 3/8 continua no nível de baixo
  const estreita = montarPrateleira({ ...prateleiraJic, porLinha: 2 }, itens, []);
  const emE = (id: number) => { const q = estreita.posicoes.find(x => x.idItem === id)!; return `${q.linha}.${q.coluna}.${q.andar}`; };
  assert.deepStrictEqual([13, 11, 12, 10].map(emE), ['1.1.1', '2.1.1', '2.2.1', '3.1.1']);
  assert.deepStrictEqual(estreita.linhas.map(l => l.rotulo), ['−4 · 1/4"', '−6 · 3/8"', '−6 · 3/8" (cont.)']);
  // gaveta reservada à mão fica e o item que cairia nela desce uma gaveta
  const comReserva = montarPrateleira(prateleiraJic, itens, [{ linha: 2, coluna: 1, andar: 1, situacao: 'RESERVADA', idItem: null, idRecipiente: null }]);
  const x = comReserva.posicoes.find(q => q.idItem === 11)!;
  assert.strictEqual(`${x.linha}.${x.coluna}.${x.andar}`, '2.1.2');
});

teste('torres de um nível só (em cima dos bins): as bitolas seguem nas mesmas torres e o que passa fica de fora', () => {
  const itens = [
    terminal(13, 'TERMINAL JIC MACHO', '1/4"', 'JIC', '7/16"-20'),
    terminal(11, 'TERMINAL JIC MACHO', '3/8"', 'JIC', '9/16"-18'),
    terminal(12, 'TERMINAL FÊMEA JIC RETA', '3/8"', 'JIC', '3/4"-16'),
    terminal(10, 'TERMINAL FÊMEA JIC 90°', '3/8"', 'JIC', '9/16"-18', '90°'),
  ].map(classificar);
  assert.ok(ehMovelDeNivelUnico({ ...prateleiraJic, nome: 'Torres sobre os bins 1' }) && !ehMovelDeNivelUnico(prateleiraJic));
  const torres = { ...prateleiraJic, nome: 'Torres sobre os bins 1', porLinha: 2, porTorre: 2 };
  const p = montarPrateleira(torres, itens, []);
  const lugar = (id: number) => { const q = p.posicoes.find(x => x.idItem === id); return q ? `${q.linha}.${q.coluna}.${q.andar}` : 'fora'; };
  // 1/4 macho na torre 1; o macho 3/8 cabe nela (forma inteira); fêmea reta abre a torre 2 e a 90° cabe nela
  assert.deepStrictEqual([13, 11, 12, 10].map(lugar), ['1.1.1', '1.1.2', '1.2.1', '1.2.2']);
  assert.deepStrictEqual(p.linhas.map(l => l.rotulo), ['−4 · 1/4" + −6 · 3/8"']);
  // por forma: os machos 1/4 e 3/8 numa torre (as gavetas descem pela bitola); com 3 formas e 2 torres, junta só uma
  const posDe = (pl: ReturnType<typeof montarPrateleira>) => [13, 11, 12, 10].map(id => { const q = pl.posicoes.find(x => x.idItem === id)!; return `${q.coluna}.${q.andar}`; });
  assert.deepStrictEqual(posDe(montarPrateleira({ ...torres, porTorre: 8 }, itens, [])), ['1.1', '1.2', '1.3', '2.1']);
  assert.deepStrictEqual(posDe(montarPrateleira({ ...torres, porTorre: 8, porLinha: 3 }, itens, [])), ['1.1', '1.2', '2.1', '3.1']);
  const apertado = montarPrateleira({ ...torres, porLinha: 1 }, itens, []);
  assert.deepStrictEqual(apertado.posicoes.map(q => q.idItem), [13, 11]);
  assert.deepStrictEqual(apertado.sobras.map(x => [x.idItem, x.motivo]), [[12, 'não coube nas 1 torres de 2 gavetas'], [10, 'não coube nas 1 torres de 2 gavetas']]);
});

teste('terminal de 2" do catálogo: vaga reservada no bin nº 8 do pé (sai primeiro se passar da altura)', () => {
  const bsp: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'BSP', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null, porTorre: 8, porLinha: 5 };
  const itens = [classificar(terminal(1, 'TERMINAL BSP FÊMEA RETA', '1/2"', 'BSP', '1/2"'))];
  const dois = referenciasDaRosca('BSP').filter(r => r.dashMangueira === 32);
  const p = montarPrateleira(bsp, itens, [], null, dois, [], 99);
  const bins = p.posicoes.filter(x => x.idRecipiente === 99);
  assert.ok(bins.length === dois.length && bins.every(x => x.situacao === 'RESERVADA' && x.vagaDescricao && x.dash === 32));
  assert.ok(p.linhas[p.linhas.length - 1].rotulo.startsWith('Bins nº 8 · −32'));
});

teste('bins nº 8 no pé da prateleira: as conexões de 1.1/4" a 2" da linha, várias por bin; terminal fica na gavetinha', () => {
  const reto = (id: number, rosca: string) => classificar(adaptador(id, 'ADAPTADOR RETO MACHO JIC X MACHO JIC', [['JIC', rosca], ['JIC', rosca]]));
  const itens = [
    reto(1, '3/4"'),                                                       // 1/2: gavetinha
    reto(2, '1.5/8"'), reto(3, '1.5/8"'), reto(4, '1.7/8"'), reto(5, '2.1/2"'),
    classificar(terminal(6, 'TERMINAL JIC MACHO', '1.1/4"', 'JIC', '1.5/8"-12')),   // terminal de 1.1/4: gavetinha
    classificar(terminal(7, 'TERMINAL JIC MACHO', '2"', 'JIC', '2.1/2"-12')),       // terminal de 2": só no bin nº 8
  ];
  assert.ok(ehBin8('Bin nº 8') && ehBin8('BIN N 8') && !ehBin8('Gaveta bin nº 3') && !ehBin8('Gaveta bin nº 80'));
  const misto: RegraMovel = { ...prateleiraJic, conteudo: 'MISTO', porTorre: 8, porLinha: 5 };
  const p = montarPrateleira(misto, itens, [], null, [], [], 99);
  const lugar = (id: number) => { const q = p.posicoes.find(x => x.idItem === id)!; return `${q.linha}.${q.coluna}.${q.andar}`; };
  const ultimo = Math.max(...p.posicoes.map(x => x.linha));
  assert.notStrictEqual(Number(lugar(1).split('.')[0]), ultimo);
  assert.notStrictEqual(Number(lugar(6).split('.')[0]), ultimo);
  // 5 peças: cabem numa caixa só (até 6), pela bitola; o terminal de 2" antes do adaptador (ordem das formas)
  assert.deepStrictEqual([2, 3, 4, 7, 5].map(lugar), [1, 2, 3, 4, 5].map(a => `${ultimo}.1.${a}`));
  assert.ok(p.posicoes.filter(x => x.linha === ultimo).every(x => x.idRecipiente === 99 && x.situacao === 'ITEM'));
  assert.ok(p.linhas[p.linhas.length - 1].rotulo.startsWith('Bins nº 8 · −20'));
  // bandejas + torres dos níveis de baixo (a torre do nível de cima fica em cima da bandeja do topo, fora da coluna)
  const furosTorres = p.linhas.length - 1 + p.linhas.slice(1, -1).reduce((t, l) => t + Math.max(...p.posicoes.filter(x => x.linha === l.linha).map(x => x.andar)), 0);
  assert.strictEqual(furosDoPlano(p, 99), furosTorres + 3);          // 1 caixa = 3 furos
  // 8 peças grandes: duas caixas, uma em cima da outra (4 + 4) = 5 furos
  const muitos = montarPrateleira(misto, [...itens, reto(8, '1.5/8"'), reto(9, '1.7/8"'), reto(10, '2.1/2"')], [], null, [], [], 99);
  const ult = Math.max(...muitos.posicoes.map(x => x.linha));
  const caixas = muitos.posicoes.filter(x => x.linha === ult);
  assert.deepStrictEqual([caixas.filter(x => x.coluna === 1).length, caixas.filter(x => x.coluna === 2).length], [4, 4]);
  assert.strictEqual(furosDoPlano(muitos, 99), furosTorres + 5);
  assert.deepStrictEqual([0, 1, 2].map(furosDosBins8), [0, 3, 5]);
  // sem o modelo bin nº 8: como antes (cada bitola no seu nível)
  assert.ok(montarPrateleira(misto, itens, []).posicoes.every(x => x.idRecipiente === null));
});

teste('terminal de 1.1/2" na gaveta bin nº 5: nível só dele, uma caixa por forma lado a lado (até 5), 2 furos', () => {
  const t = (id: number, nome: string, mang: string, rosca: string) => classificar(terminal(id, nome, mang, 'JIC', rosca));
  const itens = [
    t(1, 'TERMINAL JIC MACHO', '1"', '1.5/16"-12'), t(2, 'TERMINAL JIC MACHO', '1.1/4"', '1.5/8"-12'),
    ...[0, 1, 2].map(k => t(10 + k, `TERMINAL JIC MACHO ${k}`, '1.1/2"', '1.7/8"-12')),
    t(20, 'TERMINAL FÊMEA JIC RETA', '1.1/2"', '1.7/8"-12'),
  ];
  assert.ok(ehBin5('Gaveta bin nº 5') && !ehBin5('Gaveta bin nº 3') && !ehBin5('Bin nº 8'));
  const movel: RegraMovel = { ...prateleiraJic, porTorre: 8, porLinha: 5 };
  const p = montarPrateleira(movel, itens, [], null, [], [], 99, 55);
  const doBin5 = p.posicoes.filter(x => x.dash === 24);
  assert.ok(doBin5.length === 4 && doBin5.every(x => x.idRecipiente === 55));
  // 1.1/4" também vai para o bin nº 5, no nível dele
  assert.strictEqual(p.posicoes.find(x => x.idItem === 2)!.idRecipiente, 55);
  assert.notStrictEqual(p.posicoes.find(x => x.idItem === 2)!.linha, doBin5[0].linha);
  assert.ok(p.posicoes.filter(x => x.dash !== 24 && x.dash !== 20).every(x => x.idRecipiente === null));
  // os 3 machos na caixa 1 (várias peças), a fêmea na caixa 2 ao lado
  assert.deepStrictEqual([10, 11, 12, 20].map(id => { const q = p.posicoes.find(x => x.idItem === id)!; return `${q.coluna}.${q.andar}`; }), ['1.1', '1.2', '1.3', '2.1']);
  const nivel = doBin5[0].linha;
  assert.ok(p.posicoes.filter(x => x.linha === nivel).every(x => x.dash === 24));   // não junta com outra bitola
  // furos: topo (−16) 1 + nível −20 (bandeja + 2 da caixa) + nível −24 (bandeja + 2)
  assert.strictEqual(furosDoPlano(p, 99, 55), 1 + 3 + 3);
  // sem o modelo bin nº 5: gavetinha como antes
  assert.ok(montarPrateleira(movel, itens, [], null, [], [], 99).posicoes.every(x => x.idRecipiente === null));
});

teste('torre grande nos níveis de 3/4" e 1": gaveta mais alta (3 em 4 furos, 4 em 5), não junta com a média', () => {
  const t = (id: number, nome: string, mang: string, rosca: string) => classificar(terminal(id, nome, mang, 'JIC', rosca));
  const itens = [
    t(1, 'TERMINAL JIC MACHO', '1/2"', '3/4"-16'), t(2, 'TERMINAL JIC MACHO', '5/8"', '7/8"-14'),
    ...[0, 1, 2, 3].map(k => t(10 + k, `TERMINAL JIC MACHO ${k}`, '3/4"', '1.1/16"-12')),
    ...[0, 1, 2].map(k => t(20 + k, `TERMINAL JIC MACHO ${k}`, '1"', '1.5/16"-12')),
  ];
  assert.deepStrictEqual([1, 2, 3, 4, 8].map(furosDaTorreGrande), [2, 3, 4, 5, 10]);
  assert.ok(ehGavetaGrande('Gaveta da torre grande') && !ehGavetaGrande('Gaveta bin nº 5'));
  const movel: RegraMovel = { ...prateleiraJic, porTorre: 8, porLinha: 5 };
  const p = montarPrateleira(movel, itens, [], null, [], [], 99, 55, 77);
  assert.ok(p.posicoes.filter(x => x.dash === 12 || x.dash === 16).every(x => x.idRecipiente === 77));
  assert.ok(p.posicoes.filter(x => x.dash !== 12 && x.dash !== 16).every(x => x.idRecipiente === null));
  // −8 no topo (1) + −10 (1 + 1) + −12 grande com 4 gavetas (1 + 5) + −16 grande com 3 (1 + 4)
  assert.strictEqual(p.linhas.length, 4);
  assert.strictEqual(furosDoPlano(p, 99, 55, 77), 1 + 2 + 6 + 5);
  // sem o modelo: gavetinha média como antes (4 e 3 furos)
  const media = montarPrateleira(movel, itens, [], null, [], [], 99, 55);
  assert.strictEqual(furosDoPlano(media, 99, 55), 1 + 2 + 5 + 4);
});

teste('altura de 40 furos: junta bitolas vizinhas no mesmo nível só o necessário para caber', () => {
  const roscaDe: Record<string, string> = { '3/8"': '9/16"-18', '1/2"': '3/4"-16', '5/8"': '7/8"-14', '3/4"': '1.1/16"-12', '1"': '1.5/16"-12', '1.1/4"': '1.5/8"-12' };
  // n machos e n fêmeas retas por bitola
  const itens = (n: number) => Object.entries(roscaDe).flatMap(([mang, rosca], b) => Array.from({ length: n }, (_, k) => [
    classificar(terminal(1000 + b * 100 + k, `TERMINAL JIC MACHO ${k}`, mang, 'JIC', rosca)),
    classificar(terminal(1050 + b * 100 + k, `TERMINAL FÊMEA JIC RETA ${k}`, mang, 'JIC', rosca)),
  ]).flat());
  const movel = { ...prateleiraJic, porTorre: 8, porLinha: 10 };
  // 2 por forma: 6 níveis de 1 + 2 = 18 furos, não junta
  assert.strictEqual(montarPrateleira(movel, itens(2), []).linhas.length, 6);
  // 8 por forma: 6 níveis de 1 + 8 = 41 (o de cima conta 1); com 10 torres na bandeja, primeiro espalha: cada forma se
  // divide nas torres livres (5 + 5 de 2 gavetas) e não precisa juntar bitolas
  const espalhada = montarPrateleira(movel, itens(8), []);
  assert.ok(furosDoPlano(espalhada) <= FUROS_PRATELEIRA);
  assert.ok(espalhada.linhas.length === 6 && !espalhada.linhas.some(l => l.rotulo.includes(' + ')));
  assert.ok(Math.max(...espalhada.posicoes.map(x => x.coluna)) > 2);
  assert.ok(espalhada.posicoes.every(x => espalhada.posicoes.filter(y => y.linha === x.linha && y.coluna === x.coluna).every(y => y.forma === x.forma)));   // sem misturar formas
  assert.strictEqual(espalhada.posicoes.length, 96);
  // sem torre livre (2 por bandeja, torres altas): junta bitolas vizinhas
  const cheia = montarPrateleira({ ...movel, porTorre: 30, porLinha: 2 }, itens(7), []);
  assert.ok(furosDoPlano(cheia) <= FUROS_PRATELEIRA);
  assert.strictEqual(FUROS_PRATELEIRA, 38);   // 40 da coluna − 2 de baixo para a limpeza
  // a torre do nível de cima não ocupa furo: 2 níveis de 8 = 1 (bandeja do topo) + 1 + 8
  const doisNiveis = { posicoes: [1, 2].flatMap(l => Array.from({ length: 8 }, (_, a) => ({ linha: l, coluna: 1, andar: a + 1 }))) } as any;
  assert.strictEqual(furosDoPlano(doisNiveis), 10);
  assert.ok(cheia.linhas.length < 6 && cheia.linhas.some(l => l.rotulo.includes(' + ')));
  assert.ok(!cheia.linhas.some(l => l.rotulo.includes('cont.')));   // junção que transborda não vale
  assert.strictEqual(cheia.posicoes.length, 84);
  // com vagas do catálogo que não cabem: saem as das bitolas maiores, as peças ficam
  const comVagas = montarPrateleira({ ...movel, porLinha: 5 }, itens(3), [], null, referenciasDaRosca('JIC'));
  assert.ok(furosDoPlano(comVagas) <= FUROS_PRATELEIRA);
  assert.strictEqual(comVagas.posicoes.filter(x => x.idItem).length, 36);
  const semCorte = montarPrateleira({ ...movel, porLinha: 5, porTorre: 30 }, itens(3), [], null, referenciasDaRosca('JIC'));
  assert.ok(comVagas.posicoes.filter(x => !x.idItem).length < semCorte.posicoes.filter(x => !x.idItem).length);
  // se nem juntando couber (1 torre por nível), fica um nível por bitola
  assert.strictEqual(montarPrateleira({ ...movel, porLinha: 1 }, itens(8), []).linhas.filter(l => !l.rotulo.includes('cont.')).length, 6);
});

teste('prateleira JIC com o catálogo da Hylik: #01 junta 3/16, 1/4 e 5/16; o que falta vira vaga com o código', () => {
  const refs = referenciasDaRosca('JIC');
  const tem = terminal(20, 'TERMINAL FÊMEA JIC RETA', '5/16"', 'JIC', '1/2"-20');                 // = HFJ0505
  const itens = [tem,
    terminal(21, 'TERMINAL FÊMEA JIC RETA SEXTAVADO DUPLO', '1/4"', 'JIC', '7/16"-20'),
    terminal(22, 'TERMINAL JIC MACHO', '1.1/4"', 'JIC', '1.5/8"-12'),                         // = HMJ2020
    terminal(23, 'TERMINAL JIC MACHO', '2.1/2"', 'JIC', '2.1/2"-12'),
  ].map(classificar);
  const p = montarPrateleira({ ...prateleiraJic, porTorre: 6 }, itens, [], null, refs);
  const codigo = (q: { idItem: number | null; vagaDescricao?: string | null }) => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1]);
  const torre = (linha: number, forma: string) => p.posicoes.filter(q => q.linha === linha && q.forma === forma)
    .sort((a, b) => a.coluna - b.coluna || a.andar - b.andar);
  // de cima para baixo: primeiro a mangueira, depois a rosca; o HFJ0505 que a loja tem ocupa o lugar dele
  assert.deepStrictEqual(torre(1, 'FEMEA_RETA').map(codigo), ['HFJ0403', 'HFJ0404', 'HFJ0504', 'HFJ0604', 'HFJ0804', 'item 20', 'HFJ0605', 'HFJ0805']);
  assert.deepStrictEqual(torre(1, 'MACHO').map(codigo), ['HMJ0403', 'HMJ0404', 'HMJ0504', 'HMJ0604', 'HMJ0505', 'HMJ0605']);
  // 6 gavetas por torre: a fêmea reta (8) continua na torre ao lado
  assert.deepStrictEqual([...new Set(torre(1, 'FEMEA_RETA').map(q => q.coluna))], [2, 3]);
  assert.strictEqual(torre(1, 'FEMEA_RETA')[6].andar, 1);
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HFJ0805'))!.vagaDescricao, 'Hylik HFJ0805 · Fêmea reta JIC 3/4 × mang. 5/16 — a comprar');
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HFJ0805'))!.situacao, 'RESERVADA');
  // níveis #01 a #09 (até 2"); acima de 2" fica para o anexo
  assert.deepStrictEqual(p.linhas.map(l => l.dash), [5, 6, 8, 10, 12, 16, 20, 24, 32]);
  assert.deepStrictEqual(torre(7, 'MACHO').map(codigo), ['item 22', 'HMJ2420']);
  assert.deepStrictEqual(p.sobras.map(s => [s.idItem, s.motivo]), [
    [21, 'terminal especial (sextavado duplo): vai para a prateleira de especiais ou para os bins'],
    [23, 'mangueira de 2.1/2": peça grande, vai para o anexo'],
  ]);
  // prateleira de especiais: só os especiais, sem vagas do catálogo
  const esp = montarPrateleira({ ...prateleiraJic, nome: 'JIC especiais' }, itens, [], null, refs);
  assert.deepStrictEqual(esp.posicoes.map(q => q.idItem), [21]);
  assert.ok(ehVagaDoCatalogo('Hylik HFJ0805 · ...') && !ehVagaDoCatalogo('NPT M/M 2 x 1.1/2 - a comprar'));
});

teste('prateleira BSP com o catálogo da Hylik: rosca nominal, 1/8" na #01 e a torre da 90° compacta', () => {
  const refs = referenciasDaRosca('BSP');
  assert.strictEqual(refs.length, 115);   // 95 + 20 banjos (HOB)
  assert.deepStrictEqual(refs.find(r => r.codigo === 'HFB90C0604'), { fornecedor: 'Hylik', codigo: 'HFB90C0604', forma: 'FEMEA_90_COMPACTA', rosca: 'BSP', dashRosca: 6, dashMangueira: 4 });
  const prateleiraBsp: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'BSP', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null };
  const tem = classificar(terminal(30, 'TERMINAL PRENSÁVEL BSP 60° FÊMEA GIRATÓRIA COMPACTA 90°', '1/4"', 'BSP', '1/4"-19', '90°'));   // = HFB90C0404
  const p = montarPrateleira(prateleiraBsp, [tem], [], null, refs);
  const torre = (forma: string) => p.posicoes.filter(q => q.linha === 1 && q.forma === forma).sort((a, b) => a.coluna - b.coluna || a.andar - b.andar)
    .map(q => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1]));
  assert.deepStrictEqual(torre('FEMEA_RETA'), ['HFB0203', 'HFB0403', 'HFB0204', 'HFB0404', 'HFB0604', 'HFB0405', 'HFB0605']);
  assert.deepStrictEqual(torre('FEMEA_90_COMPACTA'), ['item 30', 'HFB90C0604', 'HFB90C0605']);
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HFB0604'))!.vagaDescricao, 'Hylik HFB0604 · Fêmea reta BSP 3/8 × mang. 1/4 — a comprar');
  // BSP JIS (assento 30°) não é BSP 60°: vai para a prateleira JIS BSP
  const jis = classificar(terminal(31, 'TERMINAL PRENSÁVEL BSP JIS FÊMEA GIRATÓRIA RETA', '3/8"', 'BSP', '1/2"-14'));
  assert.deepStrictEqual([jis.roscas[0].rosca, jis.roscas[0].dash], ['JIS_BSP', 8]);
  assert.deepStrictEqual(aceitaItem(prateleiraBsp, jis), { ok: false, motivo: 'o móvel é exclusivo de BSP' });
  assert.ok(aceitaItem({ ...prateleiraBsp, rosca: 'JIS_BSP' }, jis).ok);
});

teste('catálogo ORFS da Hylik: rosca pela tabela da ORFS', () => {
  const refs = referenciasDaRosca('ORFS');
  assert.strictEqual(refs.length, 80);   // 78 da Hylik + 2 da Multiconexões que a Hylik não tem
  assert.strictEqual(descricaoReferencia(refs.find(r => r.codigo === '145FO-08-10')!), 'Multiconexões 145FO-08-10 · Fêmea 45° ORFS 13/16 × mang. 5/8 — a comprar');
  const prateleiraOrfs: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'ORFS', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null };
  const tem = classificar(terminal(40, 'TERMINAL PRENSÁVEL ORFS FÊMEA GIRATÓRIA RETA', '1/4"', 'ORFS', '11/16"-16'));   // = HFP0604
  const p = montarPrateleira(prateleiraOrfs, [tem], [], null, refs);
  assert.deepStrictEqual(p.posicoes.filter(q => q.linha === 1 && q.forma === 'FEMEA_RETA').map(q => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1])),
    ['HFP0404', 'item 40', 'HFP0405', 'HFP0605', 'HFP0805']);
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HFP0805'))!.vagaDescricao, 'Hylik HFP0805 · Fêmea reta ORFS 13/16 × mang. 5/16 — a comprar');
});

teste('catálogo NPT da Hylik: rosca nominal, 1/8" na #01', () => {
  const refs = referenciasDaRosca('NPT');
  assert.strictEqual(refs.length, 25);
  const prateleiraNpt: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'NPT', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null };
  const tem = classificar(terminal(50, 'TERMINAL PRENSÁVEL NPT MACHO FIXO', '1/4"', 'NPT', '1/8"-27'));   // = HMN0204
  const p = montarPrateleira({ ...prateleiraNpt, porTorre: 8 }, [tem], [], null, refs);
  assert.deepStrictEqual(p.posicoes.filter(q => q.linha === 1 && q.forma === 'MACHO').map(q => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1])),
    ['HMN0203', 'HMN0403', 'item 50', 'HMN0404', 'HMN0604', 'HMN0405', 'HMN0605']);
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HFF0204'))!.vagaDescricao, 'Hylik HFF0204 · Fêmea reta NPT 1/8 × mang. 1/4 — a comprar');
});

teste('JIS 30°: uma prateleira para o BSP JIS e outra para o JIS métrico (Komatsu)', () => {
  const komatsu = classificar({ idItem: 60, sku: '100FK-14-04', nome: 'TERMINAL PRENSÁVEL KOMATSU (JIS) FÊMEA GIRATÓRIA - M14 X 1.5', categoria: null, atributos: [
    { codigo: 'terminal_mangueira', nome: 'Mangueira', valor: '1/4"' }, { codigo: 'rosca_metrica_jis', nome: 'Rosca métrica JIS', valor: 'M14 X 1.5' },
  ] });
  assert.deepStrictEqual(komatsu.roscas.map(r => [r.rosca, r.dash]), [['JIS_METRICA', 114]]);
  assert.deepStrictEqual([referenciasDaRosca('JIS_BSP').length, referenciasDaRosca('JIS_METRICA').length], [22, 54]);
  const prateleira = (rosca: string): RegraMovel => ({ tipo: 'PRATELEIRA', rosca, conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null, porTorre: 8 });
  const metrico = montarPrateleira(prateleira('JIS_METRICA'), [komatsu], [], null, referenciasDaRosca('JIS_METRICA'));
  assert.deepStrictEqual(metrico.posicoes.filter(q => q.linha === 1 && q.forma === 'FEMEA_RETA').map(q => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1])),
    ['HFMJ1204', 'item 60', 'HFMJ1604', 'HFMJ1605']);
  assert.strictEqual(metrico.posicoes.find(q => q.vagaDescricao?.includes('HFMJ1604'))!.vagaDescricao, 'Hylik HFMJ1604 · Fêmea reta JIS métrico M16 × mang. 1/4 — a comprar');
  const bsp = montarPrateleira(prateleira('JIS_BSP'), [komatsu], [], null, referenciasDaRosca('JIS_BSP'));
  assert.ok(!bsp.posicoes.some(q => q.idItem === 60), 'o métrico não entra na JIS BSP');
  assert.strictEqual(bsp.posicoes.find(q => q.vagaDescricao?.includes('HFBJ0604'))!.vagaDescricao, 'Hylik HFBJ0604 · Fêmea reta BSP JIS 3/8 × mang. 1/4 — a comprar');
});

teste('DKO: leve (L) e pesada (S) em prateleiras separadas; ponta de tubo HPL como macho', () => {
  const dko = (id: number, nome: string, mang: string, valor: string) => classificar({ idItem: id, sku: `D${id}`, nome, categoria: null, atributos: [
    { codigo: 'terminal_mangueira', nome: 'Mangueira', valor: mang }, { codigo: 'rosca_metrica', nome: 'Rosca métrica', valor },
  ] });
  const leve = dko(70, 'TERMINAL PRENSÁVEL MÉTRICO DKO (DIN 24º) FÊMEA GIRATÓRIA RETA - LINHA LEVE - M12 X 1.5 - SÉRIE L - TUBO 6 MM', '1/4"', 'M12 X 1.5');
  const pesada = dko(71, 'TERMINAL PRENSÁVEL MÉTRICO DKO (DIN 24º) FÊMEA GIRATÓRIA RETA - LINHA LEVE - M16 X 1.5 - SÉRIE S - TUBO 8 MM', '3/8"', 'M16 X 1.5');
  const macho = dko(72, 'TERMINAL PRENSÁVEL MÉTRICO MACHO FIXO - M12 X 1.5 - SÉRIE L - TUBO 6 MM', '1/4"', 'M12 X 1.5');
  assert.deepStrictEqual([leve, pesada, macho].map(c => [c.roscas[0].rosca, c.roscas[0].dash, c.forma]),
    [['DKO_L', 112, 'FEMEA_RETA'], ['DKO_S', 116, 'FEMEA_RETA'], ['DKO_L', 112, 'MACHO']]);   // "SÉRIE S" vale mais que "LINHA LEVE"
  const prateleira = (rosca: string): RegraMovel => ({ tipo: 'PRATELEIRA', rosca, conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null, porTorre: 8 });
  const p = montarPrateleira(prateleira('DKO_L'), [leve, pesada, macho], [], null, referenciasDaRosca('DKO_L'));
  assert.ok(p.posicoes.some(q => q.idItem === 70) && !p.posicoes.some(q => q.idItem === 71));
  const codigos = (forma: string) => p.posicoes.filter(q => q.linha === 1 && q.forma === forma).map(q => (q.idItem ? `item ${q.idItem}` : String(q.vagaDescricao).split(' ')[1]));
  assert.deepStrictEqual(codigos('MACHO'), ['item 72', 'HPL0604', 'HPL0804', 'HPL1004', 'HPL1204']);   // rosca antes da ponta de tubo
  assert.deepStrictEqual(codigos('MACHO_90'), ['HPL900604', 'HPL900804', 'HPL901004', 'HPL901204']);
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HPL0804'))!.vagaDescricao, 'Hylik HPL0804 · Macho DKO leve (L) tubo 8 mm × mang. 1/4 — a comprar');
  assert.strictEqual(p.posicoes.find(q => q.vagaDescricao?.includes('HPAS10M1604'))!.vagaDescricao, 'Hylik HPAS10M1604 · Fêmea reta DKO leve (L) M16 × mang. 1/4 — a comprar');
  assert.deepStrictEqual([referenciasDaRosca('DKO_L').length, referenciasDaRosca('DKO_S').length], [91, 71]);
});

teste('terminais sem rosca: prateleira de diversos; ponta lisa na DKO; mangueira e capa fora', () => {
  const semRosca = (id: number, nome: string, mang: string, angulo?: string, extra: Array<[string, string]> = []) => classificar({ idItem: id, sku: `S${id}`, nome, categoria: null, atributos: [
    { codigo: 'terminal_mangueira', nome: 'Mangueira', valor: mang },
    ...(angulo ? [{ codigo: 'terminal_angulo', nome: 'Ângulo', valor: angulo }] : []),
    ...extra.map(([codigo, valor]) => ({ codigo, nome: codigo, valor })),
  ] });
  const flReto34 = semRosca(80, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - RETO - 38.1 MM (3/4") - 1/2" - 08', '1/2"', 'RETO');
  const flReto12 = semRosca(81, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - RETO - 30.2 MM (1/2") - 1/2" - 08', '1/2"', 'RETO');
  const fl90 = semRosca(82, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - 90° - 30.2 MM (1/2") - 1/2" - 08', '1/2"', '90°');
  const fl45 = semRosca(83, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - 45° - 38.1 MM (3/4") - 1/2" - 08', '1/2"', '45°');
  const emenda = semRosca(84, 'TERMINAL PRENSÁVEL EMENDA DUPLA - 1/2" - 08', '1/2"');
  const salva = semRosca(85, 'TERMINAL PRENSÁVEL SALVA-VIDA (FÊMEA P/ SOLDA EM TUBO) - TUBO 16 MM - 1/2" - 08', '1/2"');
  const unf = semRosca(86, 'TERMINAL PRENSÁVEL UNF 45° FÊMEA GIRATÓRIA 90° - 5/8"-18 - 3/8" - 06', '3/8"', '90°', [['rosca_unf_45', '5/8"-18']]);
  const mang = semRosca(87, 'MANGUEIRA HIDRÁULICA SAE 100 R2AT (2 TRAMAS DE AÇO) - 1/2"', '1/2"');
  const capa = semRosca(88, 'Capas Prensaveis R2 - 1/2" - (08)', '1/2"');
  const lisa = semRosca(89, 'TERMINAL PRENSÁVEL MÉTRICO PONTA LISA - TUBO 8 MM - 1/4" - 04', '1/4"');
  const lisa16 = semRosca(90, 'TERMINAL PRENSÁVEL MÉTRICO PONTA LISA - TUBO 16 MM - 1/2" - 08', '1/2"');
  // o flange tem linha própria (cód. 61, pelo tamanho entre parênteses); o resto fica nos diversos
  assert.deepStrictEqual([flReto34, fl45, fl90, emenda, salva, unf].map(c => [c.forma, linhaDoTerminal(c)]),
    [['FLANGE', 'SAE61'], ['FLANGE_45', 'SAE61'], ['FLANGE_90', 'SAE61'], ['EMENDA', 'DIVERSOS'], ['SALVA_VIDA', 'DIVERSOS'], ['FEMEA_90', 'DIVERSOS']]);
  assert.deepStrictEqual([flReto34.roscas[0].dash, flReto12.roscas[0].dash], [12, 8]);
  assert.deepStrictEqual([lisa, lisa16].map(c => [c.forma, linhaDoTerminal(c), c.roscas[0].dash]), [['MACHO', 'DKO_L', 208], ['MACHO', 'DKO_S', 216]]);
  assert.ok(ehMangueiraOuCapa(mang.nome) && ehMangueiraOuCapa(capa.nome) && !ehMangueiraOuCapa(emenda.nome));

  const diversos: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'DIVERSOS', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: 'FLANGE,EMENDA,SALVA_VIDA,MACHO,FEMEA_RETA,FEMEA_90', porTorre: 8 };
  const jic = classificar(terminal(91, 'TERMINAL FÊMEA JIC', '1/2"', 'JIC', '3/4"'));
  const p = montarPrateleira(diversos, [unf, salva, emenda, fl90, fl45, flReto12, flReto34, mang, capa, lisa, jic], []);
  const lugar = (id: number) => { const q = p.posicoes.find(x => x.idItem === id)!; return `${q.linha}.${q.coluna}.${q.andar}`; };
  // #01 = 3/8 (UNF), #02 = 1/2: emenda e salva-vida cada um na sua torre (sem limite de torres não mistura); o flange vai para a de flanges
  assert.deepStrictEqual([86, 84, 85].map(lugar), ['1.1.1', '2.1.1', '2.2.1']);
  assert.ok(![80, 81, 82, 83, 87, 88, 89, 91].some(id => p.posicoes.some(x => x.idItem === id)));
  assert.ok(p.sobras.some(s => s.idItem === 87 && /não são terminais/.test(s.motivo)));
  // a ponta lisa ocupa a vaga HPL0804 da DKO leve
  const dko = montarPrateleira({ ...diversos, rosca: 'DKO_L', ordemFormas: null }, [lisa], [], null, referenciasDaRosca('DKO_L'));
  assert.ok(dko.posicoes.some(x => x.idItem === 89) && !dko.posicoes.some(x => x.vagaDescricao?.includes('HPL0804 ')));
});

teste('prateleira de flanges: terminais e adaptadores da linha juntos (misto), cód. 61 antes do 62', () => {
  const fl = (id: number, nome: string, mang: string, angulo: string) => classificar({ idItem: id, sku: `F${id}`, nome, categoria: null, atributos: [
    { codigo: 'terminal_mangueira', nome: 'Mangueira', valor: mang }, { codigo: 'terminal_angulo', nome: 'Ângulo', valor: angulo }] });
  const reto12 = fl(1, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - RETO - 30.2 MM (1/2") - 1/2" - 08', '1/2"', 'RETO');
  const reto34 = fl(2, 'TERMINAL PRENSÁVEL FLANGE SAE 3000 PSI - RETO - 38.1 MM (3/4") - 3/4" - 12', '3/4"', 'RETO');
  const r62 = fl(3, 'TERMINAL PRENSÁVEL FLANGE SAE 6000 PSI - RETO - 41.3 MM (3/4") - 3/4" - 12', '3/4"', 'RETO');
  const super9000 = fl(4, 'TERMINAL FLANGE 9000 LBS SUPER CAT - RETO - (3/4") - 3/4" - 12', '3/4"', 'RETO');
  const ad = classificar(adaptador(5, 'COTOVELO 90° MACHO JIC X FLANGE SAE 3000', [['JIC', '1.1/16"'], ['SAE61', '3/4"']]));
  ad.familia = familiaDoItem(ad);   // (o controller preenche a família do catálogo)
  assert.deepStrictEqual([linhaDoTerminal(r62), linhaDoTerminal(super9000), roscaPrincipal(ad.roscas), ad.forma], ['SAE62', 'DIVERSOS', 'SAE61', 'COTOVELO_90']);
  const movel: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'SAE61,SAE62', conteudo: 'MISTO', exclusivo: true, ordemFormas: null, porTorre: 8 };
  assert.strictEqual(validarMovel({ nome: 'Prateleira de flanges', tipo: 'PRATELEIRA', rosca: ['SAE61', 'SAE62'], conteudo: 'MISTO' }).rosca, 'SAE61,SAE62');
  const vagas = vagasDoCatalogo([]).filter(v => ['SAE61', 'SAE62'].includes(roscaPrincipal(v.lados)!));
  assert.strictEqual(vagas.length, 36);
  const p = montarPrateleira(movel, [reto12, reto34, r62, super9000, ad], [], null, referenciasDaRosca('SAE61,SAE62'), vagas);
  const lugar = (id: number) => { const q = p.posicoes.find(x => x.idItem === id)!; return `${q.linha}.${q.coluna}.${q.andar}`; };
  // #01 = 1/2 (cód. 61: 1/2, 5/8, 3/4 e o 62 de 1/2); #02 = 5/8; #03 = 3/4: reto 61 de 3/4, depois o 62
  const torre = (linha: number, coluna: number) => p.posicoes.filter(x => x.linha === linha && x.coluna === coluna).sort((a, b) => a.andar - b.andar)
    .map(x => x.idItem ?? x.vagaDescricao!.split(' ')[1]);
  assert.deepStrictEqual(torre(1, 1), [1, 'HFL11008', 'HFL11208', 'HFL20808']);
  // o 62 da loja ocupa o lugar do HFL21212; o flange 45° vai para a torre ao lado (sem limite de torres não mistura)
  assert.deepStrictEqual(torre(3, 1), [2, 'HFL11612', 3, 'HFL21612']);
  assert.deepStrictEqual(torre(3, 2), ['HFL1451212', 'HFL1451612', 'HFL2451212', 'HFL2451612']);
  assert.strictEqual(lugar(3), '3.1.3');
  assert.ok(!p.posicoes.some(x => x.idItem === 4) && p.sobras.some(s => s.idItem === 4));
  // o adaptador JIC × flange fica na torre do cotovelo, no nível do flange (3/4), antes das vagas da família
  const cot = p.posicoes.filter(x => x.forma === 'COTOVELO_90' && x.linha === 3).sort((a, b) => a.coluna - b.coluna || a.andar - b.andar);
  assert.strictEqual(cot[0].idItem, 5);
  assert.ok(cot.slice(1).every(x => x.situacao === 'RESERVADA'));
});

teste('métrica 60°, métrica plana, terminal ORB e banjo: linhas e catálogo', () => {
  const t = (id: number, nome: string, rosca: string, valor: string, angulo = 'RETO') => classificar(terminal(id, nome, '3/8"', rosca, valor, angulo));
  const m60 = t(1, 'TERMINAL FÊMEA GIRATÓRIA MÉTRICA 60° - M16X1.5', 'METRICA', 'M16x1.5');
  const plana = t(2, 'TERMINAL FÊMEA GIRATÓRIA MÉTRICA PLANA 90° - M16X1.5', 'METRICA', 'M16x1.5', '90°');
  const banjo = t(3, 'TERMINAL BANJO (OLHAL) BSP 3/8', 'BSP', '3/8"');
  assert.deepStrictEqual([m60, plana, banjo].map(c => [c.forma, linhaDoTerminal(c), c.roscas[0].dash]),
    [['FEMEA_RETA', 'METRICA', 116], ['FEMEA_90', 'METPLANA', 116], ['BANJO', 'BSP', 6]]);
  const contar = (rosca: string, forma?: string) => referenciasDaRosca(rosca).filter(r => !forma || r.forma === forma).length;
  assert.deepStrictEqual([contar('METRICA', 'FEMEA_90'), contar('METRICA', 'BANJO'), contar('METPLANA'), contar('ORB'), contar('BSP', 'BANJO')], [10, 22, 40, 11, 20]);
  const p = montarPrateleira({ tipo: 'PRATELEIRA', rosca: 'METRICA,METPLANA,ORB', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null, porTorre: 8 },
    [m60, plana], [], null, referenciasDaRosca('METRICA,METPLANA,ORB'));
  assert.ok(p.posicoes.some(x => x.idItem === 1) && p.posicoes.some(x => x.idItem === 2));
  // o item da loja fica no lugar da vaga dele (HFMB1606 e HFMP901606 somem)
  assert.ok(!p.posicoes.some(x => /HFMB1606 |HFMP901606 /.test(x.vagaDescricao ?? '')));
  assert.strictEqual(p.posicoes.find(x => x.vagaDescricao?.includes('HO1204'))!.vagaDescricao, 'Hylik HO1204 · Banjo (olhal) métrica M12 × mang. 1/4 — a comprar');
});

teste('NPT dividido: volumoso (cotovelo, tee) na prateleira mista, o resto nos bins (reto grande também)', () => {
  const cot = classificar(adaptador(1, 'COTOVELO 90 NPT', [['NPT', '1/2"'], ['NPT', '1/2"']]));
  const niple = classificar(adaptador(2, 'NIPLE NPT', [['NPT', '1/2"'], ['NPT', '1/2"']]));
  const grande = classificar(adaptador(3, 'NIPLE NPT', [['NPT', '1.1/4"'], ['NPT', '1.1/4"']]));
  const term = classificar(terminal(4, 'TERMINAL MACHO NPT', '1/2"', 'NPT', '1/2"'));
  // (2026-12-22: o niple e o reto grandes também ficam nos bins; o tee e o cotovelo grandes, não)
  const teeGrande = classificar(adaptador(8, 'TEE NPT', [['NPT', '1.1/4"'], ['NPT', '1.1/4"'], ['NPT', '1.1/4"']]));
  assert.deepStrictEqual([cot, niple, grande, teeGrande].map(c => ehVolumoso(c.forma, c.roscas)), [true, false, false, true]);
  const fica = (tipo: 'ESTANTE' | 'PRATELEIRA', par: string[]) => [cot, niple, grande, term].filter(c => ficaNoMovelDoPar(tipo, par, c)).map(c => c.idItem);
  assert.deepStrictEqual([fica('ESTANTE', ['NPT']), fica('PRATELEIRA', ['NPT']), fica('ESTANTE', [])], [[2, 3, 4], [1, 4], [1, 2, 3, 4]]);
  // estante BSP/ORFS/ORB/métrica com par só no BSP e no ORFS: o cotovelo ORB fica inteiro na estante
  const cotOrb = classificar(adaptador(5, 'COTOVELO 90 ORB', [['ORB', '9/16"'], ['ORB', '9/16"']]));
  assert.ok(ficaNoMovelDoPar('ESTANTE', ['BSP', 'ORFS'], cotOrb));
  // cotovelo até 3/8" cabe no bin nº 3: não é volumoso; o tee continua volumoso em qualquer medida
  const cotPequeno = classificar(adaptador(6, 'COTOVELO 90 NPT', [['NPT', '3/8"'], ['NPT', '3/8"']]));
  const teePequeno = classificar(adaptador(7, 'TEE NPT', [['NPT', '1/4"'], ['NPT', '1/4"'], ['NPT', '1/4"']]));
  assert.deepStrictEqual([cotPequeno, teePequeno].map(c => [c.forma, ehVolumoso(c.forma, c.roscas)]), [['COTOVELO_90', false], ['TEE', true]]);
});

teste('bitolas grandes numa prateleira só e a estante das linhas sem móvel próprio', () => {
  const j1 = classificar(terminal(1, 'TERMINAL FÊMEA JIC', '1"', 'JIC', '1.5/16"'));
  const j114 = classificar(terminal(2, 'TERMINAL FÊMEA JIC', '1.1/4"', 'JIC', '1.5/8"'));
  const b2 = classificar(terminal(3, 'TERMINAL FÊMEA BSP', '2"', 'BSP', '2"'));
  const niple = classificar(adaptador(4, 'NIPLE NPT', [['NPT', '1.1/4"'], ['NPT', '1.1/4"']]));
  const jis = classificar(terminal(5, 'TERMINAL FÊMEA JIS', '1/2"', 'BSP', '1/2"'));
  const todos = [j1, j114, b2, niple, jis];
  const grandes = ['JIC', 'BSP', 'ORFS', 'NPT'];
  assert.ok(ehMovelDeBitolasGrandes({ nome: 'Prateleira bitolas grandes (1.1/4" a 2")' }) && !ehMovelDeBitolasGrandes({ nome: 'Prateleira jic' }));
  assert.deepStrictEqual(todos.filter(c => ficaPelaBitola(true, [], c)).map(c => c.idItem), [2, 3, 4]);
  assert.deepStrictEqual(todos.filter(c => ficaPelaBitola(false, grandes, c)).map(c => c.idItem), [1, 5]);
  assert.deepStrictEqual(todos.filter(c => ficaPelaBitola(false, [], c)).map(c => c.idItem), [1, 2, 3, 4, 5]);   // sem a prateleira grande: tudo
  // a estante sem rosca fica com o terminal JIS BSP (linha sem móvel próprio), não com o JIC
  assert.deepStrictEqual(todos.filter(c => ficaNoMovelSemLinha(['JIC', 'BSP', 'NPT'], c)).map(c => c.idItem), [5]);
  // o banjo vai para os bins da estante sem rosca mesmo com prateleira da linha
  const banjo = classificar(terminal(6, 'TERMINAL BANJO BSP', '1/4"', 'BSP', '1/4"'));
  assert.deepStrictEqual([banjo.forma, vaiParaOsBins(banjo), ficaNoMovelSemLinha(['BSP'], banjo), vaiParaOsBins(j1)], ['BANJO', true, true, false]);
  // bujões e tampões de todas as bitolas no móvel deles (pelo nome; 2026-12-18 também o de 1.1/4")
  const tp = classificar(adaptador(7, 'BUJÃO NPT', [['NPT', '1/2"']]));
  const tpGrande = classificar(adaptador(8, 'BUJÃO NPT', [['NPT', '1.1/4"']]));
  assert.ok(ehMovelDeTampoes({ nome: 'Estante bujões e tampões (12x9)' }) && !ehMovelDeTampoes({ nome: 'Estante adaptadores NPT' }));
  assert.deepStrictEqual([tp, tpGrande, niple].map(c => ficaPeloTampao(true, false, c)), [true, true, false]);
  assert.deepStrictEqual([tp, tpGrande, niple].map(c => ficaPeloTampao(false, true, c)), [false, false, true]);
  assert.deepStrictEqual([tp, tpGrande, niple].map(c => ficaPeloTampao(false, false, c)), [true, true, true]);   // sem o móvel: fica onde estava
});

teste('adaptadores nas estantes de bins: rosca principal, estante de várias roscas e sequência de estantes', () => {
  const jicNpt = classificar(adaptador(100, 'ADAPTADOR JIC X NPT', [['JIC', '9/16"'], ['NPT', '3/8"']]));
  const orbOrfs = classificar(adaptador(101, 'COTOVELO 90 ORB X ORFS', [['ORB', '9/16"'], ['ORFS', '11/16"']]));
  const npt = classificar(adaptador(102, 'NIPLE NPT', [['NPT', '1/2"'], ['NPT', '1/2"']]));
  assert.deepStrictEqual([jicNpt, orbOrfs, npt].map(c => roscaPrincipal(c.roscas)), ['JIC', 'ORFS', 'NPT']);
  const estante = (rosca: string): RegraMovel => ({ tipo: 'ESTANTE', rosca, conteudo: 'ADAPTADORES', exclusivo: true, ordemFormas: null });
  assert.ok(aceitaItem(estante('JIC'), jicNpt).ok && !aceitaItem(estante('NPT'), jicNpt).ok);   // o JIC × NPT fica só na JIC
  assert.match(aceitaItem(estante('NPT'), jicNpt).motivo!, /estante de JIC/);
  assert.ok(aceitaItem(estante('ORFS,ORB,METRICA'), orbOrfs).ok && aceitaItem(estante('NPT'), npt).ok);
  assert.strictEqual(validarMovel({ nome: 'E', tipo: 'ESTANTE', conteudo: 'ADAPTADORES', rosca: 'orfs, orb,metrica' }).rosca, 'ORFS,ORB,METRICA');
  // a prateleira também junta linhas (a de flanges: SAE61,SAE62)
  assert.strictEqual(validarMovel({ nome: 'P', tipo: 'PRATELEIRA', rosca: 'JIC,NPT' }).rosca, 'JIC,NPT');
  assert.strictEqual(rotuloRosca('ORFS,ORB,METRICA'), 'ORFS + ORB + métrica');
  // sequência: a primeira estante (2 gavetas) fica com os menores; a segunda continua com o resto
  const pequenos = [4, 4, 6, 8].map((d, i) => classificar(adaptador(110 + i, `NIPLE JIC ${i}`, [['JIC', ['7/16"', '7/16"', '9/16"', '3/4"'][i]], ['JIC', ['7/16"', '7/16"', '9/16"', '3/4"'][i]]])));
  const gradeDe = (n: number): PosicaoExistente[] => Array.from({ length: n }, (_, c) => ({ linha: 1, coluna: c + 1, andar: 1, situacao: 'LIVRE' as const, idItem: null, idRecipiente: null }));
  const resto = restoDaSequencia([{ movel: estante('JIC'), grade: gradeDe(2) }], pequenos);
  assert.deepStrictEqual(resto.itens.map(c => c.idItem), [112, 113]);
});

const grade = (linhas: number[]): PosicaoExistente[] => linhas.flatMap((q, i) =>
  Array.from({ length: q }, (_, c) => ({ linha: i + 1, coluna: c + 1, andar: 1, situacao: 'LIVRE' as const, idItem: null, idRecipiente: null })));

teste('nível com mais formas que torres: junta as parecidas (cotovelo + tee), macho e fêmea só em último caso', () => {
  // ORFS 1/2" (o print do dono): M, F, F45, F90, C90, T em 5 torres de 8
  const nivel = [
    { forma: 'MACHO' as const, n: 3, adaptador: false }, { forma: 'FEMEA_RETA' as const, n: 4, adaptador: false },
    { forma: 'FEMEA_45' as const, n: 3, adaptador: false }, { forma: 'FEMEA_90' as const, n: 3, adaptador: false },
    { forma: 'COTOVELO_90' as const, n: 2, adaptador: true }, { forma: 'TEE' as const, n: 1, adaptador: true },
  ];
  assert.deepStrictEqual([...formasQueJuntam(nivel, 8, 1)], ['TEE']);
  // faltando duas torres: depois das conexões, fêmea com fêmea, a dupla mais baixa (45° + 90°); nunca o macho
  assert.deepStrictEqual([...formasQueJuntam(nivel, 8, 2)].sort(), ['FEMEA_90', 'TEE']);
  // só macho e fêmea cabem juntos: aí junta (último caso)
  assert.deepStrictEqual([...formasQueJuntam([{ forma: 'MACHO', n: 2, adaptador: false }, { forma: 'FEMEA_RETA', n: 2, adaptador: false }], 8, 1)], ['FEMEA_RETA']);
  // não cabe na torre: não junta
  assert.strictEqual(formasQueJuntam([{ forma: 'COTOVELO_90', n: 6, adaptador: true }, { forma: 'TEE', n: 3, adaptador: true }], 8, 1).size, 0);
});

teste('estante de bins com par: pela ordem dos modelos, vaga do topo antes de item de baixo, o resto na prateleira', () => {
  let id = 300;
  const ad = (nome: string, valor: string) => classificar(adaptador(id++, nome, [['JIC', valor], ['JIC', valor]]));
  const niples = [ad('NIPLE DUPLO JIC', '7/16"-20'), ad('NIPLE DUPLO JIC', '3/4"-16')];
  const tees = [ad('TEE MACHO JIC', '7/16"-20'), ad('TEE MACHO JIC', '9/16"-18')];
  const vaga = (c: ReturnType<typeof classificar>, cod: string, valor: string) => ({ codigo: cod, descricao: `vaga ${cod}`, familia: 'NIPLE DUPLO JIC', forma: c.forma, lados: [{ ...c.roscas[0], valor, dash: dashDaRosca('JIC', valor) }, { ...c.roscas[1], valor, dash: dashDaRosca('JIC', valor) }] });
  const vagas = [vaga(niples[0], 'V6', '9/16"-18')];
  const doPar = () => true;
  const regra = { ...estanteJic, ordemModelos: ['NIPLE DUPLO JIC', 'TEE MACHO JIC'] };
  // 4 bins: os 2 niples e a vaga do niple (topo da lista) entram; dos tees só cabe o primeiro, o outro vai para a prateleira
  const r = cortarPelaEstante(regra, [...tees, ...niples], grade([2, 2]), vagas, doPar);
  assert.deepStrictEqual([r.itens.map(c => c.idItem), r.vagas.map(v => v.codigo)], [[niples[0].idItem, niples[1].idItem, tees[0].idItem], ['V6']]);
  // tee no topo: os tees passam na frente; nos niples segue a bitola (7/16, a vaga 9/16), e o niple 3/4 fica de fora
  const r2 = cortarPelaEstante({ ...estanteJic, ordemModelos: ['TEE MACHO JIC'] }, [...tees, ...niples], grade([2, 2]), vagas, doPar);
  assert.deepStrictEqual([r2.itens.map(c => c.idItem), r2.vagas.length], [[tees[0].idItem, tees[1].idItem, niples[0].idItem], 1]);
  // a peça de outra rosca (fixa) ocupa o bin primeiro
  const r3 = cortarPelaEstante(regra, [...tees, ...niples], grade([2, 2]), vagas, c => c.length > 0 && tees.every(t => t.roscas !== c));
  assert.strictEqual(r3.itens.filter(c => tees.includes(c)).length, 2);
  assert.strictEqual(cortarPelaEstante(regra, niples, grade([1]), vagas, doPar).itens.length, 1);
});

teste('estante: bitola em linha nova, divide a linha só se couber, transborda para a seguinte', () => {
  let id = 100;
  const ad = (n: number, valor: string) => Array.from({ length: n }, () => adaptador(id++, 'NIPLE DUPLO JIC', [['JIC', valor], ['JIC', valor]]));
  const itens = [...ad(3, '7/16"-20'), ...ad(5, '9/16"-18'), ...ad(1, '3/4"-16'), ...ad(3, '7/8"-14')].map(classificar);
  // (estante mista: uma bitola por linha; a de adaptadores vai modelo por modelo, teste abaixo)
  const p = montarEstante({ ...estanteJic, conteudo: 'MISTO' }, itens, grade([4, 4, 4]));
  const linhaDe = (dash: number) => [...new Set(p.posicoes.filter(q => q.dash === dash).map(q => q.linha))];
  assert.deepStrictEqual(linhaDe(4), [1]);           // 3 na linha 1 (sobra 1)
  assert.deepStrictEqual(linhaDe(6), [2, 3]);        // 5 não cabem no resto da linha 1: começa na 2 e continua na 3
  assert.deepStrictEqual(linhaDe(8), [3]);           // 1 cabe inteiro no resto da linha 3 (divide a linha)
  assert.strictEqual(p.sobras.length, 3);            // −10 (3 peças) não cabe nas 2 que sobraram
  assert.match(p.sobras[0].motivo, /não coube/);
  assert.strictEqual(p.posicoes.filter(q => q.situacao === 'LIVRE').length, 3);
  assert.strictEqual(p.linhas[2].rotulo, '−6 · 3/8" + −8 · 1/2"');
  // gaveta reservada não recebe item
  const g = grade([4]); g[0].situacao = 'RESERVADA';
  const r = montarEstante(estanteJic, itens.slice(0, 3), g);
  assert.ok(!r.posicoes.some(q => q.coluna === 1 && q.linha === 1));
});

teste('validações e endereço', () => {
  assert.throws(() => validarMovel({}), /nome/);
  assert.throws(() => validarMovel({ nome: 'X', rosca: 'ABC' }), /Rosca/);
  const m = validarMovel({ nome: ' Prateleira JIC ', rosca: 'jic', ordemFormas: ['MACHO', 'xx', 'FEMEA_RETA'] });
  assert.strictEqual(m.nome, 'Prateleira JIC');
  assert.strictEqual(m.ordemFormas, 'MACHO,FEMEA_RETA');
  assert.strictEqual(m.exclusivo, true);
  assert.throws(() => validarGrade([{ quantidade: 0 }]), /1 a 60/);
  assert.deepStrictEqual(validarGrade([{ quantidade: 15, idRecipiente: 3 }]), [{ quantidade: 15, idRecipiente: 3 }]);
  assert.strictEqual(enderecoTexto('Prateleira JIC', { linha: 2, coluna: 3, andar: 1 }, true), 'Prateleira JIC · L2 C3 A1');
  assert.strictEqual(enderecoTexto('Estante JIC', { linha: 2, coluna: 3, andar: 1 }, false), 'Estante JIC · L2 C3');
  assert.ok(enderecoTexto('x'.repeat(60), { linha: 1, coluna: 1, andar: 1 }, true).length <= 60);
});

const caixa = (id: number, codigo: string, versoes = 1): CaixaRolamento => ({
  idFamilia: id, familia: `Rolamento ${codigo}`, leitura: lerCodigoRolamento(`Rolamento ${codigo}`),
  itens: Array.from({ length: versoes }, (_, i) => ({ idItem: id * 10 + i, sku: `${codigo}-V${i}` })),
});

teste('rolamentos: lê o código', () => {
  const l = (t: string) => { const x = lerCodigoRolamento(t)!; return `${x.serie}|${x.furo}`; };
  assert.strictEqual(l('Rolamento 6202'), '62|15');
  assert.strictEqual(l('Rolamento 6000'), '60|10');
  assert.strictEqual(l('Rolamento 6305'), '63|25');
  assert.strictEqual(l('Rolamento 608'), 'MINI|8');
  assert.strictEqual(l('Rolamento SS608'), 'MINI|8');
  assert.strictEqual(l('Rolamento 16004'), '160|20');
  assert.strictEqual(l('Rolamento 30207'), '302|35');
  assert.strictEqual(l('Rolamento UC205'), 'UC2|25');
  assert.strictEqual(l('Rolamento UC205-16'), 'UC2|25.4');
  assert.strictEqual(l('Rolamento HK2020'), 'HK|20');
  assert.strictEqual(lerCodigoRolamento('Rolamento sem código'), null);
  assert.deepStrictEqual(lerSeries(' mini, 60 ,68+69,,'), [['MINI'], ['60'], ['68', '69']]);
});

const lista = [caixa(1, '6202', 3), caixa(2, '6000'), caixa(3, '608', 11), caixa(4, '6302'), caixa(5, '6201'), caixa(6, '6902'), caixa(7, 'UC204'), caixa(8, '6802')];
const rotulos = (n: ReturnType<typeof niveisRolamentos>['niveis']) => n.map(x => `${x.rotulo}: ${x.caixas.map(c => c.leitura!.codigo).join(' ')}`);

teste('rolamentos: três arranjos', () => {
  const serie = niveisRolamentos({ arranjo: 'SERIE', series: null, porLinha: null, porTorre: null }, lista);
  assert.deepStrictEqual(rotulos(serie.niveis), ['Miniaturas: 608', 'Série 60: 6000', 'Série 62: 6201 6202', 'Série 63: 6302', 'Série 68: 6802', 'Série 69: 6902', 'UC 2xx: UC204']);
  // séries do móvel: filtram e ordenam; o + junta no mesmo nível
  const so = niveisRolamentos({ arranjo: 'SERIE', series: '62, 68+69, MINI', porLinha: null, porTorre: null }, lista);
  assert.deepStrictEqual(rotulos(so.niveis), ['Série 62: 6201 6202', 'Série 68 + Série 69: 6802 6902', 'Miniaturas: 608']);
  const furo = niveisRolamentos({ arranjo: 'FURO', series: null, porLinha: null, porTorre: null }, lista);
  assert.deepStrictEqual(rotulos(furo.niveis), ['Furo até 9 mm: 608', 'Furo 10 mm: 6000', 'Furo 12 mm: 6201', 'Furo 15 mm: 6202 6302 6802 6902', 'Furo 20 mm: UC204']);
  const corrido = niveisRolamentos({ arranjo: 'CODIGO', series: null, porLinha: null, porTorre: null }, lista);
  assert.deepStrictEqual(rotulos(corrido.niveis), [': 608 6000 6201 6202 6302 6802 6902 UC204']);
  assert.strictEqual(niveisRolamentos({ arranjo: 'SERIE', series: null, porLinha: null, porTorre: null }, [{ ...caixa(9, 'X'), leitura: null }]).sobras.length, 1);
});

teste('rolamentos: montar prateleira, torre e estante', () => {
  // código corrido com 3 caixas por nível: quebra e rotula pelo intervalo
  const p = montarRolamentos({ tipo: 'PRATELEIRA', arranjo: 'CODIGO', series: null, porLinha: 3, porTorre: null }, lista, []);
  assert.deepStrictEqual(p.linhas.map(l => l.rotulo), ['608 a 6201', '6202 a 6802', '6902 a UC204']);
  assert.ok(p.posicoes.every(x => x.andar === 1 && x.idFamilia && !x.idItem));
  // torre de 2 gavetinhas, com uma reservada no caminho
  const t = montarRolamentos({ tipo: 'PRATELEIRA', arranjo: 'SERIE', series: '62+63', porLinha: null, porTorre: 2 }, lista,
    [{ linha: 1, coluna: 1, andar: 2, situacao: 'RESERVADA', idItem: null, idRecipiente: null }]);
  assert.deepStrictEqual(t.posicoes.map(x => `${x.idFamilia}@${x.coluna}.${x.andar}`), ['5@1.1', '1@2.1', '4@2.2']);
  // estante: grade física de 2 linhas de 3
  const grade: PosicaoExistente[] = [1, 2].flatMap(linha => [1, 2, 3].map(coluna => ({ linha, coluna, andar: 1, situacao: 'LIVRE' as const, idItem: null, idRecipiente: null })));
  const e = montarRolamentos({ tipo: 'ESTANTE', arranjo: 'SERIE', series: '60+62, 63+68+69', porLinha: null, porTorre: null }, lista, grade);
  assert.strictEqual(e.posicoes.filter(x => x.situacao === 'ITEM').length, 6);
  assert.deepStrictEqual(e.linhas.map(l => l.rotulo), ['Série 60 + Série 62', 'Série 63 + Série 68 + Série 69']);
  assert.strictEqual(rotuloNivelRolamentos('FURO', [lerCodigoRolamento('6202')!, lerCodigoRolamento('6302')!]), 'Furo 15 mm');
  // validação do móvel de rolamentos
  const m = validarMovel({ nome: 'Rolamentos', conteudo: 'ROLAMENTOS', arranjo: 'furo', series: 'mini,60', porTorre: 4 });
  assert.deepStrictEqual([m.arranjo, m.series, m.porLinha, m.porTorre], ['FURO', 'MINI, 60', null, 4]);
  assert.strictEqual(validarMovel({ nome: 'JIC', series: '60' }).series, null);
  assert.throws(() => validarMovel({ nome: 'R', conteudo: 'ROLAMENTOS', porTorre: 50 }), /1 a 20/);
});

teste('macho ou fêmea de cada lado do adaptador, pelo nome', () => {
  const nomes = [
    'ADAPTADOR RETO MACHO ORB X MACHO JIC - 7/16"-20 X 7/16"-20',
    'ADAPTADOR RETO MACHO JIC X FÊMEA JIC GIRATÓRIA - 9/16"-18 X 9/16"-18',
    'ADAPTADOR FÊMEA FIXA NPT X MACHO JIC - 1/8"-27 X 7/16"-20',
    'NIPLE DUPLO JIC - 9/16"-18 X 9/16"-18',
    'UNIÃO COMPRIDA JIC - 1.1/16"-12',
    'ADAPTADOR MACHO JIC PARA SOLDA - 3/4"-16',
    'TAMPÃO MACHO NPT - 1/2"-14',
    'ADAPTADORES - BUJAO METRICO SEXTAVADO INTERNO - M12',
    'LUVA NPT - 1/2"-14', 'BUCHA DE REDUÇÃO NPT - 1/2"-14 X 1/8"-27', 'CONECTOR MACHO 08 X 1/4 BSP',
  ];
  assert.deepStrictEqual(nomes.map(n => ladosDoNome(n)), ['M×M', 'M×F', 'F×M', 'M×M', 'M×M', 'M×solda', 'M', '', 'F×F', 'M×F', 'tubo×M']);
  // na ordem das roscas do item (a da medida): JIC 7/16 primeiro → macho × fêmea
  assert.strictEqual(ladosDoNome(nomes[2], ['JIC', 'NPT']), 'M×F');
  assert.strictEqual(ladosDoNome(nomes[2], ['NPT', 'JIC']), 'F×M');
});

teste('estante de adaptadores: modelo por modelo na ordem do dono, a redução macho × macho junto dos niples', () => {
  let id = 700;
  const ad = (nome: string, a: string, b: string) => classificar(adaptador(id++, nome, [['JIC', a], ['JIC', b]]));
  const n6 = ad('NIPLE DUPLO JIC', '9/16"-18', '9/16"-18'), n4 = ad('NIPLE DUPLO JIC', '7/16"-20', '7/16"-20');
  const red = ad('NIPLE DUPLO JIC', '9/16"-18', '7/16"-20');
  const mf4 = ad('ADAPTADOR RETO MACHO JIC X FÊMEA JIC GIRATÓRIA', '7/16"-20', '7/16"-20');
  const mf6 = ad('ADAPTADOR RETO MACHO JIC X FÊMEA JIC GIRATÓRIA', '9/16"-18', '9/16"-18');
  for (const c of [n6, n4, red, mf4, mf6]) c.familia = familiaDoItem(c);
  assert.deepStrictEqual([red.forma, modeloDoItem(red), modeloPeloNome('ADAPTADORES - BUJAO METRICO - M12')], ['REDUCAO', 'Niple duplo JIC', 'BUJAO METRICO']);
  const ordemDe = (p: ReturnType<typeof montarEstante>) => p.posicoes.filter(q => q.idItem).sort((a, b) => a.linha - b.linha || a.coluna - b.coluna).map(q => q.idItem);
  // sem lista: pela forma (os dois são retos) e pelo nome; dentro do modelo pela bitola; o modelo segue de linha em linha
  const p = montarEstante(estanteJic, [mf6, n6, red, mf4, n4], grade([3, 3]));
  assert.deepStrictEqual(ordemDe(p), [mf4.idItem, mf6.idItem, n4.idItem, red.idItem, n6.idItem]);
  // a lista do dono manda (sem acento nem caixa)
  const q = montarEstante({ ...estanteJic, ordemModelos: ['niple duplo jic'] }, [mf6, n6, red, mf4, n4], grade([3, 3]));
  assert.deepStrictEqual(ordemDe(q), [n4.idItem, red.idItem, n6.idItem, mf4.idItem, mf6.idItem]);
  // na prateleira, cada modelo é uma torre (os niples com a redução na mesma torre)
  const prat: RegraMovel = { tipo: 'PRATELEIRA', rosca: 'JIC', conteudo: 'ADAPTADORES', exclusivo: true, ordemFormas: null, porTorre: 8 };
  const r = montarPrateleira(prat, [mf6, n6, red, mf4, n4], []);
  const torreDe = (c: { idItem: number }) => { const x = r.posicoes.find(y => y.idItem === c.idItem)!; return `${x.linha}.${x.coluna}`; };
  assert.deepStrictEqual([torreDe(n6), torreDe(red), torreDe(mf6)], ['2.2', '2.2', '2.1']);   // (sem lista: o reto M×F antes)
});

teste('lista de modelos da tela: rosca conhecida, sem repetir (sem acento nem caixa)', () => {
  assert.deepStrictEqual(validarOrdemModelos({ rosca: 'jic', modelos: [' Niple duplo  JIC ', 'NIPLE DUPLO JIC', '', 'Adaptador reto macho JIC × fêmea JIC giratória'] }),
    { rosca: 'JIC', modelos: ['Niple duplo JIC', 'Adaptador reto macho JIC × fêmea JIC giratória'] });
  assert.throws(() => validarOrdemModelos({ rosca: 'XYZ', modelos: [] }), /linha/);
  assert.throws(() => validarOrdemModelos({ rosca: 'JIC' }), /lista/);
});
