import assert from 'assert';
import { conferirAtual, ehAdm, lerListaUsuarios, parceiroDoAtual, podeTrocarPara, soPdvDoAtual, lerUsuarioAtual, nomeDoOperador, pedeSenha, precisaEscolher, UsuarioResumo, usuariosPorEmpresa } from './usuarios';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const lista: UsuarioResumo[] = [
  { id: 1, nome: 'ADM', cargo: 'ADM', nivel: 100, ativo: true, empresa: 1 },
  { id: 2, nome: 'Maria', cargo: 'Vendedor', nivel: 40, ativo: true, empresa: 1 },
  { id: 3, nome: 'João', cargo: 'Caixa', nivel: 40, ativo: false, empresa: 1 },
  { id: 4, nome: 'ADM', cargo: 'ADM', nivel: 100, ativo: true, empresa: 3 },
];

t('lê o guardado no navegador e ignora lixo', () => {
  assert.equal(lerUsuarioAtual(null), null);
  assert.equal(lerUsuarioAtual('{quebrado'), null);
  assert.equal(lerUsuarioAtual('{"id":0,"nome":"x"}'), null);
  assert.deepEqual(lerUsuarioAtual('{"id":2,"nome":" Maria ","cargo":"Vendedor"}'), { id: 2, nome: 'Maria', cargo: 'Vendedor', empresa: 1 });
  assert.deepEqual(lerListaUsuarios('{"a":1}'), []);
  assert.equal(lerListaUsuarios(JSON.stringify(lista)).length, 4);
  assert.equal(lerListaUsuarios('[{"id":5,"nome":"x"}]')[0].empresa, 1, 'cópia antiga sem empresa = empresa 1');
});

t('operador: escolhido, senão perfil, senão ADM', () => {
  assert.equal(nomeDoOperador({ id: 2, nome: 'Maria', cargo: '', empresa: 1 }, 'Marlon'), 'Maria');
  assert.equal(nomeDoOperador(null, 'Marlon'), 'Marlon');
  assert.equal(nomeDoOperador(null, 'Usuário'), 'ADM');
  assert.equal(nomeDoOperador(null, ''), 'ADM');
});

t('confere o escolhido com a lista do servidor', () => {
  assert.deepEqual(conferirAtual({ id: 2, nome: 'Mari', cargo: 'Caixa', empresa: 1 }, lista), { id: 2, nome: 'Maria', cargo: 'Vendedor', empresa: 1 });
  assert.equal(conferirAtual({ id: 3, nome: 'João', cargo: '', empresa: 1 }, lista), null);   // desativado
  assert.equal(conferirAtual({ id: 9, nome: 'X', cargo: '', empresa: 1 }, lista), null);      // apagado
  assert.equal(conferirAtual({ id: 4, nome: 'ADM', cargo: '', empresa: 3 }, lista, 1), null);   // de outra empresa
  assert.equal(conferirAtual({ id: 4, nome: 'ADM', cargo: '', empresa: 3 }, lista, 3)?.empresa, 3);
});

t('balcão pergunta quem vende', () => {
  assert.equal(precisaEscolher('BALCAO', null, lista), true);
  assert.equal(precisaEscolher('BALCAO', { id: 2, nome: 'Maria', cargo: '', empresa: 1 }, lista), false);
  assert.equal(precisaEscolher('BALCAO', null, lista.filter(u => u.empresa === 3), 1), false, 'só conta quem é da empresa');
  assert.equal(precisaEscolher('COMPLETO', null, lista), false);
  assert.equal(precisaEscolher('BALCAO', null, []), false);  // sem cadastro (ou sem internet e sem cópia): não trava
});

t('lista por empresa: empresa sem usuário aparece, inativa e desativados não', () => {
  const g = usuariosPorEmpresa([{ id: 1, nome: 'Atimang', situacao: 'ATIVA' }, { id: 2, nome: 'Mac', situacao: 'ATIVA' }, { id: 3, nome: 'JS', situacao: 'ATIVA' }, { id: 4, nome: 'Velha', situacao: 'INATIVA' }], lista);
  assert.deepEqual(g.map(x => [x.empresa.id, x.usuarios.map(u => u.id)]), [[1, [1, 2]], [2, []], [3, [4]]]);
  assert.deepEqual(usuariosPorEmpresa([], lista)[0].usuarios.map(u => u.id), [1, 2], 'sem a lista de empresas: só a 1');
});

t('usuário com senha pede a senha ao ser escolhido (menos o que já está escolhido)', () => {
  const adm: UsuarioResumo = { id: 1, nome: 'ADM', cargo: 'ADM', nivel: 100, ativo: true, empresa: 1, temSenha: true };
  assert.equal(pedeSenha(adm, null), true);
  assert.equal(pedeSenha(adm, { id: 2, nome: 'Maria', cargo: 'Vendedor', empresa: 1 }), true);
  assert.equal(pedeSenha(adm, { id: 1, nome: 'ADM', cargo: 'ADM', empresa: 1 }), false);
  assert.equal(pedeSenha({ ...adm, temSenha: false }, null), false);
  assert.equal(lerListaUsuarios('[{"id":1,"nome":"ADM","temSenha":true}]')[0].temSenha, true);
  assert.equal(lerListaUsuarios('[{"id":1,"nome":"ADM"}]')[0].temSenha, false);
});

t('ADM: só o escolhido com cargo ADM ativo', () => {
  const l: UsuarioResumo[] = [
    { id: 1, nome: 'ADM', cargo: 'ADM', nivel: 100, ativo: true, empresa: 1 },
    { id: 2, nome: 'Maria', cargo: 'Vendedor', nivel: 40, ativo: true, empresa: 1 },
  ];
  assert.equal(ehAdm({ id: 1, nome: 'ADM', cargo: 'ADM', empresa: 1 }, l), true);
  assert.equal(ehAdm({ id: 2, nome: 'Maria', cargo: 'Vendedor', empresa: 1 }, l), false);
  assert.equal(ehAdm(null, l), false);
  assert.equal(ehAdm({ id: 9, nome: 'X', cargo: 'ADM', empresa: 1 }, l), false);
});

t('usuário de parceiro: o escolhido ligado a um parceiro entra no acesso dele', () => {
  const l = lerListaUsuarios('[{"id":1,"nome":"ADM","ativo":true},{"id":7,"nome":"JS","ativo":true,"idParceiro":4},{"id":8,"nome":"Velho","ativo":false,"idParceiro":4}]');
  assert.equal(parceiroDoAtual({ id: 7, nome: 'JS', cargo: '', empresa: 1 }, l), 4);
  assert.equal(parceiroDoAtual({ id: 1, nome: 'ADM', cargo: '', empresa: 1 }, l), null);
  assert.equal(parceiroDoAtual({ id: 8, nome: 'Velho', cargo: '', empresa: 1 }, l), null);
  assert.equal(parceiroDoAtual(null, l), null);
});

t('acesso do parceiro: troca só para o mesmo parceiro ou para quem tem senha', () => {
  const base: UsuarioResumo = { id: 1, nome: 'X', cargo: '', nivel: 40, ativo: true, empresa: 1 };
  assert.equal(podeTrocarPara({ ...base, idParceiro: 4 }, 4), true);
  assert.equal(podeTrocarPara({ ...base, temSenha: true, nivel: 100 }, 4), true);
  assert.equal(podeTrocarPara(base, 4), false);
  assert.equal(podeTrocarPara({ ...base, idParceiro: 5 }, 4), false);
  assert.equal(podeTrocarPara(base, null), true);
});

t('cargo só PDV: reconhece e só troca para outro só PDV ou quem tem senha', () => {
  const base = { id: 9, nome: 'Ana', cargo: 'Caixa', nivel: 40, ativo: true, empresa: 1 };
  const l = lerListaUsuarios(JSON.stringify([{ ...base, acesso: 'PDV' }, { ...base, id: 1, nome: 'ADM', acesso: 'X' }]));
  assert.equal(l[0].acesso, 'PDV');
  assert.equal(l[1].acesso, 'COMPLETO');
  assert.equal(soPdvDoAtual({ id: 9, nome: 'Ana', cargo: '', empresa: 1 }, l), true);
  assert.equal(soPdvDoAtual({ id: 1, nome: 'ADM', cargo: '', empresa: 1 }, l), false);
  assert.equal(podeTrocarPara({ ...base, acesso: 'PDV' }, null, true), true);
  assert.equal(podeTrocarPara({ ...base, acesso: 'COMPLETO' }, null, true), false);
  assert.equal(podeTrocarPara({ ...base, acesso: 'COMPLETO', temSenha: true }, null, true), true);
  assert.equal(podeTrocarPara({ ...base, acesso: 'COMPLETO' }, null, false), true);
});
