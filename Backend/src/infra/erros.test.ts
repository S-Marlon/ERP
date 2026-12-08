import assert from 'assert';
import { traduzirErro } from './erros';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

class ErroCaixa extends Error { constructor(m: string, public status = 400, public detalhes?: unknown) { super(m); } }
const erroBanco = (code: string, sqlMessage = 'msg do banco') => Object.assign(new Error(sqlMessage), { code, errno: 1, sqlMessage });

teste('erro de regra de negócio passa a mensagem, o status e os detalhes', () => {
  const t = traduzirErro(new ErroCaixa('O caixa está fechado.', 409, { idCaixa: 3 }), 'Erro ao vender.');
  assert.deepStrictEqual(t, { status: 409, corpo: { error: 'O caixa está fechado.', detalhes: { idCaixa: 3 } }, registrar: false });
  assert.deepStrictEqual(traduzirErro(new ErroCaixa('Sem detalhes.'), 'x').corpo, { error: 'Sem detalhes.' });
});

teste('erros conhecidos do banco viram explicação para o operador', () => {
  assert.strictEqual(traduzirErro(erroBanco('ER_DUP_ENTRY'), 'x').status, 409);
  assert.strictEqual(traduzirErro(erroBanco('ER_DUP_ENTRY'), 'x', 'Já existe um veículo com essa placa.').corpo.error, 'Já existe um veículo com essa placa.');
  assert.match(traduzirErro(erroBanco('ER_ROW_IS_REFERENCED_2'), 'x').corpo.error, /em uso/);
  assert.strictEqual(traduzirErro(erroBanco('ER_NO_REFERENCED_ROW_2'), 'x').status, 400);
  const script = traduzirErro(erroBanco('ER_BAD_FIELD_ERROR', "Unknown column 'nova'"), 'Erro ao salvar.');
  assert.match(script.corpo.error, /^Erro ao salvar\. .*script/);
  assert.strictEqual(script.corpo.details, "Unknown column 'nova'");
  const semBanco = traduzirErro(Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }), 'x');
  assert.strictEqual(semBanco.status, 503);
  assert.match(semBanco.corpo.error, /Sem conexão com o banco/);
});

teste('erro inesperado fica com a mensagem padrão da rota e vai para o log', () => {
  assert.deepStrictEqual(traduzirErro(new TypeError('x is undefined'), 'Erro ao listar.'), { status: 500, corpo: { error: 'Erro ao listar.', details: 'x is undefined' }, registrar: true });
  assert.strictEqual(traduzirErro(null, 'Erro.').status, 500);
  // erro de chamada externa (axios, com status do outro servidor) não é regra de negócio
  assert.strictEqual(traduzirErro(Object.assign(new Error('Request failed'), { isAxiosError: true, status: 401 }), 'Erro no ML.').status, 500);
});
