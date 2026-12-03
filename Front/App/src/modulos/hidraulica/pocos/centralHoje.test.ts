import assert from 'node:assert';
import { recursosDeHoje, resumoTarefas, tarefasDoDia } from './centralHoje';
import type { Central, Compromisso, Equipamento, Membro } from './obrasApi';

const contrato = (idObra: number, total: number, pendencias: Central['contratos'][number]['pendencias']) => ({
  idObra, titulo: `Perfuração ${idObra}`, cliente: `Cliente ${idObra}`, telefone: null, idCliente: idObra * 10, idPoco: null, poco: null, servicos: [],
  situacao: 'EM_EXECUCAO', fase: 'EXECUCAO', total, recebido: 0, aReceber: 0, desde: '2026-11-01', gravidade: 'ALTA', pendencias,
}) as Central['contratos'][number];

{
  const c = {
    hoje: { agenda: 0, agendaTitulos: [], contatosSemResposta: 2, alertasIot: 0, aReceber: 1000, vencido: 0 },
    contratos: [
      contrato(3, 18000, [{ texto: 'Laudo', gravidade: 'ALTA', acao: 'PROCESSO' }, { texto: 'Materiais', gravidade: 'MEDIA', acao: 'MATERIAIS' }]),
      contrato(5, 30000, [{ texto: 'Fotos', gravidade: 'BAIXA', acao: 'PROCESSO' }, { texto: 'Contrato', gravidade: 'ALTA', acao: 'PROCESSO' }]),
    ],
  };
  const t = tarefasDoDia(c);
  assert.deepStrictEqual(t.map(x => x.texto), ['Responder 2 contato(s) sem resposta', 'Contrato', 'Laudo', 'Materiais', 'Fotos']);
  assert.strictEqual(t[1].valor, 30000);
  assert.strictEqual(t[3].valor, null);
  assert.strictEqual(t[0].acao, 'CONTATOS');
  console.log('importante primeiro, geral antes das obras, obra maior primeiro: ok');
  assert.strictEqual(resumoTarefas(t), '5 coisas para resolver, 3 importantes');
  assert.strictEqual(resumoTarefas([]), 'Nada pendente: tudo em dia');
  console.log('resumo do dia: ok');
}
{
  const c = { hoje: { agenda: 0, agendaTitulos: [], contatosSemResposta: 0, alertasIot: 1, aReceber: 0, vencido: 3500 }, contratos: [] };
  assert.deepStrictEqual(tarefasDoDia(c).map(x => x.acao), ['RECEBER', 'SENSORES']);
  console.log('vencido e sensores viram tarefa: ok');
}
{
  const equipe = [
    { idMembro: 1, nome: 'José Silva', funcao: 'PERFURADOR', telefone: null, observacao: null, ativo: true },
    { idMembro: 2, nome: 'Marcos', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: true },
    { idMembro: 3, nome: 'Antigo', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: false },
  ] as Membro[];
  const maquinas = [
    { idEquipamento: 1, nome: 'Sonda', tipo: 'SONDA', identificacao: null, situacao: 'ATIVO', observacao: null },
    { idEquipamento: 2, nome: 'Compressor', tipo: 'COMPRESSOR', identificacao: null, situacao: 'MANUTENCAO', observacao: 'oficina até sexta' },
  ] as Equipamento[];
  const agenda = [{ idAgenda: 1, titulo: 'Obra 5', situacao: 'AGENDADO', equipe: [{ id: 2, nome: 'Marcos', funcao: 'AJUDANTE' }], equipamentos: [{ id: 1, nome: 'Sonda', tipo: 'SONDA', situacao: 'ATIVO' }] }] as unknown as Compromisso[];
  const r = recursosDeHoje(equipe, maquinas, agenda, m => (m.funcao === 'PERFURADOR' ? 'perfurador' : 'ajudante'));
  assert.deepStrictEqual(r.map(x => [x.nome, x.situacao]), [['Marcos', 'EM_USO'], ['Sonda', 'EM_USO'], ['Compressor', 'MANUTENCAO'], ['José Silva', 'LIVRE']]);
  assert.strictEqual(r[0].detalhe, 'ajudante · Obra 5');
  assert.strictEqual(r[2].detalhe, 'oficina até sexta');
  assert.strictEqual(r[3].sigla, 'JS');
  console.log('equipe e máquinas hoje (em obra, manutenção, livre; inativo fora): ok');
}
