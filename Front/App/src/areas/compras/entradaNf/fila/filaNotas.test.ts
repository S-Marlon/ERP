import assert from 'assert';
import { ehArquivoXml, juntarNaFila, lerResumoXml, NotaNaFila, proximaPendente, situacaoDoLote } from './filaNotas';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const chave = (n: number) => `352611691944540001475500300168757117614831${String(n).padStart(2, '0')}`;
const xml = (n: number) => `<nfeProc><NFe><infNFe Id="NFe${chave(n)}" versao="4.00"><ide><nNF>${n}</nNF><dhEmi>2026-11-04T05:33:00-03:00</dhEmi></ide>
  <emit><CNPJ>1</CNPJ><xNome>FORNECEDOR ${n} LTDA</xNome></emit><dest><xNome>LOJA</xNome></dest><det nItem="1"><prod/></det>
  <total><ICMSTot><vNF>123.45</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>${chave(n)}</chNFe></infProt></protNFe></nfeProc>`;

teste('resumo do XML', () => {
  const r = lerResumoXml('a.xml', xml(1));
  assert.ok('nota' in r);
  if ('nota' in r) {
    assert.strictEqual(r.nota.chave, chave(1));
    assert.strictEqual(r.nota.fornecedor, 'FORNECEDOR 1 LTDA');
    assert.strictEqual(r.nota.valor, 123.45);
    assert.strictEqual(r.nota.emissao, '2026-11-04');
    assert.strictEqual(r.nota.numero, '1');
  }
  assert.ok('erro' in lerResumoXml('r.xml', '<resNFe><chNFe>1</chNFe></resNFe>'));
  assert.ok('erro' in lerResumoXml('e.xml', '<procEventoNFe></procEventoNFe>'));
  assert.ok('erro' in lerResumoXml('x.xml', '<html></html>'));
});

teste('juntar sem repetir e com os inválidos à parte', () => {
  const r1 = juntarNaFila([], [{ nome: '1.xml', xml: xml(1) }, { nome: '2.xml', xml: xml(2) }, { nome: '1b.xml', xml: xml(1) }, { nome: 'lixo.xml', xml: 'oi' }]);
  assert.deepStrictEqual(r1.novas, [chave(1), chave(2)]);
  assert.strictEqual(r1.repetidas, 1);
  assert.strictEqual(r1.invalidas.length, 1);
  const r2 = juntarNaFila(r1.fila, [{ nome: '2.xml', xml: xml(2) }, { nome: '3.xml', xml: xml(3) }]);
  assert.strictEqual(r2.fila.length, 3);
  assert.deepStrictEqual(r2.novas, [chave(3)]);
});

teste('próxima nota por fazer', () => {
  const n = (i: number, situacao: NotaNaFila['situacao']): NotaNaFila =>
    ({ chave: chave(i), arquivo: '', numero: null, fornecedor: null, valor: null, emissao: null, xml: '', situacao, loteId: null });
  const fila = [n(1, 'IMPORTADO'), n(2, 'EM_CONFERENCIA'), n(3, 'NOVA'), n(4, 'DESCARTADO')];
  assert.strictEqual(proximaPendente(fila, chave(2))?.chave, chave(3));
  assert.strictEqual(proximaPendente(fila, chave(3))?.chave, chave(2));
  assert.strictEqual(proximaPendente(fila, null)?.chave, chave(2));
  assert.strictEqual(proximaPendente([n(1, 'IMPORTADO')], chave(1)), null);
  assert.strictEqual(situacaoDoLote('RASCUNHO'), 'EM_CONFERENCIA');
  assert.strictEqual(situacaoDoLote(null), 'NOVA');
  assert.ok(ehArquivoXml('NF.XML') && !ehArquivoXml('foto.jpg', 'image/jpeg'));
});
