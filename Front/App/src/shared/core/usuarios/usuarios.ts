// Usuário que está usando este computador (quem vende): regras puras. O nome escolhido vai para o "operador" da venda,
// do caixa etc. Troca com um clique; usuário com senha (o ADM, por exemplo) só com ela. Store em usuarioStore.ts.

/** empresa: o tenant do usuário (a troca de usuário leva junto a empresa dele); sem ela, a 1. */
export interface UsuarioResumo { id: number; nome: string; cargo: string; nivel: number; ativo: boolean; empresa: number; /** escolher pede a senha */ temSenha?: boolean;
  /** usuário de um parceiro de consignação: entra no acesso do parceiro (só os produtos dele) */ idParceiro?: number | null;
  /** acesso do cargo: PDV = só o PDV e o caixa (o servidor também fecha o resto) */ acesso?: AcessoCargo }
export type AcessoCargo = 'COMPLETO' | 'PDV';
export interface UsuarioAtual { id: number; nome: string; cargo: string; empresa: number }
export interface EmpresaResumo { id: number; nome: string; situacao: string; /** LOJA ou SERVICOS (shared/core/empresa/pacotes.ts) */ pacote?: string;
  /** a empresa é parceira de consignação numa loja do ERP: os usuários dela cuidam dos itens dela lá (Produtos consignados) */
  consignadoEm?: ConsignadoEm | null }
export interface ConsignadoEm { idLoja: number; loja: string; idParceiro: number }

/** Onde fica o usuário escolhido neste computador (localStorage, por empresa). */
export const CHAVE_USUARIO_ATUAL = 'erp:usuario-atual';
/** Nível do cargo ADM (o mesmo do backend). */
export const NIVEL_ADM = 100;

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
    .map((u: any) => ({ id: Number(u.id), nome: u.nome, cargo: String(u.cargo ?? ''), nivel: Number(u.nivel) || 0, ativo: Boolean(u.ativo), empresa: Number(u.empresa) > 0 ? Number(u.empresa) : 1, temSenha: Boolean(u.temSenha),
      idParceiro: Number(u.idParceiro) > 0 ? Number(u.idParceiro) : null, acesso: u.acesso === 'PDV' ? 'PDV' as const : 'COMPLETO' as const }));
};

export const lerListaEmpresas = (texto: string | null): EmpresaResumo[] => {
  const l = json(texto);
  if (!Array.isArray(l)) return [];
  return l.filter((e: any) => e && Number(e.id) > 0).map((e: any) => ({ id: Number(e.id), nome: String(e.nome ?? ''), situacao: String(e.situacao ?? 'ATIVA'), pacote: String(e.pacote ?? 'LOJA'),
    consignadoEm: e.consignadoEm && Number(e.consignadoEm.idLoja) > 0
      ? { idLoja: Number(e.consignadoEm.idLoja), loja: String(e.consignadoEm.loja ?? ''), idParceiro: Number(e.consignadoEm.idParceiro) } : null }));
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

/** O escolhido é ADM? Só ele troca de empresa e cadastra usuários e empresas (o backend confere de novo). */
export const ehAdm = (atual: UsuarioAtual | null, lista: UsuarioResumo[]) => {
  const u = atual ? lista.find(x => x.id === atual.id) : undefined;
  return Boolean(u && u.ativo && u.nivel >= NIVEL_ADM);
};

/** Rota do acesso do parceiro (Meus produtos): o usuário de parceiro só vê esta tela; a empresa parceira (consignadoEm)
 *  também abre por ela, como "Produtos consignados". */
export const ROTA_DO_PARCEIRO = '/parceiro';

/** Parceiro do usuário escolhido (null = usuário da loja ou ninguém escolhido). */
export const parceiroDoAtual = (atual: UsuarioAtual | null, lista: UsuarioResumo[]): number | null => {
  const u = atual ? lista.find(x => x.id === atual.id) : undefined;
  return u?.ativo && u.idParceiro ? u.idParceiro : null;
};

/** O cargo do usuário escolhido é só PDV e caixa? */
export const soPdvDoAtual = (atual: UsuarioAtual | null, lista: UsuarioResumo[]): boolean => {
  const u = atual ? lista.find(x => x.id === atual.id) : undefined;
  return Boolean(u?.ativo && u.acesso === 'PDV');
};

/** Para quem dá para trocar: no acesso do parceiro, só os usuários do mesmo parceiro e os que têm senha (o ADM); no
 *  cargo só PDV, só os outros "só PDV" e os que têm senha. Assim ninguém sai do acesso fechado para um usuário sem senha.
 *  Fora deles, para qualquer um. */
export const podeTrocarPara = (u: UsuarioResumo, parceiroAtual: number | null, soPdvAtual = false) => {
  if (parceiroAtual) return Boolean(u.temSenha) || u.idParceiro === parceiroAtual;
  if (soPdvAtual) return Boolean(u.temSenha) || (u.acesso === 'PDV' && !u.idParceiro);
  return true;
};

/** Escolher este usuário pede a senha? (o que já está escolhido neste computador não pede de novo) */
export const pedeSenha = (u: UsuarioResumo, atual: UsuarioAtual | null) => Boolean(u.temSenha) && atual?.id !== u.id;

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
