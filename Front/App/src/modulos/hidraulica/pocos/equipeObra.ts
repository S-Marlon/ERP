// Equipe do relatório técnico: escolhida do cadastro (Agenda › Equipe e Equipamentos) e gravada como texto
// ("João, Pedro, Sonda Prominas"), que é o que sai no impresso. Puro, com teste.

/** "João, Pedro" ↔ ['João', 'Pedro'] (sem repetidos nem vazios). */
export const listaDaEquipe = (texto: unknown): string[] => {
  const vistos = new Set<string>();
  return String(texto ?? '').split(/\s*[,;]\s*/).map(s => s.trim()).filter(s => {
    const k = s.toLowerCase();
    if (!s || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};
export const textoDaEquipe = (lista: string[]) => listaDaEquipe(lista.join(', ')).join(', ');

/** Quem e o que a agenda escalou para a obra (pessoas primeiro, depois os equipamentos), sem repetir. */
export const equipeDaAgenda = (
  compromissos: { situacao?: string; equipe: { nome: string }[]; equipamentos: { nome: string; tipo: string }[] }[],
  tipos?: string[],
): string[] => {
  const validos = compromissos.filter(c => c.situacao !== 'CANCELADO');
  const pessoas = validos.flatMap(c => c.equipe.map(e => e.nome));
  const coisas = validos.flatMap(c => c.equipamentos.filter(e => !tipos || tipos.includes(e.tipo)).map(e => e.nome));
  return listaDaEquipe([...pessoas, ...coisas].join(', '));
};
