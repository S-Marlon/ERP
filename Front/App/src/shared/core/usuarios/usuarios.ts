// Usuário que está usando este computador (quem vende): regras puras. O nome escolhido vai para o "operador" da venda,
// do caixa etc. Troca sem PIN (por enquanto só registra quem fez). Store em usuarioStore.ts.

export interface UsuarioResumo { id: number; nome: string; cargo: string; nivel: number; ativo: boolean }
export interface UsuarioAtual { id: number; nome: string; cargo: string }

const json = (texto: string | null): unknown => { try { return texto ? JSON.parse(texto) : null; } catch { return null; } };

export const lerUsuarioAtual = (texto: string | null): UsuarioAtual | null => {
  const u = json(texto) as any;
  if (!u || !(Number(u.id) > 0) || typeof u.nome !== 'string' || !u.nome.trim()) return null;
  return { id: Number(u.id), nome: u.nome.trim().slice(0, 60), cargo: String(u.cargo ?? '') };
};

export const lerListaUsuarios = (texto: string | null): UsuarioResumo[] => {
  const l = json(texto);
  if (!Array.isArray(l)) return [];
  return l.filter((u: any) => u && Number(u.id) > 0 && typeof u.nome === 'string')
    .map((u: any) => ({ id: Number(u.id), nome: u.nome, cargo: String(u.cargo ?? ''), nivel: Number(u.nivel) || 0, ativo: Boolean(u.ativo) }));
};

/** Nome gravado como operador: o usuário escolhido; sem ele, o nome do perfil; sem nada, ADM. */
export const nomeDoOperador = (atual: UsuarioAtual | null, nomePerfil?: string | null) => {
  if (atual?.nome.trim()) return atual.nome.trim().slice(0, 60);
  const perfil = String(nomePerfil ?? '').trim();
  return perfil && perfil !== 'Usuário' ? perfil.slice(0, 60) : 'ADM';
};

/** Confere o escolhido com a lista nova do servidor: desativado ou apagado sai; nome/cargo mudados acompanham. */
export const conferirAtual = (atual: UsuarioAtual | null, lista: UsuarioResumo[]): UsuarioAtual | null => {
  if (!atual) return null;
  const u = lista.find(x => x.id === atual.id);
  if (!u || !u.ativo) return null;
  return { id: u.id, nome: u.nome, cargo: u.cargo };
};

/** No balcão, o PDV pergunta quem está vendendo antes de vender (se houver usuário cadastrado). */
export const precisaEscolher = (perfilEstacao: string, atual: UsuarioAtual | null, lista: UsuarioResumo[]) =>
  perfilEstacao === 'BALCAO' && !atual && lista.some(u => u.ativo);
