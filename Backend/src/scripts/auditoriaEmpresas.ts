// Auditoria "uma empresa não vê a outra": chama TODAS as rotas GET sem parâmetro como se fosse outra empresa
// (cabeçalho x-tenant-id) e lista as que devolvem registros. Use uma empresa sem dados (ex.: a 2, Mac Poços, antes de
// receber os dados de poços): qualquer lista com linhas é vazamento ou é um cadastro global (conferir e anotar).
//
// Segurança: tudo roda numa transação desfeita no fim (o pool é trocado por uma conexão só) e o fetch para fora é
// bloqueado (nenhuma chamada ao ML, SEFAZ etc.). Só GET; rotas com :id ficam de fora.
//
// Rodar (em Backend/): npx ts-node src/scripts/auditoriaEmpresas.ts [empresa=2] [--tudo]
import express from 'express';
import http from 'http';
import pool from '../infra/db';

const empresa = Number(process.argv.find(a => /^\d+$/.test(a)) || 2);
const mostrarTudo = process.argv.includes('--tudo');

// ---------------------------------------------------------------- registra as rotas na montagem
type No = { usos: { caminho: string; filho: any }[]; gets: string[] };
const nos = new Map<any, No>();
const no = (r: any) => { if (!nos.has(r)) nos.set(r, { usos: [], gets: [] }); return nos.get(r)!; };
// Express 5 (pacote router): cada roteador herda de uma instância de Router, que herda de Router.prototype
const proto: any = Object.getPrototypeOf(Object.getPrototypeOf(express.Router()));
const usoOriginal = proto.use;
const getOriginal = proto.get;
proto.use = function (this: any, ...args: any[]) {
  const caminho = typeof args[0] === 'string' ? args[0] : '';
  for (const a of args) if (typeof a === 'function' && proto.isPrototypeOf(a)) no(this).usos.push({ caminho, filho: a });
  return usoOriginal.apply(this, args);
};
proto.get = function (this: any, ...args: any[]) {
  if (typeof args[0] === 'string') no(this).gets.push(args[0]);
  return getOriginal.apply(this, args);
};

const caminhos = (r: any, base = ''): string[] => {
  const n = nos.get(r);
  if (!n) return [];
  return [
    ...n.gets.map(g => (base + g).replace(/\/+/g, '/').replace(/(.)\/$/, '$1')),
    ...n.usos.flatMap(u => caminhos(u.filho, base + u.caminho)),
  ];
};

// ---------------------------------------------------------------- conta registros na resposta
const contar = (v: any, onde = '', saida: { onde: string; n: number }[] = []) => {
  if (Array.isArray(v)) {
    if (v.length && v.some(x => x && typeof x === 'object')) saida.push({ onde: onde || '(lista)', n: v.length });
    v.slice(0, 3).forEach(x => contar(x, onde + '[]', saida));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) contar(x, onde ? `${onde}.${k}` : k, saida);
  }
  return saida;
};

const pedirLocal = (porta: number, caminho: string) => new Promise<{ status: number; corpo: any }>((ok) => {
  const req = http.get({ host: '127.0.0.1', port: porta, path: '/api' + caminho, headers: { 'x-tenant-id': String(empresa) }, timeout: 20000 }, res => {
    let t = '';
    res.on('data', c => { t += c; });
    res.on('end', () => { let corpo: any = t; try { corpo = JSON.parse(t); } catch { /* não é JSON */ } ok({ status: res.statusCode || 0, corpo }); });
  });
  req.on('timeout', () => { req.destroy(); ok({ status: 0, corpo: 'tempo esgotado' }); });
  req.on('error', e => ok({ status: 0, corpo: String(e.message) }));
});

(async () => {
  // Uma conexão em transação no lugar do pool: nada do que rodar fica gravado
  const conn: any = await pool.getConnection();
  await conn.beginTransaction();
  const p: any = pool;
  const falsa = Object.assign(Object.create(conn), {
    beginTransaction: async () => undefined, commit: async () => undefined, rollback: async () => undefined, release: () => undefined,
  });
  p.getConnection = async () => falsa;
  p.execute = (...a: any[]) => conn.execute(...a);
  p.query = (...a: any[]) => conn.query(...a);
  (globalThis as any).fetch = async () => { throw new Error('auditoria: chamada externa bloqueada'); };

  const { default: rotas } = await import('../rotas');
  proto.use = usoOriginal; proto.get = getOriginal;
  const app = express();
  app.use(express.json());
  app.use('/api', rotas);
  const servidor = app.listen(0);
  const porta = (servidor.address() as any).port;

  const lista = [...new Set(caminhos(rotas))].filter(c => !c.includes(':') && !c.includes('*')).sort();
  console.log(`Empresa ${empresa} · ${lista.length} rotas GET sem parâmetro\n`);
  const comDados: string[] = [];
  for (const c of lista) {
    const r = await pedirLocal(porta, c);
    const achados = r.status === 200 ? contar(r.corpo) : [];
    if (achados.length) comDados.push(`${c}  →  ${achados.map(a => `${a.onde}: ${a.n}`).join(' · ')}`);
    else if (mostrarTudo) console.log(`   ${String(r.status).padEnd(4)} ${c}`);
  }
  console.log(comDados.length ? `Rotas que devolvem registros para a empresa ${empresa} (${comDados.length}):` : 'Nenhuma rota devolveu registros.');
  comDados.forEach(l => console.log('  ' + l));

  servidor.close();
  await conn.rollback();
  conn.release();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
