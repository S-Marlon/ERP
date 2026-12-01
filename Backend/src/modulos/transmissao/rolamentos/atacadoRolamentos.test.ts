import { ATACADO_PADRAO, atacadoIgual, normalizarAtacado, planejarAtacado } from './atacadoRolamentos';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`atacadoRolamentos: ${msg}`); };

// 6202 GTOP com o varejo ancorado (R$ 12,80, custo 2,04): 4+ = 12,16; 10+ = 11,52
const g = planejarAtacado(12.8, 2.04, 1, ATACADO_PADRAO);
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

const r = normalizarAtacado({ niveis: [{ quantidade: 10, desconto: 0.1 }, { quantidade: 1, desconto: 0.2 }, { quantidade: 4, desconto: 0.05 }, { quantidade: 4, desconto: 0.07 }], markupMinimo: 0 });
assert(r.niveis.map(n => n.quantidade).join() === '4,10' && r.markupMinimo === 1.5, 'normalizar');
assert(atacadoIgual([{ quantidade: 10, preco: 11.52 }, { quantidade: 4, preco: 12.16 }], g.faixas) && !atacadoIgual([{ quantidade: 6, preco: 3 }], g.faixas), 'igual');
console.log('regra normalizada: ok');
