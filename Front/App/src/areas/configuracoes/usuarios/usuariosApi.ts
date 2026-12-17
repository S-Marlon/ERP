// Configurações › Usuários: cadastro (a lista vem do usuarioStore, que também guarda a cópia para o modo offline).
import { json, pedir } from '../../../shared/api/cliente';
import type { RespostaUsuarios } from '../../../shared/core/usuarios/usuarioStore';

const API = '/api/sistema/usuarios';
export interface DadosUsuario { nome: string; idCargo: number; ativo?: boolean }

export const usuariosApi = {
  criar: (d: DadosUsuario) => pedir<RespostaUsuarios>(API, json('POST', d), 'Erro ao cadastrar o usuário.'),
  salvar: (id: number, d: Required<DadosUsuario>) => pedir<RespostaUsuarios>(`${API}/${id}`, json('PUT', d), 'Erro ao salvar o usuário.'),
};
