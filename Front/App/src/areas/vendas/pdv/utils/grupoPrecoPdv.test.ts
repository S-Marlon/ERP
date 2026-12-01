import { precoComGrupo, GrupoPrecoLinha } from './grupoPrecoPdv';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`grupoPrecoPdv: ${msg}`); };
const g: GrupoPrecoLinha = { nome: 'Bicicletaria', desconto: 0.3, aplicaAtacado: true, pisoBase: 2.0014 };

// Mesmos números do teste do banco: 6000-2RS GTOP 11,80 → 8,26; atacado 6+ 11,21 → 7,85; FAG 18,35 → 12,85
assert(precoComGrupo(11.8, false, g) === 8.26, 'varejo');
assert(precoComGrupo(11.21, true, g) === 7.85, 'atacado');
assert(precoComGrupo(11.21, true, { ...g, aplicaAtacado: false }) === null, 'regra sem atacado');
assert(precoComGrupo(18.35, false, { ...g, pisoBase: 11.0752 }) === 12.85, 'acima do piso');
assert(precoComGrupo(18.35, false, { ...g, desconto: 0.5, pisoBase: 11.0752 }) === 11.08, 'parou no piso');
assert(precoComGrupo(10, false, { ...g, pisoBase: 3 }, 10) === null, 'piso da caixa (fator 10) acima da tabela: fica a tabela');
assert(precoComGrupo(10, false, null) === null, 'sem grupo');
console.log('grupoPrecoPdv: ok');
