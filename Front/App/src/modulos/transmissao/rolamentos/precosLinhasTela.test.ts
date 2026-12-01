import { conferirPreco, contarSituacoes, leituraDoCodigo, linhasSegunda, pct } from './precosLinhasTela';
import type { AnaliseSegunda, GrupoCodigo, ItemPrecoLinha } from './rolamentosApi';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`precosLinhasTela: ${msg}`); };
const item: ItemPrecoLinha = { idItem: 1, sku: 'X', nome: null, codigo: '6202', vedacao: '2RS', linha: 1, marca: 'FAG', preco: 18.35, custo: 8, estoque: 1 };
const seg = (idItem: number, situacao: AnaliseSegunda['situacao']): AnaliseSegunda => ({
  ...item, idItem, linha: 2, referencia: null, proporcao: null, sugerido: null, proporcaoSugerida: null, markupAtual: null, markupSugerido: null,
  limitadoPor: null, situacao, sugestaoPor: null,
});
const grupos: GrupoCodigo[] = [
  { codigo: '6202', primeira: [item], segunda: [seg(2, 'MUITO_BARATA'), seg(3, 'OK')], menorPrimeira: 18.35, menorSegunda: 4.6 },
  { codigo: 'UC204', primeira: [], segunda: [seg(4, 'SEM_REFERENCIA'), seg(5, 'IGNORADO')], menorPrimeira: null, menorSegunda: 14 },
  { codigo: '6207', primeira: [item], segunda: [], menorPrimeira: 58, menorSegunda: null },
];

assert(linhasSegunda(grupos, 'AJUSTAR').map(s => s.idItem).join() === '2', 'só o que precisa ajuste');
assert(linhasSegunda(grupos, 'TODOS').length === 4 && linhasSegunda(grupos, 'IGNORADO')[0].idItem === 5, 'todos e ignorados');
const c = contarSituacoes(grupos);
assert(c.MUITO_BARATA === 1 && c.OK === 1 && c.SEM_REFERENCIA === 1 && c.IGNORADO === 1, 'contagem');
assert(grupos.map(leituraDoCodigo).join() === 'AS_DUAS,SO_SEGUNDA,SO_PRIMEIRA', 'leitura do código');
const conf = conferirPreco(12.8, { referencia: { idItem: 1, sku: 'X', marca: 'FAG', preco: 18.35, mesmaVedacao: true }, custo: 2 });
assert(pct(conf.proporcao) === '70%' && conf.markup === 6.4, 'proporção e markup do preço digitado');
console.log('precosLinhasTela: ok');
