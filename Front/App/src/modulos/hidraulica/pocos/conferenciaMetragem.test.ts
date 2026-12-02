import assert from 'assert';
import { comEtapaNova, conferirPoco, etapasDaEstrutura, FontesPoco, perfilAte } from './conferenciaMetragem';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const base: FontesPoco = { contratadoM: null, relatorioM: null, pocoM: null, perfuracoes: [], perfilAteM: null, excedenteCobrado: false };
const codigos = (f: Partial<FontesPoco>) => conferirPoco({ ...base, ...f }).map(d => d.codigo);

// a estrutura do poço da Elevcom (formato gravado)
const ELEVCOM = {
  perfuracoes: [{ perfDe: 0, perfAte: 55, perfDiam: 8, perfDiamUnidade: '"' }, { perfDe: 55, perfAte: 120, perfDiam: 5, perfDiamUnidade: '"' }],
  perfilGeologico: [{ geoDe: 0, geoAte: 55 }, { geoDe: 55, geoAte: 120 }],
};

teste('conferência do poço: tudo batendo e o excedente não cobrado', () => {
  const etapas = etapasDaEstrutura(ELEVCOM);
  assert.deepStrictEqual(etapas.map(e => `${e.de}-${e.ate}`), ['0-55', '55-120']);
  assert.strictEqual(perfilAte(ELEVCOM), 120);
  const elevcom = { relatorioM: 120, pocoM: 120, perfuracoes: etapas, perfilAteM: 120 };
  assert.deepStrictEqual(codigos(elevcom), [], 'fora de obra: nada a apontar');
  // na obra: contrato de 60 m, perfurado 120 m, sem adicional
  const d = conferirPoco({ ...base, ...elevcom, contratadoM: 60 });
  assert.deepStrictEqual(d.map(x => x.codigo), ['EXCEDENTE_NAO_COBRADO']);
  assert.ok(d[0].texto.includes('60 m a mais') && d[0].correcao.tipo === 'COBRAR_EXCEDENTE');
  assert.deepStrictEqual(codigos({ ...elevcom, contratadoM: 60, excedenteCobrado: true }), []);
});

teste('conferência do poço: ficha, etapas e perfil divergentes', () => {
  // relatório 120 e ficha 60: atualiza a ficha com o que a obra mediu
  const f = conferirPoco({ ...base, relatorioM: 120, pocoM: 60 });
  assert.strictEqual(f[0].codigo, 'FICHA_DIFERENTE');
  assert.deepStrictEqual(f[0].correcao, { tipo: 'ATUALIZAR_POCO', profundidade: 120 });
  // etapas só até 60 num poço de 120: acrescenta a etapa de 60 a 120 com o diâmetro da última
  const curtas = conferirPoco({ ...base, relatorioM: 120, pocoM: 120, perfuracoes: [{ de: 0, ate: 60, diam: 6, unidade: '"' }] });
  assert.deepStrictEqual(curtas.map(x => x.codigo), ['ETAPAS_CURTAS']);
  assert.deepStrictEqual(curtas[0].correcao, { tipo: 'ADICIONAR_PERFURACAO', de: 60, ate: 120, diam: 6, unidade: '"' });
  assert.ok(curtas[0].botao.includes('60 m a 120 m'));
  // etapas além do poço: a profundidade vira a das etapas
  assert.deepStrictEqual(conferirPoco({ ...base, pocoM: 100, perfuracoes: [{ de: 0, ate: 120, diam: 6, unidade: '"' }] })[0].correcao, { tipo: 'ATUALIZAR_POCO', profundidade: 120 });
  // sem etapas, buraco, sobreposição e perfil curto
  assert.deepStrictEqual(codigos({ pocoM: 80 }), ['SEM_ETAPAS']);
  assert.ok(codigos({ pocoM: 120, perfuracoes: [{ de: 0, ate: 50, diam: 8, unidade: '"' }, { de: 60, ate: 120, diam: 6, unidade: '"' }] }).includes('ETAPAS_COM_BURACO'));
  assert.ok(codigos({ pocoM: 120, perfuracoes: [{ de: 0, ate: 70, diam: 8, unidade: '"' }, { de: 60, ate: 120, diam: 6, unidade: '"' }] }).includes('ETAPAS_SOBREPOSTAS'));
  assert.ok(codigos({ pocoM: 120, perfuracoes: [{ de: 0, ate: 120, diam: 6, unidade: '"' }], perfilAteM: 55 }).includes('PERFIL_CURTO'));
  // a ficha sem profundidade recebe a do relatório; nada de fonte nenhuma: nada a apontar
  assert.deepStrictEqual(conferirPoco({ ...base, relatorioM: 90 })[0].correcao, { tipo: 'ATUALIZAR_POCO', profundidade: 90 });
  assert.deepStrictEqual(codigos({}), []);
  // a mais grave primeiro (excedente não cobrado antes da ficha divergente)
  assert.deepStrictEqual(codigos({ relatorioM: 120, pocoM: 60, contratadoM: 60, perfuracoes: [{ de: 0, ate: 120, diam: 6, unidade: '"' }] }), ['EXCEDENTE_NAO_COBRADO', 'FICHA_DIFERENTE']);
});

teste('conferência do poço: a etapa nova entra na estrutura gravada', () => {
  const nova = comEtapaNova({ perfuracoes: [{ perfDe: 0, perfAte: 60, perfDiam: 6, perfDiamUnidade: '"' }], revestimentos: [{ revDe: 0 }] },
    { tipo: 'ADICIONAR_PERFURACAO', de: 60, ate: 120, diam: 6, unidade: '"' });
  assert.deepStrictEqual(nova.perfuracoes.map((p: any) => `${p.perfDe}-${p.perfAte}`), ['0-60', '60-120']);
  assert.strictEqual(nova.revestimentos.length, 1, 'o resto da estrutura fica');
  assert.strictEqual(comEtapaNova(null, { tipo: 'ADICIONAR_PERFURACAO', de: 0, ate: 80, diam: null, unidade: '"' }).perfuracoes.length, 1);
});
