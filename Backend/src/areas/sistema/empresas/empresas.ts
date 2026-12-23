// Empresas (tenants): regras puras do cadastro feito pelo master (Configurações › Empresas). Sem login ainda: quem abre
// a tela é tratado como master; com o login, só o master verá (docs/plano-empresas.md, decisões 7 e 9).
import { cnpjValido, limparCnpj } from '../../parceiros/cnpj';
import { limparNome } from '../usuarios/usuarios';

export class ErroEmpresa extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const PACOTES = ['LOJA', 'SERVICOS'] as const;
export const SITUACOES = ['ATIVA', 'INATIVA'] as const;

export interface DadosEmpresa {
  nome: string;
  razaoSocial: string | null;
  cnpj: string | null;
  pacote: (typeof PACOTES)[number];
  situacao: (typeof SITUACOES)[number];
}

/** Confere o que veio da tela (tamanhos das colunas: nome 60, razão social 120, CNPJ 14 só números). */
export const lerEmpresa = (corpo: any): DadosEmpresa => {
  const nome = limparNome(corpo?.nome);
  if (nome.length < 2) throw new ErroEmpresa('Informe o nome da empresa (pelo menos 2 letras).');
  if (nome.length > 60) throw new ErroEmpresa('O nome pode ter no máximo 60 letras (é o que aparece no menu).');
  const razao = limparNome(corpo?.razaoSocial);
  if (razao.length > 120) throw new ErroEmpresa('A razão social pode ter no máximo 120 letras.');
  const cnpj = limparCnpj(corpo?.cnpj);
  if (cnpj && !cnpjValido(cnpj)) throw new ErroEmpresa('CNPJ inválido: confira os números.');
  const pacote = String(corpo?.pacote ?? 'LOJA').toUpperCase();
  if (!(PACOTES as readonly string[]).includes(pacote)) throw new ErroEmpresa('Pacote inválido (Loja ou Serviços).');
  const situacao = String(corpo?.situacao ?? 'ATIVA').toUpperCase();
  if (!(SITUACOES as readonly string[]).includes(situacao)) throw new ErroEmpresa('Situação inválida (ativa ou inativa).');
  return { nome, razaoSocial: razao || null, cnpj: cnpj || null, pacote: pacote as DadosEmpresa['pacote'], situacao: situacao as DadosEmpresa['situacao'] };
};

/** Não deixa inativar a empresa aberta (quem está nela perderia o acesso no meio do trabalho) nem a última ativa. */
export const podeInativar = (idEmpresa: number, empresaAberta: number, ativasDepois: number) => {
  if (idEmpresa === empresaAberta) throw new ErroEmpresa('Não dá para inativar a empresa aberta: troque para outra antes.', 409);
  if (ativasDepois < 1) throw new ErroEmpresa('Precisa ficar pelo menos uma empresa ativa.', 409);
};
