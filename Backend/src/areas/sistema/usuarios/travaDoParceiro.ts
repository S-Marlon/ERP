// Trava do usuário do parceiro de consignação: montada antes de todas as rotas (rotas.ts). Quem escolheu no computador
// um usuário ligado a um parceiro só passa pelo que parceiroPode libera (acessoDoParceiro.ts). Os demais seguem como antes.
import { NextFunction, Request, Response } from 'express';
import pool from '../../../infra/db';
import { tenantDe, usuarioDe } from '../../../infra/requisicao';
import { parceiroPode } from './acessoDoParceiro';

// usuário → parceiro (null = usuário da loja), por 60 s; o cadastro do usuário apaga a lembrança dele
const lembrados = new Map<number, { idParceiro: number | null; ate: number }>();
export const esquecerParceiroDoUsuario = (idUsuario: number) => { lembrados.delete(idUsuario); };

/** Parceiro do usuário escolhido no computador (null = usuário da loja ou nenhum escolhido). */
export const parceiroDoUsuario = async (req: Request): Promise<number | null> => {
  const id = usuarioDe(req);
  if (!id) return null;
  const l = lembrados.get(id);
  if (l && l.ate > Date.now()) return l.idParceiro;
  const [[u]]: any = await pool.execute(
    `SELECT id_parceiro FROM sistema_usuarios WHERE id_usuario = ? AND tenant_id = ? AND ativo = 1`, [id, tenantDe(req)]);
  const idParceiro = u?.id_parceiro ? Number(u.id_parceiro) : null;
  lembrados.set(id, { idParceiro, ate: Date.now() + 60_000 });
  return idParceiro;
};

export const travaDoParceiro = async (req: Request, res: Response, next: NextFunction) => {
  if (!usuarioDe(req)) return next();
  try {
    const idParceiro = await parceiroDoUsuario(req);
    if (idParceiro && !parceiroPode(req.method, req.originalUrl.split('?')[0])) {
      return res.status(403).json({ error: 'Este acesso é do parceiro: só os produtos dele (Meus produtos).' });
    }
    return next();
  } catch (e) {
    return next(e);
  }
};
