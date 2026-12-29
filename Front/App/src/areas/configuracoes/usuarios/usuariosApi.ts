// Configurações › Usuários: cadastro (a lista vem do usuarioStore, que também guarda a cópia para o modo offline).
import { json, pedir } from '../../../shared/api/cliente';
import type { RespostaUsuarios } from '../../../shared/core/usuarios/usuarioStore';
import type { AcessoCargo } from '../../../shared/core/usuarios/usuarios';

const API_DA_EMPRESA = '/api/sistema/usuarios';
/** idParceiro: usuário de um parceiro de consignação (só o acesso dele, Meus produtos); null = usuário da loja. */
export interface DadosUsuario { nome: string; idCargo: number; idParceiro: number | null; ativo?: boolean }

/** Chamadas de uma empresa: null = a empresa aberta (Configurações › Usuários, o ADM dela); com id = qualquer empresa
 *  pela tela Empresas (só o master). */
export const usuariosApiDe = (empresa: number | null) => {
  const API = empresa === null ? API_DA_EMPRESA : `/api/sistema/empresas/${empresa}/usuarios`;
  return {
    listar: () => pedir<RespostaUsuarios>(API, undefined, 'Erro ao carregar os usuários.'),
    criar: (d: DadosUsuario) => pedir<RespostaUsuarios>(API, json('POST', d), 'Erro ao cadastrar o usuário.'),
    salvar: (id: number, d: Required<DadosUsuario>) => pedir<RespostaUsuarios>(`${API}/${id}`, json('PUT', d), 'Erro ao salvar o usuário.'),
    /** Põe, troca ou tira (senha vazia) a senha do usuário; quem já tem senha precisa da atual. */
    senha: (id: number, senha: string, senhaAtual: string) =>
      pedir<RespostaUsuarios>(`${API}/${id}/senha`, json('PUT', { senha, senhaAtual }), 'Erro ao salvar a senha do usuário.'),
    /** Acesso do cargo: COMPLETO ou PDV (só o PDV e o caixa; o servidor recusa o resto). */
    acessoCargo: (idCargo: number, acesso: AcessoCargo) =>
      pedir<RespostaUsuarios>(`${API}/cargos/${idCargo}/acesso`, json('PUT', { acesso }), 'Erro ao salvar o acesso do cargo.'),
  };
};

export const usuariosApi = usuariosApiDe(null);
