// Completa data de emissão e série do lote (importacoes_lotes) a partir do XML guardado nele; o que já está gravado
// não muda. Usado na entrada de NF e no script que corrige as notas antigas (scripts/preencherCabecalhoNotas.ts).
import { cabecalhoDoXml, dataEmissaoNfe } from '../staging/cabecalhoNfe';

type Executor = { execute: (sql: string, params?: any[]) => Promise<any> };

/** Devolve o que foi preenchido (ou null se não havia nada a completar). */
export const completarCabecalhoLote = async (db: Executor, loteId: number, tenant: number) => {
  const [[l]]: any = await db.execute(
    `SELECT xml_conteudo, JSON_UNQUOTE(JSON_EXTRACT(dados_nota_fiscal, '$.dataEmissao')) AS data_json, data_emissao, serie
     FROM importacoes_lotes WHERE id = ? AND tenant_id = ? AND (data_emissao IS NULL OR serie IS NULL)`, [loteId, tenant]);
  if (!l) return null;
  const x = cabecalhoDoXml(l.xml_conteudo);
  const dataEmissao = l.data_emissao ? null : x.dataEmissao ?? dataEmissaoNfe(l.data_json);
  const serie = l.serie ? null : x.serie;
  if (!dataEmissao && !serie) return null;
  await db.execute(
    `UPDATE importacoes_lotes SET data_emissao = COALESCE(data_emissao, ?), serie = COALESCE(serie, ?) WHERE id = ? AND tenant_id = ?`,
    [dataEmissao, serie, loteId, tenant]);
  return { dataEmissao, serie };
};
