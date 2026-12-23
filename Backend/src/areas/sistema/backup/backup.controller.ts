// Backup do banco (Configurações › Backup do banco). Roda no computador onde o backend está ligado: copia o banco
// inteiro (tabelas, views, triggers e rotinas) para um .sql.gz na pasta de backups deste computador, confere se o
// arquivo ficou completo, apaga os de mais de 6 meses e copia as fotos novas de Backend/uploads. O registro de cada
// backup fica em sistema_backups, para o aviso aparecer em qualquer computador. Regras puras em backup.ts.
import { Request, Response } from 'express';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import pool from '../../../infra/db';
import { operadorDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';
import { PASTA_UPLOADS } from '../../../infra/arquivos';
import {
  arquivosParaApagar, blocoComDelimitador, cabecalho, dataDoArquivo, DIAS_AVISO, DIAS_GUARDADOS, diasDesde, ErroBackup, FIM_DO_ARQUIVO,
  insertsDaTabela, nomeDoArquivo, ordemDasViews, rodape, semDefiner, tamanhoLegivel,
} from './backup';

/** Pasta dos backups neste computador (BACKUP_DIR no .env muda; depois vai para o servidor local de backups). */
export const pastaDeBackup = () => process.env.BACKUP_DIR || path.join(os.homedir(), 'Backups ERP');

let emAndamento = false;

const nomeSql = (n: string) => `\`${n.replace(/`/g, '``')}\``;

/** Grava no .gz respeitando o ritmo do disco. */
const escritor = (destino: string) => {
  const gz = zlib.createGzip({ level: 9 });
  const arquivo = fs.createWriteStream(destino);
  gz.pipe(arquivo);
  const terminou = new Promise<void>((ok, falha) => { arquivo.on('finish', () => ok()); arquivo.on('error', falha); gz.on('error', falha); });
  return {
    escrever: (s: string) => (gz.write(s) ? Promise.resolve() : new Promise<void>(ok => gz.once('drain', () => ok()))),
    fechar: async () => { gz.end(); await terminou; },
  };
};

/** Copia para destino as fotos novas ou mudadas (mesmo nome e tamanho = já copiada). */
const copiarNovos = (origem: string, destino: string): number => {
  if (!fs.existsSync(origem)) return 0;
  let copiados = 0;
  for (const nome of fs.readdirSync(origem)) {
    const de = path.join(origem, nome), para = path.join(destino, nome);
    const st = fs.statSync(de);
    if (st.isDirectory()) { copiados += copiarNovos(de, para); continue; }
    if (fs.existsSync(para) && fs.statSync(para).size === st.size) continue;
    fs.mkdirSync(destino, { recursive: true });
    fs.copyFileSync(de, para);
    copiados++;
  }
  return copiados;
};

const gerar = async (destino: string, computador: string) => {
  const conn = await pool.getConnection();
  const out = escritor(destino);
  const avisos: string[] = [];
  let tabelas = 0, linhas = 0;
  // TIMESTAMP sai em UTC (o arquivo também abre em UTC): não desloca o horário se restaurar num servidor com outro fuso.
  // A conexão volta ao pool depois: o fuso dela é devolvido no finally.
  const [[{ fuso }]]: any = await conn.query('SELECT @@session.time_zone AS fuso');
  try {
    await conn.query("SET time_zone = '+00:00'");
    const [[{ banco }]]: any = await conn.query('SELECT DATABASE() AS banco');
    const [lista]: any = await conn.query('SHOW FULL TABLES');
    const chave = Object.keys(lista[0] ?? {}).find(k => k !== 'Table_type') ?? '';
    const bases = lista.filter((t: any) => t.Table_type === 'BASE TABLE').map((t: any) => String(t[chave]));
    const views = lista.filter((t: any) => t.Table_type === 'VIEW').map((t: any) => String(t[chave]));
    const [cols]: any = await conn.query(
      `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS tipo, EXTRA AS extra FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`);
    await out.escrever(cabecalho(banco, new Date().toLocaleString('pt-BR'), computador));

    for (const t of bases) {
      const [[criar]]: any = await conn.query(`SHOW CREATE TABLE ${nomeSql(t)}`);
      await out.escrever(`\n-- Tabela ${t}\nDROP TABLE IF EXISTS ${nomeSql(t)};\n${criar['Create Table']};\n`);
      const daTabela = (cols as any[]).filter(c => c.t === t && !/GENERATED/i.test(String(c.extra)));
      const binarias = new Set(daTabela.filter(c => /blob|binary|bit|geometry/i.test(c.tipo)).map(c => String(c.c)));
      const nomes = daTabela.map(c => String(c.c));
      const [rows]: any = await conn.query({
        sql: `SELECT ${nomes.map(nomeSql).join(', ')} FROM ${nomeSql(t)}`, rowsAsArray: true,
        // tudo como texto: data sem fuso, decimal exato, JSON como veio; binário como bytes
        typeCast: (field: any, next: () => unknown) => (binarias.has(field.name) ? field.buffer() : field.string('utf8')),
      });
      for (const bloco of insertsDaTabela(t, nomes, rows)) await out.escrever(bloco);
      tabelas++; linhas += rows.length;
    }

    const criarViews = new Map<string, string>();
    for (const v of views) {
      const [[criar]]: any = await conn.query(`SHOW CREATE VIEW ${nomeSql(v)}`);
      criarViews.set(v, semDefiner(criar['Create View']));
    }
    for (const v of ordemDasViews(criarViews)) {
      await out.escrever(`\n-- View ${v}\nDROP VIEW IF EXISTS ${nomeSql(v)};\n${criarViews.get(v)};\n`);
    }

    const [triggers]: any = await conn.query('SHOW TRIGGERS');
    for (const tr of triggers) {
      const [[criar]]: any = await conn.query(`SHOW CREATE TRIGGER ${nomeSql(tr.Trigger)}`);
      await out.escrever(`\n-- Trigger ${tr.Trigger}\nDROP TRIGGER IF EXISTS ${nomeSql(tr.Trigger)};\n${blocoComDelimitador(criar['SQL Original Statement'])}`);
    }

    const [rotinas]: any = await conn.query(
      `SELECT ROUTINE_NAME AS nome, ROUTINE_TYPE AS tipo FROM INFORMATION_SCHEMA.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()`);
    for (const r of rotinas) {
      const tipo = r.tipo === 'FUNCTION' ? 'FUNCTION' : 'PROCEDURE';
      const [[criar]]: any = await conn.query(`SHOW CREATE ${tipo} ${nomeSql(r.nome)}`);
      const sql = criar[tipo === 'FUNCTION' ? 'Create Function' : 'Create Procedure'];
      // as 4 rotinas de hoje são do legado e o sistema não chama nenhuma (conferido em 2026-12-23)
      if (!sql) { avisos.push(`A rotina ${r.nome} ficou de fora: o usuário do banco não pode ler o código dela (o sistema não usa).`); continue; }
      await out.escrever(`\n-- ${tipo === 'FUNCTION' ? 'Função' : 'Procedimento'} ${r.nome}\nDROP ${tipo} IF EXISTS ${nomeSql(r.nome)};\n${blocoComDelimitador(sql)}`);
    }

    await out.escrever(rodape());
    await out.fechar();
    return { tabelas, linhas, views: views.length, triggers: triggers.length, rotinas: rotinas.length - avisos.length, avisos };
  } catch (e) {
    await out.fechar().catch(() => undefined);
    throw e;
  } finally {
    await conn.query('SET time_zone = ?', [fuso]).catch(() => undefined);
    conn.release();
  }
};

/** Lê o .gz inteiro de volta e confere a última linha: arquivo cortado não conta como backup. */
const conferir = (arquivo: string) => {
  const texto = zlib.gunzipSync(fs.readFileSync(arquivo)).toString('utf8');
  if (!texto.trimEnd().endsWith(FIM_DO_ARQUIVO)) throw new ErroBackup('O arquivo do backup ficou incompleto. Tente de novo.', 500);
};

const registrar = async (dados: (string | number | null)[]) => {
  try {
    await pool.execute(
      `INSERT INTO sistema_backups (arquivo, pasta, computador, tamanho_bytes, tabelas, linhas, fotos_copiadas, situacao, erro, operador, inicio, fim)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`, dados);
    return true;
  } catch (e: any) {
    if (e?.code === 'ER_NO_SUCH_TABLE') return false;   // script ainda não rodado: o backup vale, só não fica registrado no banco
    throw e;
  }
};

const arquivosLocais = (pasta: string) => (fs.existsSync(pasta) ? fs.readdirSync(pasta) : [])
  .map(n => ({ nome: n, data: dataDoArquivo(n) }))
  .filter((x): x is { nome: string; data: Date } => !!x.data)
  .sort((a, b) => b.data.getTime() - a.data.getTime())
  .map(x => {
    const bytes = fs.statSync(path.join(pasta, x.nome)).size;
    return { nome: x.nome, data: x.data, bytes, tamanho: tamanhoLegivel(bytes) };
  });

const dataBr = (d: Date) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** POST /api/sistema/backup → faz o backup agora (alguns minutos com o banco remoto). */
export const fazerBackup = async (req: Request, res: Response) => {
  if (emAndamento) return res.status(409).json({ error: 'Já há um backup em andamento neste computador. Espere terminar.' });
  emAndamento = true;
  const pasta = pastaDeBackup(), computador = os.hostname().slice(0, 60), operador = operadorDe(req);
  const inicio = new Date();
  const nome = nomeDoArquivo(inicio);
  const final = path.join(pasta, nome), parcial = `${final}.parcial`;
  const inicioSql = `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, '0')}-${String(inicio.getDate()).padStart(2, '0')} ${inicio.toTimeString().slice(0, 8)}`;
  try {
    fs.mkdirSync(pasta, { recursive: true });
    const r = await gerar(parcial, computador);
    conferir(parcial);
    fs.renameSync(parcial, final);
    const bytes = fs.statSync(final).size;
    let fotos = 0;
    try { fotos = copiarNovos(PASTA_UPLOADS, path.join(pasta, 'fotos')); } catch { r.avisos.push('As fotos não foram copiadas (pasta de fotos sem acesso).'); }
    const apagados = arquivosParaApagar(fs.readdirSync(pasta), new Date());
    for (const a of apagados) fs.unlinkSync(path.join(pasta, a));
    const registrado = await registrar([nome, pasta.slice(0, 255), computador, bytes, r.tabelas, r.linhas, fotos, 'OK', null, operador, inicioSql]);
    if (!registrado) r.avisos.push('O backup foi feito, mas não ficou registrado no banco: falta rodar o script da tabela sistema_backups.');
    return res.json({ arquivo: nome, pasta, tamanho: tamanhoLegivel(bytes), ...r, fotosCopiadas: fotos, apagados: apagados.length, segundos: Math.round((Date.now() - inicio.getTime()) / 1000) });
  } catch (e: any) {
    try { if (fs.existsSync(parcial)) fs.unlinkSync(parcial); } catch { /* fica o .parcial, não atrapalha */ }
    await registrar([nome, pasta.slice(0, 255), computador, null, null, null, null, 'ERRO', String(e?.message || e).slice(0, 255), operador, inicioSql]).catch(() => undefined);
    return responderErro(res, e, 'Erro ao fazer o backup.');
  } finally {
    emAndamento = false;
  }
};

/** GET /api/sistema/backup → último backup (de qualquer computador), a pasta e os arquivos deste computador. */
export const situacaoBackup = async (_req: Request, res: Response) => {
  try {
    const pasta = pastaDeBackup();
    const locais = arquivosLocais(pasta);
    let ultimo: { quando: string; dias: number; computador: string; operador: string; tamanho: string } | null = null;
    let registroNoBanco = true;
    try {
      const [[u]]: any = await pool.query(
        `SELECT DATE_FORMAT(fim, '%d/%m/%Y %H:%i') AS quando, TIMESTAMPDIFF(DAY, fim, NOW()) AS dias, computador, operador, tamanho_bytes
         FROM sistema_backups WHERE situacao = 'OK' ORDER BY fim DESC LIMIT 1`);
      if (u) ultimo = { quando: u.quando, dias: Number(u.dias), computador: u.computador, operador: u.operador, tamanho: tamanhoLegivel(Number(u.tamanho_bytes) || 0) };
    } catch (e: any) {
      if (e?.code !== 'ER_NO_SUCH_TABLE') throw e;
      registroNoBanco = false;
    }
    // sem registro no banco: vale o arquivo mais novo deste computador
    if (!ultimo && locais[0]) {
      ultimo = { quando: dataBr(locais[0].data), dias: diasDesde(locais[0].data, new Date()) ?? 0, computador: os.hostname(), operador: '', tamanho: locais[0].tamanho };
    }
    return res.json({
      pasta, computador: os.hostname(), emAndamento, registroNoBanco, diasAviso: DIAS_AVISO, diasGuardados: DIAS_GUARDADOS, ultimo,
      arquivos: locais.map(a => ({ nome: a.nome, quando: dataBr(a.data), tamanho: a.tamanho })),
    });
  } catch (e) {
    return responderErro(res, e, 'Erro ao consultar o backup.');
  }
};

/** POST /api/sistema/backup/abrir-pasta → abre a pasta no Windows Explorer deste computador. */
export const abrirPastaBackup = async (_req: Request, res: Response) => {
  try {
    if (process.platform !== 'win32') throw new ErroBackup('Abrir a pasta só funciona no Windows.');
    const pasta = pastaDeBackup();
    fs.mkdirSync(pasta, { recursive: true });
    spawn('explorer', [pasta], { detached: true, stdio: 'ignore' }).unref();
    return res.json({ ok: true });
  } catch (e) {
    return responderErro(res, e, 'Erro ao abrir a pasta.');
  }
};
