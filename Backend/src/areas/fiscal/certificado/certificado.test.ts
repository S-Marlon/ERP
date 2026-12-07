import assert from 'assert';
import { situacaoCertificado } from './certificado';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const existe = (c: string) => c === 'certificado/loja.pfx';

teste('situação do certificado', () => {
  assert.strictEqual(situacaoCertificado({}, existe).situacao, 'SEM_CERTIFICADO');
  assert.strictEqual(situacaoCertificado({ arquivo: 'certificado/loja.pfx' }, existe).situacao, 'SEM_SENHA');
  assert.strictEqual(situacaoCertificado({ arquivo: 'certificado/loja.txt', senha: 'x' }, existe).situacao, 'ARQUIVO_NAO_ENCONTRADO');
  assert.strictEqual(situacaoCertificado({ arquivo: 'certificado/outro.pfx', senha: 'x' }, existe).situacao, 'ARQUIVO_NAO_ENCONTRADO');
  const ok = situacaoCertificado({ arquivo: 'certificado/loja.pfx', senha: 'x' }, existe);
  assert.ok(ok.configurado && ok.situacao === 'CONFIGURADO');
  assert.ok(!JSON.stringify(ok).includes('loja.pfx'), 'a resposta não expõe o caminho do arquivo');
});
