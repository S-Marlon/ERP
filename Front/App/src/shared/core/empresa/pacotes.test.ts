import assert from 'assert';
import { filtrarMenuDoPacote, lerPacote, telaInicialDoPacote, telaNoPacote, usaCaixa } from './pacotes';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

const menu: any[] = [
  { key: '/', label: 'Início' },
  { key: 'grp:vendas', label: 'Vendas', children: [{ key: '/vendas/pdv', label: 'PDV' }] },
  { key: 'grp:financeiro', label: 'Financeiro', children: [{ key: '/financeiro', label: 'Receber' }, { key: '/financeiro/fundos', label: 'Fundos' }] },
  { key: 'grp:pocos', label: 'Poços', children: [{ key: '/modulos/hidraulica/pocos', label: 'Central' }] },
];

t('pacote: só SERVICOS muda; o resto (e o vazio) é LOJA', () => {
  assert.equal(lerPacote('SERVICOS'), 'SERVICOS');
  assert.equal(lerPacote(null), 'LOJA');
  assert.equal(lerPacote('xyz'), 'LOJA');
});

t('loja vê tudo; serviços sem vendas, início e fundos', () => {
  assert.equal(filtrarMenuDoPacote(menu, 'LOJA'), menu);
  const s = filtrarMenuDoPacote(menu, 'SERVICOS');
  assert.deepEqual(s.map(i => i.key), ['grp:financeiro', 'grp:pocos']);
  assert.deepEqual(s[0].children!.map(c => c.key), ['/financeiro']);
});

t('rotas: sub-rota da loja também fica fora; financeiro e módulos não', () => {
  assert.equal(telaNoPacote('/vendas/pdv', 'SERVICOS'), false);
  assert.equal(telaNoPacote('/catalogo/familias', 'SERVICOS'), false);
  assert.equal(telaNoPacote('/', 'SERVICOS'), false);
  assert.equal(telaNoPacote('/financeiro', 'SERVICOS'), true);
  assert.equal(telaNoPacote('/financeiro/fundos', 'SERVICOS'), false);
  assert.equal(telaNoPacote('/vendasx', 'SERVICOS'), true, 'prefixo só casa a rota inteira');
  assert.equal(telaNoPacote('/modulos/hidraulica/pocos/obras', 'SERVICOS'), true);
  assert.equal(telaNoPacote('/vendas/pdv', 'LOJA'), true);
});

t('tela inicial: loja no Início; serviços na central de poços (ou no financeiro)', () => {
  assert.equal(telaInicialDoPacote('LOJA', []), '/');
  assert.equal(telaInicialDoPacote('SERVICOS', ['HIDRAULICA_POCOS']), '/modulos/hidraulica/pocos');
  assert.equal(telaInicialDoPacote('SERVICOS', []), '/financeiro/painel');
});

t('pacotes: só a loja recebe pelo caixa', () => {
  assert.strictEqual(usaCaixa('LOJA'), true);
  assert.strictEqual(usaCaixa('SERVICOS'), false);
});
