import { ATACADO_PADRAO, atacadoIgual, normalizarAtacado, planejarAtacado } from './atacadoRolamentos';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`atacadoRolamentos: ${msg}`); };

// 6202 GTOP com o varejo ancorado (R$ 12,80, custo 2,04): 4+ = 12,16; 10+ = 11,52
const g = planejarAtacado(12.8, 2.04, 1, ATACADO_PADRAO, 2);
assert(!g.erro && g.varejoQuantidadeMaxima === 3, 'varejo vai até 3 un');
assert(g.faixas.map(f => `${f.quantidadeMinima}-${f.quantidadeMaxima ?? ''}=${f.preco}`).join(' ') === '4-9=12.16 10-=11.52', `degraus ${JSON.stringify(g.faixas)}`);
assert(g.faixas[1].markup === 5.6471 && !g.faixas[0].limitado, 'markup do degrau');
console.log('degraus sobre o varejo: ok');

// Varejo com pouco lucro (1ª linha 2x o custo com taxa 1,05): 10% cairia abaixo de 1,5x? 20 x 0,9 = 18 > 15,75 → não limita
const p = planejarAtacado(20, 10, 1.05, ATACADO_PADRAO);
assert(p.faixas[1].preco === 18 && !p.faixas[1].limitado, 'sem limite quando há lucro');
// Varejo quase no custo: o desconto para no markup mínimo; degrau que não baixa sai com aviso
const apertado = planejarAtacado(16, 10, 1, ATACADO_PADRAO); // mínimo 15,00: 4+ = 15,20; 10+ = 14,40 → 15,00
assert(apertado.faixas.map(f => f.preco).join() === '15.2,15' && apertado.faixas[1].limitado, `markup mínimo ${JSON.stringify(apertado.faixas)}`);
const semEspaco = planejarAtacado(15, 10, 1, ATACADO_PADRAO);
assert(semEspaco.faixas.length === 0 && semEspaco.avisos.length === 2 && semEspaco.varejoQuantidadeMaxima === null, 'sem espaço para atacado');
assert(planejarAtacado(null, 2, 1, ATACADO_PADRAO).erro && planejarAtacado(10, null, 1, ATACADO_PADRAO).erro, 'sem preço ou custo');
console.log('markup mínimo: ok');

const r = normalizarAtacado({ segunda: [{ quantidade: 10, desconto: 0.1 }, { quantidade: 1, desconto: 0.2 }, { quantidade: 4, desconto: 0.05 }, { quantidade: 4, desconto: 0.07 }], markupMinimo: 0 });
assert(r.segunda.map(n => n.quantidade).join() === '4,10' && r.markupMinimo === 1.5 && r.primeira === ATACADO_PADRAO.primeira, 'normalizar');
// Regra antiga (um degrau só para as duas linhas): vai para a 2ª linha; a 1ª começa com o padrão
const antiga = normalizarAtacado({ niveis: [{ quantidade: 4, desconto: 0.25 }, { quantidade: 10, desconto: 0.5 }], markupMinimo: 1.3 } as any);
assert(antiga.segunda.map(n => n.desconto).join() === '0.25,0.5' && antiga.primeira.map(n => n.desconto).join() === '0.05,0.1', 'regra antiga');
// Degraus por linha: FAG 6202 (18,35, custo 8,05) com -5%/-10%; GTOP com -25%/-50%
const fag = planejarAtacado(18.35, 8.05, 1, antiga, 1);
assert(fag.faixas.map(f => f.preco).join() === '17.43,16.52' && !fag.faixas.some(f => f.limitado), `1ª linha ${JSON.stringify(fag.faixas)}`);
assert(planejarAtacado(12.8, 2.04, 1, antiga, 2).faixas.map(f => f.preco).join() === '9.6,6.4', '2ª linha');
assert(planejarAtacado(18.35, 8.05, 1, antiga, null).faixas[0].preco === 17.43, 'sem linha: degraus da 1ª');
assert(atacadoIgual([{ quantidade: 10, preco: 11.52 }, { quantidade: 4, preco: 12.16 }], g.faixas) && !atacadoIgual([{ quantidade: 6, preco: 3 }], g.faixas), 'igual');
console.log('regra normalizada: ok');
