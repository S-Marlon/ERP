// Auditoria de código do ERP (rodar em Front/App):
//   npx tsx scripts/auditoria/auditar.ts               resumo no terminal (front e backend)
//   npx tsx scripts/auditoria/auditar.ts --relatorio   grava docs/auditoria/relatorio.md
// Roteiro e como tratar cada achado: docs/auditoria/README.md. Não corrige nada sozinho.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Achados, Arquivos, auditar } from './auditoria';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../../../..'); // raiz do projeto (ERP/)
const DOCS = path.join(RAIZ, 'docs/auditoria');

const ler = (base: string, pastas: string[]): Arquivos => {
  const saida: Arquivos = {};
  const andar = (abs: string) => {
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const p = path.join(abs, e.name);
      if (e.isDirectory()) { if (!['node_modules', 'dist', 'uploads'].includes(e.name)) andar(p); continue; }
      if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) saida[path.relative(RAIZ, p).split(path.sep).join('/')] = fs.readFileSync(p, 'utf8');
    }
  };
  for (const p of pastas) { const abs = path.join(RAIZ, base, p); if (fs.existsSync(abs)) andar(abs); }
  return saida;
};

interface Projeto { nome: string; arquivos: Arquivos; achados: Achados; padroes: Array<{ titulo: string; porque: string; locais: Array<{ arquivo: string; n: number }> }> }

/** Padrões que já têm um jeito único no sistema (kit) e ainda aparecem feitos à mão. */
const PADROES_FRONT: Array<{ titulo: string; porque: string; regex: RegExp; fora?: RegExp }> = [
  // Chamada ao backend sem o cliente único (endereço, erro e, no futuro, a sessão do login ficam só nele).
  // Não contam: o próprio cliente, endereço externo (ViaCEP) e leitura de imagem local (dataUrl/blob).
  { titulo: 'fetch fora do cliente HTTP (shared/api/cliente)', porque: 'cada cópia trata erro e endereço do seu jeito e o login vai precisar de um lugar só; o padrão é pedir/json do cliente, dentro do xApi.ts da área', regex: /\bfetch\((?!\s*(dataUrl|`https:\/\/viacep))/g, fora: /shared\/api\/cliente\.ts$/ },
  { titulo: 'formatação de dinheiro feita à mão', porque: 'cada tela tem seu "brl/money"; deveria haver um formatador só em shared/', regex: /toLocaleString\(['"]pt-BR['"],\s*\{\s*style:\s*['"]currency/g, fora: /^Front\/App\/src\/shared\// },
  // Só a janela em branco (montada pelo código); link de WhatsApp/mapa não conta
  { titulo: "impressão abrindo aba nova (window.open(''))", porque: 'esbarra no bloqueio de pop-up e deixa aba aberta; o padrão é imprimirHtml (shared/core/impressao/saida.ts). Documento para ver e salvar em PDF pode abrir aba', regex: /window\.open\(\s*(''|""|``)/g },
  { titulo: 'localStorage direto na tela', porque: 'preferência guardada sem tratar erro/valor velho; o padrão é ConfiguracoesContext ou um lerX/salvarX com validação', regex: /localStorage\.(getItem|setItem)\(/g, fora: /^Front\/App\/src\/shared\// },
  { titulo: 'console.log esquecido', porque: 'polui o console do navegador e pode mostrar dados', regex: /console\.log\(/g },
  { titulo: 'tipo any', porque: 'desliga a checagem do TypeScript; erro só aparece com o sistema rodando', regex: /:\s*any\b|as any\b|<any>/g },
];
const PADROES_BACK: typeof PADROES_FRONT = [
  { titulo: 'erro 500 genérico', porque: 'o operador vê "erro interno" sem saber o que fazer; o padrão é a classe ErroXxx com status e mensagem', regex: /res\.status\(500\)/g },
  { titulo: 'console.log esquecido', porque: 'polui o terminal do servidor', regex: /console\.log\(/g, fora: /\/scripts\/|server\.ts$|db\.ts$/ },
  { titulo: 'tipo any', porque: 'desliga a checagem do TypeScript; erro só aparece com o sistema rodando', regex: /:\s*any\b|as any\b|<any>/g },
];

const medirPadroes = (arquivos: Arquivos, padroes: typeof PADROES_FRONT) => padroes.map(p => ({
  titulo: p.titulo, porque: p.porque,
  locais: Object.entries(arquivos)
    .filter(([c]) => !/\.test\.tsx?$/.test(c) && !/\/scripts\//.test(c) && !(p.fora && p.fora.test(c)))
    .map(([arquivo, t]) => ({ arquivo, n: (t.match(p.regex) || []).length }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n),
}));

const front = ler('Front/App', ['src', 'scripts']);
const back = ler('Backend', ['src']);
const projetos: Projeto[] = [
  { nome: 'Front', arquivos: front, achados: auditar(front, [/^Front\/App\/src\/main\.tsx$/, /\.test\.tsx?$/, /^Front\/App\/scripts\//]), padroes: medirPadroes(front, PADROES_FRONT) },
  { nome: 'Backend', arquivos: back, achados: auditar(back, [/^Backend\/src\/server\.ts$/, /\.test\.ts$/, /^Backend\/src\/scripts\//]), padroes: medirPadroes(back, PADROES_BACK) },
];

const linhas = (t: string) => t.split('\n').length;
const soma = (l: Array<{ n: number }>) => l.reduce((s, x) => s + x.n, 0);

// ---------- terminal ----------
if (!process.argv.includes('--relatorio')) {
  for (const p of projetos) {
    const a = p.achados;
    console.log(`\n== ${p.nome}: ${Object.keys(p.arquivos).length} arquivos`);
    console.log(`  órfãos: ${a.orfaos.length} (${a.orfaos.reduce((s, c) => s + linhas(p.arquivos[c]), 0)} linhas)`);
    console.log(`  exports sem uso: ${a.exportsSemUso.length} (mortos: ${a.exportsSemUso.filter(e => e.morto).length})`);
    console.log(`  funções repetidas: ${a.funcoesRepetidas.length} grupos · mesmo nome em 3+ arquivos: ${a.mesmoNome.length}`);
    console.log(`  blocos repetidos: ${a.blocosRepetidos.length} (${a.blocosRepetidos.reduce((s, b) => s + b.linhas, 0)} linhas)`);
    for (const x of p.padroes) console.log(`  ${x.titulo}: ${soma(x.locais)} em ${x.locais.length} arquivos`);
  }
  console.log('\nRelatório completo: npx tsx scripts/auditoria/auditar.ts --relatorio');
  process.exit(0);
}

// ---------- relatório ----------
const link = (arquivo: string, linha?: number) => `[${arquivo.replace(/^(Front\/App|Backend)\//, '')}${linha ? `:${linha}` : ''}](../../${arquivo}${linha ? `#L${linha}` : ''})`;
const md: string[] = [];
md.push('# Auditoria de código: relatório', '',
  `Gerado por \`npx tsx scripts/auditoria/auditar.ts --relatorio\` (em Front/App) em ${new Date().toLocaleDateString('pt-BR')}.`,
  'Não editar à mão: rodar de novo. Como ler e tratar cada item: [README.md](README.md).', '');
md.push('## Resumo', '', '| | Front | Backend |', '|---|---|---|');
const [f, b] = projetos;
const linhaResumo = (rotulo: string, fn: (p: Projeto) => string) => md.push(`| ${rotulo} | ${fn(f)} | ${fn(b)} |`);
linhaResumo('Arquivos analisados', p => `${Object.keys(p.arquivos).length}`);
linhaResumo('Arquivos órfãos (ninguém usa)', p => `${p.achados.orfaos.length} (${p.achados.orfaos.reduce((s, c) => s + linhas(p.arquivos[c]), 0)} linhas)`);
linhaResumo('Exports mortos (nem o próprio arquivo usa)', p => `${p.achados.exportsSemUso.filter(e => e.morto).length}`);
linhaResumo('Exports que só o próprio arquivo usa', p => `${p.achados.exportsSemUso.filter(e => !e.morto).length}`);
linhaResumo('Funções iguais em arquivos diferentes', p => `${p.achados.funcoesRepetidas.length} grupos`);
linhaResumo('Mesmo nome de função em 3+ arquivos', p => `${p.achados.mesmoNome.length}`);
linhaResumo('Blocos copiados (10+ linhas)', p => `${p.achados.blocosRepetidos.length} (${p.achados.blocosRepetidos.reduce((s, x) => s + x.linhas, 0)} linhas)`);
for (const t of [...new Set(projetos.flatMap(p => p.padroes.map(x => x.titulo)))]) {
  linhaResumo(t, p => { const x = p.padroes.find(y => y.titulo === t); return x ? `${soma(x.locais)} em ${x.locais.length} arq.` : '—'; });
}
md.push('');

for (const p of projetos) {
  const a = p.achados;
  md.push(`## ${p.nome}`, '');
  md.push(`### Arquivos órfãos (${a.orfaos.length})`, '', 'Ninguém importa: código morto inteiro ou tela que saiu do menu. Conferir e apagar (o git guarda o histórico).', '');
  const porPasta = new Map<string, string[]>();
  for (const c of a.orfaos) { const d = path.posix.dirname(c); porPasta.set(d, [...(porPasta.get(d) || []), c]); }
  for (const [d, l] of [...porPasta].sort()) md.push(`- \`${d.replace(/^(Front\/App|Backend)\//, '')}/\`: ${l.map(c => `${link(c)} (${linhas(p.arquivos[c])})`).join(', ')}`);
  md.push('');

  md.push(`### Funções iguais em arquivos diferentes (${a.funcoesRepetidas.length})`, '', 'Mesmo código (sem contar espaços): uma vai para `shared/` (ou para a área) e as outras importam.', '');
  for (const g of a.funcoesRepetidas.slice(0, 60)) md.push(`- **${g.nomes.join(' / ')}** × ${g.locais.length}: ${g.locais.map(l => link(l.arquivo, l.linha)).join(', ')}`);
  if (a.funcoesRepetidas.length > 60) md.push(`- … e mais ${a.funcoesRepetidas.length - 60}`);
  md.push('');

  md.push(`### Mesmo nome de função em 3+ arquivos (${a.mesmoNome.length})`, '', 'Nem sempre é o mesmo código, mas costuma ser o mesmo helper reescrito (formatar dinheiro, data, escapar HTML...).', '');
  md.push('| Nome | Arquivos | Onde |', '|---|---|---|');
  for (const g of a.mesmoNome.slice(0, 50)) md.push(`| \`${g.nome}\` | ${g.locais.length} | ${g.locais.slice(0, 6).map(l => link(l.arquivo, l.linha)).join(', ')}${g.locais.length > 6 ? ' …' : ''} |`);
  md.push('');

  md.push(`### Blocos copiados (${a.blocosRepetidos.length})`, '', 'Trechos iguais de 10+ linhas em arquivos diferentes: candidato a componente ou função comum.', '');
  md.push('| Linhas | Original | Cópia |', '|---|---|---|');
  for (const x of a.blocosRepetidos.slice(0, 40)) md.push(`| ${x.linhas} | ${link(x.a.arquivo, x.a.linha)} | ${link(x.b.arquivo, x.b.linha)} |`);
  if (a.blocosRepetidos.length > 40) md.push(`| … | e mais ${a.blocosRepetidos.length - 40} | |`);
  md.push('');

  const mortos = a.exportsSemUso.filter(e => e.morto && !e.tipo);
  md.push(`### Exports mortos (${mortos.length} funções/constantes · ${a.exportsSemUso.filter(e => e.morto && e.tipo).length} tipos)`, '', 'Exportado e não usado em lugar nenhum, nem no próprio arquivo: dá para apagar.', '');
  const porArquivo = new Map<string, typeof mortos>();
  for (const e of mortos) porArquivo.set(e.arquivo, [...(porArquivo.get(e.arquivo) || []), e]);
  for (const [c, l] of [...porArquivo].sort((x, y) => y[1].length - x[1].length)) md.push(`- ${link(c)}: ${l.map(e => `\`${e.nome}\` (${e.linha})`).join(', ')}`);
  md.push('');

  md.push('### Padrões feitos à mão', '');
  for (const x of p.padroes) {
    md.push(`**${x.titulo}**: ${soma(x.locais)} em ${x.locais.length} arquivos. ${x.porque}.`, '');
    if (x.locais.length) md.push(x.locais.slice(0, 15).map(l => `${link(l.arquivo)} (${l.n})`).join(' · ') + (x.locais.length > 15 ? ` · … +${x.locais.length - 15}` : ''), '');
  }

  const grandes = Object.entries(p.arquivos).filter(([c]) => !/\.test\.tsx?$/.test(c)).map(([c, t]) => ({ c, n: linhas(t) })).filter(x => x.n >= 700).sort((x, y) => y.n - x.n);
  md.push(`### Arquivos grandes (700+ linhas: ${grandes.length})`, '', 'Difíceis de mexer sem quebrar; dividir em componentes/regras quando a tela for alterada.', '');
  md.push(grandes.map(x => `${link(x.c)} (${x.n})`).join(' · '), '');
}

fs.mkdirSync(DOCS, { recursive: true });
fs.writeFileSync(path.join(DOCS, 'relatorio.md'), md.join('\n'));
console.log(`Gravado docs/auditoria/relatorio.md`);
