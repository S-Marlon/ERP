import assert from 'assert';
import { avisoMetroExcedente, localDaObra, localEPoco, metragemDaObra, partesDaObra, pendenciasFora, separarPassagens } from './navegacaoObra';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const estados = (s: Parameters<typeof partesDaObra>[0], p: Parameters<typeof partesDaObra>[1] = []) =>
  Object.fromEntries(partesDaObra(s, p).map(x => [x.parte, x.estado]));

teste('partes da obra: a da etapa, pendências e o que é para depois', () => {
  // orçamento: trabalho no orçamento; execução e fechamento ainda não chegaram
  assert.deepStrictEqual(estados('ORCAMENTO'), {
    ORCAMENTO: 'AGORA', COBRANCA: 'LIVRE', RELATORIO: 'DEPOIS', MATERIAIS: 'DEPOIS', PROCESSO: 'DEPOIS', CUSTOS: 'DEPOIS', DOCUMENTOS: 'DEPOIS',
  });
  // aguardando sinal: a cobrança é a da etapa
  assert.strictEqual(estados('AGUARDANDO_SINAL').COBRANCA, 'AGORA');
  // em execução com materiais sem conferir (pendência): a parte fica marcada com a contagem e a gravidade mais alta
  const exec = partesDaObra('EM_EXECUCAO', [{ gravidade: 'MEDIA', acao: 'MATERIAIS' }, { gravidade: 'ALTA', acao: 'MATERIAIS' }, { gravidade: 'BAIXA', acao: 'DADOS_OBRA' }]);
  const mat = exec.find(x => x.parte === 'MATERIAIS')!;
  assert.deepStrictEqual([mat.estado, mat.pendencias, mat.gravidade], ['PENDENTE', 2, 'ALTA']);
  assert.strictEqual(exec.find(x => x.parte === 'RELATORIO')!.estado, 'AGORA');
  assert.strictEqual(exec.find(x => x.parte === 'CUSTOS')!.estado, 'DEPOIS');
  // concluída: nada é "depois"; cancelada: nenhuma é a da etapa
  assert.ok(!Object.values(estados('CONCLUIDA')).includes('DEPOIS'));
  assert.ok(!Object.values(estados('CANCELADA')).some(e => e === 'AGORA' || e === 'DEPOIS'));
  assert.deepStrictEqual(pendenciasFora([{ acao: 'DADOS_OBRA' }, { acao: 'POCO' }, { acao: 'POCO' }, { acao: 'MATERIAIS' }]), { dados: 1, poco: 2, cliente: 0 });
});

teste('passagens: avançar no botão principal, o resto no menu', () => {
  assert.deepStrictEqual(separarPassagens('ORCAMENTO', ['AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CANCELADA']), { avancar: 'AGUARDANDO_SINAL', outras: ['EM_EXECUCAO', 'CANCELADA'] });
  assert.deepStrictEqual(separarPassagens('EM_EXECUCAO', ['AGUARDANDO_SINAL', 'CONCLUIDA', 'CANCELADA']), { avancar: 'CONCLUIDA', outras: ['AGUARDANDO_SINAL', 'CANCELADA'] });
  assert.deepStrictEqual(separarPassagens('CONCLUIDA', ['EM_EXECUCAO']), { avancar: null, outras: ['EM_EXECUCAO'] });
  assert.deepStrictEqual(separarPassagens('CANCELADA', ['ORCAMENTO']), { avancar: null, outras: ['ORCAMENTO'] });
});

teste('onde é a obra (bairro · cidade/UF)', () => {
  assert.strictEqual(localDaObra({ bairro: 'Terra Preta', cidade: 'Mairiporã', uf: 'SP' }), 'Terra Preta · Mairiporã/SP');
  assert.strictEqual(localDaObra({ cidade: 'Campo Limpo Paulista' }), 'Campo Limpo Paulista');
  assert.strictEqual(localDaObra({ bairro: 'Centro', cidade: null }), 'Centro');
  assert.strictEqual(localDaObra({}), null);
});

teste('metro excedente e metragem perfurada', () => {
  // caso real: contrato de 60 m por R$ 18.000 (R$ 300/m) e "metro excedente" R$ 16.800 (o total dos 60 m a R$ 280)
  const aviso = avisoMetroExcedente(18000, 60, 16800);
  assert.ok(aviso && aviso.includes('parece o total') && aviso.includes('300,00'));
  assert.strictEqual(avisoMetroExcedente(18000, 60, 280), null, 'preço de 1 metro: ok');
  assert.strictEqual(avisoMetroExcedente(null, 60, 16800), null, 'sem contrato: não dá para saber');
  assert.deepStrictEqual(metragemDaObra(60, 120, false), { previstos: 60, perfurados: 120, excedente: 60, naoCobrado: true });
  assert.strictEqual(metragemDaObra(60, 120, true).naoCobrado, false, 'já lançado como adicional');
  assert.strictEqual(metragemDaObra(60, 58, false).excedente, 0, 'perfurou menos');
  assert.strictEqual(metragemDaObra(60, null, false).naoCobrado, false, 'relatório sem profundidade');
});

teste('local e dados do poço na página da obra', () => {
  const r = localEPoco({
    endereco: 'Estrada Municipal, km 4', bairro: 'Terra Preta', cidade: 'Mairiporã', uf: 'SP', cep: '07600000', localizacao: '-23.3, -46.58',
    profundidade: 120, diametroInterno: 6, vazaoAprox: 5000, vazaoAproxAproximada: true, bombaNivelEstatico: 32.5, tipoSolo: 'Cristalino', bombaMarca: 'Ebara', bombaProfundidade: 90,
  }, { cidade: 'Outra', latitude: 1, longitude: 2 });
  assert.strictEqual(r.endereco, 'Estrada Municipal, km 4 · Terra Preta');
  assert.strictEqual(r.cidadeUf, 'Mairiporã/SP', 'o relatório manda');
  assert.deepStrictEqual(r.gps, { latitude: -23.3, longitude: -46.58 });
  assert.deepStrictEqual(r.dados.map(x => `${x.rotulo}: ${x.valor}`), [
    'Profundidade: 120 m', 'Diâmetro interno: 6"', 'Vazão: ~5.000 L/h', 'Nível estático: 32,5 m', 'Formação / solo: Cristalino', 'Bomba: Ebara a 90 m',
  ]);
  // relatório vazio: o que a obra tem (poço cadastrado)
  const v = localEPoco(null, { bairro: 'Centro', cidade: 'Atibaia', uf: 'SP', latitude: -23.1, longitude: -46.5 });
  assert.deepStrictEqual([v.endereco, v.cidadeUf, v.gps?.latitude, v.dados.length], ['Centro', 'Atibaia/SP', -23.1, 0]);
  assert.strictEqual(localEPoco({ localizacao: 'perto da igreja' }, {}).gpsInvalido, 'perto da igreja');
});
