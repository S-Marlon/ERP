// Trava do usuário escolhido no computador: montada antes de todas as rotas (rotas.ts). Usuário ligado a um parceiro de
// consignação só passa pelo que parceiroPode libera (acessoDoParceiro.ts); usuário de cargo "só PDV" (sistema_cargos.acesso)
// só pelo que pdvPode libera (acessoDoPdv.ts). Os demais seguem como antes.
import { NextFunction, Request, Response } from 'express';
import pool from '../../../infra/db';
import { tenantDe, usuarioDe } from '../../../infra/requisicao';
import { parceiroPode } from './acessoDoParceiro';
import { Acesso, lerAcesso, pdvPode } from './acessoDoPdv';

interface Trava { idParceiro: number | null; acesso: Acesso }
const SEM_TRAVA: Trava = { idParceiro: null, acesso: 'COMPLETO' };

// usuário → trava, por 60 s; o cadastro do usuário apaga a lembrança dele e a mudança de um cargo apaga todas
const lembrados = new Map<number, Trava & { ate: number }>();
export const esquecerParceiroDoUsuario = (idUsuario: number) => { lembrados.delete(idUsuario); };
export const esquecerTravas = () => { lembrados.clear(); };

/** Parceiro e acesso do cargo do usuário escolhido no computador (sem usuário = sem trava). */
export const travaDoUsuario = async (req: Request): Promise<Trava> => {
  const id = usuarioDe(req);
  if (!id) return SEM_TRAVA;
  const l = lembrados.get(id);
  if (l && l.ate > Date.now()) return l;
  const [[u]]: any = await pool.execute(
    `SELECT u.id_parceiro, c.acesso FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
     WHERE u.id_usuario = ? AND u.tenant_id = ? AND u.ativo = 1`, [id, tenantDe(req)]);
  const trava: Trava = { idParceiro: u?.id_parceiro ? Number(u.id_parceiro) : null, acesso: lerAcesso(u?.acesso) };
  lembrados.set(id, { ...trava, ate: Date.now() + 60_000 });
  return trava;
};

/** Parceiro do usuário escolhido no computador (null = usuário da loja ou nenhum escolhido). */
export const parceiroDoUsuario = async (req: Request): Promise<number | null> => (await travaDoUsuario(req)).idParceiro;

export const travaDoParceiro = async (req: Request, res: Response, next: NextFunction) => {
  if (!usuarioDe(req)) return next();
  try {
    const { idParceiro, acesso } = await travaDoUsuario(req);
    const caminho = req.originalUrl.split('?')[0];
    if (idParceiro && !parceiroPode(req.method, caminho)) {
      return res.status(403).json({ error: 'Este acesso é do parceiro: só os produtos dele (Meus produtos).' });
    }
    if (!idParceiro && acesso === 'PDV' && !pdvPode(req.method, caminho)) {
      return res.status(403).json({ error: 'O cargo deste usuário é só PDV e caixa. Para isto, escolha outro usuário no topo.' });
    }
    return next();
  } catch (e) {
    return next(e);
  }
};
