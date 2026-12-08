import assert from 'assert';
import { ErroApi, json, pedir } from './cliente';

const casos: Array<{ nome: string; f: () => Promise<void> }> = [];
const teste = (nome: string, f: () => Promise<void>) => casos.push({ nome, f });

// fetch falso: devolve o que cada teste definir
let resposta: () => Promise<Response>;
let ultimaUrl = '';
(globalThis as any).fetch = async (url: string) => { ultimaUrl = url; return resposta(); };
const responder = (status: number, corpo: unknown) => { resposta = async () => new Response(JSON.stringify(corpo), { status }); };

teste('devolve o JSON e completa o endereço do backend', async () => {
  responder(200, { ok: 1 });
  assert.deepStrictEqual(await pedir('/api/x'), { ok: 1 });
  assert.match(ultimaUrl, /^http.*\/api\/x$/);
});

teste('erro do backend vira ErroApi com a mensagem, o status e os detalhes', async () => {
  responder(409, { error: 'Já existe.', detalhes: { campo: 'nome' } });
  await assert.rejects(pedir('/api/x', undefined, 'padrão'), (e: any) => e instanceof ErroApi && e.message === 'Já existe.' && e.status === 409 && e.detalhes.campo === 'nome');
  responder(500, {});
  await assert.rejects(pedir('/api/x', undefined, 'Erro no patrimônio.'), /Erro no patrimônio\./);
});

teste('rota inexistente e sem conexão têm mensagem para o operador', async () => {
  responder(404, {});
  await assert.rejects(pedir('/api/x'), /reinicie o backend/);
  resposta = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(pedir('/api/x'), (e: any) => e instanceof ErroApi && e.status === 0 && /Sem conexão/.test(e.message));
});

teste('erro próprio da área (instanceof continua valendo)', async () => {
  class ErroInventario extends Error { constructor(m: string, public detalhes: any) { super(m); } }
  responder(403, { error: 'Senha incorreta.', detalhes: { codigo: 'X' } });
  await assert.rejects(pedir('/api/x', undefined, 'e', (m, _s, d) => new ErroInventario(m, d)), (e: any) => e instanceof ErroInventario && e.detalhes.codigo === 'X');
});

teste('a fábrica recebe a resposta inteira (campo além de detalhes)', async () => {
  responder(422, { error: 'Lote não passou no pente-fino.', analise: { aprovavel: false } });
  await assert.rejects(pedir('/api/x', undefined, 'e', (m, s, _d, corpo) => Object.assign(new ErroApi(m, s), { analise: corpo.analise })),
    (e: any) => e.status === 422 && e.analise.aprovavel === false);
});

teste('envio em JSON', async () => {
  const i = json('POST', { a: 1 });
  assert.strictEqual(i.method, 'POST');
  assert.strictEqual(i.body, '{"a":1}');
  assert.strictEqual(json('DELETE').body, undefined);
});

(async () => { for (const c of casos) { await c.f(); console.log(`${c.nome}: ok`); } })().catch(e => { console.error(e); process.exit(1); });
