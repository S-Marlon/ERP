// Tela Início personalizável (sistema_inicio_layouts): o layout de cada usuário e o padrão da empresa (id_usuario NULL,
// definido pelo ADM). Sem a tabela (script não rodado) a leitura volta vazia e a tela usa o padrão do código.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { operadorDe, tenantDe, usuarioDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';
import { exigirAdm } from '../usuarios/usuarios.controller';
import { ErroInicio, layoutDoBanco, lerLayout } from './inicioLayout';

const semTabela = (e: any) => e?.code === 'ER_NO_SUCH_TABLE';

/** GET /api/sistema/inicio/layout → { usuario, empresa } (cada um null quando não há). */
export const lerLayoutInicio = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const usuario = usuarioDe(req);
    const [linhas]: any = await pool.execute(
      `SELECT id_usuario, layout FROM sistema_inicio_layouts WHERE tenant_id = ? AND (id_usuario IS NULL OR id_usuario = ?)`,
      [tenant, usuario ?? 0]);
    const empresa = (linhas as any[]).find(l => l.id_usuario === null);
    const doUsuario = (linhas as any[]).find(l => l.id_usuario !== null);
    res.json({ usuario: layoutDoBanco(doUsuario?.layout), empresa: layoutDoBanco(empresa?.layout), salvaNoBanco: true });
  } catch (e) {
    if (semTabela(e)) return res.json({ usuario: null, empresa: null, salvaNoBanco: false });
    responderErro(res, e, 'Erro ao carregar o Início.');
  }
};

const gravar = async (tenant: number, idUsuario: number | null, layout: unknown, operador: string) => {
  const texto = JSON.stringify(lerLayout(layout));
  await pool.execute(
    `INSERT INTO sistema_inicio_layouts (tenant_id, id_usuario, layout, operador) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE layout = VALUES(layout), operador = VALUES(operador)`,
    [tenant, idUsuario, texto, operador]);
};

/** PUT /api/sistema/inicio/layout: o layout do usuário escolhido no topo. */
export const salvarLayoutInicio = async (req: Request, res: Response) => {
  try {
    const usuario = usuarioDe(req);
    if (!usuario) throw new ErroInicio('Escolha o usuário no topo para guardar o seu Início.');
    await gravar(tenantDe(req), usuario, req.body?.layout, operadorDe(req));
    res.json({ ok: true });
  } catch (e) {
    responderErro(res, e, 'Erro ao guardar o Início.');
  }
};

/** PUT /api/sistema/inicio/layout/empresa: o padrão da empresa (quem não personalizou vê este). Só o ADM. */
export const salvarLayoutEmpresa = async (req: Request, res: Response) => {
  try {
    await exigirAdm(req, 'mudar o Início padrão da empresa');
    await gravar(tenantDe(req), null, req.body?.layout, operadorDe(req));
    res.json({ ok: true });
  } catch (e) {
    responderErro(res, e, 'Erro ao guardar o Início da empresa.');
  }
};

/** DELETE /api/sistema/inicio/layout: o usuário volta ao padrão da empresa. */
export const apagarLayoutInicio = async (req: Request, res: Response) => {
  try {
    const usuario = usuarioDe(req);
    if (!usuario) throw new ErroInicio('Escolha o usuário no topo.');
    await pool.execute(`DELETE FROM sistema_inicio_layouts WHERE tenant_id = ? AND id_usuario = ?`, [tenantDe(req), usuario]);
    res.json({ ok: true });
  } catch (e) {
    if (semTabela(e)) return res.json({ ok: true });
    responderErro(res, e, 'Erro ao voltar o Início ao padrão.');
  }
};
