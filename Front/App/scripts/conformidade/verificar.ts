// Verificador de conformidade das telas (rodar em Front/App):
//   npx tsx scripts/conformidade/verificar.ts                       resumo do sistema inteiro
//   npx tsx scripts/conformidade/verificar.ts src/areas/patrimonio  detalhe de uma tela ou pasta (o que mexemos)
//   npx tsx scripts/conformidade/verificar.ts --relatorio           grava docs/conformidade/pendencias.md
// Tudo de conformidade fica em docs/conformidade/ (README com o roteiro, regras.md, excecoes.json, pendencias.md).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Excecoes, excecoesSobrando, Pendencia, REGRAS, verificarArquivo } from './regras';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');                     // Front/App
const DOCS = path.resolve(RAIZ, '../../docs/conformidade');
const PASTAS = ['src/areas', 'src/modulos', 'src/app', 'src/shared/components', 'src/shared/formularios', 'src/shared/core'];
const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join('/');

const listar = (alvo: string): string[] => {
  const abs = path.resolve(RAIZ, alvo);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return /\.tsx$/.test(abs) ? [abs] : [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap(e => {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : listar(p);
    return /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [p] : [];
  });
};

const args = process.argv.slice(2);
const relatorio = args.includes('--relatorio');
const alvos = args.filter(a => !a.startsWith('--'));
const arquivos = [...new Set((alvos.length ? alvos : PASTAS).flatMap(listar))].sort();
if (!arquivos.length) { console.log('Nenhuma tela (.tsx) encontrada em', alvos.join(', ') || PASTAS.join(', ')); process.exit(1); }

const excecoes: Excecoes = JSON.parse(fs.readFileSync(path.join(DOCS, 'excecoes.json'), 'utf8'));
const textos: Record<string, string> = Object.fromEntries(arquivos.map(a => [rel(a), fs.readFileSync(a, 'utf8')]));
const pendencias: Pendencia[] = Object.entries(textos).flatMap(([arquivo, texto]) => verificarArquivo(arquivo, texto, excecoes));
const nExcecoes = Object.entries(excecoes).filter(([a]) => textos[a] !== undefined).reduce((s, [, r]) => s + Object.keys(r).length, 0);

if (alvos.length && !relatorio) {
  // detalhe: o que está fora em cada tela, com a linha e como corrigir
  console.log(`Conformidade de ${arquivos.length} tela(s) · ${pendencias.length} pendência(s) · ${nExcecoes} exceção(ões) registrada(s)\n`);
  for (const arquivo of Object.keys(textos)) {
    const doArquivo = pendencias.filter(p => p.arquivo === arquivo);
    const exc = excecoes[arquivo] || {};
    if (!doArquivo.length && !Object.keys(exc).length) continue;
    console.log(`■ ${arquivo}`);
    for (const p of doArquivo) {
      const r = REGRAS.find(x => x.codigo === p.regra)!;
      console.log(`  ✗ ${p.regra} — ${r.titulo}`);
      p.ocorrencias.slice(0, 5).forEach(o => console.log(`      linha ${o.linha}: ${o.trecho}`));
      if (p.ocorrencias.length > 5) console.log(`      ... e mais ${p.ocorrencias.length - 5}`);
      console.log(`      como corrigir: ${r.comoCorrigir}`);
    }
    for (const [c, motivo] of Object.entries(exc)) console.log(`  ○ ${c} (exceção): ${motivo}`);
    console.log('');
  }
  if (!pendencias.length) console.log('Tudo no padrão (ou com exceção registrada).');
} else {
  // resumo do sistema
  const porRegra = REGRAS.map(r => {
    const ps = pendencias.filter(p => p.regra === r.codigo);
    return { r, telas: ps.length, linhas: ps.reduce((s, p) => s + p.ocorrencias.length, 0) };
  });
  const porTela = Object.keys(textos).map(a => ({ a, ps: pendencias.filter(p => p.arquivo === a) })).filter(x => x.ps.length)
    .sort((x, y) => y.ps.length - x.ps.length || x.a.localeCompare(y.a));
  const linhas: string[] = [];
  linhas.push(`# Pendências de conformidade das telas`, '');
  linhas.push(`Gerado por \`npx tsx scripts/conformidade/verificar.ts --relatorio\` (Front/App). Roteiro e checklist: \`docs/conformidade/\` `
    + `(README.md, regras.md). Exceções: \`docs/conformidade/excecoes.json\`.`, '');
  linhas.push(`${arquivos.length} telas verificadas · ${porTela.length} com pendência · ${nExcecoes} exceção(ões) registrada(s)`, '');
  linhas.push('| Regra | Telas | Ocorrências |', '|---|---|---|');
  porRegra.forEach(x => linhas.push(`| ${x.r.codigo} — ${x.r.titulo} | ${x.telas} | ${x.linhas} |`));
  linhas.push('', '## Por tela', '');
  porTela.forEach(x => linhas.push(`- \`${x.a}\`: ${x.ps.map(p => `${p.regra} (${p.ocorrencias.length})`).join(', ')}`));
  const sobra = excecoesSobrando(excecoes, Object.fromEntries(Object.keys(excecoes).map(a => [a, textos[a] ?? (fs.existsSync(path.join(RAIZ, a)) ? fs.readFileSync(path.join(RAIZ, a), 'utf8') : undefined)]).filter(([, t]) => t !== undefined)) as Record<string, string>);
  if (sobra.length) {
    linhas.push('', '## Exceções que podem sair', '');
    sobra.forEach(s => linhas.push(`- \`${s.arquivo}\` · ${s.regra}: ${s.motivo}`));
  }
  const texto = linhas.join('\n') + '\n';
  if (relatorio) {
    const destino = path.join(DOCS, 'pendencias.md');
    fs.writeFileSync(destino, texto);
    console.log(`Relatório gravado em ${path.relative(process.cwd(), destino)}`);
  }
  console.log(texto.split('\n## Por tela')[0]);
  console.log(`Telas com mais pendências: ${porTela.slice(0, 8).map(x => `${x.a.replace(/^src\//, '')} (${x.ps.length})`).join(' · ')}`);
  console.log('\nDetalhe de uma tela: npx tsx scripts/conformidade/verificar.ts <arquivo ou pasta>');
}
