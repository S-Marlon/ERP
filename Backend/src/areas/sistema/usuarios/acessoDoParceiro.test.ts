import assert from 'assert';
import { parceiroPode } from './acessoDoParceiro';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('parceiro: o acesso dele é livre', () => {
  assert.strictEqual(parceiroPode('GET', '/api/estoque/consignacao/portal'), true);
  assert.strictEqual(parceiroPode('POST', '/api/estoque/consignacao/portal/precos'), true);
  assert.strictEqual(parceiroPode('POST', '/api/estoque/consignacao/portal/ajustes/'), true);
});

teste('parceiro: não grava nada fora do acesso, menos escolher o usuário', () => {
  assert.strictEqual(parceiroPode('POST', '/api/catalogo/precos/lote'), false);
  assert.strictEqual(parceiroPode('POST', '/api/estoque/ajustes'), false);
  assert.strictEqual(parceiroPode('PUT', '/api/sistema/usuarios/3'), false);
  assert.strictEqual(parceiroPode('POST', '/api/sistema/usuarios/8/uso'), true);
  assert.strictEqual(parceiroPode('POST', '/api/sistema/usuarios/8/conferir-senha'), true);
  assert.strictEqual(parceiroPode('POST', '/api/estoque/consignacao/portalx'), false);
});

teste('parceiro: não lê os dados da loja nem os outros parceiros', () => {
  assert.strictEqual(parceiroPode('GET', '/api/financeiro/receber'), false);
  assert.strictEqual(parceiroPode('GET', '/api/vendas/painel'), false);
  assert.strictEqual(parceiroPode('GET', '/api/estoque/consignacao/parceiros/4/conta'), false);
  assert.strictEqual(parceiroPode('GET', '/api/fiscal/notas'), false);
  assert.strictEqual(parceiroPode('GET', '/api/fiscal/certificado'), true);
  assert.strictEqual(parceiroPode('GET', '/api/sistema/empresas'), true);
  assert.strictEqual(parceiroPode('GET', '/api/catalogo/categorias'), true);
});
