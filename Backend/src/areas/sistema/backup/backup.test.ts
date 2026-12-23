import assert from 'assert';
import {
  arquivosParaApagar, blocoComDelimitador, dataDoArquivo, diasDesde, FIM_DO_ARQUIVO, insertsDaTabela, nomeDoArquivo, ordemDasViews, rodape,
  semDefiner, tamanhoLegivel, valorSql,
} from './backup';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('nome do arquivo e data de volta', () => {
  const d = new Date(2026, 11, 23, 9, 5);
  assert.strictEqual(nomeDoArquivo(d), 'erp-2026-12-23_0905.sql.gz');
  assert.strictEqual(dataDoArquivo('erp-2026-12-23_0905.sql.gz')?.getTime(), d.getTime());
  assert.strictEqual(dataDoArquivo('erp-2026-12-23_0905.sql.gz.parcial'), null);
  assert.strictEqual(dataDoArquivo('foto.jpg'), null);
});

teste('guarda 6 meses e sempre os 3 mais novos; outros arquivos ficam', () => {
  const agora = new Date(2026, 11, 23);
  const nomes = ['erp-2026-01-01_1000.sql.gz', 'erp-2026-07-01_1000.sql.gz', 'erp-2026-12-20_1000.sql.gz', 'anotacoes.txt', 'erp-2025-12-01_1000.sql.gz'];
  assert.deepStrictEqual(arquivosParaApagar(nomes, agora, 180, 1).sort(), ['erp-2025-12-01_1000.sql.gz', 'erp-2026-01-01_1000.sql.gz']);
  // só backups antigos: os 3 mais novos ficam mesmo vencidos
  assert.deepStrictEqual(arquivosParaApagar(['erp-2020-01-01_1000.sql.gz', 'erp-2020-01-02_1000.sql.gz', 'erp-2020-01-03_1000.sql.gz', 'erp-2019-01-01_1000.sql.gz'], agora), ['erp-2019-01-01_1000.sql.gz']);
});

teste('dias desde o último backup', () => {
  assert.strictEqual(diasDesde(null, new Date()), null);
  assert.strictEqual(diasDesde(new Date(2026, 11, 15, 12), new Date(2026, 11, 23, 11)), 7);
});

teste('valores e INSERTs: texto escapado, nulo, binário, em blocos', () => {
  assert.strictEqual(valorSql(null), 'NULL');
  assert.strictEqual(valorSql("D'água\\"), "'D\\'água\\\\'");
  assert.strictEqual(valorSql(Buffer.from([1, 255])), "X'01ff'");
  const ins = insertsDaTabela('t', ['a', 'b'], [['1', null], ['2', 'x'], ['3', 'y']], 2);
  assert.strictEqual(ins.length, 2);
  assert.strictEqual(ins[0], "INSERT INTO `t` (`a`, `b`) VALUES\n('1', NULL),\n('2', 'x');\n");
  assert.deepStrictEqual(insertsDaTabela('t', ['a'], []), []);
});

teste('definer, delimitador, ordem das views e fim do arquivo', () => {
  assert.strictEqual(semDefiner('CREATE DEFINER=`macso`@`%` TRIGGER x'), 'CREATE TRIGGER x');
  assert.ok(blocoComDelimitador('CREATE DEFINER=`a`@`b` PROCEDURE p() BEGIN SELECT 1; END').startsWith('DELIMITER ;;\nCREATE PROCEDURE p()'));
  const v = new Map([['v_total', 'CREATE VIEW `v_total` AS select * from `v_base`'], ['v_base', 'CREATE VIEW `v_base` AS select 1']]);
  assert.deepStrictEqual(ordemDasViews(v), ['v_base', 'v_total']);
  assert.ok(rodape().trimEnd().endsWith(FIM_DO_ARQUIVO));
  assert.strictEqual(tamanhoLegivel(2516582), '2,4 MB');
});
