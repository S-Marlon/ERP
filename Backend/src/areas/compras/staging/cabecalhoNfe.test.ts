import assert from 'assert';
import { cabecalhoDoXml, dataEmissaoNfe } from './cabecalhoNfe';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('data de emissão na hora da nota', () => {
  assert.strictEqual(dataEmissaoNfe('2025-11-15T08:37:58-03:00'), '2025-11-15 08:37:58');
  assert.strictEqual(dataEmissaoNfe('2025-11-15'), '2025-11-15 00:00:00');
  assert.strictEqual(dataEmissaoNfe('2025-02-30T10:00:00-03:00'), null);
  assert.strictEqual(dataEmissaoNfe('15/11/2025'), null);
  assert.strictEqual(dataEmissaoNfe(null), null);
});

teste('cabeçalho do XML', () => {
  const xml = `<nfeProc><NFe><infNFe><ide><cUF>35</cUF><serie>3</serie><nNF>1687571</nNF><dhEmi>2026-11-04T05:33:00-03:00</dhEmi>
    <NFref><refNF><serie>9</serie></refNF></NFref></ide><cobr><fat><nFat>1</nFat></fat></cobr></infNFe></NFe></nfeProc>`;
  assert.deepStrictEqual(cabecalhoDoXml(xml), { dataEmissao: '2026-11-04 05:33:00', serie: '3' });
  assert.deepStrictEqual(cabecalhoDoXml('<ide><serie>1</serie><dEmi>2010-05-02</dEmi></ide>'), { dataEmissao: '2010-05-02 00:00:00', serie: '1' });
  assert.deepStrictEqual(cabecalhoDoXml(''), { dataEmissao: null, serie: null });
});
