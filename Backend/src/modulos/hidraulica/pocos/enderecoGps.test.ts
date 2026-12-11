import assert from 'assert';
import { escolherCepViaCep, escolherMunicipioNominatim, lerMunicipiosIbge, lerNominatim, ruaParaBusca } from './enderecoGps';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('endereço pelo GPS: resposta do Nominatim', () => {
  const r = lerNominatim({ address: {
    road: 'Estrada do Rio Abaixo', house_number: '120', suburb: 'Terra Preta', town: 'Mairiporã', state: 'São Paulo',
    'ISO3166-2-lvl4': 'BR-SP', postcode: '07600-000', country_code: 'br',
  } });
  assert.deepStrictEqual(r, {
    endereco: 'Estrada do Rio Abaixo, 120', bairro: 'Terra Preta', cidade: 'Mairiporã', uf: 'SP', cep: '07600000', cepAproximado: false,
    descricao: 'Estrada do Rio Abaixo, 120 · Terra Preta · Mairiporã/SP · 07600-000',
  });
  // zona rural: sem rua nem CEP; a vila vira o bairro; UF pelo nome do estado
  const rural = lerNominatim({ address: { village: 'Bairro dos Pires', municipality: 'Atibaia', state: 'Sao Paulo', postcode: '1294' } });
  assert.deepStrictEqual([rural?.endereco, rural?.bairro, rural?.cidade, rural?.uf, rural?.cep, rural?.descricao],
    [null, 'Bairro dos Pires', 'Atibaia', 'SP', null, 'Bairro dos Pires · Atibaia/SP']);
  // a vila que é a própria cidade não vira bairro
  assert.strictEqual(lerNominatim({ address: { village: 'Nazaré Paulista', state: 'São Paulo' } })?.bairro, null);
  assert.strictEqual(lerNominatim({ error: 'Unable to geocode' }), null);
  assert.strictEqual(lerNominatim({ address: { country: 'Brasil' } }), null, 'só o país: nada útil');
});

teste('endereço pelo GPS: CEP pela rua no ViaCEP', () => {
  const lista = [{ cep: '07600-001', bairro: 'Centro' }, { cep: '07600-100', bairro: 'Terra Preta' }];
  assert.strictEqual(escolherCepViaCep(lista, 'terra  preta'), '07600100');
  assert.strictEqual(escolherCepViaCep(lista, 'Outro'), '07600001');
  assert.strictEqual(escolherCepViaCep({ erro: true }, null), null);
  assert.strictEqual(ruaParaBusca('Estrada do Rio Abaixo, 120'), 'Estrada do Rio Abaixo');
  assert.strictEqual(ruaParaBusca('R 1'), null);
});

teste('cidades no mapa: lista do IBGE e o município certo no Nominatim', () => {
  assert.deepStrictEqual(lerMunicipiosIbge([
    { 'municipio-id': 3138203, 'municipio-nome': 'Lavras', 'UF-sigla': 'MG', 'UF-nome': 'Minas Gerais' },
    { 'municipio-id': null, 'municipio-nome': 'x' },
  ]), [{ geocodigo: 3138203, nome: 'Lavras', uf: 'MG', estado: 'Minas Gerais' }]);
  assert.deepStrictEqual(lerMunicipiosIbge({ erro: 1 }), []);
  // resposta real (resumida) da busca "lavras": o bairro de Guarulhos e Lavras do Sul não servem
  const lista = [
    { name: 'Lavras', category: 'place', addresstype: 'suburb', lat: '-23.41', lon: '-46.43', boundingbox: ['-23.43', '-23.39', '-46.45', '-46.41'], address: { 'ISO3166-2-lvl4': 'BR-SP' } },
    { name: 'Lavras do Sul', category: 'boundary', addresstype: 'municipality', lat: '-30.73', lon: '-54.53', boundingbox: ['-30.98', '-30.47', '-54.72', '-53.66'], address: { 'ISO3166-2-lvl4': 'BR-RS' } },
    { name: 'Lavras', category: 'boundary', addresstype: 'district', lat: '-21.2425', lon: '-44.9991', boundingbox: ['-21.3', '-21.2', '-45.0', '-44.9'], address: { 'ISO3166-2-lvl4': 'BR-MG' } },
    { name: 'Lavras', category: 'boundary', addresstype: 'municipality', lat: '-21.2425512', lon: '-44.9991978', boundingbox: ['-21.4010000', '-21.1260307', '-45.1818054', '-44.8645644'], address: { 'ISO3166-2-lvl4': 'BR-MG' } },
  ];
  assert.deepStrictEqual(escolherMunicipioNominatim(lista, 'Lavras', 'MG'),
    { latitude: -21.2425512, longitude: -44.9991978, limites: [[-21.401, -45.1818054], [-21.1260307, -44.8645644]] });
  assert.strictEqual(escolherMunicipioNominatim(lista, 'Lavras', 'RS'), null);
  assert.strictEqual(escolherMunicipioNominatim([], 'Lavras', 'MG'), null);
  // nome escrito diferente no OpenStreetMap
  assert.strictEqual(escolherMunicipioNominatim([{ name: 'São João del-Rei', addresstype: 'municipality', lat: '-21.238', lon: '-44.254', boundingbox: ['-21.43', '-21.04', '-44.57', '-43.98'], address: { 'ISO3166-2-lvl4': 'BR-MG' } }], 'São João del Rei', 'MG')?.latitude, -21.238);
  // sem caixa: uma área pequena em volta do ponto
  assert.deepStrictEqual(escolherMunicipioNominatim([{ name: 'São João del-Rei', lat: '-21.1', lon: '-44.2', address: { 'ISO3166-2-lvl4': 'BR-MG' } }], 'Sao Joao del-Rei', 'mg')?.limites,
    [[-21.150000000000002, -44.25], [-21.05, -44.150000000000006]]);
});
