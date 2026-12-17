import assert from 'assert';
import { conferirAtual, lerListaUsuarios, lerUsuarioAtual, nomeDoOperador, precisaEscolher, UsuarioResumo } from './usuarios';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const lista: UsuarioResumo[] = [
  { id: 1, nome: 'ADM', cargo: 'ADM', nivel: 100, ativo: true },
  { id: 2, nome: 'Maria', cargo: 'Vendedor', nivel: 40, ativo: true },
  { id: 3, nome: 'João', cargo: 'Caixa', nivel: 40, ativo: false },
];

t('lê o guardado no navegador e ignora lixo', () => {
  assert.equal(lerUsuarioAtual(null), null);
  assert.equal(lerUsuarioAtual('{quebrado'), null);
  assert.equal(lerUsuarioAtual('{"id":0,"nome":"x"}'), null);
  assert.deepEqual(lerUsuarioAtual('{"id":2,"nome":" Maria ","cargo":"Vendedor"}'), { id: 2, nome: 'Maria', cargo: 'Vendedor' });
  assert.deepEqual(lerListaUsuarios('{"a":1}'), []);
  assert.equal(lerListaUsuarios(JSON.stringify(lista)).length, 3);
});

t('operador: escolhido, senão perfil, senão ADM', () => {
  assert.equal(nomeDoOperador({ id: 2, nome: 'Maria', cargo: '' }, 'Marlon'), 'Maria');
  assert.equal(nomeDoOperador(null, 'Marlon'), 'Marlon');
  assert.equal(nomeDoOperador(null, 'Usuário'), 'ADM');
  assert.equal(nomeDoOperador(null, ''), 'ADM');
});

t('confere o escolhido com a lista do servidor', () => {
  assert.deepEqual(conferirAtual({ id: 2, nome: 'Mari', cargo: 'Caixa' }, lista), { id: 2, nome: 'Maria', cargo: 'Vendedor' });
  assert.equal(conferirAtual({ id: 3, nome: 'João', cargo: '' }, lista), null);   // desativado
  assert.equal(conferirAtual({ id: 9, nome: 'X', cargo: '' }, lista), null);      // apagado
});

t('balcão pergunta quem vende', () => {
  assert.equal(precisaEscolher('BALCAO', null, lista), true);
  assert.equal(precisaEscolher('BALCAO', { id: 2, nome: 'Maria', cargo: '' }, lista), false);
  assert.equal(precisaEscolher('COMPLETO', null, lista), false);
  assert.equal(precisaEscolher('BALCAO', null, []), false);  // sem cadastro (ou sem internet e sem cópia): não trava
});
