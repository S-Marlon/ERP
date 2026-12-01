// Tags "1ª linha" e "2ª linha" dos rolamentos em dia com a linha da marca (Compras › Rolamentos › Marcas): o rolamento
// que entrou por nota ganha a tag da linha dele e o que mudou de linha sai da outra. Só mexe nos rolamentos e só se
// as tags existirem (apagadas, não são recriadas). Roda sozinho de tempos em tempos, ao mudar a linha de uma marca e
// ao abrir a tela 1ª x 2ª linha.
import pool from '../../../infra/db';

export const SLUG_PRIMEIRA = '1ª linha';
export const SLUG_SEGUNDA = '2ª linha';
const CODIGO_MODULO = 'TRANSMISSAO_ROLAMENTOS';
const INTERVALO_MS = 15 * 60 * 1000;

const subcategoriasDoModulo = async (tenant: number): Promise<number[]> => {
  const [[c]]: any = await pool.execute(`SELECT configuracao FROM modulo_transmissao_rolamentos_config WHERE tenant_id = ?`, [tenant]);
  if (!c) return [];
  const cfg = typeof c.configuracao === 'string' ? JSON.parse(c.configuracao) : c.configuracao || {};
  return (Object.values(cfg.subcategorias || {}) as unknown[]).map(Number).filter(n => Number.isInteger(n) && n > 0);
};

/** Acerta as tags de linha dos rolamentos do tenant; devolve quantos entraram e quantos saíram. */
export const sincronizarTagsLinha = async (tenant: number): Promise<{ incluidos: number; retirados: number }> => {
  const nada = { incluidos: 0, retirados: 0 };
  const subcategorias = await subcategoriasDoModulo(tenant);
  if (!subcategorias.length) return nada;
  const [tags]: any = await pool.query(
    `SELECT id_tag, slug FROM comercial_tags WHERE tenant_id = ? AND ativo = 1 AND slug IN (?)`, [tenant, [SLUG_PRIMEIRA, SLUG_SEGUNDA]]);
  const t1 = tags.find((t: any) => t.slug === SLUG_PRIMEIRA)?.id_tag ?? null;
  const t2 = tags.find((t: any) => t.slug === SLUG_SEGUNDA)?.id_tag ?? null;
  if (!t1 && !t2) return nada;

  // rolamentos ativos com a linha da marca
  const rolamentos = `
    FROM comercial_produtos_dados cpd
    INNER JOIN itens_core ic ON ic.id_item = cpd.id_item AND ic.tenant_id = cpd.tenant_id AND ic.status = 'ATIVO'
    INNER JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = cpd.tenant_id
    INNER JOIN modulo_transmissao_rolamentos_marcas mm ON mm.id_marca = cpd.id_marca AND mm.tenant_id = cpd.tenant_id
    WHERE cpd.tenant_id = ? AND f.categoria_id IN (?)`;
  const [ins]: any = await pool.query(
    `INSERT IGNORE INTO comercial_tags_itens (id_tag, id_item, tenant_id)
     SELECT IF(mm.linha = 2, ?, ?), cpd.id_item, cpd.tenant_id ${rolamentos} AND IF(mm.linha = 2, ?, ?) IS NOT NULL`,
    [t2, t1, tenant, subcategorias, t2, t1]);
  // rolamento na tag da outra linha (a marca mudou de linha): sai
  const [del]: any = await pool.query(
    `DELETE ti FROM comercial_tags_itens ti
     INNER JOIN comercial_produtos_dados cpd ON cpd.id_item = ti.id_item AND cpd.tenant_id = ti.tenant_id
     INNER JOIN comercial_familias f ON f.id = cpd.familia_id AND f.tenant_id = cpd.tenant_id
     INNER JOIN modulo_transmissao_rolamentos_marcas mm ON mm.id_marca = cpd.id_marca AND mm.tenant_id = cpd.tenant_id
     WHERE ti.tenant_id = ? AND f.categoria_id IN (?) AND ti.id_tag = IF(mm.linha = 2, ?, ?)`,
    [tenant, subcategorias, t1 ?? 0, t2 ?? 0]);
  return { incluidos: Number(ins.affectedRows) || 0, retirados: Number(del.affectedRows) || 0 };
};

/** Igual, sem derrubar quem chamou (tela, marca) se der erro. */
export const sincronizarTagsLinhaSemErro = async (tenant: number) => {
  try { return await sincronizarTagsLinha(tenant); } catch (e) { console.error('Rolamentos: erro ao acertar as tags de linha', e); return null; }
};

let iniciado = false;
/** Tarefa de fundo do módulo: acerta as tags dos tenants com o módulo ligado. */
export const iniciarTagsLinha = () => {
  if (iniciado) return;
  iniciado = true;
  const rodada = async () => {
    try {
      const [rows]: any = await pool.execute(`SELECT tenant_id FROM sistema_modulos WHERE codigo = ? AND ativo = 1`, [CODIGO_MODULO]);
      for (const r of rows) {
        const x = await sincronizarTagsLinha(Number(r.tenant_id));
        if (x.incluidos || x.retirados) console.log(`Rolamentos: tags de linha acertadas (tenant ${r.tenant_id}): +${x.incluidos} -${x.retirados}`);
      }
    } catch (e) { console.error('Rolamentos: erro na rodada das tags de linha', e); }
  };
  setTimeout(rodada, 60 * 1000);
  setInterval(rodada, INTERVALO_MS);
};
