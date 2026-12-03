// Regras da Central ("Hoje"): a lista única do que fazer, por urgência, montada com o que o servidor já manda (contatos sem
// resposta, alertas dos sensores, parcelas vencidas e as pendências de cada contrato), e a situação de hoje da equipe e das
// máquinas (livre, em obra, em manutenção) pela agenda do dia.
import type { AcaoPendencia, Central, Compromisso, Equipamento, Gravidade, Membro } from './obrasApi';

export type AcaoTarefa = AcaoPendencia | 'CONTATOS' | 'SENSORES' | 'RECEBER';
export interface Tarefa {
  chave: string;
  gravidade: Gravidade;
  texto: string;
  /** Obra, cliente e o que é (ou o detalhe da tarefa geral) */
  onde: string;
  /** Valor da obra, só nas importantes */
  valor: number | null;
  acao: AcaoTarefa;
  idObra: number | null; idCliente: number | null; idPoco: number | null;
}
export const ROTULO_ACAO: Record<AcaoTarefa, string> = {
  PROCESSO: 'Resolver', COBRANCA: 'Cobrança', MATERIAIS: 'Lançar', DADOS_OBRA: 'Corrigir', POCO: 'Abrir poço', CLIENTE: 'Abrir cliente',
  CONTATOS: 'Responder', SENSORES: 'Ver alertas', RECEBER: 'Cobrar',
};
export const GRUPOS_TAREFA: { gravidade: Gravidade; titulo: string }[] = [
  { gravidade: 'ALTA', titulo: 'Importante' }, { gravidade: 'MEDIA', titulo: 'Esta semana' }, { gravidade: 'BAIXA', titulo: 'Quando puder' },
];
const PESO: Record<Gravidade, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
const brl0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

/** Tudo o que pede ação, numa lista só: primeiro o importante; no mesmo nível, a obra de maior valor primeiro. */
export function tarefasDoDia(c: Pick<Central, 'hoje' | 'contratos'>): Tarefa[] {
  const geral = (chave: string, texto: string, onde: string, acao: AcaoTarefa): Tarefa =>
    ({ chave, gravidade: 'ALTA', texto, onde, valor: null, acao, idObra: null, idCliente: null, idPoco: null });
  const lista: Tarefa[] = [];
  const h = c.hoje;
  if (h.contatosSemResposta > 0) lista.push(geral('contatos', `Responder ${h.contatosSemResposta} contato(s) sem resposta`, 'quem chamou espera a resposta no prazo', 'CONTATOS'));
  if (h.vencido > 0) lista.push(geral('vencido', `Cobrar ${brl0(h.vencido)} vencido`, 'parcelas das obras que passaram do vencimento', 'RECEBER'));
  if (h.alertasIot > 0) lista.push(geral('sensores', `Ver ${h.alertasIot} alerta(s) dos sensores`, 'nível ou vazão fora do normal em algum poço', 'SENSORES'));
  for (const o of c.contratos) {
    const onde = [`Obra ${o.idObra}`, o.cliente, o.titulo].filter(Boolean).join(' · ');
    o.pendencias.forEach((p, i) => lista.push({
      chave: `${o.idObra}-${i}`, gravidade: p.gravidade, texto: p.texto, onde, valor: p.gravidade === 'ALTA' && o.total > 0 ? o.total : null,
      acao: p.acao, idObra: o.idObra, idCliente: o.idCliente, idPoco: o.idPoco,
    }));
  }
  const valorObra = new Map(c.contratos.map(o => [o.idObra, o.total]));
  return lista
    .map((t, i) => ({ t, i }))
    .sort((a, b) => PESO[a.t.gravidade] - PESO[b.t.gravidade]
      || (a.t.idObra === null ? -1 : 0) - (b.t.idObra === null ? -1 : 0)
      || (valorObra.get(b.t.idObra ?? -1) ?? 0) - (valorObra.get(a.t.idObra ?? -1) ?? 0)
      || a.i - b.i)
    .map(x => x.t);
}

/** "7 coisas para resolver, 3 importantes" */
export const resumoTarefas = (t: Tarefa[]) => {
  if (!t.length) return 'Nada pendente: tudo em dia';
  const alta = t.filter(x => x.gravidade === 'ALTA').length;
  return `${t.length} ${t.length === 1 ? 'coisa' : 'coisas'} para resolver${alta ? `, ${alta} ${alta === 1 ? 'importante' : 'importantes'}` : ''}`;
};

export type SituacaoRecurso = 'LIVRE' | 'EM_USO' | 'MANUTENCAO' | 'PRONTO';
export interface Recurso { chave: string; sigla: string; nome: string; detalhe: string; situacao: SituacaoRecurso; tipo: 'PESSOA' | 'MAQUINA' }
const sigla = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

/** A equipe e as máquinas hoje: quem está escalado num compromisso do dia, o que está em manutenção e o que está livre. */
export function recursosDeHoje(equipe: Membro[], maquinas: Equipamento[], agendaDeHoje: Compromisso[], funcao: (m: Membro) => string): Recurso[] {
  const valendo = agendaDeHoje.filter(c => c.situacao === 'AGENDADO');
  const ondePessoa = (id: number) => valendo.find(c => c.equipe.some(e => e.id === id));
  const ondeMaquina = (id: number) => valendo.find(c => c.equipamentos.some(e => e.id === id));
  const pessoas: Recurso[] = equipe.filter(m => m.ativo).map(m => {
    const c = ondePessoa(m.idMembro);
    return { chave: `p${m.idMembro}`, sigla: sigla(m.nome), nome: m.nome, tipo: 'PESSOA', situacao: c ? 'EM_USO' : 'LIVRE', detalhe: c ? `${funcao(m)} · ${c.titulo}` : `${funcao(m)} · livre hoje` };
  });
  const maqs: Recurso[] = maquinas.filter(e => e.situacao !== 'INATIVO').map(e => {
    const c = ondeMaquina(e.idEquipamento);
    const nome = e.identificacao ? `${e.nome} · ${e.identificacao}` : e.nome;
    if (e.situacao === 'MANUTENCAO') return { chave: `m${e.idEquipamento}`, sigla: sigla(e.nome), nome, tipo: 'MAQUINA', situacao: 'MANUTENCAO', detalhe: e.observacao || 'em manutenção' };
    return { chave: `m${e.idEquipamento}`, sigla: sigla(e.nome), nome, tipo: 'MAQUINA', situacao: c ? 'EM_USO' : 'PRONTO', detalhe: c ? c.titulo : (e.observacao || 'no pátio') };
  });
  // quem está em obra primeiro; a máquina parada logo depois (é o que pede atenção)
  const ordem: Record<SituacaoRecurso, number> = { EM_USO: 0, MANUTENCAO: 1, LIVRE: 2, PRONTO: 3 };
  return [...pessoas, ...maqs].sort((a, b) => ordem[a.situacao] - ordem[b.situacao]);
}
