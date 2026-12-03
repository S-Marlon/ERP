import assert from 'node:assert';
import { comRecurso, escalaDoDia, semRecurso, valeNoDia } from './escalaAgenda';
import type { Compromisso, Equipamento, Membro } from './obrasApi';

const comp = (idAgenda: number, de: string, ate: string, equipe: number[], maqs: number[], situacao = 'AGENDADO') => ({
  idAgenda, idObra: 5, tipo: 'OBRA', titulo: `C${idAgenda}`, local: null, dataInicio: de, dataFim: ate, horaInicio: null, situacao, observacao: null,
  obra: null, obraSituacao: null, cliente: null, clienteTelefone: null, avisos: [],
  equipe: equipe.map(id => ({ id, nome: `P${id}`, funcao: 'AJUDANTE' })), equipamentos: maqs.map(id => ({ id, nome: `M${id}`, tipo: 'SONDA', situacao: 'ATIVO' })),
}) as Compromisso;

const equipe = [
  { idMembro: 1, nome: 'Ana', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: true },
  { idMembro: 2, nome: 'Bruno', funcao: 'PERFURADOR', telefone: null, observacao: null, ativo: true },
  { idMembro: 3, nome: 'Caio', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: true },
  { idMembro: 4, nome: 'Davi', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: false },
] as Membro[];
const maquinas = [
  { idEquipamento: 1, nome: 'Sonda', tipo: 'SONDA', identificacao: 'S1', situacao: 'ATIVO', observacao: null },
  { idEquipamento: 2, nome: 'Compressor', tipo: 'COMPRESSOR', identificacao: null, situacao: 'MANUTENCAO', observacao: 'oficina' },
] as Equipamento[];

{
  const lista = [comp(1, '2026-12-01', '2026-12-05', [2], [1]), comp(2, '2026-12-03', '2026-12-03', [2, 3], []), comp(3, '2026-12-03', '2026-12-03', [1], [], 'CANCELADO')];
  assert.strictEqual(valeNoDia(lista[0], '2026-12-03'), true);
  assert.strictEqual(valeNoDia(lista[0], '2026-12-06'), false);
  assert.strictEqual(valeNoDia(lista[2], '2026-12-03'), false);
  console.log('compromisso vale no dia (período e cancelado fora): ok');
  const r = escalaDoDia(equipe, maquinas, lista, '2026-12-03', m => m.funcao, e => e.tipo);
  assert.deepStrictEqual(r.map(x => [x.nome, x.situacao]), [
    ['Bruno', 'CONFLITO'], ['Caio', 'ESCALADO'], ['Ana', 'LIVRE'], ['Davi', 'INATIVO'], ['Sonda · S1', 'ESCALADO'], ['Compressor', 'MANUTENCAO'],
  ]);
  assert.deepStrictEqual(r[0].onde.map(c => c.idAgenda), [1, 2]);
  assert.strictEqual(r[5].detalhe, 'oficina');
  console.log('escala do dia (conflito, escalado, livre, manutenção, inativo): ok');
}
{
  const c = comp(1, '2026-12-01', '2026-12-01', [2], [1]);
  assert.deepStrictEqual(comRecurso(c, 'PESSOA', 3)?.equipe, [2, 3]);
  assert.deepStrictEqual(comRecurso(c, 'MAQUINA', 2)?.equipamentos, [1, 2]);
  assert.strictEqual(comRecurso(c, 'PESSOA', 2), null);
  assert.deepStrictEqual(c.equipe.map(x => x.id), [2]);
  assert.deepStrictEqual(semRecurso(c, 'PESSOA', 2).equipe, []);
  assert.deepStrictEqual(semRecurso(c, 'PESSOA', 2).equipamentos, [1]);
  console.log('escalar e tirar do compromisso: ok');
}
