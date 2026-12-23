// Configurações › Empresas (cadastro do master): chamadas ao backend e tipos.
import { json, pedir } from '../../../shared/api/cliente';

const API = '/api/sistema/empresas';

export interface UsuarioDaEmpresa { id: number; nome: string; cargo: string; nivel: number; ativo: boolean }
export interface EmpresaCadastro {
  id: number; nome: string; razaoSocial: string | null; cnpj: string | null;
  situacao: 'ATIVA' | 'INATIVA'; pacote: 'LOJA' | 'SERVICOS'; modulos: string[]; usuarios: UsuarioDaEmpresa[];
}
export interface RespostaEmpresas { empresas: EmpresaCadastro[]; tabela: boolean }
export interface DadosEmpresa { nome: string; razaoSocial?: string; cnpj?: string; pacote: string; situacao?: string; nomeAdm?: string }

export const empresasApi = {
  listar: () => pedir<RespostaEmpresas>(API, undefined, 'Erro ao carregar as empresas.'),
  criar: (d: DadosEmpresa) => pedir<RespostaEmpresas & { id: number }>(API, json('POST', d), 'Erro ao cadastrar a empresa.'),
  salvar: (id: number, d: DadosEmpresa) => pedir<RespostaEmpresas>(`${API}/${id}`, json('PUT', d), 'Erro ao salvar a empresa.'),
  criarAdm: (id: number, nomeAdm: string) => pedir<RespostaEmpresas>(`${API}/${id}/adm`, json('POST', { nomeAdm }), 'Erro ao criar o ADM.'),
};
