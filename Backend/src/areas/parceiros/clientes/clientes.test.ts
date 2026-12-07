import assert from 'assert';
import { daLista, linhasPreenchidas, separarLinhas, TIPOS_ENDERECO } from './clientes';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('separar o que atualiza, inclui e tira', () => {
  const r = separarLinhas([10, 11, 12], [{ id: 11, x: 'a' }, { x: 'novo' }, { id: 99, x: 'de outro' }, { id: 11, x: 'repetido' }], l => (l as any).id);
  assert.deepStrictEqual(r.atualizar.map(a => a.id), [11]);
  assert.deepStrictEqual(r.inserir.map(l => l.x), ['novo', 'de outro', 'repetido']);
  assert.deepStrictEqual(r.remover, [10, 12]);
});

teste('valores fixos e linhas vazias', () => {
  assert.strictEqual(daLista(TIPOS_ENDERECO, 'entrega'), 'ENTREGA');
  assert.strictEqual(daLista(TIPOS_ENDERECO, 'xpto'), 'PRINCIPAL');
  assert.deepStrictEqual(linhasPreenchidas<{ email: string }>([{ email: ' ' }, { email: 'a@b.com' }, null], 'email'), [{ email: 'a@b.com' }]);
});
