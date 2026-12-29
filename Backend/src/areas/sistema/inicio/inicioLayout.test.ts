import assert from 'assert';
import { layoutDoBanco, lerLayout } from './inicioLayout';

const t = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

t('limpa cartões repetidos, ids estranhos e tamanho desconhecido', () => {
  const l = lerLayout({ cartoes: [
    { id: 'TAREFAS', tamanho: 'DESTAQUE', visivel: true },
    { id: 'TAREFAS', tamanho: 'NORMAL' },
    { id: 'x; drop', tamanho: 'NORMAL' },
    { id: 'POCOS', tamanho: 'GIGANTE', visivel: false },
  ], atalhos: ['/financeiro', '/financeiro', 'http://fora', 3] });
  assert.deepStrictEqual(l, {
    cartoes: [{ id: 'TAREFAS', tamanho: 'DESTAQUE', visivel: true }, { id: 'POCOS', tamanho: 'NORMAL', visivel: false }],
    atalhos: ['/financeiro'],
  });
});

t('recusa layout sem cartões', () => {
  assert.throws(() => lerLayout(null), /inválido/);
  assert.throws(() => lerLayout({ atalhos: [] }), /cartões/);
});

t('layout estragado no banco volta null', () => {
  assert.strictEqual(layoutDoBanco('{oops'), null);
  assert.strictEqual(layoutDoBanco(null), null);
  assert.deepStrictEqual(layoutDoBanco('{"cartoes":[{"id":"FINANCEIRO"}]}'), { cartoes: [{ id: 'FINANCEIRO', tamanho: 'NORMAL', visivel: true }], atalhos: [] });
});
