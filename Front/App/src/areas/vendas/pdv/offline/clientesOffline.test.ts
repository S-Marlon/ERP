import assert from 'assert';
import { buscarNaLista, incluirNaLista, validarClienteLocal } from './clientesOffline';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const agora = new Date('2026-12-18T10:00:00Z');

teste('cliente rápido offline: mesmas regras do servidor', () => {
  assert.deepStrictEqual(validarClienteLocal('  João   da Silva ', '(11) 98888-7777'), { nome: 'João da Silva', telefone: '11988887777' });
  assert.deepStrictEqual(validarClienteLocal('Ana', '+55 11 4411-2233'), { nome: 'Ana', telefone: '1144112233' });
  assert.ok('erro' in validarClienteLocal('Jo', '11988887777'));
  assert.ok('erro' in validarClienteLocal('João', '98888-7777'));
});

teste('cliente rápido offline: id negativo e o mesmo telefone não duplica', () => {
  const a = incluirNaLista([], 'João', '11988887777', agora);
  assert.ok(!('erro' in a) && a.cliente.id === -1);
  const b = incluirNaLista((a as any).lista, 'Maria', '11977776666', agora);
  assert.ok(!('erro' in b) && b.cliente.id === -2 && b.lista.length === 2);
  const c = incluirNaLista((b as any).lista, 'João Silva', '(11) 98888-7777', agora);
  assert.ok(!('erro' in c) && c.cliente.id === -1 && c.lista.length === 2);
  assert.ok('erro' in incluirNaLista([], 'X', '1', agora));
  const lista = (b as any).lista;
  assert.deepStrictEqual(buscarNaLista(lista, 'joao').map(x => x.id), [-1]);
  assert.deepStrictEqual(buscarNaLista(lista, '97777').map(x => x.id), [-2]);
  assert.strictEqual(buscarNaLista(lista, '').length, 2);
});
