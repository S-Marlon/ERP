import assert from 'assert';
import { conferirNfe, lerNfeXml, textoDoConteudo, validarAnexo } from './anexosPedido';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const CHAVE = '35261212345678000199550010000012341000012345';
const XML = `<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${CHAVE}" versao="4.00">
<ide><cUF>35</cUF><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-12-05T10:31:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000199</CNPJ><xNome>Loja</xNome></emit><dest><CNPJ>11222333000181</CNPJ><xNome>AIR FILTER LTDA</xNome></dest>
<total><ICMSTot><vProd>1720.95</vProd><vNF>1720.95</vNF></ICMSTot></total></infNFe></NFe>
<protNFe><infProt><chNFe>${CHAVE}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`;

teste('lê a NF-e do XML', () => {
  const n = lerNfeXml(XML);
  assert.deepStrictEqual(n, { numero: 1234, serie: 1, chave: CHAVE, emitidaEm: '2026-12-05', valor: 1720.95,
    destinatarioDocumento: '11222333000181', destinatarioNome: 'AIR FILTER LTDA', modelo: '55' });
});

teste('XML que não é NF-e', () => {
  assert.throws(() => lerNfeXml('<CompNfse><Numero>1</Numero></CompNfse>'), /não é de uma NF-e/);
});

teste('chave pelo Id quando não tem protocolo', () => {
  assert.strictEqual(lerNfeXml(XML.replace(/<protNFe>[\s\S]*<\/protNFe>/, '')).chave, CHAVE);
});

teste('conferência com o pedido', () => {
  const n = lerNfeXml(XML);
  assert.deepStrictEqual(conferirNfe(n, { total: 1720.95, documentoCliente: '11.222.333/0001-81' }), []);
  const avisos = conferirNfe(n, { total: 1700, documentoCliente: '99888777000166' });
  assert.strictEqual(avisos.length, 2);
});

teste('validação do envio', () => {
  const xml = { nome: 'nota.xml', conteudo: `data:text/xml;base64,${Buffer.from(XML).toString('base64')}` };
  assert.strictEqual(validarAnexo({ tipo: 'NFE_XML', arquivo: xml }).tipo, 'NFE_XML');
  assert.throws(() => validarAnexo({ tipo: 'OUTRO', arquivo: xml }), /XML da NF-e/);
  assert.throws(() => validarAnexo({ tipo: 'NFE_XML', arquivo: { nome: 'a.pdf', conteudo: 'data:application/pdf;base64,AA==' } }), /arquivo .xml/);
  assert.throws(() => validarAnexo({ tipo: 'XPTO', arquivo: xml }), /inválido/);
  assert.throws(() => validarAnexo({ tipo: 'OUTRO' }), /Escolha o arquivo/);
  assert.strictEqual(lerNfeXml(textoDoConteudo(xml.conteudo)).numero, 1234);
});
