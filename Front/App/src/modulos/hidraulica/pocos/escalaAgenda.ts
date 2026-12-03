// Regras da Agenda com equipe e máquinas numa tela só: a situação de cada pessoa e máquina num dia (livre, escalada em
// um ou mais compromissos, em manutenção, inativa) e o compromisso com mais uma pessoa ou máquina escalada (para arrastar
// do painel para o calendário ou usar o botão Escalar).
import type { Compromisso, CompromissoForm, Equipamento, Membro } from './obrasApi';

export type TipoRecurso = 'PESSOA' | 'MAQUINA';
export type SituacaoNoDia = 'LIVRE' | 'ESCALADO' | 'CONFLITO' | 'MANUTENCAO' | 'INATIVO';
export interface RecursoNoDia {
  tipo: TipoRecurso; id: number; nome: string; detalhe: string; situacao: SituacaoNoDia;
  /** Compromissos agendados do dia em que a pessoa ou máquina está */
  onde: Compromisso[];
}

/** O compromisso vale no dia (agendado e com o dia dentro do período). */
export const valeNoDia = (c: Compromisso, dia: string) => c.situacao === 'AGENDADO' && c.dataInicio <= dia && c.dataFim >= dia;

export function escalaDoDia(
  equipe: Membro[], maquinas: Equipamento[], compromissos: Compromisso[], dia: string, funcao: (m: Membro) => string, tipoMaquina: (e: Equipamento) => string,
): RecursoNoDia[] {
  const doDia = compromissos.filter(c => valeNoDia(c, dia));
  const situacao = (onde: Compromisso[]): SituacaoNoDia => (onde.length > 1 ? 'CONFLITO' : onde.length ? 'ESCALADO' : 'LIVRE');
  const ordem: Record<SituacaoNoDia, number> = { CONFLITO: 0, ESCALADO: 1, LIVRE: 2, MANUTENCAO: 3, INATIVO: 4 };
  const pessoas: RecursoNoDia[] = equipe.map(m => {
    const onde = m.ativo ? doDia.filter(c => c.equipe.some(x => x.id === m.idMembro)) : [];
    return { tipo: 'PESSOA', id: m.idMembro, nome: m.nome, onde, situacao: m.ativo ? situacao(onde) : 'INATIVO', detalhe: funcao(m) };
  });
  const maqs: RecursoNoDia[] = maquinas.map(e => {
    const onde = e.situacao === 'INATIVO' ? [] : doDia.filter(c => c.equipamentos.some(x => x.id === e.idEquipamento));
    const s: SituacaoNoDia = e.situacao === 'INATIVO' ? 'INATIVO' : e.situacao === 'MANUTENCAO' ? 'MANUTENCAO' : situacao(onde);
    return {
      tipo: 'MAQUINA', id: e.idEquipamento, nome: e.identificacao ? `${e.nome} · ${e.identificacao}` : e.nome, onde, situacao: s,
      detalhe: e.situacao === 'MANUTENCAO' && e.observacao ? e.observacao : tipoMaquina(e),
    };
  });
  const porSituacao = (a: RecursoNoDia, b: RecursoNoDia) => ordem[a.situacao] - ordem[b.situacao] || a.nome.localeCompare(b.nome);
  return [...pessoas.sort(porSituacao), ...maqs.sort(porSituacao)];
}

/** O formulário do compromisso com a pessoa ou máquina a mais; null se já estava escalada nele. */
export function comRecurso(c: Compromisso, tipo: TipoRecurso, id: number): CompromissoForm | null {
  const equipe = c.equipe.map(x => x.id);
  const equipamentos = c.equipamentos.map(x => x.id);
  const lista = tipo === 'PESSOA' ? equipe : equipamentos;
  if (lista.includes(id)) return null;
  lista.push(id);
  return {
    idObra: c.idObra, tipo: c.tipo, titulo: c.titulo, local: c.local, dataInicio: c.dataInicio, dataFim: c.dataFim, horaInicio: c.horaInicio,
    situacao: c.situacao, observacao: c.observacao, equipe, equipamentos,
  };
}

/** O formulário do compromisso sem a pessoa ou máquina. */
export function semRecurso(c: Compromisso, tipo: TipoRecurso, id: number): CompromissoForm {
  return {
    idObra: c.idObra, tipo: c.tipo, titulo: c.titulo, local: c.local, dataInicio: c.dataInicio, dataFim: c.dataFim, horaInicio: c.horaInicio,
    situacao: c.situacao, observacao: c.observacao,
    equipe: c.equipe.map(x => x.id).filter(x => tipo !== 'PESSOA' || x !== id),
    equipamentos: c.equipamentos.map(x => x.id).filter(x => tipo !== 'MAQUINA' || x !== id),
  };
}
