import assert from 'assert';
import { descricaoReembolso, destinatarioDoXml, destinatarioEhDaLoja, ErroPagamentoNota, lerPagamento, motivoDispensaPagamento } from './destinatarioNota';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const xml = (dest: string) => `<NFe><emit><CNPJ>11111111000191</CNPJ><xNome>Vendedor</xNome></emit><dest>${dest}</dest></NFe>`;

teste('destinatário do XML', () => {
  assert.deepStrictEqual(destinatarioDoXml(xml('<CPF>12345678909</CPF><xNome>FULANO DE TAL</xNome>')), { tipo: 'CPF', documento: '12345678909', nome: 'FULANO DE TAL' });
  assert.deepStrictEqual(destinatarioDoXml(xml('<CNPJ>61225297000188</CNPJ><xNome>LOJA</xNome>')), { tipo: 'CNPJ', documento: '61225297000188', nome: 'LOJA' });
  assert.strictEqual(destinatarioDoXml('<NFe><emit><CNPJ>1</CNPJ></emit></NFe>'), null);
  assert.strictEqual(destinatarioDoXml(null), null);
});

teste('é da loja: mesmo CNPJ ou filial; CPF nunca é', () => {
  const loja = ['61225297000188'];
  assert.strictEqual(destinatarioEhDaLoja({ tipo: 'CNPJ', documento: '61225297000188', nome: null }, loja), true);
  assert.strictEqual(destinatarioEhDaLoja({ tipo: 'CNPJ', documento: '61225297000269', nome: null }, loja), true);
  assert.strictEqual(destinatarioEhDaLoja({ tipo: 'CNPJ', documento: '65860414000136', nome: null }, loja), false);
  assert.strictEqual(destinatarioEhDaLoja({ tipo: 'CPF', documento: '12345678909', nome: null }, loja), false);
  assert.strictEqual(destinatarioEhDaLoja({ tipo: 'CPF', documento: '12345678909', nome: null }, []), null);
  assert.strictEqual(destinatarioEhDaLoja(null, loja), null);
});

teste('ler quem pagou', () => {
  assert.deepStrictEqual(lerPagamento({ origem: 'loja', nome: 'x' }), { origem: 'LOJA', nome: null, reembolsar: false });
  assert.deepStrictEqual(lerPagamento({ origem: 'SOCIO', nome: ' Marlon ' }), { origem: 'SOCIO', nome: 'Marlon', reembolsar: false });
  assert.deepStrictEqual(lerPagamento({ origem: 'SOCIO', nome: 'Marlon', reembolsar: true }), { origem: 'SOCIO', nome: 'Marlon', reembolsar: true });
  assert.deepStrictEqual(lerPagamento({ origem: 'TERCEIRO', nome: 'João', reembolsar: false }), { origem: 'TERCEIRO', nome: 'João', reembolsar: true });
  assert.throws(() => lerPagamento({ origem: 'SOCIO' }), ErroPagamentoNota);
  assert.throws(() => lerPagamento({ origem: 'X' }), ErroPagamentoNota);
});

teste('textos da dispensa e do reembolso', () => {
  assert.strictEqual(motivoDispensaPagamento({ origem: 'SOCIO', nome: 'Marlon', reembolsar: false }), 'Paga por sócio Marlon: aporte, sem conta a pagar');
  assert.strictEqual(descricaoReembolso('123', 'Vendedor ML', 'João'), 'Reembolso a João - NF 123 - Vendedor ML');
  assert.strictEqual(descricaoReembolso(null, null, 'João'), 'Reembolso a João - NF s/n');
});
