// Usuários e cargos (regras puras). Por enquanto sem login: o usuário é escolhido no computador e o nome dele vai para o
// "operador" da venda, do caixa etc. Usuário com senha só é escolhido com ela (os outros trocam com um clique).
// Ver docs/plano-usuarios.md.

export class ErroUsuario extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

/** Nível do ADM: tem tudo e não pode ficar sem nenhum usuário ativo. */
export const NIVEL_ADM = 100;
/** Empresa do master (o dono do sistema): o ADM dela cadastra empresas e mexe nos usuários de todas (Configurações › Empresas). */
export const EMPRESA_MASTER = 1;
export const ehEmpresaMaster = (tenant: number) => tenant === EMPRESA_MASTER;

/** idParceiro: usuário de um parceiro de consignação (entra no acesso do parceiro, só com os produtos dele). */
export interface DadosUsuario { nome: string; idCargo: number; idParceiro: number | null }

/** Nome como vai para o registro da venda: sem espaços sobrando, até 60 letras (tamanho das colunas "operador"). */
export const limparNome = (nome: unknown) => String(nome ?? '').replace(/\s+/g, ' ').trim();

export const lerUsuario = (corpo: any): DadosUsuario => {
  const nome = limparNome(corpo?.nome);
  if (nome.length < 2) throw new ErroUsuario('Informe o nome do usuário (pelo menos 2 letras).');
  if (nome.length > 60) throw new ErroUsuario('O nome pode ter no máximo 60 letras (é o que vai no registro da venda).');
  const idCargo = Number(corpo?.idCargo);
  if (!Number.isInteger(idCargo) || idCargo <= 0) throw new ErroUsuario('Escolha o cargo do usuário.');
  const idParceiro = Number(corpo?.idParceiro) > 0 ? Number(corpo.idParceiro) : null;
  return { nome, idCargo, idParceiro };
};

/** Senha do usuário (para escolhê-lo no computador): vazia = tira a senha; senão, de 4 a 60 caracteres. */
export const lerSenhaUsuario = (valor: unknown): string | null => {
  const senha = String(valor ?? '');
  if (!senha) return null;
  if (senha.length < 4) throw new ErroUsuario('A senha precisa ter pelo menos 4 caracteres.');
  if (senha.length > 60) throw new ErroUsuario('A senha pode ter no máximo 60 caracteres.');
  return senha;
};

/** Acesso pedido para um cargo: COMPLETO ou PDV (só PDV e caixa). O cargo ADM nunca fica só PDV (ninguém mais
 *  conseguiria cadastrar e mudar usuários). */
export const lerAcessoDoCargo = (valor: unknown, nivelDoCargo: number): 'COMPLETO' | 'PDV' => {
  const v = String(valor ?? '').toUpperCase();
  if (v !== 'COMPLETO' && v !== 'PDV') throw new ErroUsuario('Escolha o acesso do cargo: completo ou só PDV e caixa.');
  if (v === 'PDV' && nivelDoCargo >= NIVEL_ADM) throw new ErroUsuario('O cargo ADM não pode ficar só com o PDV.');
  return v;
};

/** Pode mexer em usuários e empresas? Só o ADM escolhido no computador; empresa ainda sem ADM ativo fica livre
 *  (para cadastrar o primeiro). */
export const podeAdministrar = (nivelDoUsuario: number | null, empresaTemAdm: boolean) =>
  !empresaTemAdm || (nivelDoUsuario !== null && nivelDoUsuario >= NIVEL_ADM);

export interface UsuarioComNivel { id: number; ativo: boolean; nivel: number }

/**
 * A mudança deixaria a loja sem nenhum ADM ativo? (desativar o último ADM ou trocar o cargo dele por um menor)
 * `depois` é o usuário como ficaria.
 */
export const ficariaSemAdm = (usuarios: UsuarioComNivel[], depois: UsuarioComNivel): boolean => {
  const lista = usuarios.map(u => (u.id === depois.id ? depois : u));
  const antes = usuarios.some(u => u.ativo && u.nivel >= NIVEL_ADM);
  return antes && !lista.some(u => u.ativo && u.nivel >= NIVEL_ADM);
};
