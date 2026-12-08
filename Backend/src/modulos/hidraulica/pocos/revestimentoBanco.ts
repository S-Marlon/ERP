// Relatório técnico › revestimento em Materiais da obra (no banco): aplica o plano de revestimentoMateriais.ts dentro
// da transação que grava o relatório. O vínculo (chave → linha) vem sempre do que está gravado, nunca do navegador.
import { CAMPO_VINCULOS, consumoDosRevestimentos, LinhaVinculada, MaterialCadastro, planoRevestimentos } from './revestimentoMateriais';

const lerVinculos = (v: unknown): Record<string, number> => {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, id]) => Number(id) > 0).map(([k, id]) => [k, Number(id)]));
};

/** Devolve os dados com o vínculo atualizado (para gravar junto). Obra cancelada: não mexe nos materiais. */
export const sincronizarRevestimentos = async (
  conn: any, tenant: number, idObra: number, dados: any, anterior: any, situacao: string, operador: string,
): Promise<any> => {
  const vinculos = lerVinculos(anterior?.[CAMPO_VINCULOS]);
  if (situacao === 'CANCELADA') return { ...dados, [CAMPO_VINCULOS]: vinculos };

  const ids = [...new Set((Array.isArray(dados?.revestimentos) ? dados.revestimentos : []).map((l: any) => Number(l?.revIdMaterial)).filter((x: number) => x > 0))];
  const catalogo = new Map<number, MaterialCadastro & { custo: number }>();
  if (ids.length) {
    const [rows]: any = await conn.query(
      `SELECT id_material, nome, unidade, comprimento_m, custo FROM modulo_hidraulica_pocos_materiais WHERE tenant_id = ? AND id_material IN (?)`, [tenant, ids]);
    for (const m of rows) {
      catalogo.set(Number(m.id_material), { idMaterial: Number(m.id_material), nome: m.nome, unidade: m.unidade, comprimentoM: m.comprimento_m === null ? null : Number(m.comprimento_m), custo: Number(m.custo) || 0 });
    }
  }
  const consumo = consumoDosRevestimentos(dados, catalogo);

  const linhas = new Map<number, LinhaVinculada>();
  const idsLinhas = [...new Set(Object.values(vinculos))];
  if (idsLinhas.length) {
    const [rows]: any = await conn.query(
      `SELECT l.id_linha, l.id_material, a.situacao AS adicional_situacao FROM modulo_hidraulica_pocos_obras_materiais l
         LEFT JOIN modulo_hidraulica_pocos_adicionais a ON a.id_adicional = l.id_adicional
        WHERE l.tenant_id = ? AND l.id_obra = ? AND l.id_linha IN (?)`, [tenant, idObra, idsLinhas]);
    for (const l of rows) {
      linhas.set(Number(l.id_linha), {
        idLinha: Number(l.id_linha), idMaterial: l.id_material === null ? null : Number(l.id_material),
        cobradaAParte: ['PENDENTE', 'APROVADO'].includes(l.adicional_situacao),
      });
    }
  }

  const plano = planoRevestimentos(consumo, vinculos, linhas);
  const novos: Record<string, number> = {};
  for (const { idLinha, c } of plano.atualizar) {
    await conn.execute(
      `UPDATE modulo_hidraulica_pocos_obras_materiais SET qtd_prevista = ?, qtd_usada = ?, observacao = ?, operador = ? WHERE id_linha = ? AND tenant_id = ?`,
      [c.quantidade, c.quantidade, c.observacao, operador, idLinha, tenant]);
    novos[c.chave] = idLinha;
  }
  for (const c of plano.inserir) {
    const m = catalogo.get(c.idMaterial)!;
    const [ins]: any = await conn.execute(
      `INSERT INTO modulo_hidraulica_pocos_obras_materiais (tenant_id, id_obra, id_material, descricao, unidade, qtd_prevista, qtd_usada, custo_unitario, observacao, operador)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, idObra, m.idMaterial, m.nome.slice(0, 120), m.unidade, c.quantidade, c.quantidade, m.custo, c.observacao, operador]);
    novos[c.chave] = Number(ins.insertId);
  }
  if (plano.remover.length) {
    await conn.query(`DELETE FROM modulo_hidraulica_pocos_obras_materiais WHERE tenant_id = ? AND id_obra = ? AND id_linha IN (?)`, [tenant, idObra, plano.remover]);
  }
  return { ...dados, [CAMPO_VINCULOS]: novos };
};

/** Ids das linhas de material que vêm do revestimento do relatório (para a tela de Materiais avisar onde mudar). */
export const linhasDoRelatorio = (dadosRelatorio: any): Set<number> => new Set(Object.values(lerVinculos(dadosRelatorio?.[CAMPO_VINCULOS])));
