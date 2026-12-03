import assert from 'node:assert';
import { filtrarClientesEPocos, normalizar } from './clientesEPocosFiltro';

const cli = (idCliente: number, nome: string, x: Partial<{ telefone: string; documento: string; cidade: string }> = {}) => ({
  idCliente, nome, telefone: x.telefone ?? null, telefone2: null, documento: x.documento ?? null, cidade: x.cidade ?? null, representante: null,
});
const poco = (idPoco: number, idProprietario: number | null, identificacao: string, x: Partial<{ bairro: string; cidade: string; gps: boolean }> = {}) => ({
  idPoco, idProprietario, identificacao, endereco: null, bairro: x.bairro ?? null, cidade: x.cidade ?? null,
  latitude: x.gps === false ? null : -29.6, longitude: x.gps === false ? null : -50.7,
});

const clientes = [cli(1, 'Elevcom Elevadores', { telefone: '51999887766', cidade: 'Taquara' }), cli(2, 'João Silva', { documento: '12345678901', cidade: 'Parobé' })];
const pocos = [poco(10, 1, 'Poço sede', { bairro: 'Centro' }), poco(11, 1, 'Poço fundos', { gps: false }), poco(20, 2, 'Poço sítio', { bairro: 'Morro Azul' }), poco(30, null, 'Poço avulso')];

{
  const r = filtrarClientesEPocos(clientes, pocos, '', true);
  assert.deepStrictEqual(r.grupos.map(g => [g.cliente.idCliente, g.pocos.map(p => p.idPoco)]), [[1, [10, 11]], [2, [20]]]);
  assert.deepStrictEqual(r.semDono.map(p => p.idPoco), [30]);
  assert.strictEqual(r.semGps, 1);
  console.log('sem busca: todos, com os poços sem dono: ok');
}
{
  const r = filtrarClientesEPocos(clientes, pocos, 'elevcom', true);
  assert.deepStrictEqual(r.grupos.map(g => [g.cliente.idCliente, g.pocos.length]), [[1, 2]]);
  assert.deepStrictEqual(r.semDono, []);
  console.log('cliente que bate mostra todos os poços dele: ok');
}
{
  const r = filtrarClientesEPocos(clientes, pocos, 'morro', true);
  assert.deepStrictEqual(r.grupos.map(g => [g.cliente.idCliente, g.pocos.map(p => p.idPoco)]), [[2, [20]]]);
  console.log('busca pelo bairro do poço traz o dono: ok');
}
{
  const r = filtrarClientesEPocos(clientes, pocos, 'joao', true);
  assert.strictEqual(r.grupos[0].cliente.idCliente, 2);
  assert.strictEqual(r.grupos.length, 1);
  console.log('sem acento acha com acento: ok');
}
{
  assert.strictEqual(filtrarClientesEPocos(clientes, pocos, '(51) 99988', true).grupos[0].cliente.idCliente, 1);
  assert.strictEqual(filtrarClientesEPocos(clientes, pocos, '123.456', true).grupos[0].cliente.idCliente, 2);
  console.log('telefone e CPF com máscara: ok');
}
{
  const r = filtrarClientesEPocos(clientes, pocos, '', false);
  assert.deepStrictEqual(r.semDono, []);
  assert.deepStrictEqual(r.idsPocos, [10, 11, 20]);
  console.log('com filtro de cliente, sem os poços sem dono: ok');
}
assert.strictEqual(normalizar('  Parobé '), 'parobe');
console.log('normalizar: ok');
