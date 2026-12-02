import assert from 'assert';
import { localDaObra, partesDaObra, pendenciasFora, separarPassagens } from './navegacaoObra';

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
