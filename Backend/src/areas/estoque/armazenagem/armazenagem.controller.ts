// Armazenagem (Estoque › Armazenagem): móveis (prateleiras, estantes de bins e anexos), as gavetas de cada um e a
// montagem pela regra (prévia e aplicar). Quando o móvel está MONTADO, o endereço da gaveta também vai para
// estoque_saldos_itens.localizacao (o PDV e o inventário leem de lá). Regras em armazenagem.ts.
import { Request, Response } from 'express';
import type { PoolConnection } from 'mysql2/promise';
import pool from '../../../infra/db';
import {
  aceitaItem, cortarPelaEstante, ladosDoNome, ehTampao, ehBin5, ehBin8, ehGavetaGrande, ehMovelDeTampoes, ficaPeloTampao, descricaoReferencia, linhaDoTerminal, ROSCAS, vaiParaOsBins, ficaNoMovelDoPar, ficaPelaBitola, ficaNoMovelSemLinha, ehMovelDeBitolasGrandes, Arranjo, CaixaRolamento, classificar, Conteudo, lerCodigoRolamento, lerSeries, montarRolamentos, rotuloNivelRolamentos, dashNoMovel, enderecoTexto, ErroArmazenagem, FORMAS, Forma, ItemArmazenagem, ItemClassificado,
  montarEstante, montarPrateleira, modeloDoItem, ordemDasFormas, ordenarModelos, validarOrdemModelos, comboDasRoscas, Plano, restoDaSequencia, roscaPrincipal, roscasDoMovel, VagaAdaptador, PosicaoExistente, RegraMovel, rotuloDash, SITUACOES_POSICAO, SituacaoPosicao,
  TipoMovel, validarGrade, validarMovel,
} from './armazenagem';
import { ehVagaDoCatalogo, referenciasDaRosca } from './catalogoReferencia';
import { familiaDoItem, vagasDoCatalogo } from './referenciaAdaptadores';
import { operadorDe, tenantDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';

const DEPOSITO = 'VENDA';

interface MovelBanco extends RegraMovel {
  idMovel: number; nome: string; situacao: string; lugar: string | null; ordem: number; observacao: string | null;
  arranjo: Arranjo | null; series: string | null; porLinha: number | null; porTorre: number | null;
}
const movelDaLinha = (r: any): MovelBanco => ({
  idMovel: Number(r.id_movel), nome: r.nome, tipo: r.tipo as TipoMovel, situacao: r.situacao, rosca: r.rosca || null, conteudo: r.conteudo as Conteudo,
  exclusivo: !!r.exclusivo, ordemFormas: r.ordem_formas || null, lugar: r.lugar || null, ordem: Number(r.ordem) || 0, observacao: r.observacao || null,
  arranjo: (r.arranjo || null) as Arranjo | null, series: r.series || null, porLinha: r.por_linha ? Number(r.por_linha) : null, porTorre: r.por_torre ? Number(r.por_torre) : null,
});
const ehRolamentos = (m: { conteudo: string }) => m.conteudo === 'ROLAMENTOS';

const carregarMovel = async (tenant: number, idMovel: number): Promise<MovelBanco> => {
  const [[r]]: any = await pool.execute(`SELECT * FROM estoque_armazenagem_moveis WHERE id_movel = ? AND tenant_id = ?`, [idMovel, tenant]);
  if (!r) throw new ErroArmazenagem('Móvel não encontrado.', 404);
  return movelDaLinha(r);
};

/** Terminais e adaptadores (itens ativos com atributo de rosca ou de mangueira), com os atributos e o estoque. */
const carregarItens = async (tenant: number): Promise<Map<number, ItemArmazenagem>> => {
  const [[linhas], [atributos]]: any = await Promise.all([
    pool.execute(
      `SELECT ic.id_item, COALESCE(NULLIF(cpd.sku_customizado, ''), ic.sku) AS sku, COALESCE(NULLIF(cpd.nome_comercial, ''), ic.nome_item) AS nome,
              cat.nome AS categoria, COALESCE(es.quantidade_atual, 0) AS estoque,
              -- foto para ver rápido no mapa: a do item; senão a 1ª da família (quase todos os terminais têm)
              COALESCE((SELECT x.url_anexo FROM itens_anexos x WHERE x.tenant_id = ic.tenant_id AND x.id_item = ic.id_item AND x.tipo_anexo IN ('IMAGEM_PRINCIPAL', 'FOTO_GALERIA')
                         ORDER BY (x.tipo_anexo = 'IMAGEM_PRINCIPAL') DESC, x.ordem, x.id_anexo LIMIT 1),
                       (SELECT ff.url_foto FROM comercial_familias_fotos ff WHERE ff.tenant_id = ic.tenant_id AND ff.id_familia = f.id ORDER BY ff.ordem, ff.id_foto LIMIT 1),
                       NULLIF(TRIM(f.imagem), '')) AS foto
       FROM itens_core ic
       LEFT JOIN comercial_produtos_dados cpd ON cpd.id_item = ic.id_item AND cpd.tenant_id = ic.tenant_id
       LEFT JOIN comercial_familias f ON f.id = cpd.familia_id
       LEFT JOIN comercial_categorias cat ON cat.id = COALESCE(f.categoria_id, cpd.categoria_id)
       LEFT JOIN estoque_saldos_itens es ON es.id_item = ic.id_item AND es.tenant_id = ic.tenant_id AND es.deposito = '${DEPOSITO}'
       WHERE ic.tenant_id = ? AND ic.status = 'ATIVO' AND UPPER(COALESCE(ic.tipo_recurso, 'PRODUTO')) = 'PRODUTO'
         AND EXISTS (SELECT 1 FROM atributos_comercial_valores v INNER JOIN atributos_comercial a ON a.id = v.atributo_id
                     WHERE v.id_entidade = ic.id_item AND v.tipo_entidade = 'produto' AND v.tenant_id = ic.tenant_id
                       AND (a.codigo LIKE 'rosca\\_%' OR a.codigo = 'terminal_mangueira' OR a.nome LIKE 'Rosca %'))`,
      [tenant]),
    pool.execute(
      `SELECT v.id_entidade, a.codigo, a.nome, COALESCE(o.valor, NULLIF(v.valor_texto, ''), v.valor_decimal, v.valor_numero) AS valor
       FROM atributos_comercial_valores v
       INNER JOIN atributos_comercial a ON a.id = v.atributo_id
       LEFT JOIN atributos_comercial_opcoes o ON o.id = v.opcao_id
       WHERE v.tenant_id = ? AND v.tipo_entidade = 'produto'
         AND (a.codigo LIKE 'rosca\\_%' OR a.codigo IN ('terminal_mangueira', 'terminal_angulo') OR a.nome LIKE 'Rosca %')`,
      [tenant]),
  ]);
  const itens = new Map<number, ItemArmazenagem>();
  for (const r of linhas) itens.set(Number(r.id_item), { idItem: Number(r.id_item), sku: r.sku, nome: r.nome, categoria: r.categoria, atributos: [], estoque: Number(r.estoque) || 0, foto: r.foto || null });
  for (const a of atributos) itens.get(Number(a.id_entidade))?.atributos.push({ codigo: a.codigo, nome: a.nome, valor: a.valor === null ? null : String(a.valor) });
  return itens;
};

/** Rolamentos: famílias "Rolamento <código>" com os itens ativos (cada família é uma caixa) e o estoque de cada versão. */
interface CaixaComEstoque extends CaixaRolamento { itens: Array<{ idItem: number; sku: string; estoque: number }> }
const carregarCaixas = async (tenant: number, conn: PoolConnection | typeof pool = pool): Promise<Map<number, CaixaComEstoque>> => {
  const [linhas]: any = await conn.execute(
    `SELECT f.id AS id_familia, f.nome AS familia, ic.id_item, COALESCE(NULLIF(cpd.sku_customizado, ''), ic.sku) AS sku, COALESCE(es.quantidade_atual, 0) AS estoque
     FROM comercial_familias f
     INNER JOIN comercial_produtos_dados cpd ON cpd.familia_id = f.id AND cpd.tenant_id = f.tenant_id
     INNER JOIN itens_core ic ON ic.id_item = cpd.id_item AND ic.tenant_id = cpd.tenant_id AND ic.status = 'ATIVO'
     LEFT JOIN estoque_saldos_itens es ON es.id_item = ic.id_item AND es.tenant_id = ic.tenant_id AND es.deposito = '${DEPOSITO}'
     WHERE f.tenant_id = ? AND f.nome LIKE 'Rolamento %'
     ORDER BY f.nome, sku`, [tenant]);
  const caixas = new Map<number, CaixaComEstoque>();
  for (const r of linhas) {
    const id = Number(r.id_familia);
    if (!caixas.has(id)) caixas.set(id, { idFamilia: id, familia: r.familia, itens: [], leitura: lerCodigoRolamento(r.familia) });
    caixas.get(id)!.itens.push({ idItem: Number(r.id_item), sku: r.sku, estoque: Number(r.estoque) || 0 });
  }
  return caixas;
};

/** A caixa de rolamento no formato da gaveta: o código, as versões e o estoque somado. */
const itemDaCaixa = (c: CaixaComEstoque | undefined) => (c ? {
  idItem: c.itens[0]?.idItem ?? 0, idFamilia: c.idFamilia, sku: c.itens.map(i => i.sku).join(' · '), nome: c.familia,
  rotulo: c.leitura?.codigo || c.familia.replace(/^Rolamento\s+/i, ''), forma: 'OUTRO' as Forma, tipo: 'ROLAMENTO' as const,
  estoque: c.itens.reduce((s, i) => s + i.estoque, 0), versoes: c.itens.map(i => ({ idItem: i.idItem, sku: i.sku, estoque: i.estoque })),
} : null);

/** A série cabe no móvel de rolamentos? (sem séries = todas) */
const serieAceita = (m: MovelBanco, c: CaixaRolamento) => {
  const aceitas = new Set(lerSeries(m.series).flat());
  return !!c.leitura && (!aceitas.size || aceitas.has(c.leitura.serie));
};

const carregarPosicoes = async (idMovel: number, conn: PoolConnection | typeof pool = pool) => {
  const [linhas]: any = await conn.execute(
    `SELECT p.*, r.nome AS recipiente FROM estoque_armazenagem_posicoes p
     LEFT JOIN estoque_armazenagem_recipientes r ON r.id_recipiente = p.id_recipiente
     WHERE p.id_movel = ? ORDER BY p.linha, p.coluna, p.andar`, [idMovel]);
  return linhas as any[];
};

/** Onde cada item (ou família de rolamento) já está, em móvel que não está desativado, para avisar e não repetir em dois
 *  móveis montados. */
const lugaresDosItens = async (tenant: number, coluna: 'id_item' | 'id_familia' = 'id_item') => {
  const [linhas]: any = await pool.execute(
    `SELECT p.${coluna} AS chave, p.id_movel, p.linha, p.coluna, p.andar, m.nome, m.tipo, m.situacao
     FROM estoque_armazenagem_posicoes p INNER JOIN estoque_armazenagem_moveis m ON m.id_movel = p.id_movel
     WHERE p.tenant_id = ? AND p.situacao = 'ITEM' AND p.${coluna} IS NOT NULL AND m.situacao <> 'DESATIVADO'`, [tenant]);
  const mapa = new Map<number, Array<{ idMovel: number; texto: string; montado: boolean }>>();
  for (const l of linhas) {
    const id = Number(l.chave);
    if (!mapa.has(id)) mapa.set(id, []);
    mapa.get(id)!.push({ idMovel: Number(l.id_movel), montado: l.situacao === 'MONTADO', texto: enderecoTexto(l.nome, l, l.tipo !== 'ESTANTE') });
  }
  return mapa;
};

const itemDaPosicao = (c: ItemClassificado | undefined, item?: ItemArmazenagem) =>
  c ? { idItem: c.idItem, sku: c.sku, nome: c.nome, rotulo: c.rotulo, forma: c.forma, tipo: c.tipo, estoque: item?.estoque ?? 0,
    foto: item?.foto ?? null, ...(c.tipo === 'ADAPTADOR' ? { lados: ladosDoNome(c.nome, c.roscas.map(r => String(r.rosca))) } : {}) } : null;

/** Grava (ou limpa) o endereço dos itens do móvel em estoque_saldos_itens.localizacao. Só móvel MONTADO escreve; os
 *  endereços antigos deste móvel (que começam com "NOME ·") são limpos antes. */
const sincronizarEnderecos = async (conn: PoolConnection, tenant: number, movel: { idMovel: number; nome: string; tipo: string; situacao: string }, nomeAntigo?: string) => {
  for (const nome of new Set([movel.nome, nomeAntigo].filter(Boolean) as string[])) {
    await conn.execute(
      `UPDATE estoque_saldos_itens SET localizacao = NULL WHERE tenant_id = ? AND deposito = '${DEPOSITO}' AND localizacao LIKE ?`,
      [tenant, `${nome.toUpperCase().replace(/[%_\\]/g, '\\$&').slice(0, 50)} ·%`]);
  }
  if (movel.situacao !== 'MONTADO') return;
  const posicoes = await carregarPosicoes(movel.idMovel, conn);
  const gravar = (idItem: number, endereco: string) => conn.execute(
    `INSERT INTO estoque_saldos_itens (tenant_id, id_item, deposito, quantidade_atual, custo_medio, localizacao)
     VALUES (?, ?, '${DEPOSITO}', 0, 0, ?) ON DUPLICATE KEY UPDATE localizacao = VALUES(localizacao)`,
    [tenant, idItem, endereco]);
  const caixas = posicoes.some(p => p.id_familia) ? await carregarCaixas(tenant, conn) : new Map<number, CaixaComEstoque>();
  for (const p of posicoes) {
    if (p.situacao !== 'ITEM') continue;
    const endereco = enderecoTexto(movel.nome, p, movel.tipo !== 'ESTANTE').toUpperCase();
    if (p.id_familia) {
      // caixa por código: o endereço vai para todas as versões do rolamento
      for (const i of caixas.get(Number(p.id_familia))?.itens || []) await gravar(i.idItem, endereco);
    } else if (p.id_item) await gravar(Number(p.id_item), endereco);
  }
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

// ---------- painel ----------

/** GET /api/estoque/armazenagem — móveis (com contagem de gavetas), modelos de gaveta e vagas reservadas. */
export const painelArmazenagem = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[moveis], [recipientes], [vagas]]: any = await Promise.all([
      pool.execute(
        `SELECT m.*, COUNT(p.id_posicao) AS gavetas, SUM(p.situacao = 'ITEM') AS com_item, SUM(p.situacao = 'RESERVADA') AS reservadas,
                SUM(p.situacao = 'LIVRE') AS livres, COUNT(DISTINCT p.linha) AS linhas
         FROM estoque_armazenagem_moveis m LEFT JOIN estoque_armazenagem_posicoes p ON p.id_movel = m.id_movel
         WHERE m.tenant_id = ? GROUP BY m.id_movel ORDER BY m.situacao = 'DESATIVADO', m.ordem, m.nome`, [tenant]),
      pool.execute(`SELECT * FROM estoque_armazenagem_recipientes WHERE tenant_id = ? ORDER BY ativo DESC, nome`, [tenant]),
      pool.execute(
        `SELECT p.id_posicao, p.id_movel, m.nome AS movel, m.tipo, p.linha, p.coluna, p.andar, p.dash, p.forma, p.vaga_descricao, p.operador,
                DATE_FORMAT(COALESCE(p.updated_at, p.created_at), '%Y-%m-%d') AS desde
         FROM estoque_armazenagem_posicoes p INNER JOIN estoque_armazenagem_moveis m ON m.id_movel = p.id_movel
         WHERE p.tenant_id = ? AND p.situacao = 'RESERVADA' AND m.situacao <> 'DESATIVADO' ORDER BY m.ordem, m.nome, p.linha, p.coluna, p.andar`, [tenant]),
    ]);
    return res.json({
      moveis: moveis.map((r: any) => ({
        ...movelDaLinha(r), gavetas: Number(r.gavetas) || 0, comItem: Number(r.com_item) || 0, reservadas: Number(r.reservadas) || 0,
        livres: Number(r.livres) || 0, linhas: Number(r.linhas) || 0,
      })),
      recipientes: recipientes.map((r: any) => ({
        idRecipiente: Number(r.id_recipiente), nome: r.nome, tipo: r.tipo, larguraMm: r.largura_mm, profundidadeMm: r.profundidade_mm,
        alturaMm: r.altura_mm, observacao: r.observacao, ativo: !!r.ativo,
      })),
      vagas: vagas.map((v: any) => ({
        idPosicao: Number(v.id_posicao), idMovel: Number(v.id_movel), movel: v.movel, linha: v.linha, coluna: v.coluna, andar: v.andar,
        endereco: enderecoTexto(v.movel, v, v.tipo !== 'ESTANTE'), dash: v.dash, rotuloDash: rotuloDash(v.dash), forma: v.forma,
        descricao: v.vaga_descricao, operador: v.operador, desde: v.desde,
      })),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar a armazenagem.');
  }
};

// ---------- móvel ----------

/** GET /api/estoque/armazenagem/moveis/:id — o móvel, as gavetas (com o item) e os itens que ele aceita. */
export const detalheMovel = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const movel = await carregarMovel(tenant, Number(req.params.id));
    if (ehRolamentos(movel)) return res.json(await detalheRolamentos(tenant, movel));
    const [posicoes, itens, lugares] = await Promise.all([carregarPosicoes(movel.idMovel), carregarItens(tenant), lugaresDosItens(tenant)]);
    const classificados = new Map([...itens.values()].map(i => [i.idItem, classificar(i)]));
    const candidatos = [...classificados.values()].filter(c => aceitaItem(movel, c).ok).map(c => ({
      ...itemDaPosicao(c, itens.get(c.idItem))!, dash: dashNoMovel(movel, c),
      outroLugar: (lugares.get(c.idItem) || []).filter(l => l.idMovel !== movel.idMovel).map(l => l.texto).join(' · ') || null,
    }));
    return res.json({
      movel: { ...movel, formas: ordemDasFormas(movel.ordemFormas, movel.conteudo) },
      posicoes: posicoes.map(p => ({
        idPosicao: Number(p.id_posicao), linha: p.linha, coluna: p.coluna, andar: p.andar, dash: p.dash, forma: p.forma, situacao: p.situacao,
        idRecipiente: p.id_recipiente ? Number(p.id_recipiente) : null, recipiente: p.recipiente, vagaDescricao: p.vaga_descricao, capacidade: p.capacidade,
        item: p.id_item ? itemDaPosicao(classificados.get(Number(p.id_item)), itens.get(Number(p.id_item)))
          ?? { idItem: Number(p.id_item), sku: '', nome: `Item ${p.id_item} (fora da regra)`, rotulo: '?', forma: 'OUTRO', tipo: 'ADAPTADOR', estoque: 0 } : null,
      })),
      candidatos,
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar o móvel.');
  }
};

/** Detalhe do móvel de rolamentos: as caixas por código, os rótulos dos níveis e os códigos que a regra aceita. */
const detalheRolamentos = async (tenant: number, movel: MovelBanco) => {
  const [posicoes, caixas, lugares] = await Promise.all([carregarPosicoes(movel.idMovel), carregarCaixas(tenant), lugaresDosItens(tenant, 'id_familia')]);
  const leiturasPorLinha = new Map<number, any[]>();
  for (const p of posicoes) {
    if (!leiturasPorLinha.has(p.linha)) leiturasPorLinha.set(p.linha, []);
    const l = p.id_familia ? caixas.get(Number(p.id_familia))?.leitura : null;
    if (l) leiturasPorLinha.get(p.linha)!.push(l);
  }
  return {
    movel: { ...movel, formas: [] as Forma[] },
    posicoes: posicoes.map(p => ({
      idPosicao: Number(p.id_posicao), linha: p.linha, coluna: p.coluna, andar: p.andar, dash: p.dash, forma: p.forma, situacao: p.situacao,
      idRecipiente: p.id_recipiente ? Number(p.id_recipiente) : null, recipiente: p.recipiente, vagaDescricao: p.vaga_descricao, capacidade: p.capacidade,
      item: p.id_familia ? itemDaCaixa(caixas.get(Number(p.id_familia)))
        ?? { idItem: 0, idFamilia: Number(p.id_familia), sku: '', nome: `Família ${p.id_familia} (sem item ativo)`, rotulo: '?', forma: 'OUTRO', tipo: 'ROLAMENTO', estoque: 0, versoes: [] } : null,
    })),
    linhas: [...leiturasPorLinha.entries()].sort((a, b) => a[0] - b[0]).map(([linha, ls]) => ({
      linha, dash: null, rotulo: rotuloNivelRolamentos(movel.arranjo, ls), capacidade: movel.porLinha, usadas: ls.length,
    })),
    candidatos: [...caixas.values()].filter(c => serieAceita(movel, c)).map(c => ({
      ...itemDaCaixa(c)!, dash: null,
      outroLugar: (lugares.get(c.idFamilia) || []).filter(l => l.idMovel !== movel.idMovel).map(l => l.texto).join(' · ') || null,
    })),
  };
};

/** POST /api/estoque/armazenagem/moveis { ...móvel, grade?: [{ quantidade, idRecipiente }] } — a grade cria as gavetas
 *  livres de uma estante (ex.: EF82). */
export const criarMovel = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const m = validarMovel(req.body);
    const grade = validarGrade(req.body?.grade);
    const id = await emTransacao(async conn => {
      const [r]: any = await conn.execute(
        `INSERT INTO estoque_armazenagem_moveis (tenant_id, nome, tipo, situacao, rosca, conteudo, exclusivo, ordem_formas, arranjo, series, por_linha, por_torre,
           lugar, ordem, observacao, operador)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [tenant, m.nome, m.tipo, m.situacao, m.rosca, m.conteudo, m.exclusivo ? 1 : 0, m.ordemFormas, m.arranjo, m.series, m.porLinha, m.porTorre,
          m.lugar, m.ordem, m.observacao, operador]);
      await criarLinhas(conn, tenant, r.insertId, 0, grade, operador);
      return Number(r.insertId);
    });
    return res.status(201).json({ idMovel: id });
  } catch (e: any) {
    if (e?.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Já existe um móvel com esse nome.' });
    return responderErro(res, e, 'Erro ao criar o móvel.');
  }
};

const criarLinhas = async (conn: PoolConnection, tenant: number, idMovel: number, depoisDa: number, grade: Array<{ quantidade: number; idRecipiente: number | null }>, operador: string) => {
  let linha = depoisDa;
  for (const l of grade) {
    linha++;
    for (let coluna = 1; coluna <= l.quantidade; coluna++) {
      await conn.execute(
        `INSERT INTO estoque_armazenagem_posicoes (tenant_id, id_movel, linha, coluna, andar, id_recipiente, situacao, operador) VALUES (?, ?, ?, ?, 1, ?, 'LIVRE', ?)`,
        [tenant, idMovel, linha, coluna, l.idRecipiente, operador]);
    }
  }
};

/** PUT /api/estoque/armazenagem/moveis/:id { ...móvel, acrescentarLinhas?: [{ quantidade, idRecipiente }] } */
export const atualizarMovel = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const antes = await carregarMovel(tenant, Number(req.params.id));
    const m = validarMovel(req.body);
    const novas = validarGrade(req.body?.acrescentarLinhas);
    await emTransacao(async conn => {
      await conn.execute(
        `UPDATE estoque_armazenagem_moveis SET nome = ?, tipo = ?, situacao = ?, rosca = ?, conteudo = ?, exclusivo = ?, ordem_formas = ?, arranjo = ?, series = ?,
                por_linha = ?, por_torre = ?, lugar = ?, ordem = ?, observacao = ?, operador = ? WHERE id_movel = ? AND tenant_id = ?`,
        [m.nome, m.tipo, m.situacao, m.rosca, m.conteudo, m.exclusivo ? 1 : 0, m.ordemFormas, m.arranjo, m.series, m.porLinha, m.porTorre,
          m.lugar, m.ordem, m.observacao, operador, antes.idMovel, tenant]);
      if (ehRolamentos(antes) !== ehRolamentos(m)) {
        // trocou entre rolamentos e terminais/adaptadores: o que estava nas gavetas não serve mais
        await conn.execute(`UPDATE estoque_armazenagem_posicoes SET situacao = 'LIVRE', id_item = NULL, id_familia = NULL, operador = ? WHERE id_movel = ? AND situacao = 'ITEM'`, [operador, antes.idMovel]);
      }
      if (novas.length) {
        const [[u]]: any = await conn.execute(`SELECT COALESCE(MAX(linha), 0) AS ultima FROM estoque_armazenagem_posicoes WHERE id_movel = ?`, [antes.idMovel]);
        await criarLinhas(conn, tenant, antes.idMovel, Number(u.ultima), novas, operador);
      }
      if (m.situacao === 'MONTADO' && antes.situacao !== 'MONTADO') await conferirRepetidos(conn, tenant, antes.idMovel);
      await sincronizarEnderecos(conn, tenant, { idMovel: antes.idMovel, nome: m.nome, tipo: m.tipo, situacao: m.situacao }, antes.nome);
    });
    return res.json({ success: true });
  } catch (e: any) {
    if (e?.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Já existe um móvel com esse nome.' });
    return responderErro(res, e, 'Erro ao salvar o móvel.');
  }
};

/** Ao montar um móvel planejado: nenhum item dele pode estar em outro móvel montado. */
const conferirRepetidos = async (conn: PoolConnection, tenant: number, idMovel: number) => {
  const [rep]: any = await conn.execute(
    `SELECT DISTINCT o.nome FROM estoque_armazenagem_posicoes p
     INNER JOIN estoque_armazenagem_posicoes q ON q.id_item = p.id_item AND q.id_movel <> p.id_movel AND q.situacao = 'ITEM'
     INNER JOIN estoque_armazenagem_moveis o ON o.id_movel = q.id_movel AND o.situacao = 'MONTADO'
     WHERE p.id_movel = ? AND p.tenant_id = ? AND p.situacao = 'ITEM'`, [idMovel, tenant]);
  const [repFam]: any = await conn.execute(
    `SELECT DISTINCT o.nome FROM estoque_armazenagem_posicoes p
     INNER JOIN estoque_armazenagem_posicoes q ON q.id_familia = p.id_familia AND q.id_movel <> p.id_movel AND q.situacao = 'ITEM'
     INNER JOIN estoque_armazenagem_moveis o ON o.id_movel = q.id_movel AND o.situacao = 'MONTADO'
     WHERE p.id_movel = ? AND p.tenant_id = ? AND p.situacao = 'ITEM' AND p.id_familia IS NOT NULL`, [idMovel, tenant]);
  rep.push(...repFam);
  if (rep.length) throw new ErroArmazenagem(`Há itens deste móvel que já estão em outro móvel montado (${rep.map((r: any) => r.nome).join(', ')}). Monte este pela regra de novo ou tire os itens de lá antes.`);
};

/** DELETE /api/estoque/armazenagem/moveis/:id — apaga o móvel e as gavetas e limpa os endereços dele no estoque. */
export const excluirMovel = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const m = await carregarMovel(tenant, Number(req.params.id));
    await emTransacao(async conn => {
      await sincronizarEnderecos(conn, tenant, { ...m, situacao: 'DESATIVADO' });
      await conn.execute(`DELETE FROM estoque_armazenagem_moveis WHERE id_movel = ? AND tenant_id = ?`, [m.idMovel, tenant]);
    });
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao excluir o móvel.');
  }
};

// ---------- montar pela regra ----------

/** Vaga do catálogo (reservada pela montagem, "Hylik …"): é refeita a cada montagem. */
const doCatalogo = (p: any) => p.situacao === 'RESERVADA' && ehVagaDoCatalogo(p.vaga_descricao);
/** Gaveta da estante com a vaga do catálogo de volta a livre (a montagem decide de novo onde ela fica). */
const gradeSemVagas = (p: any): PosicaoExistente => (doCatalogo(p) ? { ...paraExistente(p), situacao: 'LIVRE', idItem: null } : paraExistente(p));
const paraExistente = (p: any): PosicaoExistente => ({
  linha: p.linha, coluna: p.coluna, andar: p.andar, situacao: p.situacao, idItem: p.id_item ? Number(p.id_item) : null, idRecipiente: p.id_recipiente ? Number(p.id_recipiente) : null,
});

/** Estantes e anexos ativos com as mesmas roscas e o mesmo conteúdo (a sequência): as estantes pela ordem do móvel e
 *  os anexos no fim. */
const estantesDaSequencia = async (tenant: number, movel: MovelBanco) => {
  const [linhas]: any = await pool.execute(
    `SELECT * FROM estoque_armazenagem_moveis WHERE tenant_id = ? AND tipo IN ('ESTANTE', 'ANEXO') AND situacao <> 'DESATIVADO' AND conteudo = ?
     ORDER BY tipo = 'ANEXO', ordem, id_movel`,
    [tenant, movel.conteudo]);
  const chave = roscasDoMovel(movel.rosca).sort().join(',');
  return (linhas as any[]).map(movelDaLinha).filter(m => roscasDoMovel(m.rosca).sort().join(',') === chave);
};

/** Roscas cobertas pelo par do móvel (divisão dos adaptadores, ver ficaNoMovelDoPar): para a estante de adaptadores, as
 *  das prateleiras mistas ou de adaptadores ativas; para essas prateleiras, as das estantes (e anexos) de adaptadores.
 *  Só as em comum. */
const roscasDoPar = async (tenant: number, movel: MovelBanco): Promise<string[]> => {
  const estante = (movel.tipo === 'ESTANTE' || movel.tipo === 'ANEXO') && movel.conteudo === 'ADAPTADORES';
  const prateleira = movel.tipo === 'PRATELEIRA' && (movel.conteudo === 'MISTO' || movel.conteudo === 'ADAPTADORES');
  if (!estante && !prateleira) return [];
  const [linhas]: any = await pool.execute(
    `SELECT * FROM estoque_armazenagem_moveis WHERE tenant_id = ? AND situacao <> 'DESATIVADO' AND id_movel <> ? AND
       ${estante ? `tipo = 'PRATELEIRA' AND conteudo IN ('MISTO', 'ADAPTADORES')` : `tipo IN ('ESTANTE', 'ANEXO') AND conteudo = 'ADAPTADORES'`}
     ORDER BY ordem, id_movel`, [tenant, movel.idMovel]);
  const minhas = roscasDoMovel(movel.rosca);
  return [...new Set((linhas as any[]).flatMap(l => roscasDoMovel(movelDaLinha(l).rosca)).filter(r => minhas.includes(r)))];
};

/** POST /api/estoque/armazenagem/moveis/:id/montar { aplicar? } — a prévia da arrumação pela regra; com aplicar, grava.
 *  Gavetas reservadas e bloqueadas ficam onde estão. Em móvel montado, item que já está em outro móvel montado fica de fora. */
export const montarMovel = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const movel = await carregarMovel(tenant, Number(req.params.id));
    if (movel.situacao === 'DESATIVADO') throw new ErroArmazenagem('Móvel desativado: ative antes de montar.');
    if (ehRolamentos(movel)) return res.json(await montarMovelRolamentos(tenant, operador, movel, !!req.body?.aplicar));
    const { posicoes, itens, classificados, existentes, fixas, plano, foraDaqui, seguinte, nomeDoRecipiente } =
      await planejarMovel(tenant, movel, Number(req.body?.idRecipiente) || null);
    const porId = new Map(classificados.map(c => [c.idItem, c]));
    const antes = new Map(existentes.filter(p => p.idItem).map(p => [p.idItem!, `${p.linha}.${p.coluna}.${p.andar}`]));
    const mudam = plano.posicoes.filter(p => p.idItem && antes.get(p.idItem) !== `${p.linha}.${p.coluna}.${p.andar}`).length;
    if (req.body?.aplicar) {
      const capacidade = new Map(posicoes.filter(p => p.id_item && p.capacidade !== null).map(p => [Number(p.id_item), Number(p.capacidade)]));
      await emTransacao(async conn => {
        if (movel.tipo === 'ESTANTE') {
          const geradas = posicoes.filter(doCatalogo).map(p => Number(p.id_posicao));
          if (geradas.length) {
            await conn.query(`UPDATE estoque_armazenagem_posicoes SET situacao = 'LIVRE', vaga_descricao = NULL WHERE id_movel = ? AND id_posicao IN (?)`, [movel.idMovel, geradas]);
          }
          for (const p of plano.posicoes) {
            await conn.execute(
              `UPDATE estoque_armazenagem_posicoes SET situacao = ?, id_item = ?, dash = ?, forma = ?, vaga_descricao = ?, operador = ?
               WHERE id_movel = ? AND linha = ? AND coluna = ? AND andar = ? AND situacao IN ('ITEM', 'LIVRE')`,
              [p.situacao, p.idItem, p.dash, p.forma, p.vagaDescricao ?? null, operador, movel.idMovel, p.linha, p.coluna, p.andar]);
          }
        } else {
          await conn.execute(`DELETE FROM estoque_armazenagem_posicoes WHERE id_movel = ? AND situacao IN ('ITEM', 'LIVRE')`, [movel.idMovel]);
          const geradas = posicoes.filter(doCatalogo).map(p => Number(p.id_posicao));
          if (geradas.length) await conn.query(`DELETE FROM estoque_armazenagem_posicoes WHERE id_movel = ? AND id_posicao IN (?)`, [movel.idMovel, geradas]);
          for (const p of plano.posicoes) {
            await conn.execute(
              `INSERT INTO estoque_armazenagem_posicoes (tenant_id, id_movel, linha, coluna, andar, dash, forma, id_recipiente, situacao, id_item, vaga_descricao, capacidade, operador)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [tenant, movel.idMovel, p.linha, p.coluna, p.andar, p.dash, p.forma, p.idRecipiente, p.situacao, p.idItem, p.vagaDescricao ?? null,
                p.idItem ? capacidade.get(p.idItem) ?? null : null, operador]);
          }
        }
        await sincronizarEnderecos(conn, tenant, movel);
      });
    }
    return res.json({
      aplicado: !!req.body?.aplicar, mudam,
      posicoes: plano.posicoes.map(p => ({ ...p, recipiente: nomeDoRecipiente.get(p.idRecipiente ?? 0) ?? null, item: p.idItem ? itemDaPosicao(porId.get(p.idItem), itens.get(p.idItem)) : null })),
      fixas, linhas: plano.linhas,
      sobras: [...plano.sobras.map(s => (seguinte && /^não coube/.test(s.motivo) ? { ...s, motivo: `${s.motivo}: segue para ${seguinte}` } : s)), ...foraDaqui],
      // vagas do catálogo que a montagem refaz (a prévia mostra as novas no lugar delas)
      refeitas: posicoes.filter(doCatalogo).map(p => Number(p.id_posicao)),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao montar o móvel.');
  }
};

/** Ordem dos modelos de adaptador das linhas do móvel, definida pelo dono (2026-12-21), uma lista por linha, na ordem
 *  das roscas do móvel. Sem a tabela (script ainda não rodado) ou sem lista: vazio, e a montagem usa a ordem padrão. */
const ordemDosModelos = async (tenant: number, roscas: string[]): Promise<string[]> => {
  if (!roscas.length) return [];
  try {
    const [linhas]: any = await pool.query(
      `SELECT rosca, modelo FROM estoque_armazenagem_modelos WHERE tenant_id = ? AND rosca IN (?) ORDER BY ordem, id_modelo`, [tenant, roscas]);
    return roscas.flatMap(r => (linhas as any[]).filter(l => l.rosca === r).map(l => String(l.modelo)));
  } catch (e: any) {
    if (e?.code === 'ER_NO_SUCH_TABLE') return [];
    throw e;
  }
};

// ---------- ordem dos modelos de adaptador (por linha) ----------

/** GET /api/estoque/armazenagem/modelos?rosca=JIC — os modelos de adaptador da linha (os da loja e os do catálogo), na
 *  ordem em que a montagem usa: a lista do dono primeiro, os outros pela ordem padrão; com quantos itens e vagas cada. */
export const listarModelos = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const { rosca } = validarOrdemModelos({ rosca: req.query.rosca, modelos: [] });
    const [itens, lista] = await Promise.all([carregarItens(tenant), ordemDosModelos(tenant, [rosca])]);
    const classificados = [...itens.values()].map(classificar).filter(c => c.tipo === 'ADAPTADOR');
    for (const c of classificados) c.familia = familiaDoItem(c);
    const daLinha = classificados.filter(c => roscaPrincipal(c.roscas) === rosca);
    const vagas = vagasDoCatalogo(classificados).filter(v => roscaPrincipal(v.lados) === rosca);
    const pecas = [
      ...daLinha.map(c => ({ modelo: modeloDoItem(c)!, forma: c.forma, combo: comboDasRoscas(c.roscas), item: true })),
      ...vagas.map(v => ({ modelo: v.familia, forma: v.forma, combo: comboDasRoscas(v.lados), item: false })),
    ];
    const ordem = ordenarModelos(pecas, lista, ordemDasFormas(null, 'ADAPTADORES'));
    const naLista = new Set(lista.map(x => x.toUpperCase()));
    return res.json({
      rosca, definida: lista.length > 0,
      modelos: ordem.map(modelo => ({
        modelo, naLista: naLista.has(modelo.toUpperCase()),
        itens: pecas.filter(p => p.item && p.modelo === modelo).length, vagas: pecas.filter(p => !p.item && p.modelo === modelo).length,
      })),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao carregar os modelos.');
  }
};

/** PUT /api/estoque/armazenagem/modelos { rosca, modelos } — grava a ordem da linha (troca a lista inteira). Vale na
 *  próxima montagem da estante e da prateleira da linha. */
export const salvarModelos = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req);
  try {
    const { rosca, modelos } = validarOrdemModelos(req.body);
    await emTransacao(async conn => {
      await conn.execute(`DELETE FROM estoque_armazenagem_modelos WHERE tenant_id = ? AND rosca = ?`, [tenant, rosca]);
      for (const [i, modelo] of modelos.entries()) {
        await conn.execute(`INSERT INTO estoque_armazenagem_modelos (tenant_id, rosca, modelo, ordem, operador) VALUES (?, ?, ?, ?, ?)`,
          [tenant, rosca, modelo, i + 1, operador]);
      }
    });
    return res.json({ success: true, rosca, total: modelos.length });
  } catch (e) {
    return responderErro(res, e, 'Erro ao gravar a ordem dos modelos.');
  }
};

/** O plano da montagem de um móvel de terminais/adaptadores (sem gravar). A prateleira com par pergunta à estante do
 *  par até que bitola os adaptadores pequenos couberam nos bins (o resto fica na prateleira). */
const planejarMovel = async (tenant: number, movelBanco: MovelBanco, idRecipienteBody: number | null) => {
    const [posicoes, itens, lugares, ordemModelos] = await Promise.all([carregarPosicoes(movelBanco.idMovel), carregarItens(tenant), lugaresDosItens(tenant),
      ordemDosModelos(tenant, roscasDoMovel(movelBanco.rosca))]);
    const movel: MovelBanco = { ...movelBanco, ordemModelos };
    const classificados = [...itens.values()].map(classificar);
    for (const c of classificados) if (c.tipo === 'ADAPTADOR') c.familia = familiaDoItem(c);
    // vagas do catálogo de adaptadores (as famílias que a loja já trabalha), na rosca principal do móvel
    const roscasMovel = roscasDoMovel(movel.rosca);
    // (o móvel misto, como o de flanges, recebe as vagas dos terminais e dos adaptadores da linha)
    let vagas: VagaAdaptador[] = movel.conteudo === 'ADAPTADORES' || movel.conteudo === 'MISTO'
      ? vagasDoCatalogo(classificados).filter(v => !movel.exclusivo || !roscasMovel.length || roscasMovel.includes(roscaPrincipal(v.lados) ?? '')) : [];
    const foraDaqui: Array<{ idItem: number; nome: string; sku: string; motivo: string }> = [];
    // estante de bins com prateleira mista da mesma rosca: o volumoso fica na prateleira e o resto nos bins
    const par = await roscasDoPar(tenant, movel);
    // prateleira com par: o que a estante da linha guardou nos bins (itens e vagas); o resto da rosca do par vem para cá
    // (2026-12-21: a estante enche pela ordem dos modelos, vaga do topo antes de item de baixo)
    let naEstante: Set<string> | null = null, itensNaEstante: Set<number> | null = null;
    if (movel.tipo === 'PRATELEIRA' && par.length) {
      const [ests]: any = await pool.execute(
        `SELECT * FROM estoque_armazenagem_moveis WHERE tenant_id = ? AND situacao <> 'DESATIVADO' AND tipo = 'ESTANTE' AND conteudo = 'ADAPTADORES'`, [tenant]);
      for (const est of (ests as any[]).map(movelDaLinha)) {
        const delas = roscasDoMovel(est.rosca).filter(r => par.includes(r));
        if (!delas.length) continue;
        const x = await planejarMovel(tenant, est, null).catch(() => null);
        if (!x) continue;
        naEstante = naEstante ?? new Set(); itensNaEstante = itensNaEstante ?? new Set();
        for (const p of x.plano.posicoes) { if (p.vagaDescricao) naEstante.add(p.vagaDescricao); if (p.idItem) itensNaEstante.add(p.idItem); }
      }
    }
    // os outros móveis ativos: as linhas que têm prateleira de bitolas grandes e as que têm móvel próprio
    const [outrosBanco]: any = await pool.execute(
      `SELECT * FROM estoque_armazenagem_moveis WHERE tenant_id = ? AND situacao <> 'DESATIVADO' AND id_movel <> ? AND conteudo <> 'ROLAMENTOS'`, [tenant, movel.idMovel]);
    const outros = (outrosBanco as any[]).map(movelDaLinha);
    const grande = ehMovelDeBitolasGrandes(movel);
    const deTampoes = ehMovelDeTampoes(movel), existeTampoes = outros.some(ehMovelDeTampoes);
    const linhasGrandes = outros.filter(ehMovelDeBitolasGrandes).flatMap(o => roscasDoMovel(o.rosca));
    const semLinha = !roscasMovel.length;
    const linhasComMovel = (tipo: 'TERMINAL' | 'ADAPTADOR') => outros
      .filter(o => o.conteudo === 'MISTO' || o.conteudo === (tipo === 'TERMINAL' ? 'TERMINAIS' : 'ADAPTADORES')).flatMap(o => roscasDoMovel(o.rosca));
    const linhasT = linhasComMovel('TERMINAL'), linhasA = linhasComMovel('ADAPTADOR');
    // o banjo vai para o móvel de terminais sem rosca (linha pequena), se ele existir; senão fica na prateleira da linha
    const movelSemLinha = (o: MovelBanco) => !roscasDoMovel(o.rosca).length && !ehMovelDeTampoes(o) && (o.conteudo === 'TERMINAIS' || o.conteudo === 'MISTO');
    const existeSemLinha = outros.some(movelSemLinha);
    // móvel de bujões com rosca (2026-12-18: bujões e tampões + adaptadores NPT pequenos na mesma estante): os bujões
    // de todas as roscas e, da rosca dele, os adaptadores como num móvel comum
    type Peca = { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma; roscas: Array<{ rosca: string; dash: number | null }>; dashMangueira?: number | null; idItem?: number };
    // adaptador da rosca do par que não ficou nos bins da estante
    const sobrouItemDaEstante = (c: Peca) => movel.tipo === 'PRATELEIRA' && itensNaEstante !== null && c.tipo === 'ADAPTADOR'
      && c.idItem !== undefined && par.includes(roscaPrincipal(c.roscas) ?? '') && !itensNaEstante.has(c.idItem);
    const regraComum = (c: Peca) =>
      ficaPeloTampao(false, existeTampoes || deTampoes, c)
      && (ficaNoMovelDoPar(movel.tipo, par, c) || sobrouItemDaEstante(c)) && ficaPelaBitola(grande, linhasGrandes, c)
      && !(!semLinha && existeSemLinha && vaiParaOsBins(c))
      && (!semLinha || ficaNoMovelSemLinha(c.tipo === 'TERMINAL' ? linhasT : linhasA, c));
    const fica = (c: Peca) =>
      deTampoes ? ficaPeloTampao(true, false, c) || (!semLinha && regraComum(c)) : regraComum(c);
    const sobrouDaEstante = (v: VagaAdaptador) => naEstante !== null && par.includes(roscaPrincipal(v.lados) ?? '') && !naEstante.has(v.descricao);
    vagas = vagas.filter(v => {
      const c = { tipo: 'ADAPTADOR' as const, forma: v.forma, roscas: v.lados };
      return fica(c) || (sobrouDaEstante(v) && ficaPeloTampao(false, existeTampoes || deTampoes, c) && ficaPelaBitola(grande, linhasGrandes, c));
    });
    // móvel de terminais sem rosca (linha pequena): as vagas do catálogo do banjo (de todas as linhas) ficam reservadas nele
    if (movelSemLinha(movel)) {
      const temBanjo = new Set(classificados.filter(c => c.tipo === 'TERMINAL' && c.forma === 'BANJO').map(c => `${linhaDoTerminal(c)}|${c.dashMangueira}|${c.roscas[0]?.dash ?? ''}`));
      vagas = [...vagas, ...referenciasDaRosca(ROSCAS.join(',')).filter(r => r.forma === 'BANJO' && !temBanjo.has(`${r.rosca}|${r.dashMangueira}|${r.dashRosca}`))
        .map(r => ({ codigo: r.codigo, descricao: descricaoReferencia(r), familia: 'banjo', forma: r.forma, lados: [{ rosca: r.rosca, valor: '', dash: r.dashMangueira, ordem: 1 }] }))];
    }
    let entram = classificados.filter(c => {
      // (no móvel de bujões, o bujão de qualquer rosca)
      if (!aceitaItem(deTampoes && ehTampao(c) ? { ...movel, rosca: null } : movel, c).ok) return false;       // de outra rosca / conteúdo: nem aparece
      if (!fica(c)) return false;   // é do par, da prateleira de bitolas grandes (ou o contrário) ou de linha com móvel próprio   // é do par (fica na lista dele)
      const outro = (lugares.get(c.idItem) || []).find(l => l.idMovel !== movel.idMovel && l.montado);
      if (movel.situacao === 'MONTADO' && outro) { foraDaqui.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: `já está em ${outro.texto}` }); return false; }
      return true;
    });
    // estantes da mesma rosca em sequência: o que cabe nas anteriores (pela ordem do móvel) não entra nesta; o anexo
    // da mesma rosca fica com o que não coube em nenhuma estante
    let seguinte: string | null = null;
    if (movel.tipo === 'ESTANTE' || movel.tipo === 'ANEXO') {
      const sequencia = await estantesDaSequencia(tenant, movel);
      const antes = (a: MovelBanco) => a.tipo === 'ESTANTE' && (movel.tipo === 'ANEXO' || a.ordem < movel.ordem || (a.ordem === movel.ordem && a.idMovel < movel.idMovel));
      const anteriores = sequencia.filter(antes);
      if (movel.tipo === 'ESTANTE') seguinte = sequencia.find(a => a.idMovel !== movel.idMovel && !antes(a))?.nome ?? null;
      const grades = await Promise.all(anteriores.map(a => carregarPosicoes(a.idMovel)));
      const resto = restoDaSequencia(anteriores.map((a, i) => ({ movel: a, grade: grades[i].map(gradeSemVagas) })), entram, vagas);
      entram = resto.itens; vagas = resto.vagas;
    }
    // estante de bins com par: as peças da rosca do par entram pela ordem dos modelos enquanto couberem (o resto, na prateleira)
    // na grade, o móvel de bujões com rosca aceita o bujão de qualquer rosca (a escolha do que entra já foi feita acima)
    const regraGrade: MovelBanco = deTampoes && !semLinha ? { ...movel, rosca: null, exclusivo: false } : movel;
    if (movel.tipo === 'ESTANTE' && par.length) {
      const grade = posicoes.map(gradeSemVagas);
      // (o bujão/tampão no móvel deles não é cortado: todos ficam aqui, de qualquer bitola)
      const r = cortarPelaEstante(regraGrade, entram, grade, vagas, (lados, forma) => !(deTampoes && forma === 'TAMPAO') && par.includes(roscaPrincipal(lados) ?? ''));
      entram = r.itens; vagas = r.vagas;
    }
    // a vaga do catálogo de referência é refeita a cada montagem; a reservada à mão fica onde está
    // (na prateleira a gaveta some e nasce de novo; na estante a gaveta é física e volta a ficar livre)
    const existentes: PosicaoExistente[] = movel.tipo === 'ESTANTE' ? posicoes.map(gradeSemVagas) : posicoes.filter(p => !doCatalogo(p)).map(paraExistente);
    const fixas = existentes.filter(p => p.situacao === 'RESERVADA' || p.situacao === 'BLOQUEADA');
    if (movel.tipo === 'ESTANTE' && !existentes.length) throw new ErroArmazenagem('A estante ainda não tem gavetas: acrescente as linhas (quantas gavetas e de que modelo) antes de montar.');
    // bins nº 8 no pé da prateleira de uma linha (modelo de gaveta "Bin nº 8"): as peças grandes dela
    const [recs]: any = await pool.execute(`SELECT id_recipiente, nome FROM estoque_armazenagem_recipientes WHERE tenant_id = ? AND ativo = 1`, [tenant]);
    const nomeDoRecipiente = new Map<number, string>((recs as any[]).map(r => [Number(r.id_recipiente), String(r.nome)]));
    const bins8 = movel.tipo === 'PRATELEIRA' && !grande ? Number((recs as any[]).find(r => ehBin8(r.nome))?.id_recipiente) || null : null;
    const bin5 = movel.tipo === 'PRATELEIRA' && !grande ? Number((recs as any[]).find(r => ehBin5(r.nome))?.id_recipiente) || null : null;
    const torreGrande = movel.tipo === 'PRATELEIRA' && !grande ? Number((recs as any[]).find(r => ehGavetaGrande(r.nome))?.id_recipiente) || null : null;
    // a prateleira gera as gavetas: usa o modelo mais comum que ela já tem (fora os bins nº 8 do pé)
    const contagem = new Map<number, number>();
    for (const p of existentes) if (p.idRecipiente && p.idRecipiente !== bins8 && p.idRecipiente !== bin5 && p.idRecipiente !== torreGrande) contagem.set(p.idRecipiente, (contagem.get(p.idRecipiente) || 0) + 1);
    const recipientePadrao = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? idRecipienteBody;
    const plano: Plano = movel.tipo === 'ESTANTE' ? montarEstante(regraGrade, entram, existentes, vagas) : montarPrateleira(movel, entram, fixas, recipientePadrao,
        (movel.conteudo === 'TERMINAIS' || movel.conteudo === 'MISTO' ? referenciasDaRosca(movel.rosca) : [])
          .filter(r => fica({ tipo: 'TERMINAL', forma: r.forma, roscas: [{ rosca: r.rosca, dash: r.dashRosca }], dashMangueira: r.dashMangueira })), vagas, bins8, bin5, torreGrande);
    return { posicoes, itens, classificados, existentes, fixas, plano, foraDaqui, seguinte, nomeDoRecipiente };
};

/** Montar o móvel de rolamentos: caixa por código, níveis pelo arranjo do móvel. Igual ao dos terminais: prévia e, com
 *  aplicar, grava (estante: atualiza a grade; prateleira/anexo: refaz as gavetas) e leva o endereço para o estoque. */
const montarMovelRolamentos = async (tenant: number, operador: string, movel: MovelBanco, aplicar: boolean) => {
  const [posicoes, caixas, lugares] = await Promise.all([carregarPosicoes(movel.idMovel), carregarCaixas(tenant), lugaresDosItens(tenant, 'id_familia')]);
  const foraDaqui: Array<{ idItem: number; nome: string; sku: string; motivo: string }> = [];
  const entram = [...caixas.values()].filter(c => {
    const outro = (lugares.get(c.idFamilia) || []).find(l => l.idMovel !== movel.idMovel && l.montado);
    if (movel.situacao === 'MONTADO' && outro && serieAceita(movel, c)) {
      foraDaqui.push({ idItem: c.itens[0]?.idItem ?? 0, nome: c.familia, sku: c.itens.map(i => i.sku).join(' · '), motivo: `já está em ${outro.texto}` });
      return false;
    }
    return true;
  });
  const existentes: PosicaoExistente[] = posicoes.map(paraExistente);
  if (movel.tipo === 'ESTANTE' && !existentes.length) throw new ErroArmazenagem('A estante ainda não tem gavetas: acrescente as linhas (quantas gavetas e de que modelo) antes de montar.');
  const contagem = new Map<number, number>();
  for (const p of existentes) if (p.idRecipiente) contagem.set(p.idRecipiente, (contagem.get(p.idRecipiente) || 0) + 1);
  const recipientePadrao = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const plano = montarRolamentos(movel, entram, existentes, recipientePadrao);
  const antes = new Map(posicoes.filter(p => p.id_familia).map(p => [Number(p.id_familia), `${p.linha}.${p.coluna}.${p.andar}`]));
  const mudam = plano.posicoes.filter(p => p.idFamilia && antes.get(p.idFamilia) !== `${p.linha}.${p.coluna}.${p.andar}`).length;
  if (aplicar) {
    await emTransacao(async conn => {
      if (movel.tipo === 'ESTANTE') {
        for (const p of plano.posicoes) {
          await conn.execute(
            `UPDATE estoque_armazenagem_posicoes SET situacao = ?, id_item = NULL, id_familia = ?, dash = NULL, forma = NULL, vaga_descricao = NULL, operador = ?
             WHERE id_movel = ? AND linha = ? AND coluna = ? AND andar = ? AND situacao IN ('ITEM', 'LIVRE')`,
            [p.situacao, p.idFamilia, operador, movel.idMovel, p.linha, p.coluna, p.andar]);
        }
      } else {
        await conn.execute(`DELETE FROM estoque_armazenagem_posicoes WHERE id_movel = ? AND situacao IN ('ITEM', 'LIVRE')`, [movel.idMovel]);
        for (const p of plano.posicoes) {
          await conn.execute(
            `INSERT INTO estoque_armazenagem_posicoes (tenant_id, id_movel, linha, coluna, andar, id_recipiente, situacao, id_familia, operador)
             VALUES (?, ?, ?, ?, ?, ?, 'ITEM', ?, ?)`,
            [tenant, movel.idMovel, p.linha, p.coluna, p.andar, p.idRecipiente, p.idFamilia, operador]);
        }
      }
      await sincronizarEnderecos(conn, tenant, movel);
    });
  }
  return {
    aplicado: aplicar, mudam,
    posicoes: plano.posicoes.map(p => ({ ...p, item: p.idFamilia ? itemDaCaixa(caixas.get(p.idFamilia)) : null })),
    fixas: existentes.filter(p => p.situacao === 'RESERVADA' || p.situacao === 'BLOQUEADA'), linhas: plano.linhas, sobras: [...plano.sobras, ...foraDaqui],
  };
};

// ---------- gaveta ----------

/** PUT /api/estoque/armazenagem/moveis/:id/gaveta { linha, coluna, andar, situacao, idItem?, vagaDescricao?, dash?, forma?,
 *  capacidade?, idRecipiente? } — põe um item, reserva, libera ou bloqueia uma gaveta (cria a gaveta se não existir). */
export const salvarGaveta = async (req: Request, res: Response) => {
  const tenant = tenantDe(req), operador = operadorDe(req), b = req.body || {};
  try {
    const movel = await carregarMovel(tenant, Number(req.params.id));
    const [linha, coluna, andar] = [Math.trunc(Number(b.linha)), Math.trunc(Number(b.coluna)), Math.trunc(Number(b.andar) || 1)];
    if (!(linha >= 1 && coluna >= 1 && andar >= 1 && linha <= 99 && coluna <= 99 && andar <= 20)) throw new ErroArmazenagem('Lugar da gaveta inválido.');
    const situacao = String(b.situacao || 'LIVRE').toUpperCase() as SituacaoPosicao;
    if (!SITUACOES_POSICAO.includes(situacao)) throw new ErroArmazenagem('Situação da gaveta inválida.');
    let idItem: number | null = null, dash = b.dash === null || b.dash === undefined || b.dash === '' ? null : Math.trunc(Number(b.dash));
    let forma: Forma | null = b.forma && String(b.forma).toUpperCase() in FORMAS ? String(b.forma).toUpperCase() as Forma : null;
    const vaga = situacao === 'RESERVADA' ? String(b.vagaDescricao || '').trim().slice(0, 120) : '';
    if (situacao === 'RESERVADA' && !vaga) throw new ErroArmazenagem('Diga o que vai nesta vaga (ex.: NPT M/M 2 x 1.1/2 - a comprar).');
    let idFamilia: number | null = null;
    if (situacao === 'ITEM' && ehRolamentos(movel)) {
      idFamilia = Number(b.idFamilia) || null;
      if (!idFamilia) throw new ErroArmazenagem('Escolha o rolamento da caixa.');
      const caixa = (await carregarCaixas(tenant)).get(idFamilia);
      if (!caixa) throw new ErroArmazenagem('Rolamento não encontrado (a família precisa se chamar "Rolamento <código>" e ter item ativo).');
      if (!serieAceita(movel, caixa)) throw new ErroArmazenagem(`Este rolamento é da série ${caixa.leitura?.serie ?? '?'}, que não está nas séries deste móvel.`);
      dash = null; forma = null;
    } else if (situacao === 'ITEM') {
      idItem = Number(b.idItem) || null;
      if (!idItem) throw new ErroArmazenagem('Escolha o item da gaveta.');
      const itens = await carregarItens(tenant);
      const item = itens.get(idItem);
      if (item) {
        const c = classificar(item), ok = aceitaItem(movel, c);
        if (!ok.ok) throw new ErroArmazenagem(`Este item não pode ficar aqui: ${ok.motivo}.`);
        dash = dashNoMovel(movel, c); forma = c.forma;
      } else if (movel.exclusivo && movel.rosca) {
        throw new ErroArmazenagem('Este item não tem rosca/bitola no cadastro: não entra em móvel exclusivo.');
      }
    }
    const capacidade = b.capacidade === null || b.capacidade === undefined || b.capacidade === '' ? null : Math.max(0, Math.trunc(Number(b.capacidade)));
    const idRecipiente = Number(b.idRecipiente) > 0 ? Number(b.idRecipiente) : null;
    await emTransacao(async conn => {
      if (idFamilia) {
        // a caixa do código fica num lugar só por móvel; em móvel montado, também não em outro móvel montado
        await conn.execute(
          `UPDATE estoque_armazenagem_posicoes SET situacao = 'LIVRE', id_familia = NULL, operador = ?
           WHERE id_movel = ? AND id_familia = ? AND NOT (linha = ? AND coluna = ? AND andar = ?)`, [operador, movel.idMovel, idFamilia, linha, coluna, andar]);
        if (movel.situacao === 'MONTADO') {
          const [[outro]]: any = await conn.execute(
            `SELECT m.nome FROM estoque_armazenagem_posicoes p INNER JOIN estoque_armazenagem_moveis m ON m.id_movel = p.id_movel
             WHERE p.id_familia = ? AND p.situacao = 'ITEM' AND m.situacao = 'MONTADO' AND m.id_movel <> ? LIMIT 1`, [idFamilia, movel.idMovel]);
          if (outro) throw new ErroArmazenagem(`Este rolamento já está em ${outro.nome}: tire de lá antes.`);
        }
      }
      if (idItem) {
        // um item fica numa gaveta só por móvel; em móvel montado, também não pode estar em outro móvel montado
        await conn.execute(
          `UPDATE estoque_armazenagem_posicoes SET situacao = 'LIVRE', id_item = NULL, operador = ?
           WHERE id_movel = ? AND id_item = ? AND NOT (linha = ? AND coluna = ? AND andar = ?)`, [operador, movel.idMovel, idItem, linha, coluna, andar]);
        if (movel.situacao === 'MONTADO') {
          const [[outro]]: any = await conn.execute(
            `SELECT m.nome FROM estoque_armazenagem_posicoes p INNER JOIN estoque_armazenagem_moveis m ON m.id_movel = p.id_movel
             WHERE p.id_item = ? AND p.situacao = 'ITEM' AND m.situacao = 'MONTADO' AND m.id_movel <> ? LIMIT 1`, [idItem, movel.idMovel]);
          if (outro) throw new ErroArmazenagem(`Este item já está em ${outro.nome}: tire de lá antes.`);
        }
      }
      await conn.execute(
        `INSERT INTO estoque_armazenagem_posicoes (tenant_id, id_movel, linha, coluna, andar, dash, forma, id_recipiente, situacao, id_item, id_familia, vaga_descricao, capacidade, operador)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE dash = VALUES(dash), forma = VALUES(forma), id_recipiente = COALESCE(VALUES(id_recipiente), id_recipiente), situacao = VALUES(situacao),
           id_item = VALUES(id_item), id_familia = VALUES(id_familia), vaga_descricao = VALUES(vaga_descricao), capacidade = VALUES(capacidade), operador = VALUES(operador)`,
        [tenant, movel.idMovel, linha, coluna, andar, Number.isFinite(dash as number) ? dash : null, forma, idRecipiente, situacao, idItem, idFamilia, vaga || null, capacidade, operador]);
      await sincronizarEnderecos(conn, tenant, movel);
    });
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao salvar a gaveta.');
  }
};

/** DELETE /api/estoque/armazenagem/gavetas/:id — tira a gaveta do móvel (ex.: um andar da torre que não é mais usado). */
export const excluirGaveta = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[p]]: any = await pool.execute(`SELECT id_movel FROM estoque_armazenagem_posicoes WHERE id_posicao = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!p) throw new ErroArmazenagem('Gaveta não encontrada.', 404);
    const movel = await carregarMovel(tenant, Number(p.id_movel));
    await emTransacao(async conn => {
      await conn.execute(`DELETE FROM estoque_armazenagem_posicoes WHERE id_posicao = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
      await sincronizarEnderecos(conn, tenant, movel);
    });
    return res.json({ success: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao excluir a gaveta.');
  }
};

// ---------- modelos de gaveta ----------

const validarRecipiente = (b: any) => {
  const nome = String(b?.nome || '').trim().slice(0, 60);
  if (!nome) throw new ErroArmazenagem('Informe o nome do modelo (ex.: Marcon nº 3).');
  const tipo = String(b?.tipo || 'BIN').toUpperCase();
  if (!['BIN', 'GAVETA', 'CAIXA'].includes(tipo)) throw new ErroArmazenagem('Tipo inválido.');
  const mm = (v: unknown, campo: string) => {
    if (v === null || v === undefined || v === '') return null;
    const x = Math.round(Number(v));
    if (!(x > 0 && x <= 3000)) throw new ErroArmazenagem(`${campo}: em milímetros, de 1 a 3000.`);
    return x;
  };
  return {
    nome, tipo, largura: mm(b?.larguraMm, 'Largura'), profundidade: mm(b?.profundidadeMm, 'Profundidade'), altura: mm(b?.alturaMm, 'Altura'),
    observacao: String(b?.observacao || '').trim().slice(0, 255) || null, ativo: b?.ativo === undefined ? 1 : (b.ativo ? 1 : 0),
  };
};

/** POST /api/estoque/armazenagem/recipientes · PUT /api/estoque/armazenagem/recipientes/:id */
export const salvarRecipiente = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const r = validarRecipiente(req.body);
    const id = Number(req.params.id) || 0;
    if (id) {
      const [ok]: any = await pool.execute(
        `UPDATE estoque_armazenagem_recipientes SET nome = ?, tipo = ?, largura_mm = ?, profundidade_mm = ?, altura_mm = ?, observacao = ?, ativo = ?
         WHERE id_recipiente = ? AND tenant_id = ?`, [r.nome, r.tipo, r.largura, r.profundidade, r.altura, r.observacao, r.ativo, id, tenant]);
      if (!ok.affectedRows) throw new ErroArmazenagem('Modelo não encontrado.', 404);
      return res.json({ idRecipiente: id });
    }
    const [novo]: any = await pool.execute(
      `INSERT INTO estoque_armazenagem_recipientes (tenant_id, nome, tipo, largura_mm, profundidade_mm, altura_mm, observacao, ativo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, r.nome, r.tipo, r.largura, r.profundidade, r.altura, r.observacao, r.ativo]);
    return res.status(201).json({ idRecipiente: Number(novo.insertId) });
  } catch (e: any) {
    if (e?.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Já existe um modelo com esse nome.' });
    return responderErro(res, e, 'Erro ao salvar o modelo de gaveta.');
  }
};
