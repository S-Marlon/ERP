// Patrimônio (Financeiro › Patrimônio): bens da empresa, avaliações de valor e a importação dos itens que vieram de NF
// para o depósito PATRIMONIO. O valor atual do bem é o da avaliação mais recente. Regras em patrimonio.ts.
import { Request, Response } from 'express';
import type { PoolConnection } from 'mysql2/promise';
import pool from '../../infra/db';
import { categoriaPorNcm, ErroPatrimonio, observacaoDaNota, proximoNumero, totais, validarAtivo, validarAvaliacao, AtivoEntrada, Categoria, Situacao } from './patrimonio';

const tenantDe = (req: Request): number => Number(req.query.tenant_id || req.headers['x-tenant-id'] || req.body?.tenant_id || 1);
const operadorDe = (req: Request) => String(req.body?.operador || req.query.operador || '').trim().slice(0, 60) || 'ADM';
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const responderErro = (res: Response, e: any, padrao: string) => {
  if (e instanceof ErroPatrimonio) return res.status(e.status).json({ error: e.message });
  console.error(padrao, e);
  return res.status(500).json({ error: padrao });
};

const emTransacao = async <T>(f: (conn: PoolConnection) => Promise<T>): Promise<T> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await f(conn);
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};

/** Bens com o valor atual (a avaliação mais recente). Datas formatadas no SQL. */
const SELECT_ATIVOS = `
  SELECT a.*, DATE_FORMAT(a.data_aquisicao, '%Y-%m-%d') AS data_aq, DATE_FORMAT(a.baixa_em, '%Y-%m-%d') AS baixa,
         av.valor AS valor_atual, DATE_FORMAT(av.data_avaliacao, '%Y-%m-%d') AS avaliado_em, av.criterio AS criterio_atual,
         (SELECT COUNT(*) FROM patrimonio_ativos_avaliacoes x WHERE x.id_ativo = a.id_ativo) AS avaliacoes,
         ic.sku AS item_sku
  FROM patrimonio_ativos a
  LEFT JOIN patrimonio_ativos_avaliacoes av ON av.id_avaliacao = (
    SELECT y.id_avaliacao FROM patrimonio_ativos_avaliacoes y WHERE y.id_ativo = a.id_ativo ORDER BY y.data_avaliacao DESC, y.id_avaliacao DESC LIMIT 1)
  LEFT JOIN itens_core ic ON ic.id_item = a.id_item`;

const ativoDaLinha = (r: any) => ({
  idAtivo: Number(r.id_ativo), numero: r.numero, descricao: r.descricao, categoria: r.categoria as Categoria, marcaModelo: r.marca_modelo, numeroSerie: r.numero_serie,
  quantidade: Number(r.quantidade), local: r.local, estado: r.estado, situacao: r.situacao as Situacao, proprietario: r.proprietario, origem: r.origem,
  dataAquisicao: r.data_aq, dataAquisicaoEstimada: !!r.data_aquisicao_estimada, valorAquisicao: n(r.valor_aquisicao), idItem: r.id_item ? Number(r.id_item) : null,
  itemSku: r.item_sku || null, observacao: r.observacao, baixaEm: r.baixa, baixaMotivo: r.baixa_motivo, operador: r.operador,
  valorAtual: n(r.valor_atual), avaliadoEm: r.avaliado_em || null, criterioAtual: r.criterio_atual || null, avaliacoes: Number(r.avaliacoes) || 0,
});

/** Itens do depósito PATRIMONIO (vindos de NF) que ainda não têm ficha, com a nota da última entrada (número, data,
 *  fornecedor, chave) e a categoria sugerida pelo NCM do item da nota. */
const itensSemFicha = async (tenant: number) => {
  const [linhas]: any = await pool.execute(
    `SELECT ic.id_item, ic.sku, COALESCE(NULLIF(cpd.nome_comercial, ''), ic.nome_item) AS nome, es.quantidade_atual, es.custo_medio,
            l.numero_nf, l.chave_acesso, COALESCE(DATE_FORMAT(l.data_emissao, '%Y-%m-%d'),
              SUBSTRING(l.xml_conteudo, NULLIF(LOCATE('<dhEmi>', l.xml_conteudo), 0) + 7, 10),
              SUBSTRING(l.xml_conteudo, NULLIF(LOCATE('<dEmi>', l.xml_conteudo), 0) + 6, 10)) AS data_emissao,
            COALESCE(NULLIF(l.nome_fantasia_fornecedor, ''), l.razao_social_fornecedor) AS fornecedor, st.ncm_original, st.descricao_xml, st.nome_fornecedor
     FROM estoque_saldos_itens es
     INNER JOIN itens_core ic ON ic.id_item = es.id_item AND ic.tenant_id = es.tenant_id
     LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
     LEFT JOIN estoque_movimentos m ON m.id_movimento = (
       SELECT x.id_movimento FROM estoque_movimentos x
       WHERE x.tenant_id = es.tenant_id AND x.id_item = es.id_item AND x.deposito = 'PATRIMONIO' AND x.origem = 'ENTRADA_NFE' AND x.tipo_movimento = 'ENTRADA'
       ORDER BY x.id_movimento DESC LIMIT 1)
     LEFT JOIN importacoes_lotes l ON l.id = m.id_origem
     LEFT JOIN importacao_produtos_staging st ON st.id = m.id_origem_item
     WHERE es.tenant_id = ? AND es.deposito = 'PATRIMONIO' AND es.quantidade_atual > 0
       AND NOT EXISTS (SELECT 1 FROM patrimonio_ativos a WHERE a.id_item = ic.id_item AND a.tenant_id = es.tenant_id)
     ORDER BY l.id, ic.id_item`, [tenant]);
  return (linhas as any[]).map(l => ({
    idItem: Number(l.id_item), sku: l.sku, nome: String(l.nome).replace(/^\*+/, '').trim(), quantidade: Number(l.quantidade_atual), custoMedio: Number(l.custo_medio),
    nomeNaNota: l.nome_fornecedor ? String(l.nome_fornecedor).replace(/^\*+/, '').trim() : null, categoriaSugerida: categoriaPorNcm(l.ncm_original),
    nf: l.numero_nf || l.chave_acesso ? { numero: l.numero_nf || null, chave: l.chave_acesso || null, dataEmissao: /^\d{4}-\d{2}-\d{2}$/.test(String(l.data_emissao || '')) ? l.data_emissao : null, fornecedor: l.fornecedor || null } : null,
  }));
};

/** GET /api/patrimonio — bens, totais (por proprietário e categoria), proprietários já usados e itens de NF sem ficha. */
export const painelPatrimonio = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[linhas], semFicha]: any = await Promise.all([pool.execute(`${SELECT_ATIVOS} WHERE a.tenant_id = ? ORDER BY a.numero`, [tenant]), itensSemFicha(tenant)]);
    const ativos = linhas.map(ativoDaLinha);
    return res.json({
      ativos, totais: totais(ativos), itensSemFicha: semFicha,
      proprietarios: [...new Set(ativos.map((a: any) => a.proprietario).filter(Boolean))].sort(),
      locais: [...new Set(ativos.map((a: any) => a.local).filter(Boolean))].sort(),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar o patrimônio.');
  }
};

/** GET /api/patrimonio/ativos/:id — o bem e as avaliações (mais recente primeiro). */
export const detalheAtivo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[r]]: any = await pool.execute(`${SELECT_ATIVOS} WHERE a.id_ativo = ? AND a.tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!r) throw new ErroPatrimonio('Bem não encontrado.', 404);
    const [av]: any = await pool.execute(
      `SELECT *, DATE_FORMAT(data_avaliacao, '%Y-%m-%d') AS data_av FROM patrimonio_ativos_avaliacoes WHERE id_ativo = ? ORDER BY data_avaliacao DESC, id_avaliacao DESC`, [r.id_ativo]);
    return res.json({
      ...ativoDaLinha(r),
      historico: av.map((x: any) => ({
        idAvaliacao: Number(x.id_avaliacao), dataAvaliacao: x.data_av, criterio: x.criterio, valorNovo: n(x.valor_novo), fatorEstado: n(x.fator_estado),
        fatorIdade: n(x.fator_idade), valorSugerido: n(x.valor_sugerido), valor: Number(x.valor), fonte: x.fonte, motivo: x.motivo, operador: x.operador,
      })),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar o bem.');
  }
};

const gravarAvaliacao = async (conn: PoolConnection, tenant: number, idAtivo: number, corpo: unknown, operador: string) => {
  const a = validarAvaliacao(corpo, hojeIso());
  await conn.execute(
    `INSERT INTO patrimonio_ativos_avaliacoes (tenant_id, id_ativo, data_avaliacao, criterio, valor_novo, fator_estado, fator_idade, valor_sugerido, valor, fonte, motivo, operador)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenant, idAtivo, a.dataAvaliacao, a.criterio, a.valorNovo, a.fatorEstado, a.fatorIdade, a.valorSugerido, a.valor, a.fonte, a.motivo, operador]);
};

const inserirAtivo = async (conn: PoolConnection, tenant: number, a: AtivoEntrada, idItem: number | null, operador: string) => {
  const [nums]: any = await conn.execute(`SELECT numero FROM patrimonio_ativos WHERE tenant_id = ? FOR UPDATE`, [tenant]);
  const numero = proximoNumero(nums.map((x: any) => x.numero));
  const [r]: any = await conn.execute(
    `INSERT INTO patrimonio_ativos (tenant_id, numero, descricao, categoria, marca_modelo, numero_serie, quantidade, local, estado, situacao, proprietario, origem,
       data_aquisicao, data_aquisicao_estimada, valor_aquisicao, id_item, observacao, baixa_em, baixa_motivo, operador)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenant, numero, a.descricao, a.categoria, a.marcaModelo, a.numeroSerie, a.quantidade, a.local, a.estado, a.situacao, a.proprietario, a.origem,
      a.dataAquisicao, a.dataAquisicaoEstimada ? 1 : 0, a.valorAquisicao, idItem, a.observacao, a.baixaEm, a.baixaMotivo, operador]);
  return { idAtivo: Number(r.insertId), numero };
};

/** POST /api/patrimonio/ativos { ...bem, avaliacao?: { valor, criterio, ... } } — o levantamento manda o valor estimado junto. */
export const criarAtivo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const a = validarAtivo(req.body);
    const temValor = req.body?.avaliacao && req.body.avaliacao.valor !== null && req.body.avaliacao.valor !== undefined && req.body.avaliacao.valor !== '';
    const r = await emTransacao(async conn => {
      const novo = await inserirAtivo(conn, tenant, a, null, operador);
      if (temValor) await gravarAvaliacao(conn, tenant, novo.idAtivo, req.body.avaliacao, operador);
      return novo;
    });
    return res.status(201).json(r);
  } catch (e) {
    return responderErro(res, e, 'Erro ao cadastrar o bem.');
  }
};

/** PUT /api/patrimonio/ativos/:id */
export const atualizarAtivo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const a = validarAtivo(req.body);
    const [r]: any = await pool.execute(
      `UPDATE patrimonio_ativos SET descricao = ?, categoria = ?, marca_modelo = ?, numero_serie = ?, quantidade = ?, local = ?, estado = ?, situacao = ?, proprietario = ?,
         origem = ?, data_aquisicao = ?, data_aquisicao_estimada = ?, valor_aquisicao = ?, observacao = ?, baixa_em = ?, baixa_motivo = ?, operador = ?
       WHERE id_ativo = ? AND tenant_id = ?`,
      [a.descricao, a.categoria, a.marcaModelo, a.numeroSerie, a.quantidade, a.local, a.estado, a.situacao, a.proprietario, a.origem, a.dataAquisicao,
        a.dataAquisicaoEstimada ? 1 : 0, a.valorAquisicao, a.observacao, a.baixaEm, a.baixaMotivo, operador, Number(req.params.id), tenant]);
    if (!r.affectedRows) throw new ErroPatrimonio('Bem não encontrado.', 404);
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar o bem.');
  }
};

/** DELETE /api/patrimonio/ativos/:id — só para cadastro errado; bem que saiu da empresa leva baixa (situação BAIXADO). */
export const excluirAtivo = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [r]: any = await pool.execute(`DELETE FROM patrimonio_ativos WHERE id_ativo = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!r.affectedRows) throw new ErroPatrimonio('Bem não encontrado.', 404);
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao excluir o bem.');
  }
};

/** POST /api/patrimonio/ativos/:id/avaliacoes */
export const novaAvaliacao = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const [[a]]: any = await pool.execute(`SELECT id_ativo FROM patrimonio_ativos WHERE id_ativo = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!a) throw new ErroPatrimonio('Bem não encontrado.', 404);
    await emTransacao(conn => gravarAvaliacao(conn, tenant, Number(a.id_ativo), req.body, operador));
    return res.status(201).json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao gravar a avaliação.');
  }
};

/** DELETE /api/patrimonio/avaliacoes/:id — avaliação lançada errada. */
export const excluirAvaliacao = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [r]: any = await pool.execute(`DELETE FROM patrimonio_ativos_avaliacoes WHERE id_avaliacao = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!r.affectedRows) throw new ErroPatrimonio('Avaliação não encontrada.', 404);
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao excluir a avaliação.');
  }
};

/** POST /api/patrimonio/importar-deposito { itens?: [{ idItem, descricao?, categoria?, proprietario?, local?, estado? }], proprietario? }
 *  Cria a ficha dos itens do depósito PATRIMONIO (vindos de NF) com a quantidade do saldo, a data da nota como data de
 *  aquisição, número/fornecedor/chave na observação e, como primeira avaliação, o custo da nota (critério NF, na data da
 *  nota). Sem `itens`, traz todos com a categoria sugerida pelo NCM. O estoque não muda. */
export const importarDoDeposito = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const disponiveis = await itensSemFicha(tenant);
    const padrao = String(req.body?.proprietario || '').trim().slice(0, 80) || null;
    const escolhidos: any[] | null = Array.isArray(req.body?.itens) ? req.body.itens : null;
    const lista = escolhidos
      ? escolhidos.map(e => {
          const i = disponiveis.find(d => d.idItem === Number(e?.idItem));
          if (!i) throw new ErroPatrimonio('Um dos itens já tem ficha ou saiu do depósito Patrimônio: atualize a tela.', 409);
          return { i, e };
        })
      : disponiveis.map(i => ({ i, e: {} as any }));
    if (!lista.length) throw new ErroPatrimonio('Escolha ao menos um item.');
    const criados = await emTransacao(async conn => {
      const numeros: string[] = [];
      for (const { i, e } of lista) {
        const qtd = Math.max(1, Math.round(i.quantidade));
        const valor = Math.round(i.custoMedio * qtd * 100) / 100;
        const a = validarAtivo({
          descricao: String(e.descricao || '').trim() || i.nome, categoria: e.categoria || i.categoriaSugerida, quantidade: qtd, situacao: 'A_CONFERIR',
          estado: e.estado || 'NOVO', origem: 'NF', proprietario: e.proprietario !== undefined ? e.proprietario : padrao, local: e.local || null,
          dataAquisicao: i.nf?.dataEmissao || null, valorAquisicao: valor, observacao: i.nf ? observacaoDaNota(i.nf) : null,
        });
        const novo = await inserirAtivo(conn, tenant, a, i.idItem, operador);
        await gravarAvaliacao(conn, tenant, novo.idAtivo, {
          valor, criterio: 'NF', motivo: 'Custo da nota de entrada', dataAvaliacao: i.nf?.dataEmissao || undefined,
          fonte: i.nf ? observacaoDaNota({ ...i.nf, chave: null }) : null,
        }, operador);
        numeros.push(novo.numero);
      }
      return numeros;
    });
    return res.json({ criados });
  } catch (e) {
    return responderErro(res, e, 'Erro ao trazer os itens do depósito.');
  }
};
