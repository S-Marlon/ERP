// Usuários e cargos (sistema_usuarios, sistema_cargos). Sem login por enquanto: a lista serve para escolher quem está
// usando o computador; o nome escolhido vai como "operador" nas gravações. Regras puras em usuarios.ts.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { tenantDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';
import { ErroUsuario, ficariaSemAdm, lerUsuario } from './usuarios';

const DUPLICADO = 'Já existe um usuário com esse nome (o nome é o que aparece na venda; use sobrenome ou apelido).';

const listar = async (tenant: number) => {
  const [[usuarios], [cargos]]: any = await Promise.all([
    pool.execute(
      `SELECT u.id_usuario, u.nome, u.id_cargo, c.nome AS cargo, c.nivel, u.ativo,
              DATE_FORMAT(u.ultimo_uso, '%Y-%m-%d %H:%i') AS ultimo_uso
       FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
       WHERE u.tenant_id = ? ORDER BY u.ativo DESC, u.nome`, [tenant]),
    pool.execute(`SELECT id_cargo, nome, nivel, ativo FROM sistema_cargos WHERE tenant_id = ? ORDER BY nivel DESC, nome`, [tenant]),
  ]);
  return {
    usuarios: (usuarios as any[]).map(u => ({
      id: Number(u.id_usuario), nome: u.nome, idCargo: Number(u.id_cargo), cargo: u.cargo, nivel: Number(u.nivel),
      ativo: Boolean(u.ativo), ultimoUso: u.ultimo_uso || null,
    })),
    cargos: (cargos as any[]).map(c => ({ id: Number(c.id_cargo), nome: c.nome, nivel: Number(c.nivel), ativo: Boolean(c.ativo) })),
  };
};

const cargoAtivo = async (tenant: number, idCargo: number) => {
  const [[c]]: any = await pool.execute(`SELECT nivel FROM sistema_cargos WHERE tenant_id = ? AND id_cargo = ? AND ativo = 1`, [tenant, idCargo]);
  if (!c) throw new ErroUsuario('Cargo não encontrado.', 404);
  return Number(c.nivel);
};

/** GET /api/sistema/usuarios → { usuarios, cargos } */
export const listarUsuarios = async (req: Request, res: Response) => {
  try {
    return res.json(await listar(tenantDe(req)));
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar os usuários.');
  }
};

/** POST /api/sistema/usuarios { nome, idCargo } */
export const criarUsuario = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const d = lerUsuario(req.body);
    await cargoAtivo(tenant, d.idCargo);
    await pool.execute(`INSERT INTO sistema_usuarios (tenant_id, id_cargo, nome) VALUES (?, ?, ?)`, [tenant, d.idCargo, d.nome]);
    return res.status(201).json(await listar(tenant));
  } catch (e) {
    return responderErro(res, e, 'Erro ao cadastrar o usuário.', { duplicado: DUPLICADO });
  }
};

/** PUT /api/sistema/usuarios/:id { nome, idCargo, ativo } */
export const salvarUsuario = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const id = Number(req.params.id);
  try {
    const d = lerUsuario(req.body);
    const ativo = req.body?.ativo === undefined ? true : Boolean(req.body.ativo);
    const nivel = await cargoAtivo(tenant, d.idCargo);
    const { usuarios } = await listar(tenant);
    if (!usuarios.some(u => u.id === id)) throw new ErroUsuario('Usuário não encontrado.', 404);
    if (ficariaSemAdm(usuarios, { id, ativo, nivel })) {
      throw new ErroUsuario('Este é o último ADM ativo: cadastre ou ative outro ADM antes (a loja não pode ficar sem ADM).', 409);
    }
    await pool.execute(`UPDATE sistema_usuarios SET nome = ?, id_cargo = ?, ativo = ? WHERE tenant_id = ? AND id_usuario = ?`,
      [d.nome, d.idCargo, ativo ? 1 : 0, tenant, id]);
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
