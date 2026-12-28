import assert from 'assert';
import { lerAcesso, pdvPode } from './acessoDoPdv';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('lerAcesso: só PDV vira PDV', () => {
  assert.strictEqual(lerAcesso('PDV'), 'PDV');
  assert.strictEqual(lerAcesso('pdv'), 'PDV');
  assert.strictEqual(lerAcesso(null), 'COMPLETO');
  assert.strictEqual(lerAcesso('OUTRO'), 'COMPLETO');
});

teste('pdvPode: grava venda, caixa, fiado e sinal', () => {
  assert.ok(pdvPode('POST', '/api/vendas/pdv/vendas'));
  assert.ok(pdvPode('POST', '/api/vendas/pdv/vendas/12/cancelar'));
  assert.ok(pdvPode('DELETE', '/api/vendas/pdv/pedidos-abertos/3'));
  assert.ok(pdvPode('POST', '/api/vendas/caixa/abrir'));
  assert.ok(pdvPode('POST', '/api/vendas/caixa/fechar'));
  assert.ok(pdvPode('POST', '/api/vendas/adiantamentos'));
  assert.ok(pdvPode('POST', '/api/financeiro/receber/clientes/5/receber'));
  assert.ok(pdvPode('POST', '/api/financeiro/receber/9/baixas'));
  assert.ok(pdvPode('POST', '/api/sistema/usuarios/7/uso'));
});

teste('pdvPode: não grava cadastro, preço nem configuração', () => {
  assert.ok(!pdvPode('POST', '/api/catalogo/precos/lote'));
  assert.ok(!pdvPode('PUT', '/api/vendas/taxas'));
  assert.ok(!pdvPode('PUT', '/api/vendas/configuracoes'));
  assert.ok(!pdvPode('POST', '/api/financeiro/receber/baixas/4/estornar'));
  assert.ok(!pdvPode('PUT', '/api/financeiro/receber/clientes/5/credito'));
  assert.ok(!pdvPode('POST', '/api/estoque/ajustes'));
  assert.ok(!pdvPode('PUT', '/api/sistema/usuarios/7'));
});

teste('pdvPode: lê o que o PDV usa, não a gestão', () => {
  assert.ok(pdvPode('GET', '/api/vendas/pdv/itens'));
  assert.ok(pdvPode('GET', '/api/catalogo/kits/3/opcoes'));
  assert.ok(pdvPode('GET', '/api/vendas/caixa/atual'));
  assert.ok(pdvPode('GET', '/api/vendas/caixas/8'));
  assert.ok(pdvPode('GET', '/api/financeiro/receber/clientes/5'));
  assert.ok(pdvPode('GET', '/api/financeiro/receber/clientes/5/conta'));
  assert.ok(pdvPode('GET', '/api/estoque/consignacao/parceiros'));
  assert.ok(pdvPode('GET', '/api/fiscal/certificado'));
  assert.ok(!pdvPode('GET', '/api/vendas/caixas'));
  assert.ok(!pdvPode('GET', '/api/financeiro/receber'));
  assert.ok(!pdvPode('GET', '/api/financeiro/receber/resumo'));
  assert.ok(!pdvPode('GET', '/api/financeiro/pagar'));
  assert.ok(!pdvPode('GET', '/api/vendas/painel'));
  assert.ok(!pdvPode('GET', '/api/compras/notas'));
  assert.ok(!pdvPode('GET', '/api/estoque/consignacao/parceiros/4/conta'));
  assert.ok(!pdvPode('GET', '/api/inicio'));
});
