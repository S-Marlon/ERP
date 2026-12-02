import assert from 'assert';
import { conferirNfse, ErroNfse, lerNfse } from './nfse';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

// Recortes dos três modelos (só as tags que o leitor usa; dados de exemplo)
const NACIONAL = `<?xml version="1.0" encoding="UTF-8"?>
<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00"><infNFSe Id="NFS35000000">
  <xLocEmi>Atibaia</xLocEmi><nNFSe>212</nNFSe><dhProc>2026-03-15T10:20:00-03:00</dhProc>
  <emit><CNPJ>65860414000136</CNPJ><xNome>MAC POCOS</xNome></emit>
  <valores><vLiq>17460.00</vLiq></valores>
  <DPS versao="1.00"><infDPS Id="DPS1"><dhEmi>2026-03-14T16:00:00-03:00</dhEmi>
    <prest><CNPJ>65860414000136</CNPJ></prest>
    <toma><CNPJ>04826712000115</CNPJ><xNome>ELEVCOM IND. E COM. DE PECAS &amp; ACES. PARA ELEVADORES LTDA</xNome></toma>
    <serv><cServ><xDescServ>Perfuração de poço artesiano 120 m</xDescServ></cServ></serv>
    <valores><vServPrest><vServ>18000.00</vServ></vServPrest></valores>
  </infDPS></DPS></infNFSe></NFSe>`;

const ABRASF = `<?xml version="1.0"?><CompNfse xmlns:ns2="http://www.abrasf.org.br/nfse.xsd"><ns2:Nfse><ns2:InfNfse Id="1">
  <ns2:Numero>4587</ns2:Numero><ns2:CodigoVerificacao>AB12-CD34</ns2:CodigoVerificacao><ns2:DataEmissao>2026-03-14T16:00:00</ns2:DataEmissao>
  <ns2:Servico><ns2:Valores><ns2:ValorServicos>18000,00</ns2:ValorServicos></ns2:Valores><ns2:Discriminacao><![CDATA[Perfuração de poço]]></ns2:Discriminacao></ns2:Servico>
  <ns2:ValoresNfse><ns2:ValorLiquidoNfse>17460.00</ns2:ValorLiquidoNfse></ns2:ValoresNfse>
  <ns2:PrestadorServico><ns2:IdentificacaoPrestador><ns2:CpfCnpj><ns2:Cnpj>65860414000136</ns2:Cnpj></ns2:CpfCnpj></ns2:IdentificacaoPrestador></ns2:PrestadorServico>
  <ns2:TomadorServico><ns2:IdentificacaoTomador><ns2:CpfCnpj><ns2:Cnpj>04.826.712/0001-15</ns2:Cnpj></ns2:CpfCnpj></ns2:IdentificacaoTomador><ns2:RazaoSocial>Elevcom</ns2:RazaoSocial></ns2:TomadorServico>
</ns2:InfNfse></ns2:Nfse></CompNfse>`;

const PAULISTANA = `<?xml version="1.0"?><NFe><ChaveNFe><NumeroNFe>991</NumeroNFe><CodigoVerificacao>XYZ</CodigoVerificacao></ChaveNFe>
  <DataEmissaoNFe>2026-02-01T09:00:00</DataEmissaoNFe><CPFCNPJPrestador><CNPJ>65860414000136</CNPJ></CPFCNPJPrestador>
  <CPFCNPJTomador><CPF>12345678909</CPF></CPFCNPJTomador><RazaoSocialTomador>José</RazaoSocialTomador><ValorServicos>500</ValorServicos>
  <Discriminacao>Limpeza de poço</Discriminacao></NFe>`;

teste('NFS-e: Padrão Nacional', () => {
  const n = lerNfse(NACIONAL);
  assert.deepStrictEqual(
    [n.padrao, n.numero, n.emitidaEm, n.valorServicos, n.valorLiquido, n.tomadorDocumento, n.prestadorDocumento],
    ['NACIONAL', '212', '2026-03-14', 18000, 17460, '04826712000115', '65860414000136']);
  assert.ok(n.tomadorNome!.includes('PECAS & ACES.') && n.descricao === 'Perfuração de poço artesiano 120 m');
});

teste('NFS-e: ABRASF (com prefixo de namespace e CDATA)', () => {
  const n = lerNfse(ABRASF);
  assert.deepStrictEqual(
    [n.padrao, n.numero, n.codigoVerificacao, n.emitidaEm, n.valorServicos, n.valorLiquido, n.tomadorDocumento, n.tomadorNome, n.descricao],
    ['ABRASF', '4587', 'AB12-CD34', '2026-03-14', 18000, 17460, '04826712000115', 'Elevcom', 'Perfuração de poço']);
});

teste('NFS-e: Prefeitura de São Paulo', () => {
  const n = lerNfse(PAULISTANA);
  assert.deepStrictEqual([n.padrao, n.numero, n.emitidaEm, n.valorServicos, n.tomadorDocumento], ['PAULISTANA', '991', '2026-02-01', 500, '12345678909']);
});

teste('NFS-e: arquivo errado e conferência com a obra', () => {
  assert.throws(() => lerNfse('não é xml'), ErroNfse);
  assert.throws(() => lerNfse('<?xml version="1.0"?><qualquer><coisa>1</coisa></qualquer>'), /Não reconheci/);
  const n = lerNfse(NACIONAL);
  assert.deepStrictEqual(conferirNfse(n, { documentoCliente: '04.826.712/0001-15', valorContratado: 18000 }), []);
  const avisos = conferirNfse(n, { documentoCliente: '11222333000181', valorContratado: 19000 });
  assert.ok(avisos.length === 2 && avisos[0].includes('tomador') && avisos[1].includes('R$ 18000,00'));
});
