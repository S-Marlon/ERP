import assert from 'assert';
import { escolherCepViaCep, lerNominatim, ruaParaBusca } from './enderecoGps';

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
