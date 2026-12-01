import { AlvosDoItem, categoriasAcima, pisoDoGrupo, precoComGrupo, RegraGrupo, regraDoItem } from './gruposPreco';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`gruposPreco: ${msg}`); };
const regra = (alvo: RegraGrupo['alvo'], idAlvo: number | null, desconto: number, aplicaAtacado = true): RegraGrupo => ({ alvo, idAlvo, desconto, aplicaAtacado });

// Rolamento 6202 GTOP: família 500, categoria 66 (Rígidos) dentro de 65 (Rolamentos), tag 9 (Bike)
const pai = new Map<number, number | null>([[66, 65], [65, null]]);
const alvos: AlvosDoItem = { idItem: 1176, idFamilia: 500, categorias: categoriasAcima(66, pai), tags: [9] };
assert(alvos.categorias.join() === '66,65', 'categoria com a de cima');
assert(categoriasAcima(1, new Map([[1, 2], [2, 1]])).join() === '1,2', 'ciclo no cadastro não trava');

const regras = [regra('TODOS', null, 0.05), regra('CATEGORIA', 65, 0.3), regra('TAG', 9, 0.4), regra('TAG', 10, 0.5)];
assert(regraDoItem(regras, alvos)?.desconto === 0.4, 'tag ganha da categoria');
assert(regraDoItem([...regras, regra('ITEM', 1176, 0.2)], alvos)?.desconto === 0.2, 'item ganha de tudo (mesmo com desconto menor)');
assert(regraDoItem([regra('TAG', 9, 0.3), regra('TAG', 11, 0.45)], { ...alvos, tags: [9, 11] })?.desconto === 0.45, 'duas tags: o maior desconto');
assert(regraDoItem(regras, { idItem: 5, idFamilia: null, categorias: [80], tags: [] })?.alvo === 'TODOS', 'fora da categoria: "todos"');
assert(regraDoItem([regra('CATEGORIA', 65, 0.3)], { idItem: 5, idFamilia: null, categorias: [80], tags: [] }) === null, 'sem regra');
console.log('regra do item: ok');

// R$ 10,00 com 30%: 7,00; atacado 9,50 → 6,65
const r30 = regra('CATEGORIA', 65, 0.3);
assert(precoComGrupo({ precoTabela: 10, atacado: false, regra: r30, piso: null })?.preco === 7, 'varejo 30%');
assert(precoComGrupo({ precoTabela: 9.5, atacado: true, regra: r30, piso: null })?.preco === 6.65, 'atacado 30%');
assert(precoComGrupo({ precoTabela: 9.5, atacado: true, regra: { ...r30, aplicaAtacado: false }, piso: null }) === null, 'regra sem atacado');
// FAG 6202 R$ 18,35, custo 8,05, piso 1,3x com taxa 1,058: 50% daria 9,18 → piso 11,07
const piso = pisoDoGrupo(8.05, 1, 1.3, 1.058);
assert(piso === 11.07, `piso ${piso}`);
const fag = precoComGrupo({ precoTabela: 18.35, atacado: false, regra: regra('TODOS', null, 0.5), piso });
assert(fag?.preco === 11.07 && fag.limitado, 'parou no piso');
assert(precoComGrupo({ precoTabela: 10, atacado: false, regra: r30, piso: 10.5 }) === null, 'piso acima da tabela: fica a tabela');
assert(pisoDoGrupo(null, 1, 1.3, 1) === null && pisoDoGrupo(2, 10, 1.5, 1) === 30, 'piso sem custo e com fator da unidade');
console.log('preço do grupo: ok');
