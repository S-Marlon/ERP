import assert from 'assert';
import { ehEmpresaMaster, ErroUsuario, ficariaSemAdm, limparNome, lerAcessoDoCargo, lerSenhaUsuario, lerUsuario, podeAdministrar } from './usuarios';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const erro = (f: () => unknown, trecho: string) => {
  try { f(); } catch (e) { assert.ok(e instanceof ErroUsuario && e.message.includes(trecho), `esperava "${trecho}", veio ${(e as Error).message}`); return; }
  assert.fail(`esperava erro "${trecho}"`);
};

teste('nome limpo e dados do usuário conferidos', () => {
  assert.strictEqual(limparNome('  João   da  Silva '), 'João da Silva');
  assert.deepStrictEqual(lerUsuario({ nome: ' Ana ', idCargo: '6' }), { nome: 'Ana', idCargo: 6, idParceiro: null });
  assert.deepStrictEqual(lerUsuario({ nome: 'JS', idCargo: 6, idParceiro: '4' }), { nome: 'JS', idCargo: 6, idParceiro: 4 });
  erro(() => lerUsuario({ nome: 'A', idCargo: 1 }), 'pelo menos 2');
  erro(() => lerUsuario({ nome: 'x'.repeat(61), idCargo: 1 }), 'no máximo 60');
  erro(() => lerUsuario({ nome: 'Ana' }), 'cargo');
});

teste('não deixa a loja sem ADM ativo', () => {
  const us = [{ id: 1, ativo: true, nivel: 100 }, { id: 2, ativo: true, nivel: 40 }];
  assert.strictEqual(ficariaSemAdm(us, { id: 1, ativo: false, nivel: 100 }), true);
  assert.strictEqual(ficariaSemAdm(us, { id: 1, ativo: true, nivel: 80 }), true);
  assert.strictEqual(ficariaSemAdm(us, { id: 2, ativo: false, nivel: 40 }), false);
  assert.strictEqual(ficariaSemAdm([...us, { id: 3, ativo: true, nivel: 100 }], { id: 1, ativo: false, nivel: 100 }), false);
  // loja que ainda não tem ADM (carga não rodou): não trava
  assert.strictEqual(ficariaSemAdm([{ id: 2, ativo: true, nivel: 40 }], { id: 2, ativo: false, nivel: 40 }), false);
});

teste('senha do usuário: vazia tira, curta ou longa recusa', () => {
  assert.strictEqual(lerSenhaUsuario(''), null);
  assert.strictEqual(lerSenhaUsuario(undefined), null);
  assert.strictEqual(lerSenhaUsuario('12345'), '12345');
  erro(() => lerSenhaUsuario('123'), 'pelo menos 4');
  erro(() => lerSenhaUsuario('x'.repeat(61)), 'no máximo 60');
});

teste('só o ADM escolhido mexe em usuários e empresas (empresa sem ADM fica livre)', () => {
  assert.strictEqual(podeAdministrar(100, true), true);
  assert.strictEqual(podeAdministrar(80, true), false);
  assert.strictEqual(podeAdministrar(null, true), false);
  assert.strictEqual(podeAdministrar(null, false), true);
});

teste('acesso do cargo: completo ou só PDV, nunca o ADM', () => {
  assert.strictEqual(lerAcessoDoCargo('PDV', 40), 'PDV');
  assert.strictEqual(lerAcessoDoCargo('completo', 100), 'COMPLETO');
  erro(() => lerAcessoDoCargo('PDV', 100), 'ADM');
  erro(() => lerAcessoDoCargo('X', 40), 'Escolha');
});

teste('master: só o ADM da empresa 1', () => {
  assert.strictEqual(ehEmpresaMaster(1), true);
  assert.strictEqual(ehEmpresaMaster(2), false);
});
