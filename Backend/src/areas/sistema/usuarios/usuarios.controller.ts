// Usuários e cargos (sistema_usuarios, sistema_cargos). Sem login por enquanto: a lista serve para escolher quem está
// usando o computador; o nome escolhido vai como "operador" nas gravações. Usuário com senha (senha_hash, scrypt) só é
// escolhido com ela. Regras puras em usuarios.ts.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { tenantDe, usuarioDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';
import { ehEmpresaMaster, ErroUsuario, ficariaSemAdm, lerAcessoDoCargo, lerSenhaUsuario, lerUsuario, NIVEL_ADM, podeAdministrar } from './usuarios';
import { conferirSenha, gerarHashSenha } from '../../vendas/regras/regrasVenda';
import { esquecerParceiroDoUsuario, esquecerTravas } from './travaDoParceiro';
import { lerAcesso } from './acessoDoPdv';

const DUPLICADO = 'Já existe um usuário com esse nome (o nome é o que aparece na venda; use sobrenome ou apelido).';

const listar = async (tenant: number) => {
  const [[usuarios], [cargos]]: any = await Promise.all([
    pool.execute(
      `SELECT u.id_usuario, u.nome, u.id_cargo, c.nome AS cargo, c.nivel, c.acesso, u.ativo, u.senha_hash IS NOT NULL AS tem_senha, u.id_parceiro,
              DATE_FORMAT(u.ultimo_uso, '%Y-%m-%d %H:%i') AS ultimo_uso
       FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
       WHERE u.tenant_id = ? ORDER BY u.ativo DESC, u.nome`, [tenant]),
    pool.execute(`SELECT id_cargo, nome, nivel, acesso, ativo FROM sistema_cargos WHERE tenant_id = ? ORDER BY nivel DESC, nome`, [tenant]),
  ]);
  return {
    usuarios: (usuarios as any[]).map(u => ({
      id: Number(u.id_usuario), nome: u.nome, idCargo: Number(u.id_cargo), cargo: u.cargo, nivel: Number(u.nivel), acesso: lerAcesso(u.acesso),
      ativo: Boolean(u.ativo), temSenha: Boolean(u.tem_senha), idParceiro: u.id_parceiro ? Number(u.id_parceiro) : null, ultimoUso: u.ultimo_uso || null,
    })),
    cargos: (cargos as any[]).map(c => ({ id: Number(c.id_cargo), nome: c.nome, nivel: Number(c.nivel), acesso: lerAcesso(c.acesso), ativo: Boolean(c.ativo) })),
  };
};

/** Trava de uso: só o ADM escolhido no computador (cabeçalho x-usuario-id) cadastra e muda usuários e empresas.
 *  Devolve o id de quem pediu. */
export const exigirAdm = async (req: Request, oQue = 'mexer nos usuários'): Promise<number | null> => {
  const tenant = tenantDe(req);
  const id = usuarioDe(req);
  const [[r]]: any = await pool.execute(
    `SELECT MAX(CASE WHEN u.id_usuario = ? THEN c.nivel END) AS nivel, SUM(c.nivel >= ?) AS adms
     FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
     WHERE u.tenant_id = ? AND u.ativo = 1`, [id ?? 0, NIVEL_ADM, tenant]);
  const nivel = r?.nivel === null || r?.nivel === undefined ? null : Number(r.nivel);
  if (!podeAdministrar(nivel, Number(r?.adms) > 0)) {
    throw new ErroUsuario(`Só o ADM pode ${oQue}: escolha o ADM no topo (clique no nome do usuário) e tente de novo.`, 403);
  }
  return id;
};

/** Trava do master: o ADM da empresa principal, escolhido estando nela (cadastro de empresas e usuários de todas). */
export const exigirMaster = async (req: Request, oQue: string): Promise<number | null> => {
  if (!ehEmpresaMaster(tenantDe(req))) {
    throw new ErroUsuario(`Só o master (o ADM da empresa principal, estando nela) pode ${oQue}.`, 403);
  }
  return exigirAdm(req, oQue);
};

/** Em que empresa se mexe e quem pediu: dentro da empresa (/api/sistema/usuarios), o ADM dela; pela tela Empresas
 *  (/api/sistema/empresas/:empresa/usuarios), o master, em qualquer empresa. */
const alvo = async (req: Request, oQue: string): Promise<{ tenant: number; quem: number | null }> => {
  if (req.params.empresa === undefined) return { tenant: tenantDe(req), quem: await exigirAdm(req, oQue) };
  const quem = await exigirMaster(req, oQue);
  const tenant = Number(req.params.empresa);
  const [[e]]: any = await pool.execute(`SELECT 1 FROM sistema_empresas WHERE id_empresa = ?`, [tenant]);
  if (!e) throw new ErroUsuario('Empresa não encontrada.', 404);
  return { tenant, quem };
};

/** Parceiro de consignação da empresa (para ligar um usuário a ele). */
const parceiroDaEmpresa = async (tenant: number, idParceiro: number | null) => {
  if (!idParceiro) return;
  const [[p]]: any = await pool.execute(`SELECT 1 FROM estoque_consignacao_parceiros WHERE tenant_id = ? AND id_parceiro = ?`, [tenant, idParceiro]);
  if (!p) throw new ErroUsuario('Parceiro de consignação não encontrado nesta empresa.', 404);
};

const cargoAtivo = async (tenant: number, idCargo: number) => {
  const [[c]]: any = await pool.execute(`SELECT nivel FROM sistema_cargos WHERE tenant_id = ? AND id_cargo = ? AND ativo = 1`, [tenant, idCargo]);
  if (!c) throw new ErroUsuario('Cargo não encontrado.', 404);
  return Number(c.nivel);
};

/** GET /api/sistema/usuarios → { usuarios, cargos } */
export const listarUsuarios = async (req: Request, res: Response) => {
  try {
    return res.json(await listar(req.params.empresa === undefined ? tenantDe(req) : Number(req.params.empresa)));
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar os usuários.');
  }
};

/** POST /api/sistema/usuarios { nome, idCargo } */
export const criarUsuario = async (req: Request, res: Response) => {
  try {
    const { tenant } = await alvo(req, 'cadastrar usuários');
    const d = lerUsuario(req.body);
    await cargoAtivo(tenant, d.idCargo);
    await parceiroDaEmpresa(tenant, d.idParceiro);
    await pool.execute(`INSERT INTO sistema_usuarios (tenant_id, id_cargo, id_parceiro, nome) VALUES (?, ?, ?, ?)`, [tenant, d.idCargo, d.idParceiro, d.nome]);
    return res.status(201).json(await listar(tenant));
  } catch (e) {
    return responderErro(res, e, 'Erro ao cadastrar o usuário.', { duplicado: DUPLICADO });
  }
};

/** PUT /api/sistema/usuarios/:id { nome, idCargo, ativo } */
export const salvarUsuario = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  try {
    const { tenant } = await alvo(req, 'mudar usuários');
    const d = lerUsuario(req.body);
    const ativo = req.body?.ativo === undefined ? true : Boolean(req.body.ativo);
    const nivel = await cargoAtivo(tenant, d.idCargo);
    await parceiroDaEmpresa(tenant, d.idParceiro);
    const { usuarios } = await listar(tenant);
    if (!usuarios.some(u => u.id === id)) throw new ErroUsuario('Usuário não encontrado.', 404);
    if (ficariaSemAdm(usuarios, { id, ativo, nivel })) {
      throw new ErroUsuario('Este é o último ADM ativo: cadastre ou ative outro ADM antes (a loja não pode ficar sem ADM).', 409);
    }
    await pool.execute(`UPDATE sistema_usuarios SET nome = ?, id_cargo = ?, id_parceiro = ?, ativo = ? WHERE tenant_id = ? AND id_usuario = ?`,
      [d.nome, d.idCargo, d.idParceiro, ativo ? 1 : 0, tenant, id]);
    esquecerParceiroDoUsuario(id);
    return res.json(await listar(tenant));
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar o usuário.', { duplicado: DUPLICADO });
  }
};

/** POST /api/sistema/usuarios/:id/uso — o usuário foi escolhido num computador (anota a hora; não falha a troca). */
export const marcarUsoUsuario = async (req: Request, res: Response) => {
  try {
    await pool.execute(`UPDATE sistema_usuarios SET ultimo_uso = NOW() WHERE tenant_id = ? AND id_usuario = ?`, [tenantDe(req), Number(req.params.id)]);
    return res.json({ ok: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao anotar o uso do usuário.');
  }
};

/** PUT /api/sistema/usuarios/:id/senha { senha, senhaAtual } — põe, troca ou tira (senha vazia) a senha do usuário.
 *  Só o ADM; a própria senha só muda com a atual (a de outro usuário o ADM troca sem ela, ex.: esqueceu). */
export const definirSenhaUsuario = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  try {
    const { tenant, quem } = await alvo(req, 'mudar senhas');
    const nova = lerSenhaUsuario(req.body?.senha);
    const [[u]]: any = await pool.execute(`SELECT senha_hash FROM sistema_usuarios WHERE tenant_id = ? AND id_usuario = ?`, [tenant, id]);
    if (!u) throw new ErroUsuario('Usuário não encontrado.', 404);
    if (u.senha_hash && quem === id && !conferirSenha(String(req.body?.senhaAtual ?? ''), u.senha_hash)) {
      throw new ErroUsuario('A senha atual não confere.', 403);
    }
    await pool.execute(`UPDATE sistema_usuarios SET senha_hash = ? WHERE tenant_id = ? AND id_usuario = ?`,
      [nova ? gerarHashSenha(nova) : null, tenant, id]);
    return res.json(await listar(tenant));
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar a senha do usuário.');
  }
};

/** PUT /api/sistema/usuarios/cargos/:id/acesso { acesso: COMPLETO | PDV } — só o ADM; o cargo ADM não fica só PDV. */
export const salvarAcessoCargo = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  try {
    const { tenant } = await alvo(req, 'mudar o acesso dos cargos');
    const [[c]]: any = await pool.execute(`SELECT nivel FROM sistema_cargos WHERE tenant_id = ? AND id_cargo = ?`, [tenant, id]);
    if (!c) throw new ErroUsuario('Cargo não encontrado.', 404);
    const acesso = lerAcessoDoCargo(req.body?.acesso, Number(c.nivel));
    await pool.execute(`UPDATE sistema_cargos SET acesso = ? WHERE tenant_id = ? AND id_cargo = ?`, [acesso, tenant, id]);
    esquecerTravas();
    return res.json(await listar(tenant));
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar o acesso do cargo.');
  }
};

/** POST /api/sistema/usuarios/:id/conferir-senha { empresa, senha } — antes de escolher um usuário com senha (pode ser
 *  de outra empresa: a troca leva junto a empresa dele, por isso a empresa vem no corpo). */
export const conferirSenhaUsuario = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const empresa = Number(req.body?.empresa) || tenantDe(req);
  try {
    const [[u]]: any = await pool.execute(`SELECT senha_hash FROM sistema_usuarios WHERE tenant_id = ? AND id_usuario = ? AND ativo = 1`, [empresa, id]);
    if (!u) throw new ErroUsuario('Usuário não encontrado.', 404);
    if (u.senha_hash && !conferirSenha(String(req.body?.senha ?? ''), u.senha_hash)) throw new ErroUsuario('Senha incorreta.', 403);
    return res.json({ ok: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao conferir a senha do usuário.');
  }
};
