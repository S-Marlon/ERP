// Usuário atual deste computador e uma cópia da lista de usuários (para trocar mesmo sem internet), no localStorage.
// Regras puras em usuarios.ts; cadastro em Configurações › Usuários.
import { useSyncExternalStore } from 'react';
import { json, pedir } from '../../api/cliente';
import { conferirAtual, lerListaUsuarios, lerUsuarioAtual, UsuarioAtual, UsuarioResumo } from './usuarios';

const CHAVE_ATUAL = 'erp:usuario-atual';
const CHAVE_LISTA = 'erp:usuarios';

export interface UsuarioCadastro extends UsuarioResumo { idCargo: number; ultimoUso: string | null }
export interface CargoCadastro { id: number; nome: string; nivel: number; ativo: boolean }
export interface RespostaUsuarios { usuarios: UsuarioCadastro[]; cargos: CargoCadastro[] }
export interface EstadoUsuarios { atual: UsuarioAtual | null; lista: UsuarioResumo[] }

const ler = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
const gravar = (chave: string, valor: string | null) => {
  try { if (valor === null) localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch { /* sem localStorage */ }
};

const ouvintes = new Set<() => void>();
const montar = (): EstadoUsuarios => ({ atual: lerUsuarioAtual(ler(CHAVE_ATUAL)), lista: lerListaUsuarios(ler(CHAVE_LISTA)) });
let estado = montar();
const atualizar = () => { estado = montar(); ouvintes.forEach(o => o()); };

if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === CHAVE_ATUAL || e.key === CHAVE_LISTA) atualizar(); });
}

let carregou = false;

export const usuarioStore = {
  estado: () => estado,
  /** Busca a lista no servidor, guarda a cópia e confere o escolhido (desativado sai). */
  async recarregar(): Promise<RespostaUsuarios> {
    const r = await pedir<RespostaUsuarios>('/api/sistema/usuarios', undefined, 'Erro ao carregar os usuários.');
    carregou = true;
    const lista: UsuarioResumo[] = r.usuarios.map(u => ({ id: u.id, nome: u.nome, cargo: u.cargo, nivel: u.nivel, ativo: u.ativo }));
    gravar(CHAVE_LISTA, JSON.stringify(lista));
    const atual = conferirAtual(estado.atual, lista);
    gravar(CHAVE_ATUAL, atual ? JSON.stringify(atual) : null);
    atualizar();
    return r;
  },
  /** Uma vez por abertura do sistema; sem internet fica a cópia. */
  garantirCarregado() {
    if (!carregou) usuarioStore.recarregar().catch(() => undefined);
  },
  escolher(u: UsuarioResumo) {
    gravar(CHAVE_ATUAL, JSON.stringify({ id: u.id, nome: u.nome, cargo: u.cargo }));
    atualizar();
    pedir(`/api/sistema/usuarios/${u.id}/uso`, json('POST'), 'Erro ao registrar o uso.').catch(() => undefined);
  },
  sair() {
    gravar(CHAVE_ATUAL, null);
    atualizar();
  },
};

export const useUsuarios = () => useSyncExternalStore(
  (o) => { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
  () => estado,
);
