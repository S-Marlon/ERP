import assert from 'assert';
import { filtrarPorColunas, htmlFolhaConferencia, htmlFolhaLevantamento, htmlRelacao, sugerirValor, totalDaLista } from './patrimonioRegras';
import type { Ativo } from './patrimonioApi';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('sugestão igual à do backend', () => {
  assert.deepStrictEqual(sugerirValor({ valorNovo: 1000, quantidade: 2, estado: 'BOM', categoria: 'MOVEL_EXPOSITOR', dataAquisicao: null, dataAvaliacao: '2026-12-07' }),
    { fatorEstado: 0.8, fatorIdade: 1, anos: 0, valor: 1600 });
  const v = sugerirValor({ valorNovo: 10000, quantidade: 1, estado: 'REGULAR', categoria: 'FERRAMENTA_MAQUINA', dataAquisicao: '2021-12-07', dataAvaliacao: '2026-12-07' });
  assert.strictEqual(v.anos, 5);
  assert.ok(Math.abs(v.valor - 3000) < 5);
  assert.strictEqual(sugerirValor({ valorNovo: 100, quantidade: 1, estado: 'NOVO', categoria: 'INFORMATICA', dataAquisicao: '2010-01-01', dataAvaliacao: '2026-12-07' }).fatorIdade, 0.2);
});

teste('relação por proprietário sem os baixados', () => {
  const a = (numero: string, proprietario: string | null, valorAtual: number | null, situacao: Ativo['situacao'] = 'EM_USO'): Ativo => ({
    idAtivo: 1, numero, descricao: `Bem ${numero}`, categoria: 'OUTROS', marcaModelo: null, numeroSerie: null, quantidade: 1, local: null, estado: 'BOM', situacao,
    proprietario, origem: 'LEVANTAMENTO', dataAquisicao: null, dataAquisicaoEstimada: false, valorAquisicao: null, idItem: null, itemSku: null, observacao: null,
    baixaEm: null, baixaMotivo: null, operador: 'ADM', valorAtual, avaliadoEm: '2026-12-07', criterioAtual: 'INFORMADO', avaliacoes: 1,
  });
  const h = htmlRelacao([a('PAT-0001', 'Loja A', 1000), a('PAT-0002', 'Sócio <B>', 500), a('PAT-0003', 'Loja A', 99, 'BAIXADO'), a('PAT-0004', null, null)], 'Relação de bens', '2026-12-07');
  assert.ok(h.includes('PAT-0001') && !h.includes('PAT-0003'));
  assert.ok(h.includes('Sócio &lt;B&gt;'));
  assert.ok(h.includes('Sem proprietário'));
  assert.ok(h.includes('sem avaliação'));
  assert.ok(h.includes('Total geral: R$'));
});

teste('folha do levantamento: páginas, linhas numeradas e as opções', () => {
  const h = htmlFolhaLevantamento(3, 10);
  assert.strictEqual((h.match(/class="folha"/g) || []).length, 3);
  assert.ok(h.includes('Folha 3 de 3'));
  assert.ok(h.includes('<td class="n">30</td>') && !h.includes('<td class="n">31</td>'));
  assert.ok(h.includes('Proprietário:') && h.includes('Ru') && h.includes('size:A4 landscape'));
  assert.ok(h.includes('Nº etiqueta') && h.includes('Lanç.') && h.includes('já foi lançada no sistema') && !h.includes('Dig.'));
  // 10 colunas no cabeçalho e em cada linha
  assert.strictEqual((h.match(/<col style/g) || []).length / 3, 10);
  assert.strictEqual(((h.split('<tbody>')[1].split('</tr>')[0]).match(/<td/g) || []).length, 10);
});

teste('total de todas as páginas e filtros das colunas', () => {
  const a = (x: Partial<Ativo>) => ({ estado: 'BOM', situacao: 'ATIVO', proprietario: 'Loja', valorAtual: 10, ...x }) as Ativo;
  const lista = Array.from({ length: 60 }, (_, i) => a({ valorAtual: i === 0 ? null : 10.105 }));
  lista.push(a({ situacao: 'BAIXADO', valorAtual: 999 }), a({ proprietario: null, estado: 'RUIM', valorAtual: 5 }));
  assert.deepStrictEqual(totalDaLista(lista), { bens: 62, valor: 601.2, semValor: 1 });
  assert.strictEqual(filtrarPorColunas(lista, { proprietario: [''] }).length, 1);
  assert.strictEqual(filtrarPorColunas(lista, { estado: ['RUIM', 'BOM'], proprietario: null }).length, 62);
  assert.strictEqual(filtrarPorColunas(lista, { estado: ['RUIM'] })[0].valorAtual, 5);
});

teste('folha de conferência: por local, sem baixados, com as caixas para marcar', () => {
  const a = (x: Partial<Ativo>) => ({ numero: 'PAT-0001', descricao: 'Bem', quantidade: 1, estado: 'BOM', situacao: 'ATIVO', local: 'Balcão', proprietario: null, marcaModelo: null, ...x }) as Ativo;
  const h = htmlFolhaConferencia([
    a({ numero: 'PAT-0010', descricao: 'Caixa bin', quantidade: 30, local: 'Depósito' }),
    a({ numero: 'PAT-0002', descricao: 'Expositor <cordas>', proprietario: 'Marlo' }),
    a({ numero: 'PAT-0003', local: '' }),
    a({ numero: 'PAT-0009', situacao: 'BAIXADO' }),
  ], 'Conferência de patrimônio', '2026-12-08');
  assert.ok(h.indexOf('Balcão') < h.indexOf('Depósito') && h.indexOf('Depósito') < h.indexOf('Sem local'));
  assert.ok(h.includes('Expositor &lt;cordas&gt;') && h.includes('Marlo') && h.includes('08/12/2026'));
  assert.ok(!h.includes('PAT-0009') && h.includes('3 bem(ns) cadastrados'));
  assert.ok(h.includes('Não achei') && h.includes('size:A4 landscape'));
});
