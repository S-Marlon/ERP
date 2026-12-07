// Cabeçalho da NF-e lido do XML: data de emissão e série, que o lote (importacoes_lotes) não gravava.
// A data fica na hora local da nota (o fuso do XML é descartado), como o operador vê na DANFE.

const tag = (xml: string, nome: string): string | null => {
  const m = new RegExp(`<${nome}>\s*([^<]+?)\s*</${nome}>`).exec(xml);
  return m ? m[1] : null;
};

/** "2025-11-15T08:37:58-03:00" (dhEmi, NF-e 3.10/4.00) ou "2025-11-15" (dEmi, NF-e 2.00) → "2025-11-15 08:37:58". */
export const dataEmissaoNfe = (texto: unknown): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(texto ?? '').trim());
  if (!m) return null;
  const [, a, me, d, h = '00', mi = '00', s = '00'] = m;
  const data = new Date(Date.UTC(+a, +me - 1, +d));
  if (data.getUTCFullYear() !== +a || data.getUTCMonth() !== +me - 1 || data.getUTCDate() !== +d) return null;
  if (+h > 23 || +mi > 59 || +s > 59) return null;
  return `${a}-${me}-${d} ${h}:${mi}:${s}`;
};

/** Data de emissão e série do XML da NF-e (a série é a do grupo <ide>, o primeiro <serie> do documento). */
export const cabecalhoDoXml = (xml: unknown): { dataEmissao: string | null; serie: string | null } => {
  const x = String(xml ?? '');
  if (!x) return { dataEmissao: null, serie: null };
  const ide = /<ide>([\s\S]*?)<\/ide>/.exec(x)?.[1] ?? x;
  const serie = tag(ide, 'serie');
  return {
    dataEmissao: dataEmissaoNfe(tag(ide, 'dhEmi') ?? tag(ide, 'dEmi')),
    serie: serie && /^\d{1,3}$/.test(serie) ? serie : null,
  };
};
