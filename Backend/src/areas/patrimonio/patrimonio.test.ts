import assert from 'assert';
import { anosEntre, fatorIdade, proximoNumero, sugerirValor, totais, validarAtivo, validarAvaliacao } from './patrimonio';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('número do bem', () => {
  assert.strictEqual(proximoNumero([]), 'PAT-0001');
  assert.strictEqual(proximoNumero(['PAT-0001', 'PAT-0009', 'PAT-0003']), 'PAT-0010');
});

teste('fator da idade: linha reta pela vida útil, com residual mínimo', () => {
  assert.ok(Math.abs(anosEntre('2021-12-07', '2026-12-07') - 5) < 0.01);
  assert.strictEqual(fatorIdade('INFORMATICA', null, '2026-12-07'), 1);                 // sem data: só o estado
  assert.ok(Math.abs(fatorIdade('FERRAMENTA_MAQUINA', '2021-12-07', '2026-12-07') - 0.5) < 0.001);   // 5 de 10 anos
  assert.strictEqual(fatorIdade('INFORMATICA', '2015-01-01', '2026-12-07'), 0.2);       // passou da vida útil: residual
});

teste('sugestão de valor do lote', () => {
  const s = sugerirValor({ valorNovo: 1000, quantidade: 2, estado: 'BOM', categoria: 'MOVEL_EXPOSITOR', dataAquisicao: null, dataAvaliacao: '2026-12-07' });
  assert.deepStrictEqual(s, { fatorEstado: 0.8, fatorIdade: 1, valor: 1600 });
  const v = sugerirValor({ valorNovo: 10000, quantidade: 1, estado: 'REGULAR', categoria: 'FERRAMENTA_MAQUINA', dataAquisicao: '2021-12-07', dataAvaliacao: '2026-12-07' });
  assert.ok(Math.abs(v.valor - 3000) < 5);
});

teste('validar o bem', () => {
  assert.throws(() => validarAtivo({}), /Diga o que é/);
  assert.throws(() => validarAtivo({ descricao: 'X', categoria: 'CARRO' }), /Categoria/);
  assert.throws(() => validarAtivo({ descricao: 'X', situacao: 'BAIXADO' }), /baixa/);
  const a = validarAtivo({ descricao: ' Prensa 2" ', categoria: 'ferramenta_maquina', quantidade: '3', proprietario: ' Loja A ', baixaEm: '2026-01-01' });
  assert.strictEqual(a.descricao, 'Prensa 2"');
  assert.strictEqual(a.quantidade, 3);
  assert.strictEqual(a.proprietario, 'Loja A');
  assert.strictEqual(a.situacao, 'A_CONFERIR');
  assert.strictEqual(a.baixaEm, null);                // só guarda baixa quando baixado
  assert.throws(() => validarAtivo({ descricao: 'X', dataAquisicao: '2026-13-40' }), /data inválida/);
});

teste('validar a avaliação', () => {
  assert.throws(() => validarAvaliacao({}, '2026-12-07'), /valor/);
  const a = validarAvaliacao({ valor: '1500.555', criterio: 'mercado_usado', fatorEstado: 3 }, '2026-12-07');
  assert.strictEqual(a.valor, 1500.56);
  assert.strictEqual(a.dataAvaliacao, '2026-12-07');
  assert.strictEqual(a.criterio, 'MERCADO_USADO');
  assert.strictEqual(a.fatorEstado, 1);
});

teste('totais por proprietário e categoria', () => {
  const t = totais([
    { proprietario: 'Loja A', categoria: 'FERRAMENTA_MAQUINA', situacao: 'EM_USO', valorAtual: 1000, quantidade: 1 },
    { proprietario: 'Loja A', categoria: 'MOVEL_EXPOSITOR', situacao: 'EM_USO', valorAtual: null, quantidade: 6 },
    { proprietario: 'Sócio B', categoria: 'FERRAMENTA_MAQUINA', situacao: 'A_CONFERIR', valorAtual: 500, quantidade: 1 },
    { proprietario: 'Sócio B', categoria: 'INFORMATICA', situacao: 'BAIXADO', valorAtual: 900, quantidade: 1 },
    { proprietario: null, categoria: 'OUTROS', situacao: 'EM_USO', valorAtual: 10, quantidade: 1 },
  ]);
  assert.strictEqual(t.valor, 1510);
  assert.strictEqual(t.bens, 9);
  assert.strictEqual(t.semValor, 1);
  assert.deepStrictEqual(t.porProprietario.map(p => [p.proprietario, p.valor, p.semValor]), [['Loja A', 1000, 1], ['Sócio B', 500, 0], ['Sem proprietário', 10, 0]]);
  assert.strictEqual(t.porCategoria[0].categoria, 'FERRAMENTA_MAQUINA');
});
