import assert from 'assert';
import { ordenarData, ordenarNumero, ordenarTexto, paginacaoDaTabela, textoTotal } from './tabelas';
import { CONFIG_PADRAO, mesclarConfiguracoes } from '../configuracoes/configuracoes';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('paginação pela preferência', () => {
  const p = paginacaoDaTabela(CONFIG_PADRAO.tabelas, 50);
  assert.deepStrictEqual(p.position, ['bottomRight']);
  assert.strictEqual(p.defaultPageSize, 50);
  assert.strictEqual(p.hideOnSinglePage, true);
  assert.strictEqual(p.showTotal?.(312, [1, 50]), '1–50 de 312');
  const ambas = paginacaoDaTabela({ ...CONFIG_PADRAO.tabelas, posicaoPaginacao: 'AMBAS', mostrarTotal: false }, 20, { itensPorPagina: 15 });
  assert.deepStrictEqual(ambas.position, ['topRight', 'bottomRight']);
  assert.strictEqual(ambas.defaultPageSize, 15);
  assert.deepStrictEqual(ambas.pageSizeOptions, [10, 15, 20, 50, 100, 200]);
  assert.strictEqual(ambas.showTotal, undefined);
  assert.strictEqual(textoTotal(1500, [1001, 1500]), '1.001–1.500 de 1.500');
});

teste('preferência salva com lixo volta ao padrão', () => {
  const c = mesclarConfiguracoes({ tabelas: { posicaoPaginacao: 'MEIO', mostrarTotal: 'sim', compacta: false } });
  assert.strictEqual(c.tabelas.posicaoPaginacao, 'INFERIOR');
  assert.strictEqual(c.tabelas.mostrarTotal, true);
  assert.strictEqual(c.tabelas.compacta, false);
  assert.deepStrictEqual(mesclarConfiguracoes(null).tabelas, CONFIG_PADRAO.tabelas);
});

teste('ordenação: texto, número, data e vazio no fim', () => {
  const linhas = [{ n: 'Item 10' }, { n: 'ábaco' }, { n: null }, { n: 'Item 2' }, { n: 'Zebra' }];
  const ord = ordenarTexto<{ n: string | null }>(l => l.n);
  assert.deepStrictEqual([...linhas].sort((a, b) => ord(a, b, 'ascend')).map(l => l.n), ['ábaco', 'Item 2', 'Item 10', 'Zebra', null]);
  // o antd inverte o sinal no descendente: o vazio continua no fim
  assert.deepStrictEqual([...linhas].sort((a, b) => -ord(a, b, 'descend')).map(l => l.n), ['Zebra', 'Item 10', 'Item 2', 'ábaco', null]);
  const num = ordenarNumero<{ v: number | null }>(l => l.v);
  assert.deepStrictEqual([{ v: 3 }, { v: null }, { v: 1 }].sort((a, b) => num(a, b, 'ascend')).map(l => l.v), [1, 3, null]);
  const data = ordenarData<{ d: string }>(l => l.d);
  assert.deepStrictEqual([{ d: '2026-12-01' }, { d: '2026-01-05' }].sort((a, b) => data(a, b, 'ascend')).map(l => l.d), ['2026-01-05', '2026-12-01']);
});
