import assert from 'assert';
import { ajustarLayout, cartoesDoPacote, lerLayoutSalvo, montarLayout, moverCartao, mudarCartao, PadraoCartao } from './layoutInicio';

const t = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

const CARTOES: PadraoCartao[] = [
  { id: 'FINANCEIRO', ordem: 30, tamanho: 'NORMAL' },
  { id: 'TAREFAS', ordem: 10, tamanho: 'DESTAQUE', pacotes: ['LOJA'] },
  { id: 'POCOS', ordem: 10, tamanho: 'DESTAQUE' },
  { id: 'ATALHOS', ordem: 90, tamanho: 'COMPACTO' },
];

t('cartões da loja e das empresas de serviço', () => {
  assert.deepStrictEqual(cartoesDoPacote(CARTOES, 'SERVICOS').map(c => c.id), ['FINANCEIRO', 'POCOS', 'ATALHOS']);
  assert.strictEqual(cartoesDoPacote(CARTOES, 'LOJA').length, 4);
});

t('sem nada guardado: padrão do código pela ordem', () => {
  const { layout, origem } = montarLayout(cartoesDoPacote(CARTOES, 'SERVICOS'), ['/financeiro'], null, null);
  assert.strictEqual(origem, 'PADRAO');
  assert.deepStrictEqual(layout.cartoes.map(c => `${c.id}:${c.tamanho}`), ['POCOS:DESTAQUE', 'FINANCEIRO:NORMAL', 'ATALHOS:COMPACTO']);
  assert.deepStrictEqual(layout.atalhos, ['/financeiro']);
});

t('usuário passa na frente da empresa', () => {
  const empresa = { cartoes: [{ id: 'FINANCEIRO', tamanho: 'DESTAQUE' as const, visivel: true }], atalhos: [] };
  const usuario = { cartoes: [{ id: 'ATALHOS', tamanho: 'NORMAL' as const, visivel: false }], atalhos: ['/x'] };
  assert.strictEqual(montarLayout(CARTOES, [], usuario, empresa).origem, 'USUARIO');
  const r = montarLayout(CARTOES, [], null, empresa);
  assert.strictEqual(r.origem, 'EMPRESA');
  assert.deepStrictEqual(r.layout.cartoes[0], { id: 'FINANCEIRO', tamanho: 'DESTAQUE', visivel: true });
});

t('módulo desligado some e módulo novo entra no fim', () => {
  const salvo = { cartoes: [{ id: 'FROTA', tamanho: 'DESTAQUE' as const, visivel: true }, { id: 'ATALHOS', tamanho: 'NORMAL' as const, visivel: false }], atalhos: ['/a', '/b'] };
  const l = ajustarLayout(salvo, CARTOES, new Set(['/a']));
  assert.deepStrictEqual(l.cartoes.map(c => c.id), ['ATALHOS', 'TAREFAS', 'POCOS', 'FINANCEIRO']);
  assert.strictEqual(l.cartoes[0].visivel, false);
  assert.deepStrictEqual(l.atalhos, ['/a']);
});

t('mover e mudar tamanho', () => {
  const { layout } = montarLayout(CARTOES, [], null, null);
  const ids = layout.cartoes.map(c => c.id);
  assert.deepStrictEqual(moverCartao(layout, ids[1], -1).cartoes.map(c => c.id).slice(0, 2), [ids[1], ids[0]]);
  assert.strictEqual(moverCartao(layout, ids[0], -1), layout);
  assert.strictEqual(mudarCartao(layout, 'ATALHOS', { tamanho: 'DESTAQUE' }).cartoes.find(c => c.id === 'ATALHOS')!.tamanho, 'DESTAQUE');
});

t('layout do servidor', () => {
  assert.strictEqual(lerLayoutSalvo(null), null);
  assert.deepStrictEqual(lerLayoutSalvo({ cartoes: [{ id: 'X', tamanho: '??' }, { nada: 1 }] }), { cartoes: [{ id: 'X', tamanho: 'NORMAL', visivel: true }], atalhos: [] });
});
