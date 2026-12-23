// Backup do banco: regras puras (sem banco nem disco). O arquivo é um .sql.gz que o phpMyAdmin importa (ou o mysql na
// linha de comando): apaga e recria cada tabela, insere as linhas e recria views, triggers e rotinas no fim.
// Combinado com o dono em 2026-12-23: backup na hora em que ele pedir (o notebook não fica sempre ligado), aviso
// quando passar de 7 dias, guardar 6 meses.
import { escape } from 'mysql2';

/** Dias de histórico guardados na pasta (6 meses); os 3 mais novos ficam sempre. */
export const DIAS_GUARDADOS = 180;
export const SEMPRE_GUARDAR = 3;
/** Sem backup há mais que isso: aviso na Central de Notificações. */
export const DIAS_AVISO = 7;
/** Linhas por INSERT (o arquivo fica menor e a importação mais rápida, sem passar do limite do phpMyAdmin). */
export const LINHAS_POR_INSERT = 200;
/** Última linha do arquivo: sem ela o backup ficou pela metade. */
export const FIM_DO_ARQUIVO = '-- fim do backup';

export class ErroBackup extends Error {
  constructor(mensagem: string, public status = 400) { super(mensagem); }
}

const dois = (n: number) => String(n).padStart(2, '0');

/** "erp-2026-12-23_1430.sql.gz" (hora local do computador). */
export const nomeDoArquivo = (d: Date) =>
  `erp-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}_${dois(d.getHours())}${dois(d.getMinutes())}.sql.gz`;

const PADRAO = /^erp-(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})\.sql\.gz$/;

/** Data do arquivo pelo nome (null = não é arquivo de backup do ERP). */
export const dataDoArquivo = (nome: string): Date | null => {
  const m = nome.match(PADRAO);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) : null;
};

/** Arquivos de backup com mais de DIAS_GUARDADOS dias; os SEMPRE_GUARDAR mais novos nunca saem. Outros arquivos da pasta não são tocados. */
export const arquivosParaApagar = (nomes: string[], agora: Date, dias = DIAS_GUARDADOS, manter = SEMPRE_GUARDAR) => {
  const backups = nomes.map(n => ({ n, d: dataDoArquivo(n) })).filter((x): x is { n: string; d: Date } => !!x.d)
    .sort((a, b) => b.d.getTime() - a.d.getTime());
  const limite = agora.getTime() - dias * 86400000;
  return backups.slice(manter).filter(x => x.d.getTime() < limite).map(x => x.n);
};

/** Dias inteiros desde o último backup (null = nunca). */
export const diasDesde = (ultimo: Date | null, agora: Date) =>
  ultimo ? Math.max(0, Math.floor((agora.getTime() - ultimo.getTime()) / 86400000)) : null;

/** Tira o "DEFINER=`usuario`@`host`" (na restauração o usuário do banco pode ser outro e o CREATE falharia). */
export const semDefiner = (sql: string) => sql.replace(/\s*DEFINER\s*=\s*`[^`]*`@`[^`]*`/gi, '');

/** Valor para o INSERT: o banco devolve tudo como texto (datas sem fuso, decimais exatos); binário vira X'..'. */
export const valorSql = (v: unknown) => {
  if (v === null || v === undefined) return 'NULL';
  if (Buffer.isBuffer(v)) return `X'${v.toString('hex')}'`;
  return escape(String(v));
};

const nomeSql = (n: string) => `\`${n.replace(/`/g, '``')}\``;

/** INSERTs da tabela, em blocos (colunas explícitas: as geradas ficam de fora, o banco recalcula). */
export const insertsDaTabela = (tabela: string, colunas: string[], linhas: unknown[][], porInsert = LINHAS_POR_INSERT): string[] => {
  const cab = `INSERT INTO ${nomeSql(tabela)} (${colunas.map(nomeSql).join(', ')}) VALUES\n`;
  const saida: string[] = [];
  for (let i = 0; i < linhas.length; i += porInsert) {
    saida.push(cab + linhas.slice(i, i + porInsert).map(l => `(${l.map(valorSql).join(', ')})`).join(',\n') + ';\n');
  }
  return saida;
};

export const cabecalho = (banco: string, quando: string, computador: string) => [
  `-- Backup do ERP · banco ${banco} · ${quando} · feito em ${computador}`,
  '-- Para restaurar: phpMyAdmin › Importar este arquivo (ou: mysql -u USUARIO -p BANCO < arquivo.sql).',
  '-- ATENÇÃO: apaga e recria todas as tabelas do banco onde for importado.',
  'SET NAMES utf8mb4;',
  "SET TIME_ZONE = '+00:00';",
  "SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';",
  'SET FOREIGN_KEY_CHECKS = 0;',
  'SET UNIQUE_CHECKS = 0;',
  '',
].join('\n');

export const rodape = () => ['SET UNIQUE_CHECKS = 1;', 'SET FOREIGN_KEY_CHECKS = 1;', FIM_DO_ARQUIVO, ''].join('\n');

/** Trigger e rotina têm ";" dentro: vão entre DELIMITER, que o phpMyAdmin e o mysql entendem. */
export const blocoComDelimitador = (sql: string) => `DELIMITER ;;\n${semDefiner(sql)};;\nDELIMITER ;\n`;

/** Ordem para criar as views: a que usa outra view vem depois dela (o CREATE falharia se a outra ainda não existisse). */
export const ordemDasViews = (criar: Map<string, string>): string[] => {
  const usa = (sql: string, outra: string) => new RegExp(`\`${outra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\``).test(sql);
  const feitas: string[] = [];
  const faltam = [...criar.keys()];
  while (faltam.length) {
    const i = faltam.findIndex(v => faltam.every(o => o === v || !usa(criar.get(v)!, o)));
    feitas.push(...faltam.splice(i < 0 ? 0 : i, 1));   // dependência circular: vai na ordem que estiver
  }
  return feitas;
};

/** Tamanho para a tela ("2,4 MB"). */
export const tamanhoLegivel = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
};
