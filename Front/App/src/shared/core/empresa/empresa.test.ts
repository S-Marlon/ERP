import assert from 'assert';
import { cabecalhoDaEmpresa, chaveDaEmpresa, lerEmpresa } from './empresa';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('empresa guardada: válida, ausente ou estragada', () => {
  assert.deepStrictEqual(lerEmpresa('{"id":3,"nome":"JS Poços"}'), { id: 3, nome: 'JS Poços' });
  assert.deepStrictEqual(lerEmpresa(null), { id: 1, nome: '' });
  assert.deepStrictEqual(lerEmpresa('lixo'), { id: 1, nome: '' });
  assert.deepStrictEqual(lerEmpresa('{"id":0}'), { id: 1, nome: '' });
});

teste('chave do navegador por empresa: a 1 e as do computador não mudam', () => {
  assert.strictEqual(chaveDaEmpresa('erp.configuracoes', 1), 'erp.configuracoes');
  assert.strictEqual(chaveDaEmpresa('erp.configuracoes', 3), 't3:erp.configuracoes');
  assert.strictEqual(chaveDaEmpresa('erp:usuario-atual', 3), 'erp:usuario-atual');
  assert.strictEqual(chaveDaEmpresa('erp:empresa-atual', 2), 'erp:empresa-atual');
  assert.strictEqual(chaveDaEmpresa('t3:x', 3), 't3:x', 'não põe o prefixo duas vezes');
});

teste('cabeçalho: só as outras empresas mandam', () => {
  assert.deepStrictEqual(cabecalhoDaEmpresa(1), {});
  assert.deepStrictEqual(cabecalhoDaEmpresa(2), { 'x-tenant-id': '2' });
});
