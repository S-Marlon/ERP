// Empresas (tenants) e os usuários de cada uma, para a troca com um clique no topo. Sem login por enquanto (combinado
// em 2026-12-23: o dono precisa testar vários usuários nas diferentes empresas; senha atrasaria). Por isso a lista
// mostra todas as empresas: quando houver login, só o master verá as outras. Ver docs/plano-empresas.md.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { responderErro } from '../../../infra/erros';

interface UsuarioDaEmpresa { id: number; nome: string; cargo: string; nivel: number; ativo: boolean }
/** pacote: LOJA (tudo) ou SERVICOS (sem vendas, catálogo, estoque e compras); ver Front shared/core/empresa/pacotes.ts */
interface Empresa { id: number; nome: string; situacao: string; pacote: string; usuarios: UsuarioDaEmpresa[] }

/** GET /api/sistema/empresas → { empresas, tabela } (tabela = false: script de sistema_empresas ainda não rodado). */
export const listarEmpresas = async (_req: Request, res: Response) => {
  try {
    let empresas: Empresa[];
    let tabela = true;
    try {
      let rows: any;
      try {
        [rows] = await pool.query(`SELECT id_empresa, nome, situacao, pacote FROM sistema_empresas ORDER BY id_empresa`);
      } catch (e: any) {
        if (e?.code !== 'ER_BAD_FIELD_ERROR') throw e; // script da coluna pacote ainda não rodado: todas como LOJA
        [rows] = await pool.query(`SELECT id_empresa, nome, situacao FROM sistema_empresas ORDER BY id_empresa`);
      }
      empresas = rows.map((e: any) => ({ id: Number(e.id_empresa), nome: e.nome, situacao: e.situacao, pacote: e.pacote === 'SERVICOS' ? 'SERVICOS' : 'LOJA', usuarios: [] }));
      if (!empresas.length) empresas = [{ id: 1, nome: 'Empresa 1', situacao: 'ATIVA', pacote: 'LOJA', usuarios: [] }]; // tabela sem a carga
    } catch (e: any) {
      if (e?.code !== 'ER_NO_SUCH_TABLE') throw e;
      tabela = false;
      empresas = [{ id: 1, nome: 'Empresa 1', situacao: 'ATIVA', pacote: 'LOJA', usuarios: [] }];
    }
    const [usuarios]: any = await pool.query(
      `SELECT u.tenant_id, u.id_usuario, u.nome, c.nome AS cargo, c.nivel, u.ativo
       FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
       ORDER BY u.tenant_id, c.nivel DESC, u.nome`);
    const porId = new Map(empresas.map(e => [e.id, e]));
    for (const u of usuarios) {
      porId.get(Number(u.tenant_id))?.usuarios.push({ id: Number(u.id_usuario), nome: u.nome, cargo: u.cargo, nivel: Number(u.nivel), ativo: Boolean(u.ativo) });
    }
    return res.json({ empresas, tabela });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar as empresas.');
  }
};
