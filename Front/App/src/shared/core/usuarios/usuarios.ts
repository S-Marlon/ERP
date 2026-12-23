// Usuário que está usando este computador (quem vende): regras puras. O nome escolhido vai para o "operador" da venda,
// do caixa etc. Troca sem PIN (por enquanto só registra quem fez). Store em usuarioStore.ts.

/** empresa: o tenant do usuário (a troca de usuário leva junto a empresa dele); sem ela, a 1. */
export interface UsuarioResumo { id: number; nome: string; cargo: string; nivel: number; ativo: boolean; empresa: number }
export interface UsuarioAtual { id: number; nome: string; cargo: string; empresa: number }
export interface EmpresaResumo { id: number; nome: string; situacao: string; /** LOJA ou SERVICOS (shared/core/empresa/pacotes.ts) */ pacote?: string }

const json = (texto: string | null): unknown => { try { return texto ? JSON.parse(texto) : null; } catch { return null; } };

export const lerUsuarioAtual = (texto: string | null): UsuarioAtual | null => {
  const u = json(texto) as any;
  if (!u || !(Number(u.id) > 0) || typeof u.nome !== 'string' || !u.nome.trim()) return null;
  return { id: Number(u.id), nome: u.nome.trim().slice(0, 60), cargo: String(u.cargo ?? ''), empresa: Number(u.empresa) > 0 ? Number(u.empresa) : 1 };
};

export const lerListaUsuarios = (texto: string | null): UsuarioResumo[] => {
  const l = json(texto);
  if (!Array.isArray(l)) return [];
  return l.filter((u: any) => u && Number(u.id) > 0 && typeof u.nome === 'string')
    .map((u: any) => ({ id: Number(u.id), nome: u.nome, cargo: String(u.cargo ?? ''), nivel: Number(u.nivel) || 0, ativo: Boolean(u.ativo), empresa: Number(u.empresa) > 0 ? Number(u.empresa) : 1 }));
};

export const lerListaEmpresas = (texto: string | null): EmpresaResumo[] => {
  const l = json(texto);
  if (!Array.isArray(l)) return [];
  return l.filter((e: any) => e && Number(e.id) > 0).map((e: any) => ({ id: Number(e.id), nome: String(e.nome ?? ''), situacao: String(e.situacao ?? 'ATIVA'), pacote: String(e.pacote ?? 'LOJA') }));
};

/** Nome gravado como operador: o usuário escolhido; sem ele, o nome do perfil; sem nada, ADM. */
export const nomeDoOperador = (atual: UsuarioAtual | null, nomePerfil?: string | null) => {
  if (atual?.nome.trim()) return atual.nome.trim().slice(0, 60);
  const perfil = String(nomePerfil ?? '').trim();
  return perfil && perfil !== 'Usuário' ? perfil.slice(0, 60) : 'ADM';
};

/** Confere o escolhido com a lista nova do servidor: desativado, apagado ou de outra empresa sai; nome/cargo mudados acompanham. */
export const conferirAtual = (atual: UsuarioAtual | null, lista: UsuarioResumo[], empresa = 1): UsuarioAtual | null => {
  if (!atual) return null;
  const u = lista.find(x => x.id === atual.id);
  if (!u || !u.ativo || u.empresa !== empresa) return null;
  return { id: u.id, nome: u.nome, cargo: u.cargo, empresa: u.empresa };
};

/** No balcão, o PDV pergunta quem está vendendo antes de vender (se houver usuário cadastrado). */
export const precisaEscolher = (perfilEstacao: string, atual: UsuarioAtual | null, lista: UsuarioResumo[], empresa = 1) =>
  perfilEstacao === 'BALCAO' && !atual && lista.some(u => u.ativo && u.empresa === empresa);

/** Usuários ativos agrupados por empresa, na ordem das empresas (empresa sem usuário também aparece, para entrar nela). */
export const usuariosPorEmpresa = (empresas: EmpresaResumo[], lista: UsuarioResumo[]) => {
  const grupos = (empresas.length ? empresas : [{ id: 1, nome: '', situacao: 'ATIVA' }])
    .filter(e => e.situacao !== 'INATIVA')
    .map(e => ({ empresa: e, usuarios: lista.filter(u => u.ativo && u.empresa === e.id) }));
  return grupos;
};
