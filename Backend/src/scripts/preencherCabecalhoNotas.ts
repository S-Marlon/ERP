// Corrige as notas de entrada já registradas sem data de emissão e/ou série (a entrada de NF não gravava),
// lendo do XML guardado no próprio lote. Só completa o que está vazio; nada mais muda.
//   npx ts-node src/scripts/preencherCabecalhoNotas.ts            -> mostra o que faria
//   npx ts-node src/scripts/preencherCabecalhoNotas.ts --aplicar  -> grava
import pool from '../infra/db';
import { completarCabecalhoLote } from '../areas/compras/controllers/cabecalhoLote';
import { cabecalhoDoXml, dataEmissaoNfe } from '../areas/compras/staging/cabecalhoNfe';

(async () => {
  const aplicar = process.argv.includes('--aplicar');
  const [lotes]: any = await pool.query(
    `SELECT id, tenant_id, numero_nf, status, data_emissao, serie, xml_conteudo,
            JSON_UNQUOTE(JSON_EXTRACT(dados_nota_fiscal, '$.dataEmissao')) AS data_json
     FROM importacoes_lotes WHERE data_emissao IS NULL OR serie IS NULL ORDER BY id`);
  let comDado = 0;
  const semDado: string[] = [];
  for (const l of lotes) {
    const x = cabecalhoDoXml(l.xml_conteudo);
    const data = l.data_emissao ? null : x.dataEmissao ?? dataEmissaoNfe(l.data_json);
    const serie = l.serie ? null : x.serie;
    if (!data && !serie) { semDado.push(`lote ${l.id} (NF ${l.numero_nf || '?'}, ${l.status})`); continue; }
    comDado++;
    console.log(`lote ${l.id} NF ${l.numero_nf || '?'} (${l.status}): emissão ${data ?? '(mantém)'} · série ${serie ?? '(mantém)'}`);
    if (aplicar) await completarCabecalhoLote(pool, Number(l.id), Number(l.tenant_id));
  }
  console.log(`\n${lotes.length} nota(s) com campo vazio · ${comDado} ${aplicar ? 'corrigida(s)' : 'seriam corrigidas (rode com --aplicar para gravar)'}`);
  if (semDado.length) console.log(`Sem XML nem data para ler: ${semDado.join(', ')}`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
