import assert from 'assert';
import { CONFIG_PADRAO, filtrarMenu, lerConfig, telaInicialDoBalcao, telaLiberada, TELAS_BALCAO_PADRAO, TELAS_SO_PDV, telasVisiveis } from './estacao';
import type { ItemMenu } from '../../../app/layout/menuRotas';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

t('lerConfig ignora lixo e guarda o padrão', () => {
  assert.deepEqual(lerConfig(null), CONFIG_PADRAO);
  assert.deepEqual(lerConfig('{quebrado'), CONFIG_PADRAO);
  assert.deepEqual(lerConfig('{"perfil":"XYZ"}'), { perfil: 'COMPLETO', nome: '', telas: TELAS_BALCAO_PADRAO });
  assert.deepEqual(lerConfig('{"perfil":"BALCAO","nome":"Balcão 1","telas":["/vendas/pdv",3]}'),
    { perfil: 'BALCAO', nome: 'Balcão 1', telas: ['/vendas/pdv'] });
});

t('telaLiberada: sem restrição tudo; com restrição só as marcadas e as de sempre', () => {
  assert.equal(telaLiberada('/financeiro', null), true);
  assert.equal(telaLiberada(null, null), true);
  const telas = ['/vendas/pdv'];
  assert.equal(telaLiberada('/vendas/pdv', telas), true);
  assert.equal(telaLiberada('/financeiro', telas), false);
  assert.equal(telaLiberada('/configuracoes/perfil', telas), true);
  assert.equal(telaLiberada('/configuracoes/computador', telas), true);
  assert.equal(telaLiberada(null, telas), false); // rota fora do menu
});

t('filtrarMenu tira grupos vazios e o atalho do grupo não liberado', () => {
  const menu: ItemMenu[] = [
    { key: '/', label: 'Início' },
    { key: 'grp:vendas', label: 'Vendas', rota: '/vendas', children: [
      { key: '/vendas', label: 'Central' }, { key: '/vendas/pdv', label: 'PDV' }, { key: '/vendas/caixas', label: 'Caixas' },
    ] },
    { key: 'grp:financeiro', label: 'Financeiro', rota: '/financeiro', children: [{ key: '/financeiro', label: 'Receber' }] },
    { key: 'grp:ecommerce', label: 'E-commerce', children: [] },
  ];
  assert.equal(filtrarMenu(menu, null), menu);
  const f = filtrarMenu(menu, ['/vendas/pdv']);
  assert.deepEqual(f.map(i => i.key), ['grp:vendas']);
  assert.deepEqual(f[0].children!.map(i => i.key), ['/vendas/pdv']);
  assert.equal(f[0].rota, undefined);
  const g = filtrarMenu(menu, ['/vendas', '/']);
  assert.deepEqual(g.map(i => i.key), ['/', 'grp:vendas']);
  assert.equal(g[0 + 1].rota, '/vendas');
});

t('telaInicialDoBalcao prefere o PDV', () => {
  assert.equal(telaInicialDoBalcao(['/vendas/do-dia', '/vendas/pdv']), '/vendas/pdv');
  assert.equal(telaInicialDoBalcao(['/vendas/do-dia']), '/vendas/do-dia');
  assert.equal(telaInicialDoBalcao([]), '/configuracoes/computador');
});

t('cargo só PDV manda nas telas, em qualquer computador', () => {
  assert.deepEqual(telasVisiveis(null, true), TELAS_SO_PDV);
  assert.deepEqual(telasVisiveis(['/vendas/pdv', '/vendas/do-dia'], true), TELAS_SO_PDV);
  assert.deepEqual(telasVisiveis(['/vendas/do-dia'], false), ['/vendas/do-dia']);
  assert.equal(telasVisiveis(null, false), null);
});
