import { analisarPrecosLinhas as analisarTudo, codigoDaFamilia, ItemPrecoLinha, normalizarRegra, REGRA_PADRAO, sugerirPreco, vedacaoDoSku } from './precoLinhas';

const analisarPrecosLinhas = (...args: Parameters<typeof analisarTudo>) => analisarTudo(...args).grupos;
const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`precoLinhas: ${msg}`); };
const item = (p: Partial<ItemPrecoLinha>): ItemPrecoLinha => ({
  idItem: 1, sku: 'X', nome: null, codigo: '6202', vedacao: '2RS', linha: 2, marca: null, preco: null, custo: null, estoque: 0, ...p,
});

// SKU e família
assert(vedacaoDoSku('6202-2RS-C3/FAG', '6202') === '2RS' && vedacaoDoSku('6202-ZZ/GTOPGBR', '6202') === 'ZZ', 'vedação do SKU');
assert(vedacaoDoSku('UC204-12/GTOPGBR', 'UC204-12') === 'ABERTO' && vedacaoDoSku('6305-C3/FAG', '6305') === 'ABERTO', 'sem vedação');
assert(vedacaoDoSku('608-2RS/HHMS | ABEC 5 -VERMELHO', '608') === '2RS', 'SKU com texto depois da marca');
assert(codigoDaFamilia('Rolamento 6202') === '6202' && codigoDaFamilia('Rolamento UC207-20') === 'UC207-20', 'código da família');
console.log('vedação e código: ok');

// Caso real: 6202 FAG R$ 18,35 e GTOP R$ 4,64 (custo 2,04): barata demais, sugere ~70% = R$ 12,80/12,90
const grupos = analisarPrecosLinhas([
  item({ idItem: 10, sku: '6202-2RS-C3/FAG', linha: 1, marca: 'FAG', preco: 18.35, custo: 8.05 }),
  item({ idItem: 11, sku: '6202-2RS/GTOPGBR', marca: 'GTOP-GBR', preco: 4.64, custo: 2.038 }),
  item({ idItem: 12, sku: '6202-ZZ/GTOPGBR', vedacao: 'ZZ', marca: 'GTOP-GBR', preco: 4.61, custo: 2.025 }),
], REGRA_PADRAO);
const [g] = grupos;
const s2rs = g.segunda.find(s => s.idItem === 11)!;
assert(s2rs.situacao === 'MUITO_BARATA', `6202 barata demais (${s2rs.situacao})`);
assert(s2rs.sugerido === 12.8 && s2rs.referencia?.idItem === 10 && s2rs.referencia.mesmaVedacao, `sugere R$ 12,80 (${s2rs.sugerido})`);
const szz = g.segunda.find(s => s.idItem === 12)!;
assert(szz.referencia?.idItem === 10 && !szz.referencia.mesmaVedacao && szz.situacao === 'MUITO_BARATA', 'ZZ usa a 1ª de outra vedação');
assert(g.menorPrimeira === 18.35 && g.menorSegunda === 4.61, 'menores preços');
console.log('6202 barata demais: ok');

// Situações
const um = (preco: number, custo = 2, ignorados: number[] = []) => analisarPrecosLinhas([
  item({ idItem: 1, linha: 1, preco: 20, custo: 9 }), item({ idItem: 2, preco, custo }),
], { ...REGRA_PADRAO, ignorados })[0].segunda[0];
assert(um(14).situacao === 'OK' && um(12).situacao === 'OK', 'dentro da faixa');
assert(um(18).situacao === 'PERTO_DEMAIS', 'perto demais da 1ª');
assert(um(20).situacao === 'ACIMA_DA_PRIMEIRA' && um(25).situacao === 'ACIMA_DA_PRIMEIRA', 'igual ou acima da 1ª');
assert(um(5, 2, [2]).situacao === 'IGNORADO', 'ignorado');
assert(analisarPrecosLinhas([item({ idItem: 3, preco: 5 })], REGRA_PADRAO)[0].segunda[0].situacao === 'SEM_REFERENCIA', 'sem 1ª linha');
console.log('situações: ok');

// Limites de markup
const teto = sugerirPreco(74.21, 1.53, REGRA_PADRAO); // 6902 NTN x HHMS: 70% daria R$ 51,95 = 34x o custo
assert(teto.limitadoPor === 'MARKUP_MAXIMO' && teto.sugerido === 12.2, `teto de markup (${teto.sugerido})`);
const noTeto = analisarPrecosLinhas([item({ idItem: 1, linha: 1, preco: 74.21 }), item({ idItem: 2, preco: 12.2, custo: 1.53 })], REGRA_PADRAO)[0].segunda[0];
assert(noTeto.situacao === 'OK', `já no teto de markup não é "barata demais" (${noTeto.situacao})`);
const piso = sugerirPreco(10, 6, REGRA_PADRAO); // 70% = 7,00, mas o mínimo é 6 x 1,6 = 9,60
assert(piso.limitadoPor === 'MARKUP_MINIMO' && piso.sugerido === 9.6, `piso de markup (${piso.sugerido})`);
assert(sugerirPreco(10, null, REGRA_PADRAO).sugerido === 7, 'sem custo, só o fator');
console.log('limites de markup: ok');

// Regra salva com valores fora do lugar
const r = normalizarRegra({ fatorAlvo: 0.7, fatorMinimo: 0.9, fatorMaximo: 0.5, markupMaximo: 0, ignorados: [3, 3, -1] as number[] });
assert(r.fatorMinimo === 0.7 && r.fatorMaximo === 0.7 && r.markupMaximo === null && r.ignorados.join() === '3', 'normalizar regra');
console.log('regra normalizada: ok');

// Código sem 1ª linha: sugestão pelo markup típico da 2ª linha (mediana dos itens na faixa)
const tudo = analisarTudo([
  item({ idItem: 1, codigo: '6206', linha: 1, preco: 40, custo: 17 }), item({ idItem: 2, codigo: '6206', preco: 28, custo: 5 }),   // 5,6x, na faixa
  item({ idItem: 3, codigo: '6205', linha: 1, preco: 30, custo: 13 }), item({ idItem: 4, codigo: '6205', preco: 21, custo: 3.5 }), // 6x, na faixa
  item({ idItem: 5, codigo: '6208', preco: 17.72, custo: 7.775 }),  // sem 1ª linha, 2,3x: barata demais
  item({ idItem: 6, codigo: '609', preco: 6.18, custo: 1.228 }),    // sem 1ª linha, 5x: perto do típico, fica
], { ...REGRA_PADRAO, markupMaximo: 10 });
assert(tudo.markupTipico === 5.8, `markup típico ${tudo.markupTipico}`);
// (os itens do teste não têm tipo: menos de 3 do mesmo tipo na faixa, vale o típico geral)
const s6208 = tudo.grupos.find(g => g.codigo === '6208')!.segunda[0];
assert(s6208.situacao === 'MUITO_BARATA' && s6208.sugestaoPor === 'MARKUP_TIPICO' && s6208.sugerido === 45.1, `6208 ${s6208.situacao} ${s6208.sugerido}`);
const s609 = tudo.grupos.find(g => g.codigo === '609')!.segunda[0];
assert(s609.situacao === 'SEM_REFERENCIA' && s609.sugerido === 7.1, `609 ${s609.situacao} ${s609.sugerido}`);
const fixo = analisarTudo([item({ idItem: 5, codigo: '6208', preco: 17.72, custo: 7.775 })], { ...REGRA_PADRAO, markupSemReferencia: 4 });
assert(fixo.grupos[0].segunda[0].sugerido === 31.1, 'markup fixo para quem não tem 1ª linha');
console.log('sem 1ª linha pelo markup típico: ok');

// Vizinhos do mesmo tipo e custo parecido: o 6208 (custo 7,78) usa o markup dos rígidos grandes, não o dos pequenos
const rigido = (idItem: number, codigo: string, custo: number, markup: number) => [
  item({ idItem: idItem * 10, codigo, linha: 1, preco: Math.round(custo * markup / 0.7 * 100) / 100, custo: custo * 3, categoria: 66 }),
  item({ idItem, codigo, preco: Math.round(custo * markup * 100) / 100, custo, categoria: 66 }),
];
const viz = analisarTudo([
  ...rigido(1, '608', 0.95, 10), ...rigido(2, '6000', 1.2, 9.6), ...rigido(3, '6001', 1.3, 9.9),           // pequenos, 10x
  ...rigido(4, '6206', 5.75, 4.94), ...rigido(5, '6008', 5.89, 6.47), ...rigido(6, '6305', 6.28, 6.88), ...rigido(7, '6006', 4.09, 5.84),
  item({ idItem: 8, codigo: '6208', preco: 17.72, custo: 7.775, categoria: 66 }),
], { ...REGRA_PADRAO, fatorMinimo: 0.45, fatorMaximo: 0.9, markupMaximo: 10 });
const s6208v = viz.grupos.find(g => g.codigo === '6208')!.segunda[0];
assert(s6208v.markupSugerido! < 7 && s6208v.sugerido! < 52, `6208 pelos vizinhos ${s6208v.sugerido} (${s6208v.markupSugerido}x)`);
console.log('markup pelos vizinhos do mesmo tipo: ok');
