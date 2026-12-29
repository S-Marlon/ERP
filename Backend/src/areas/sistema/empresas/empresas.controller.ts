// Empresas (tenants) e os usuários de cada uma: a troca com um clique no topo e o cadastro do master
// (Configurações › Empresas). Sem login por enquanto (combinado em 2026-12-23: o dono precisa testar vários usuários
// nas diferentes empresas; senha atrasaria). Por isso a lista mostra todas as empresas: quando houver login, só o
// master verá as outras. Gravar (empresas e usuários de qualquer uma) é só do master: o ADM da empresa 1, estando nela.
// Regras puras em empresas.ts. Ver docs/plano-empresas.md.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { lerAcesso } from '../usuarios/acessoDoPdv';
import { responderErro } from '../../../infra/erros';
import { tenantDe } from '../../../infra/requisicao';
import { limparNome, NIVEL_ADM } from '../usuarios/usuarios';
import { exigirMaster } from '../usuarios/usuarios.controller';
import { ErroEmpresa, lerEmpresa, podeInativar } from './empresas';

interface UsuarioDaEmpresa { id: number; nome: string; cargo: string; nivel: number; acesso: string; ativo: boolean; temSenha: boolean; idParceiro: number | null }
/** pacote: LOJA (tudo) ou SERVICOS (sem vendas, catálogo, estoque e compras); ver Front shared/core/empresa/pacotes.ts */
interface Empresa {
  id: number; nome: string; razaoSocial: string | null; cnpj: string | null; situacao: string; pacote: string;
  modulos: string[]; usuarios: UsuarioDaEmpresa[];
  /** A empresa é parceira de consignação numa loja do ERP: os usuários dela cuidam dos itens dela lá (Produtos consignados). */
  consignadoEm?: { idLoja: number; loja: string; idParceiro: number } | null;
}

const DUPLICADO = 'Já existe uma empresa com esse nome.';
/** Cargos de uma empresa nova: os mesmos da empresa 1 (a Atimang), que já existem desde o cadastro de usuários. */
const EMPRESA_MODELO = 1;

const linhaParaEmpresa = (e: any): Empresa => ({
  id: Number(e.id_empresa), nome: e.nome, razaoSocial: e.razao_social ?? null, cnpj: e.cnpj ?? null, situacao: e.situacao,
  pacote: e.pacote === 'SERVICOS' ? 'SERVICOS' : 'LOJA', modulos: [], usuarios: [],
});

const listar = async (): Promise<{ empresas: Empresa[]; tabela: boolean }> => {
  let empresas: Empresa[];
  let tabela = true;
  try {
    let rows: any;
    try {
      [rows] = await pool.query(`SELECT id_empresa, nome, razao_social, cnpj, situacao, pacote FROM sistema_empresas ORDER BY id_empresa`);
    } catch (e: any) {
      if (e?.code !== 'ER_BAD_FIELD_ERROR') throw e; // script da coluna pacote ainda não rodado: todas como LOJA
      [rows] = await pool.query(`SELECT id_empresa, nome, razao_social, cnpj, situacao FROM sistema_empresas ORDER BY id_empresa`);
    }
    empresas = rows.map(linhaParaEmpresa);
    if (!empresas.length) empresas = [linhaParaEmpresa({ id_empresa: 1, nome: 'Empresa 1', situacao: 'ATIVA' })]; // tabela sem a carga
  } catch (e: any) {
    if (e?.code !== 'ER_NO_SUCH_TABLE') throw e;
    tabela = false;
    empresas = [linhaParaEmpresa({ id_empresa: 1, nome: 'Empresa 1', situacao: 'ATIVA' })];
  }
  const porId = new Map(empresas.map(e => [e.id, e]));
  const [[usuarios], [modulos]]: any = await Promise.all([
    pool.query(
      `SELECT u.tenant_id, u.id_usuario, u.nome, c.nome AS cargo, c.nivel, c.acesso, u.ativo, u.senha_hash IS NOT NULL AS tem_senha, u.id_parceiro
       FROM sistema_usuarios u JOIN sistema_cargos c ON c.id_cargo = u.id_cargo
       ORDER BY u.tenant_id, c.nivel DESC, u.nome`),
    pool.query(`SELECT tenant_id, codigo FROM sistema_modulos WHERE ativo = 1 ORDER BY codigo`),
  ]);
  for (const u of usuarios) {
    porId.get(Number(u.tenant_id))?.usuarios.push({ id: Number(u.id_usuario), nome: u.nome, cargo: u.cargo, nivel: Number(u.nivel), acesso: lerAcesso(u.acesso), ativo: Boolean(u.ativo), temSenha: Boolean(u.tem_senha), idParceiro: u.id_parceiro ? Number(u.id_parceiro) : null });
  }
  for (const m of modulos) porId.get(Number(m.tenant_id))?.modulos.push(m.codigo);
  // empresa que é parceira de consignação numa loja (sem a coluna, script ainda não rodado: nenhuma)
  try {
    const [ligadas]: any = await pool.query(
      `SELECT id_empresa_parceira, tenant_id, MIN(id_parceiro) AS id_parceiro FROM estoque_consignacao_parceiros
       WHERE id_empresa_parceira IS NOT NULL AND ativo = 1 GROUP BY id_empresa_parceira, tenant_id`);
    for (const l of ligadas) {
      const e = porId.get(Number(l.id_empresa_parceira));
      if (e && !e.consignadoEm) e.consignadoEm = { idLoja: Number(l.tenant_id), loja: porId.get(Number(l.tenant_id))?.nome || `Empresa ${l.tenant_id}`, idParceiro: Number(l.id_parceiro) };
    }
  } catch (e: any) { if (e?.code !== 'ER_BAD_FIELD_ERROR' && e?.code !== 'ER_NO_SUCH_TABLE') throw e; }
  return { empresas, tabela };
};

/** Copia os cargos da empresa modelo (se a empresa ainda não tem nenhum) e devolve o id do cargo ADM dela. */
const garantirCargos = async (conn: any, idEmpresa: number): Promise<number> => {
  await conn.execute(
    `INSERT IGNORE INTO sistema_cargos (tenant_id, nome, nivel, acesso, ativo)
     SELECT ?, c.nome, c.nivel, c.acesso, c.ativo FROM sistema_cargos c
     WHERE c.tenant_id = ? AND NOT EXISTS (SELECT 1 FROM sistema_cargos x WHERE x.tenant_id = ?)`,
    [idEmpresa, EMPRESA_MODELO, idEmpresa]);
  const [[adm]]: any = await conn.execute(
    `SELECT id_cargo FROM sistema_cargos WHERE tenant_id = ? AND nivel >= ? AND ativo = 1 ORDER BY nivel DESC, id_cargo LIMIT 1`,
    [idEmpresa, NIVEL_ADM]);
  if (!adm) throw new ErroEmpresa('A empresa não tem cargo de ADM ativo (Configurações › Usuários, estando nela).', 409);
  return Number(adm.id_cargo);
};

const nomeDoAdm = (corpo: any, nomeEmpresa: string) => {
  const nome = limparNome(corpo?.nomeAdm) || `ADM ${nomeEmpresa}`;
  if (nome.length < 2) throw new ErroEmpresa('Informe o nome do usuário ADM (pelo menos 2 letras).');
  return nome.slice(0, 60);
};

/** GET /api/sistema/empresas → { empresas, tabela } (tabela = false: script de sistema_empresas ainda não rodado). */
export const listarEmpresas = async (_req: Request, res: Response) => {
  try {
    return res.json(await listar());
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar as empresas.');
  }
};

/** POST /api/sistema/empresas { nome, razaoSocial, cnpj, pacote, nomeAdm } — já nasce com os cargos e um ADM. */
export const criarEmpresa = async (req: Request, res: Response) => {
  try { await exigirMaster(req, 'cadastrar empresas'); } catch (e) { return responderErro(res, e, 'Erro ao cadastrar a empresa.'); }
  const conn: any = await pool.getConnection();
  try {
    const d = lerEmpresa({ ...req.body, situacao: 'ATIVA' });
    const nomeAdm = nomeDoAdm(req.body, d.nome);
    await conn.beginTransaction();
    const [ins]: any = await conn.execute(
      `INSERT INTO sistema_empresas (nome, razao_social, cnpj, pacote, situacao) VALUES (?, ?, ?, ?, 'ATIVA')`,
      [d.nome, d.razaoSocial, d.cnpj, d.pacote]);
    const id = Number(ins.insertId);
    const idCargo = await garantirCargos(conn, id);
    await conn.execute(`INSERT INTO sistema_usuarios (tenant_id, id_cargo, nome) VALUES (?, ?, ?)`, [id, idCargo, nomeAdm]);
    await conn.commit();
    return res.status(201).json({ id, ...(await listar()) });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    return responderErro(res, e, 'Erro ao cadastrar a empresa.', { duplicado: DUPLICADO });
  } finally {
    conn.release();
  }
};

/** PUT /api/sistema/empresas/:id { nome, razaoSocial, cnpj, pacote, situacao } */
export const salvarEmpresa = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  try {
    await exigirMaster(req, 'mudar empresas');
    const d = lerEmpresa(req.body);
    const [[atual]]: any = await pool.execute(`SELECT situacao FROM sistema_empresas WHERE id_empresa = ?`, [id]);
    if (!atual) throw new ErroEmpresa('Empresa não encontrada.', 404);
    if (d.situacao === 'INATIVA' && atual.situacao !== 'INATIVA') {
      const [[{ ativas }]]: any = await pool.execute(`SELECT COUNT(*) AS ativas FROM sistema_empresas WHERE situacao = 'ATIVA'`);
      podeInativar(id, tenantDe(req), Number(ativas) - 1);
    }
    await pool.execute(
      `UPDATE sistema_empresas SET nome = ?, razao_social = ?, cnpj = ?, pacote = ?, situacao = ? WHERE id_empresa = ?`,
      [d.nome, d.razaoSocial, d.cnpj, d.pacote, d.situacao, id]);
    return res.json(await listar());
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar a empresa.', { duplicado: DUPLICADO });
  }
};

/** POST /api/sistema/empresas/:id/adm { nomeAdm } — mais um ADM (ou o primeiro) na empresa. */
export const criarAdm = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  try { await exigirMaster(req, 'criar ADM'); } catch (e) { return responderErro(res, e, 'Erro ao criar o ADM.'); }
  const conn: any = await pool.getConnection();
  try {
    const [[e]]: any = await conn.execute(`SELECT nome FROM sistema_empresas WHERE id_empresa = ?`, [id]);
    if (!e) throw new ErroEmpresa('Empresa não encontrada.', 404);
    const nome = nomeDoAdm(req.body, e.nome);
    await conn.beginTransaction();
    const idCargo = await garantirCargos(conn, id);
    await conn.execute(`INSERT INTO sistema_usuarios (tenant_id, id_cargo, nome) VALUES (?, ?, ?)`, [id, idCargo, nome]);
    await conn.commit();
    return res.status(201).json(await listar());
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    return responderErro(res, err, 'Erro ao criar o ADM.', { duplicado: 'Essa empresa já tem um usuário com esse nome.' });
  } finally {
    conn.release();
  }
};
