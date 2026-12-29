// Usuário atual deste computador e uma cópia da lista de usuários (para trocar mesmo sem internet), no localStorage.
// Regras puras em usuarios.ts; cadastro em Configurações › Usuários.
import { useSyncExternalStore } from 'react';
import { json, pedir } from '../../api/cliente';
import { anotarNomeDaEmpresa, empresaAtual, trocarEmpresa } from '../empresa/empresaAtual';
import { EMPRESA_PADRAO } from '../empresa/empresa';
import { lerPacote, Pacote } from '../empresa/pacotes';
import { AcessoCargo, CHAVE_USUARIO_ATUAL, conferirAtual, ehAdm, parceiroDoAtual, soPdvDoAtual, EmpresaResumo, lerListaEmpresas, lerListaUsuarios, lerUsuarioAtual, UsuarioAtual, UsuarioResumo } from './usuarios';

const CHAVE_ATUAL = CHAVE_USUARIO_ATUAL;
const CHAVE_LISTA = 'erp:usuarios';
const CHAVE_EMPRESAS = 'erp:empresas';

export interface UsuarioCadastro extends UsuarioResumo { idCargo: number; ultimoUso: string | null }
/** acesso: PDV = só o PDV e o caixa (Configurações › Usuários › Cargos) */
export interface CargoCadastro { id: number; nome: string; nivel: number; acesso: AcessoCargo; ativo: boolean }
export interface RespostaUsuarios { usuarios: UsuarioCadastro[]; cargos: CargoCadastro[] }
export interface EstadoUsuarios { atual: UsuarioAtual | null; lista: UsuarioResumo[]; empresas: EmpresaResumo[] }
interface RespostaEmpresas {
  empresas: (EmpresaResumo & { usuarios: Omit<UsuarioResumo, 'empresa'>[] })[];
}

const ler = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
const gravar = (chave: string, valor: string | null) => {
  try { if (valor === null) localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch { /* sem localStorage */ }
};

const ouvintes = new Set<() => void>();
/** O escolhido só vale na empresa dele (depois de trocar de empresa, fica o nome do perfil até escolher alguém). */
const doUsuarioDaEmpresa = (u: UsuarioAtual | null) => (u && u.empresa === empresaAtual().id ? u : null);
const montar = (): EstadoUsuarios => ({
  atual: doUsuarioDaEmpresa(lerUsuarioAtual(ler(CHAVE_ATUAL))), lista: lerListaUsuarios(ler(CHAVE_LISTA)), empresas: lerListaEmpresas(ler(CHAVE_EMPRESAS)),
});
let estado = montar();
const atualizar = () => { estado = montar(); ouvintes.forEach(o => o()); };

if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === CHAVE_ATUAL || e.key === CHAVE_LISTA || e.key === CHAVE_EMPRESAS) atualizar(); });
}

let carregou = false;

/** Usuários de todas as empresas (para trocar de um para outro sem senha) e confere o escolhido (desativado ou de
 *  outra empresa sai). */
const carregarEmpresas = async () => {
  const r = await pedir<RespostaEmpresas>('/api/sistema/empresas', undefined, 'Erro ao carregar as empresas.');
  const empresas: EmpresaResumo[] = r.empresas.map(e => ({ id: e.id, nome: e.nome, situacao: e.situacao, pacote: e.pacote ?? 'LOJA', consignadoEm: e.consignadoEm ?? null }));
  const lista: UsuarioResumo[] = r.empresas.flatMap(e => e.usuarios.map(u => ({ ...u, empresa: e.id })));
  gravar(CHAVE_EMPRESAS, JSON.stringify(empresas));
  gravar(CHAVE_LISTA, JSON.stringify(lista));
  const atual = conferirAtual(estado.atual, lista, empresaAtual().id);
  gravar(CHAVE_ATUAL, atual ? JSON.stringify(atual) : null);
  const minha = empresas.find(e => e.id === empresaAtual().id);
  if (minha) anotarNomeDaEmpresa(minha.nome);
  atualizar();
};

export const usuarioStore = {
  estado: () => estado,
  /** Cadastro da empresa atual (tela Usuários) e, em seguida, a lista de todas as empresas para a troca. */
  async recarregar(): Promise<RespostaUsuarios> {
    const r = await pedir<RespostaUsuarios>('/api/sistema/usuarios', undefined, 'Erro ao carregar os usuários.');
    carregou = true;
    await carregarEmpresas().catch(() => undefined);
    return r;
  },
  /** Uma vez por abertura do sistema; sem internet fica a cópia. */
  garantirCarregado() {
    if (!carregou) { carregou = true; carregarEmpresas().catch(() => { carregou = false; }); }
  },
  /** Usuário de outra empresa: troca a empresa e recarrega a tela (nessa troca o "último uso" não é anotado). */
  escolher(u: UsuarioResumo) {
    gravar(CHAVE_ATUAL, JSON.stringify({ id: u.id, nome: u.nome, cargo: u.cargo, empresa: u.empresa }));
    if (u.empresa !== empresaAtual().id) {
      const e = estado.empresas.find(x => x.id === u.empresa);
      trocarEmpresa({ id: u.empresa, nome: e?.nome ?? `Empresa ${u.empresa}` });
      return;
    }
    atualizar();
    pedir(`/api/sistema/usuarios/${u.id}/uso`, json('POST'), 'Erro ao registrar o uso.').catch(() => undefined);
  },
  /** Troca só a empresa (o usuário escolhido é de uma empresa só, então sai) e recarrega a tela. */
  entrarNaEmpresa(e: EmpresaResumo) {
    if (e.id === empresaAtual().id) return;
    gravar(CHAVE_ATUAL, null);
    trocarEmpresa({ id: e.id, nome: e.nome });
  },
  /** Confere no servidor a senha de um usuário antes de escolhê-lo (sem internet não dá para conferir). */
  conferirSenha(u: UsuarioResumo, senha: string) {
    return pedir<{ ok: true }>(`/api/sistema/usuarios/${u.id}/conferir-senha`, json('POST', { empresa: u.empresa, senha }), 'Erro ao conferir a senha.');
  },
  sair() {
    gravar(CHAVE_ATUAL, null);
    atualizar();
  },
};

/** O usuário escolhido é ADM? (troca de empresa, usuários e empresas só com ele) */
export const useEhAdm = () => {
  const { atual, lista } = useUsuarios();
  return ehAdm(atual, lista);
};

/** Master: o ADM da empresa principal (1), estando nela. Cadastra empresas e mexe nos usuários de todas (o servidor confere). */
export const useEhMaster = () => {
  const adm = useEhAdm();
  return adm && empresaAtual().id === EMPRESA_PADRAO;
};

/** Parceiro de consignação do usuário escolhido (null = usuário da loja): com ele, só o acesso do parceiro. */
export const useParceiroDoUsuario = () => {
  const { atual, lista } = useUsuarios();
  return parceiroDoAtual(atual, lista);
};

/** O cargo do usuário escolhido é só PDV e caixa? (menu só com o PDV; o servidor também fecha o resto) */
export const useSoPdv = () => {
  const { atual, lista } = useUsuarios();
  return soPdvDoAtual(atual, lista);
};

/** A empresa aberta é parceira de consignação numa loja? (menu "Produtos consignados"; o servidor confere de novo) */
export const useConsignadoDaEmpresa = () => {
  const { empresas } = useUsuarios();
  return empresas.find(e => e.id === empresaAtual().id)?.consignadoEm ?? null;
};

/** Pacote da empresa aberta (vem da cópia da lista de empresas; sem ela, LOJA = como sempre foi). */
export const usePacote = (): Pacote => {
  const { empresas } = useUsuarios();
  return lerPacote(empresas.find(e => e.id === empresaAtual().id)?.pacote);
};

export const useUsuarios = () => useSyncExternalStore(
  (o) => { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
  () => estado,
);
