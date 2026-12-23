// Contas a receber: parcelas da venda a prazo, crédito do cliente, recebimentos (entram no caixa) e estorno.
// Tabelas: financeiro_contas_receber, financeiro_contas_receber_baixas, financeiro_clientes_credito.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { carregarCaixaAberto } from '../../vendas/caixa/caixa.controller';
import { operadorDe } from '../../../infra/requisicao';
import {
  aplicarBaixa, CreditoCliente, diasDeAtraso, distribuirRecebimento, ErroReceber, estornarBaixa, FORMA_CREDITO_CLIENTE, gerarParcelas, ParcelaPlanejada,
  faixasDeAtraso, parcelaSemPrazo, pontualidade, situacaoDoCliente, situacaoTitulo, usaCaixa, validarCredito,
} from './receber';
import { lerLinhaDigitavel } from '../../vendas/pedidos/pedidosFaturados';
import { tenantDe } from '../../../infra/requisicao';
import { f4 } from '../../../infra/numeros';
import { responderErro } from '../../../infra/erros';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };


const NOME_CLIENTE = `COALESCE(NULLIF(pf.nome, ''), NULLIF(pj.nome_fantasia, ''), pj.razao_social, CONCAT('Cliente ', c.id_pessoa))`;
const JOIN_CLIENTE = `LEFT JOIN pessoas_core c ON c.id_pessoa = t.id_cliente
       LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
       LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa`;

/** Pacote da empresa (LOJA usa o caixa do dia; SERVICOS recebe sem caixa). Sem a empresa cadastrada vale LOJA. */
const empresaUsaCaixa = async (conn: Conn, tenant: number) => {
  try {
    const [[e]]: any = await conn.execute(`SELECT pacote FROM sistema_empresas WHERE id_empresa = ?`, [tenant]);
    return usaCaixa(e?.pacote);
  } catch { return true; }
};

/** O caixa em que o recebimento entra: o aberto (loja) ou nenhum (empresa sem caixa). Loja com o caixa fechado = erro. */
const caixaDoRecebimento = async (conn: Conn, tenant: number, acao: 'receber' | 'estornar') => {
  if (!(await empresaUsaCaixa(conn, tenant))) return null;
  const caixa = await carregarCaixaAberto(conn, tenant, 'LOCK IN SHARE MODE');
  if (!caixa) {
    throw new ErroReceber(acao === 'receber' ? 'Abra o caixa para receber (o valor entra no caixa do dia).' : 'Abra o caixa para estornar (o valor sai do caixa do dia).',
      409, { codigo: 'CAIXA_FECHADO' });
  }
  return caixa as { id_caixa: number };
};

/**
 * Recebe (baixa parcial ou total) uma conta a receber dentro da transação: grava a baixa, atualiza a conta e, na loja,
 * lança no caixa do dia. Usado pela tela do financeiro e pelos módulos que lançam conta (ex.: cobrança da obra).
 */
export const registrarBaixa = async (conn: Conn, tenant: number, idTitulo: number, r: { forma: unknown; valor: unknown; observacao?: unknown }, operador: string) => {
  const caixa = await caixaDoRecebimento(conn, tenant, 'receber');
  const [[t]]: any = await conn.execute(`SELECT * FROM financeiro_contas_receber WHERE id_titulo = ? AND tenant_id = ? FOR UPDATE`, [idTitulo, tenant]);
  if (!t) throw new ErroReceber('Parcela não encontrada.', 404);
  const baixa = aplicarBaixa(Number(t.valor), Number(t.valor_pago), Number(r.valor), String(r.forma || ''), t.status);
  const [ins]: any = await conn.execute(
    `INSERT INTO financeiro_contas_receber_baixas (tenant_id, id_titulo, forma, valor, id_caixa, observacao, operador) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tenant, t.id_titulo, baixa.forma, f4(baixa.valor), caixa?.id_caixa ?? null, String(r.observacao || '').trim().slice(0, 255) || null, operador]);
  await conn.execute(`UPDATE financeiro_contas_receber SET valor_pago = ?, status = ? WHERE id_titulo = ?`, [f4(baixa.valorPago), baixa.status, t.id_titulo]);
  if (caixa) {
    await conn.execute(
      `INSERT INTO vendas_caixas_movimentos (tenant_id, id_caixa, tipo, forma, valor, id_origem, motivo, operador) VALUES (?, ?, 'RECEBIMENTO', ?, ?, ?, ?, ?)`,
      [tenant, caixa.id_caixa, baixa.forma, f4(baixa.valor), t.id_titulo, `${t.descricao || `Parcela ${t.id_titulo}`}`.slice(0, 255), operador]);
  }
  return { idBaixa: Number(ins.insertId), status: baixa.status, valorPago: baixa.valorPago };
};

/** Estorna uma baixa dentro da transação: a conta reabre e, na loja, o valor sai do caixa (crédito do cliente volta ao crédito). */
export const registrarEstorno = async (conn: Conn, tenant: number, idBaixa: number, motivoInformado: unknown, operador: string) => {
  const motivo = String(motivoInformado || '').trim();
  if (!motivo) throw new ErroReceber('Informe o motivo do estorno.');
  const [[b]]: any = await conn.execute(`SELECT * FROM financeiro_contas_receber_baixas WHERE id_baixa = ? AND tenant_id = ? FOR UPDATE`, [idBaixa, tenant]);
  if (!b) throw new ErroReceber('Recebimento não encontrado.', 404);
  if (b.estornado_em) throw new ErroReceber('Recebimento já estornado.', 409);
  // Pago com o crédito do cliente: o valor volta para o crédito (não sai do caixa)
  const comCredito = b.forma === FORMA_CREDITO_CLIENTE;
  // recebido sem caixa (empresa de serviços) estorna sem caixa; o resto sai do caixa aberto
  const caixa = comCredito || !b.id_caixa && !(await empresaUsaCaixa(conn, tenant)) ? null : await caixaDoRecebimento(conn, tenant, 'estornar');
  const [[t]]: any = await conn.execute(`SELECT * FROM financeiro_contas_receber WHERE id_titulo = ? FOR UPDATE`, [b.id_titulo]);
  if (t.status === 'CANCELADO') throw new ErroReceber('A parcela está cancelada.', 409);
  const novo = estornarBaixa(Number(t.valor), Number(t.valor_pago), Number(b.valor));
  await conn.execute(`UPDATE financeiro_contas_receber_baixas SET estornado_em = NOW(), estorno_motivo = ? WHERE id_baixa = ?`, [motivo.slice(0, 255), b.id_baixa]);
  await conn.execute(`UPDATE financeiro_contas_receber SET valor_pago = ?, status = ? WHERE id_titulo = ?`, [f4(novo.valorPago), novo.status, t.id_titulo]);
  if (comCredito) {
    const idCredito = idCreditoDaBaixa(b.observacao);
    if (!idCredito) throw new ErroReceber('Não achei o crédito usado neste recebimento.', 409);
    await conn.execute(
      `UPDATE vendas_adiantamentos SET valor_usado = GREATEST(0, valor_usado - ?), status = 'ABERTO' WHERE id_adiantamento = ? AND tenant_id = ?`,
      [f4(Number(b.valor)), idCredito, tenant]);
  } else if (caixa) {
    await conn.execute(
      `INSERT INTO vendas_caixas_movimentos (tenant_id, id_caixa, tipo, forma, valor, id_origem, motivo, operador) VALUES (?, ?, 'ESTORNO_RECEBIMENTO', ?, ?, ?, ?, ?)`,
      [tenant, caixa.id_caixa, b.forma, f4(Number(b.valor)), t.id_titulo, `Estorno: ${motivo}`.slice(0, 255), operador]);
  }
  return { status: novo.status, valorPago: novo.valorPago };
};

// ---------------------------------------------------------------------------------------------
// Usado pela venda do PDV
// ---------------------------------------------------------------------------------------------
export const carregarCredito = async (conn: Conn, tenant: number, idCliente: number): Promise<CreditoCliente | null> => {
  const [[cr]]: any = await conn.execute(
    `SELECT limite_credito, bloqueado FROM financeiro_clientes_credito WHERE id_cliente = ? AND tenant_id = ?`, [idCliente, tenant]
  );
  return cr ? { limite: cr.limite_credito === null ? null : Number(cr.limite_credito), bloqueado: Boolean(Number(cr.bloqueado)) } : null;
};

export const saldoDevedor = async (conn: Conn, tenant: number, idCliente: number) => {
  const [[s]]: any = await conn.execute(
    `SELECT COALESCE(SUM(valor - valor_pago), 0) AS aberto,
            COALESCE(SUM(CASE WHEN vencimento < CURDATE() THEN valor - valor_pago END), 0) AS vencido,
            SUM(vencimento < CURDATE()) AS qtd_vencidas
     FROM financeiro_contas_receber WHERE tenant_id = ? AND id_cliente = ? AND status = 'ABERTO'`,
    [tenant, idCliente]
  );
  return { aberto: Number(s?.aberto) || 0, vencido: Number(s?.vencido) || 0, qtdVencidas: Number(s?.qtd_vencidas) || 0 };
};

export interface PrazoDaVenda { valor: number; parcelas?: number; intervaloDias?: number; primeiroVencimento?: string | null; semPrazo?: boolean }

/** Venda a prazo: exige cliente, confere crédito e devolve as parcelas planejadas (gravadas depois da venda).
 *  Venda feita offline (já aconteceu no balcão): `aoPassarDoCredito` recebe o aviso em vez de recusar, e as parcelas
 *  contam da data em que foi feita (`dataBase`). */
export const planejarPrazo = async (conn: Conn, tenant: number, idCliente: number | null, nomeCliente: string, prazos: PrazoDaVenda[],
  // aoPassarDoCredito: não recusa, só avisa (soLimite: só o limite excedido; cliente bloqueado continua recusado)
  opcoes: { aoPassarDoCredito?: (aviso: string) => void; soLimite?: boolean; dataBase?: Date } = {}) => {
  if (prazos.length === 0) return [];
  if (!idCliente) throw new ErroReceber('Venda a prazo precisa do cliente identificado (F4).', 400, { codigo: 'PRAZO_SEM_CLIENTE' });
  const total = prazos.reduce((a, p) => a + Number(p.valor), 0);
  try {
    validarCredito(await carregarCredito(conn, tenant, idCliente), (await saldoDevedor(conn, tenant, idCliente)).aberto, total, nomeCliente || 'O cliente');
  } catch (e) {
    const soAvisa = e instanceof ErroReceber && (!opcoes.soLimite || (e.detalhes as any)?.codigo === 'LIMITE_EXCEDIDO');
    if (!(opcoes.aoPassarDoCredito && soAvisa)) throw e;
    opcoes.aoPassarDoCredito(e.message);
  }
  return prazos.flatMap(p => (p.semPrazo
    ? parcelaSemPrazo(Number(p.valor))
    : gerarParcelas(Number(p.valor), p.parcelas ?? 1, opcoes.dataBase ?? new Date(), p.intervaloDias ?? 30, p.primeiroVencimento || null)));
};

export const gravarTitulosDaVenda = async (
  conn: Conn, tenant: number, idVenda: number, idCliente: number, parcelas: ParcelaPlanejada[], operador: string
) => {
  for (const p of parcelas) {
    await conn.execute(
      `INSERT INTO financeiro_contas_receber
         (tenant_id, id_cliente, id_venda, parcela, total_parcelas, descricao, vencimento, valor, operador)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, idCliente, idVenda, p.parcela, p.totalParcelas, p.vencimento ? `Venda ${idVenda} - parcela ${p.parcela}/${p.totalParcelas}` : `Venda ${idVenda} - sem prazo`, p.vencimento, f4(p.valor), operador]
    );
  }
};

/** Cancelamento da venda: parcelas sem recebimento são canceladas; com recebimento, pede o estorno antes. */
/** Ao cancelar a venda/pedido: o que foi pago com crédito do cliente (sinal, entrada) volta a ser crédito dele. */
export const devolverCreditosDaVenda = async (conn: Conn, tenant: number, idVenda: number) => {
  const [baixas]: any = await conn.execute(
    `SELECT b.id_baixa, b.valor, b.observacao, t.id_titulo, t.valor AS valor_titulo, t.valor_pago
     FROM financeiro_contas_receber_baixas b
     INNER JOIN financeiro_contas_receber t ON t.id_titulo = b.id_titulo
     WHERE t.tenant_id = ? AND t.id_venda = ? AND b.forma = ? AND b.estornado_em IS NULL AND t.status <> 'CANCELADO'
     ORDER BY b.id_baixa FOR UPDATE`, [tenant, idVenda, FORMA_CREDITO_CLIENTE]);
  const pagoPorTitulo = new Map<number, number>();
  for (const b of baixas) {
    const idCredito = idCreditoDaBaixa(b.observacao);
    if (!idCredito) throw new ErroReceber('Não achei o crédito usado num recebimento desta venda.', 409);
    const pagoAntes = pagoPorTitulo.get(Number(b.id_titulo)) ?? Number(b.valor_pago);
    const novo = estornarBaixa(Number(b.valor_titulo), pagoAntes, Number(b.valor));
    pagoPorTitulo.set(Number(b.id_titulo), novo.valorPago);
    await conn.execute(`UPDATE financeiro_contas_receber_baixas SET estornado_em = NOW() WHERE id_baixa = ?`, [b.id_baixa]);
    await conn.execute(`UPDATE financeiro_contas_receber SET valor_pago = ?, status = ? WHERE id_titulo = ?`, [f4(novo.valorPago), novo.status, b.id_titulo]);
    await conn.execute(
      `UPDATE vendas_adiantamentos SET valor_usado = GREATEST(0, valor_usado - ?), status = 'ABERTO' WHERE id_adiantamento = ? AND tenant_id = ?`,
      [f4(Number(b.valor)), idCredito, tenant]);
  }
  return baixas.length;
};

export const cancelarTitulosDaVenda = async (conn: Conn, tenant: number, idVenda: number) => {
  const [[pago]]: any = await conn.execute(
    `SELECT COUNT(*) AS n FROM financeiro_contas_receber_baixas b
     INNER JOIN financeiro_contas_receber t ON t.id_titulo = b.id_titulo
     WHERE t.tenant_id = ? AND t.id_venda = ? AND b.estornado_em IS NULL`,
    [tenant, idVenda]
  );
  if (Number(pago?.n) > 0) {
    throw new ErroReceber('Esta venda tem parcelas com recebimento: estorne os recebimentos em Financeiro › Contas a Receber antes de cancelar.', 409);
  }
  await conn.execute(
    `UPDATE financeiro_contas_receber SET status = 'CANCELADO' WHERE tenant_id = ? AND id_venda = ? AND status = 'ABERTO'`,
    [tenant, idVenda]
  );
};

// ---------------------------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------------------------
const formatarTitulo = (t: any, hoje: Date) => ({
  idTitulo: Number(t.id_titulo),
  idCliente: Number(t.id_cliente),
  cliente: t.cliente,
  idVenda: t.id_venda ? Number(t.id_venda) : null,
  parcela: Number(t.parcela),
  totalParcelas: Number(t.total_parcelas),
  descricao: t.descricao,
  vencimento: t.vencimento_txt || null,
  valor: Number(t.valor),
  valorPago: Number(t.valor_pago),
  saldo: Number((Number(t.valor) - Number(t.valor_pago)).toFixed(2)),
  status: t.status,
  forma: t.forma || null,
  codigoBarras: t.codigo_barras || null,
  situacao: situacaoTitulo(t.status, t.vencimento_txt || null, hoje),
  diasAtraso: t.status === 'ABERTO' ? diasDeAtraso(t.vencimento_txt || null, hoje) : 0,
  criadoEm: t.created_at,
});

const SELECT_TITULO = `SELECT t.*, DATE_FORMAT(t.vencimento, '%Y-%m-%d') AS vencimento_txt, ${NOME_CLIENTE} AS cliente
       FROM financeiro_contas_receber t
       ${JOIN_CLIENTE}`;

/** GET /api/financeiro/receber?situacao=ABERTO|VENCIDO|A_VENCER|PAGO|CANCELADO|TODOS&busca=&idCliente= */
export const listarTitulos = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const situacao = String(req.query.situacao || 'ABERTO').toUpperCase();
    const filtros: string[] = ['t.tenant_id = ?'];
    const params: any[] = [tenant];
    if (situacao === 'ABERTO') filtros.push(`t.status = 'ABERTO'`);
    else if (situacao === 'VENCIDO') filtros.push(`t.status = 'ABERTO' AND t.vencimento < CURDATE()`);
    else if (situacao === 'A_VENCER') filtros.push(`t.status = 'ABERTO' AND t.vencimento >= CURDATE()`);
    else if (situacao === 'SEM_PRAZO') filtros.push(`t.status = 'ABERTO' AND t.vencimento IS NULL`);
    else if (situacao === 'PAGO' || situacao === 'CANCELADO') { filtros.push('t.status = ?'); params.push(situacao); }
    if (Number(req.query.idCliente) > 0) { filtros.push('t.id_cliente = ?'); params.push(Number(req.query.idCliente)); }
    const busca = String(req.query.busca || '').trim();
    if (busca) {
      filtros.push(`(${NOME_CLIENTE} LIKE ? OR t.descricao LIKE ? OR t.id_venda = ?)`);
      params.push(`%${busca}%`, `%${busca}%`, Number(busca) || 0);
    }
    const [rows]: any = await pool.execute(
      `${SELECT_TITULO} WHERE ${filtros.join(' AND ')} ORDER BY t.status = 'ABERTO' DESC, t.vencimento IS NULL, t.vencimento, t.id_titulo LIMIT 500`, params
    );
    const hoje = new Date();
    return res.json(rows.map((t: any) => formatarTitulo(t, hoje)));
  } catch (error) {
    return responderErro(res, error, 'Erro ao listar as contas a receber.');
  }
};

/** GET /api/financeiro/receber/resumo */
export const resumoReceber = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const [[r]]: any = await pool.execute(
      `SELECT COALESCE(SUM(CASE WHEN status = 'ABERTO' THEN valor - valor_pago END), 0) AS em_aberto,
              COALESCE(SUM(CASE WHEN status = 'ABERTO' AND vencimento < CURDATE() THEN valor - valor_pago END), 0) AS vencido,
              SUM(status = 'ABERTO' AND vencimento < CURDATE()) AS qtd_vencidos,
              COALESCE(SUM(CASE WHEN status = 'ABERTO' AND vencimento = CURDATE() THEN valor - valor_pago END), 0) AS vence_hoje,
              COALESCE(SUM(CASE WHEN status = 'ABERTO' AND vencimento > CURDATE() AND vencimento <= CURDATE() + INTERVAL 7 DAY THEN valor - valor_pago END), 0) AS proximos_7,
              COALESCE(SUM(CASE WHEN status = 'ABERTO' AND vencimento IS NULL THEN valor - valor_pago END), 0) AS sem_prazo,
              SUM(status = 'ABERTO' AND vencimento IS NULL) AS qtd_sem_prazo
       FROM financeiro_contas_receber WHERE tenant_id = ?`,
      [tenant]
    );
    const [[m]]: any = await pool.execute(
      `SELECT COALESCE(SUM(valor), 0) AS recebido FROM financeiro_contas_receber_baixas
       WHERE tenant_id = ? AND estornado_em IS NULL AND forma <> 'SINAL' AND created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`,
      [tenant]
    );
    return res.json({
      emAberto: Number(r?.em_aberto) || 0, vencido: Number(r?.vencido) || 0, qtdVencidos: Number(r?.qtd_vencidos) || 0,
      venceHoje: Number(r?.vence_hoje) || 0, proximos7: Number(r?.proximos_7) || 0, recebidoMes: Number(m?.recebido) || 0,
      semPrazo: Number(r?.sem_prazo) || 0, qtdSemPrazo: Number(r?.qtd_sem_prazo) || 0,
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao carregar o resumo.');
  }
};

/** GET /api/financeiro/receber/clientes/:idCliente — dívida, crédito e parcelas em aberto (PDV e financeiro) */
export const situacaoCliente = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const idCliente = Number(req.params.idCliente);
    const credito = await carregarCredito(pool as any, tenant, idCliente);
    const saldo = await saldoDevedor(pool as any, tenant, idCliente);
    const [abertos]: any = await pool.execute(
      `${SELECT_TITULO} WHERE t.tenant_id = ? AND t.id_cliente = ? AND t.status = 'ABERTO' ORDER BY t.vencimento IS NULL, t.vencimento LIMIT 100`, [tenant, idCliente]
    );
    const [[obs]]: any = await pool.execute(
      `SELECT observacao FROM financeiro_clientes_credito WHERE id_cliente = ? AND tenant_id = ?`, [idCliente, tenant]
    );
    const hoje = new Date();
    return res.json({
      idCliente,
      limite: credito?.limite ?? null,
      bloqueado: credito?.bloqueado ?? false,
      observacao: obs?.observacao ?? null,
      emAberto: saldo.aberto,
      vencido: saldo.vencido,
      qtdVencidas: saldo.qtdVencidas,
      disponivel: credito?.limite === null || credito?.limite === undefined ? null : Number(Math.max(0, credito.limite - saldo.aberto).toFixed(2)),
      titulos: abertos.map((t: any) => formatarTitulo(t, hoje)),
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao carregar a situação do cliente.');
  }
};

/** PUT /api/financeiro/receber/clientes/:idCliente/credito { limite (null = sem limite), bloqueado, observacao } */
export const salvarCredito = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const idCliente = Number(req.params.idCliente);
    const limiteBruto = req.body?.limite;
    const limite = limiteBruto === null || limiteBruto === undefined || limiteBruto === '' ? null : Number(limiteBruto);
    if (limite !== null && (!Number.isFinite(limite) || limite < 0)) throw new ErroReceber('Limite de crédito inválido.');
    const [[existe]]: any = await pool.execute(`SELECT id_pessoa FROM pessoas_core WHERE id_pessoa = ? AND tenant_id = ?`, [idCliente, tenant]);
    if (!existe) throw new ErroReceber('Cliente não encontrado.', 404);
    await pool.execute(
      `INSERT INTO financeiro_clientes_credito (id_cliente, tenant_id, limite_credito, bloqueado, observacao) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE limite_credito = VALUES(limite_credito), bloqueado = VALUES(bloqueado), observacao = VALUES(observacao)`,
      [idCliente, tenant, limite === null ? null : f4(limite), req.body?.bloqueado ? 1 : 0, String(req.body?.observacao || '').trim().slice(0, 255) || null]
    );
    return res.json({ success: true });
  } catch (error) {
    return responderErro(res, error, 'Erro ao salvar o crédito do cliente.');
  }
};

/** GET /api/financeiro/receber/:idTitulo/baixas */
export const listarBaixas = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const [rows]: any = await pool.execute(
      `SELECT * FROM financeiro_contas_receber_baixas WHERE id_titulo = ? AND tenant_id = ? ORDER BY id_baixa`, [Number(req.params.idTitulo), tenant]
    );
    return res.json(rows.map((b: any) => ({
      idBaixa: Number(b.id_baixa), forma: b.forma, valor: Number(b.valor), idCaixa: b.id_caixa ? Number(b.id_caixa) : null,
      observacao: b.observacao, operador: b.operador, estornadoEm: b.estornado_em, criadoEm: b.created_at,
    })));
  } catch (error) {
    return responderErro(res, error, 'Erro ao listar os recebimentos.');
  }
};

/** POST /api/financeiro/receber/:idTitulo/baixas { forma, valor, observacao, operador } — o valor entra no caixa aberto */
export const receberTitulo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const connection: any = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const r = await registrarBaixa(connection, tenant, Number(req.params.idTitulo), req.body || {}, operadorDe(req));
    await connection.commit();
    return res.status(201).json({ success: true, ...r });
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    return responderErro(res, error, 'Erro ao registrar o recebimento.');
  } finally {
    connection.release();
  }
};

/** POST /api/financeiro/receber/baixas/:idBaixa/estornar { motivo } — o valor sai do caixa aberto e a parcela reabre */
export const estornarRecebimento = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  if (!String(req.body?.motivo || '').trim()) return res.status(400).json({ error: 'Informe o motivo do estorno.' });
  const connection: any = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const r = await registrarEstorno(connection, tenant, Number(req.params.idBaixa), req.body?.motivo, operadorDe(req));
    await connection.commit();
    return res.json({ success: true, ...r });
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    return responderErro(res, error, 'Erro ao estornar o recebimento.');
  } finally {
    connection.release();
  }
};

// ---------------------------------------------------------------------------------------------
// Conta do cliente (cadastro do cliente e PDV): o que deve, o crédito que tem, orçamentos/suspensas e pagamentos
// ---------------------------------------------------------------------------------------------

/** A baixa paga com crédito guarda o nº do crédito na observação ("Pago com o crédito Nº 12"). */
const textoBaixaCredito = (idCredito: number) => `Pago com o crédito Nº ${idCredito}`;
const idCreditoDaBaixa = (obs: string | null) => Number(/crédito Nº (\d+)/.exec(String(obs || ''))?.[1]) || null;

const creditosDoCliente = async (conn: Conn, tenant: number, idCliente: number, trava = false) => {
  const [rows]: any = await conn.execute(
    `SELECT a.id_adiantamento, a.valor, a.valor_usado, a.forma, a.origem, a.id_origem, a.observacao, DATE_FORMAT(a.created_at, '%Y-%m-%d') AS data,
            o.status AS status_origem
     FROM vendas_adiantamentos a
     LEFT JOIN vendas_pedidos o ON a.origem = 'ORCAMENTO' AND o.id_venda = a.id_origem
     WHERE a.tenant_id = ? AND a.id_cliente = ? AND a.status = 'ABERTO' AND a.valor - a.valor_usado > 0.004
     ORDER BY a.id_adiantamento ${trava ? 'FOR UPDATE' : ''}`, [tenant, idCliente]);
  return rows.map((a: any) => ({
    idCredito: Number(a.id_adiantamento), valor: Number(a.valor), usado: Number(a.valor_usado),
    saldo: Number((Number(a.valor) - Number(a.valor_usado)).toFixed(2)), forma: a.forma, origem: a.origem || null,
    idOrigem: a.id_origem ? Number(a.id_origem) : null, statusOrigem: a.status_origem || null, observacao: a.observacao || null, data: a.data,
  }));
};

/** GET /api/financeiro/receber/clientes/:idCliente/conta */
export const contaDoCliente = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const idCliente = Number(req.params.idCliente);
    const [[cli]]: any = await pool.execute(
      `SELECT ${NOME_CLIENTE} AS nome FROM pessoas_core c LEFT JOIN pessoas_pf pf ON pf.id_cliente = c.id_pessoa
       LEFT JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa WHERE c.id_pessoa = ? AND c.tenant_id = ?`, [idCliente, tenant]);
    if (!cli) throw new ErroReceber('Cliente não encontrado.', 404);
    const credito = await carregarCredito(pool as any, tenant, idCliente);
    const saldo = await saldoDevedor(pool as any, tenant, idCliente);
    const [abertos]: any = await pool.execute(
      `${SELECT_TITULO} WHERE t.tenant_id = ? AND t.id_cliente = ? AND t.status = 'ABERTO' ORDER BY t.vencimento IS NULL, t.vencimento, t.id_titulo LIMIT 200`, [tenant, idCliente]);
    const creditos = await creditosDoCliente(pool as any, tenant, idCliente);
    const [pedidos]: any = await pool.execute(
      `SELECT p.id_venda, p.status, p.origem, p.id_orcamento, p.total_liquido, DATE_FORMAT(p.validade, '%Y-%m-%d') AS validade, p.validade >= CURDATE() AS valido,
              DATE_FORMAT(p.created_at, '%Y-%m-%d') AS data,
              (SELECT COALESCE(SUM(a.valor), 0) FROM vendas_adiantamentos a WHERE a.tenant_id = p.tenant_id AND a.status <> 'DEVOLVIDO'
                 AND ((a.origem IN ('ORCAMENTO', 'PEDIDO') AND a.id_origem = p.id_venda) OR (p.origem = 'ERP' AND a.origem = 'ORCAMENTO' AND a.id_origem = p.id_orcamento))) AS recebido
       FROM vendas_pedidos p
       WHERE p.tenant_id = ? AND p.id_cliente = ? AND p.status IN ('ORCAMENTO', 'SUSPENSA', 'PEDIDO', 'FATURADO')
       ORDER BY p.id_venda DESC LIMIT 50`, [tenant, idCliente]);
    const [pagamentos]: any = await pool.execute(
      `SELECT b.id_baixa, b.forma, b.valor, b.observacao, b.operador, b.estornado_em, DATE_FORMAT(b.created_at, '%Y-%m-%d %H:%i') AS quando,
              t.id_titulo, t.id_venda, t.descricao
       FROM financeiro_contas_receber_baixas b JOIN financeiro_contas_receber t ON t.id_titulo = b.id_titulo
       WHERE b.tenant_id = ? AND t.id_cliente = ? ORDER BY b.id_baixa DESC LIMIT 50`, [tenant, idCliente]);
    // pontualidade: parcelas pagas nos últimos 12 meses, data do último recebimento contra o vencimento
    const [pagas]: any = await pool.execute(
      `SELECT DATE_FORMAT(t.vencimento, '%Y-%m-%d') AS vencimento,
              (SELECT DATE_FORMAT(MAX(b.created_at), '%Y-%m-%d') FROM financeiro_contas_receber_baixas b WHERE b.id_titulo = t.id_titulo AND b.estornado_em IS NULL) AS pago_em
       FROM financeiro_contas_receber t
       WHERE t.tenant_id = ? AND t.id_cliente = ? AND t.status = 'PAGO' AND t.vencimento >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)`, [tenant, idCliente]);
    const [[fone]]: any = await pool.execute(
      `SELECT telefone FROM pessoas_contatos WHERE id_cliente = ? AND deleted_at IS NULL AND COALESCE(telefone, '') <> '' ORDER BY principal DESC, id_contato LIMIT 1`, [idCliente]);
    const hoje = new Date();
    const titulosFmt = abertos.map((t: any) => formatarTitulo(t, hoje));
    const faixas = faixasDeAtraso(titulosFmt, hoje);
    const totalCredito = creditos.reduce((a: number, c: any) => a + c.saldo, 0);
    return res.json({
      idCliente, cliente: cli.nome,
      limite: credito?.limite ?? null, bloqueado: credito?.bloqueado ?? false,
      emAberto: saldo.aberto, vencido: saldo.vencido, qtdVencidas: saldo.qtdVencidas,
      disponivel: credito?.limite === null || credito?.limite === undefined ? null : Number(Math.max(0, credito.limite - saldo.aberto).toFixed(2)),
      credito: Number(totalCredito.toFixed(2)),
      titulos: titulosFmt,
      telefone: fone?.telefone || null,
      inadimplencia: { ...faixas, situacao: situacaoDoCliente(faixas.maiorAtraso) },
      pontualidade: pontualidade(pagas.map((p: any) => ({ vencimento: p.vencimento, pagoEm: p.pago_em }))),
      creditos,
      pedidos: pedidos.map((p: any) => ({
        id: Number(p.id_venda), status: p.status, origem: p.origem, total: Number(p.total_liquido), data: p.data,
        validade: p.validade, valido: Boolean(Number(p.valido)), recebido: Number(p.recebido) || 0,
      })),
      pagamentos: pagamentos.map((b: any) => ({
        idBaixa: Number(b.id_baixa), forma: b.forma, valor: Number(b.valor), observacao: b.observacao, operador: b.operador,
        estornado: Boolean(b.estornado_em), quando: b.quando, idTitulo: Number(b.id_titulo), idVenda: b.id_venda ? Number(b.id_venda) : null, descricao: b.descricao,
      })),
    });
  } catch (error) {
    return responderErro(res, error, 'Erro ao carregar a conta do cliente.');
  }
};

/** PUT /api/financeiro/receber/:idTitulo/boleto { codigoBarras } — cola (ou tira, vazio) a linha digitável do boleto da parcela em aberto. */
export const salvarBoleto = async (req: Request, res: Response) => {
  try {
    const tenant = tenantDe(req);
    const [[t]]: any = await pool.execute(`SELECT status, forma FROM financeiro_contas_receber WHERE id_titulo = ? AND tenant_id = ?`, [Number(req.params.idTitulo), tenant]);
    if (!t) throw new ErroReceber('Parcela não encontrada.', 404);
    if (t.status !== 'ABERTO') throw new ErroReceber('Só dá para mudar o boleto de parcela em aberto.', 409);
    const codigo = lerLinhaDigitavel(req.body?.codigoBarras);
    await pool.execute(`UPDATE financeiro_contas_receber SET codigo_barras = ?, forma = ? WHERE id_titulo = ? AND tenant_id = ?`,
      [codigo, codigo ? 'BOLETO' : t.forma, Number(req.params.idTitulo), tenant]);
    return res.json({ success: true, codigoBarras: codigo });
  } catch (error) {
    return responderErro(res, error, 'Erro ao salvar o boleto.');
  }
};

/**
 * POST /api/financeiro/receber/clientes/:idCliente/receber { valor?, forma?, creditos?: [idCredito], observacao? }
 * Primeiro usa os créditos escolhidos (sinal/crédito na loja, sem passar pelo caixa); depois o valor recebido agora (entra no
 * caixa). Os dois abatem das parcelas mais antigas. Devolve o recibo (o que abateu de cada parcela e o que ficou devendo).
 */
export const receberDaConta = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const idCliente = Number(req.params.idCliente);
  const connection: any = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const operador = operadorDe(req);
    const observacao = String(req.body?.observacao || '').trim().slice(0, 200);
    const valor = Math.round((Number(req.body?.valor) || 0) * 100) / 100;
    const idsCredito: number[] = Array.isArray(req.body?.creditos) ? [...new Set<number>(req.body.creditos.map(Number).filter((n: number) => n > 0))] : [];
    if (!(valor > 0) && !idsCredito.length) throw new ErroReceber('Informe o valor recebido ou escolha um crédito para usar.');
    const [titulos]: any = await connection.execute(
      `SELECT t.*, DATE_FORMAT(t.vencimento, '%Y-%m-%d') AS vencimento_txt FROM financeiro_contas_receber t
       WHERE t.tenant_id = ? AND t.id_cliente = ? AND t.status = 'ABERTO' ORDER BY t.id_titulo FOR UPDATE`, [tenant, idCliente]);
    if (!titulos.length) throw new ErroReceber('O cliente não tem parcelas em aberto.', 409);
    const porId = new Map<number, any>(titulos.map((t: any) => [Number(t.id_titulo), t]));
    const emAberto = () => [...porId.values()].map(t => ({
      idTitulo: Number(t.id_titulo), vencimento: t.vencimento_txt || null, saldo: Number((Number(t.valor) - Number(t.valor_pago)).toFixed(2)),
    }));
    const devidoAntes = emAberto().reduce((a, t) => a + t.saldo, 0);
    const recibo: Array<{ idTitulo: number; idVenda: number | null; descricao: string; vencimento: string | null; forma: string; valor: number; quitou: boolean }> = [];

    const baixar = async (ab: { idTitulo: number; valor: number }, forma: string, idCaixa: number | null, obs: string | null) => {
      const t = porId.get(ab.idTitulo);
      const baixa = aplicarBaixa(Number(t.valor), Number(t.valor_pago), ab.valor, forma, t.status, true);
      await connection.execute(
        `INSERT INTO financeiro_contas_receber_baixas (tenant_id, id_titulo, forma, valor, id_caixa, observacao, operador) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [tenant, t.id_titulo, baixa.forma, f4(baixa.valor), idCaixa, obs ? obs.slice(0, 255) : null, operador]);
      await connection.execute(`UPDATE financeiro_contas_receber SET valor_pago = ?, status = ? WHERE id_titulo = ?`, [f4(baixa.valorPago), baixa.status, t.id_titulo]);
      t.valor_pago = baixa.valorPago; t.status = baixa.status;
      recibo.push({ idTitulo: Number(t.id_titulo), idVenda: t.id_venda ? Number(t.id_venda) : null, descricao: t.descricao || `Parcela ${t.id_titulo}`,
        vencimento: t.vencimento_txt || null, forma: baixa.forma, valor: baixa.valor, quitou: baixa.status === 'PAGO' });
      if (baixa.status === 'PAGO') porId.delete(Number(t.id_titulo));
      return baixa;
    };

    // 1) créditos do cliente (sinal, crédito na loja): usam o saldo até a dívida acabar
    let usadoCredito = 0;
    if (idsCredito.length) {
      const creditos = await creditosDoCliente(connection, tenant, idCliente, true);
      for (const id of idsCredito) {
        const cr = creditos.find((c: any) => c.idCredito === id);
        if (!cr) throw new ErroReceber(`O crédito Nº ${id} não é deste cliente ou já foi usado.`, 409);
        const devido = emAberto().reduce((a, t) => a + t.saldo, 0);
        const usar = Math.round(Math.min(cr.saldo, devido) * 100) / 100;
        if (!(usar > 0)) break;
        for (const ab of distribuirRecebimento(emAberto(), usar)) await baixar(ab, FORMA_CREDITO_CLIENTE, null, textoBaixaCredito(id));
        await connection.execute(
          `UPDATE vendas_adiantamentos SET valor_usado = valor_usado + ?, status = CASE WHEN valor_usado + ? >= valor - 0.004 THEN 'USADO' ELSE 'ABERTO' END
           WHERE id_adiantamento = ?`, [f4(usar), f4(usar), id]);
        usadoCredito += usar;
      }
    }

    // 2) o que o cliente pagou agora: entra no caixa aberto
    if (valor > 0) {
      const forma = String(req.body?.forma || 'DINHEIRO').toUpperCase();
      if (forma === FORMA_CREDITO_CLIENTE) throw new ErroReceber('Para usar o crédito do cliente, marque o crédito na lista.');
      const caixa = await caixaDoRecebimento(connection, tenant, 'receber');   // empresa sem caixa: recebe direto
      for (const ab of distribuirRecebimento(emAberto(), valor)) {
        const baixa = await baixar(ab, forma, caixa?.id_caixa ?? null, observacao || 'Recebido pela conta do cliente');
        const t = titulos.find((x: any) => Number(x.id_titulo) === ab.idTitulo);
        if (caixa) await connection.execute(
          `INSERT INTO vendas_caixas_movimentos (tenant_id, id_caixa, tipo, forma, valor, id_origem, motivo, operador)
           VALUES (?, ?, 'RECEBIMENTO', ?, ?, ?, ?, ?)`,
          [tenant, caixa.id_caixa, baixa.forma, f4(baixa.valor), ab.idTitulo, `${t?.descricao || `Parcela ${ab.idTitulo}`}`.slice(0, 255), operador]);
      }
    }
    await connection.commit();
    const devidoDepois = Math.max(0, Math.round((devidoAntes - usadoCredito - valor) * 100) / 100);
    return res.status(201).json({ success: true, recibo, recebido: valor, usadoCredito: Math.round(usadoCredito * 100) / 100,
      devidoAntes: Math.round(devidoAntes * 100) / 100, devidoDepois });
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    return responderErro(res, error, 'Erro ao receber pela conta do cliente.');
  } finally {
    connection.release();
  }
};
