// Auditoria de código (débito técnico): regras puras, sem ler disco. Recebem { caminho: texto } e devolvem os achados.
//   - arquivos órfãos: ninguém importa (a partir das entradas: main.tsx/server.ts, testes e scripts)
//   - exports sem uso: exportado e não importado em lugar nenhum (e nem usado no próprio arquivo = código morto)
//   - funções repetidas: o mesmo corpo em arquivos diferentes (candidatas a ir para shared/)
//   - mesmo nome em vários arquivos: helpers redefinidos (brl, money, esc...) que deveriam ser um só
//   - blocos repetidos: trechos iguais de 10+ linhas (copiar e colar)
// O roteiro e como tratar cada achado ficam em docs/auditoria/README.md.
import ts from 'typescript';
import path from 'path';

export type Arquivos = Record<string, string>; // caminho com "/" → texto

const EXTENSOES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

/** Resolve um import relativo para um arquivo da lista (sem extensão, com .ts/.tsx ou index). */
export const resolver = (de: string, alvo: string, existe: (p: string) => boolean): string | null => {
  if (!alvo.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(de), alvo));
  for (const ext of EXTENSOES) if (existe(base + ext)) return base + ext;
  return null;
};

export interface InfoArquivo {
  imports: Array<{ de: string; nomes: string[] | '*' }>; // '*' = usa tudo (namespace, dinâmico, export *)
  exports: Array<{ nome: string; tipo: boolean; linha: number }>;
  declaracoes: Array<{ nome: string; corpo: string; linha: number }>;
}

const linhaDe = (sf: ts.SourceFile, pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
const temExport = (n: ts.Node) => !!ts.getModifiers(n as ts.HasModifiers)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
const temDefault = (n: ts.Node) => !!ts.getModifiers(n as ts.HasModifiers)?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword);
/** Corpo sem espaços e comentários, para comparar funções iguais escritas com formatação diferente. */
export const normalizarCorpo = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/\s+/g, '');

export const analisarArquivo = (caminho: string, texto: string): InfoArquivo => {
  const sf = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, caminho.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const info: InfoArquivo = { imports: [], exports: [], declaracoes: [] };
  const exp = (nome: string, tipo: boolean, n: ts.Node) => info.exports.push({ nome, tipo, linha: linhaDe(sf, n.getStart(sf)) });

  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      const c = st.importClause;
      const nomes: string[] = [];
      let tudo = false;
      if (c?.name) nomes.push('default');
      if (c?.namedBindings) {
        if (ts.isNamespaceImport(c.namedBindings)) tudo = true;
        else for (const e of c.namedBindings.elements) nomes.push((e.propertyName || e.name).text);
      }
      info.imports.push({ de: st.moduleSpecifier.text, nomes: tudo ? '*' : nomes });
    } else if (ts.isExportDeclaration(st)) {
      const de = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : null;
      if (st.exportClause && ts.isNamedExports(st.exportClause)) {
        for (const e of st.exportClause.elements) exp(e.name.text, st.isTypeOnly || e.isTypeOnly, e);
        if (de) info.imports.push({ de, nomes: st.exportClause.elements.map(e => (e.propertyName || e.name).text) });
      } else if (de) info.imports.push({ de, nomes: '*' });
    } else if (ts.isExportAssignment(st)) {
      exp('default', false, st);
    } else if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) {
      if (temExport(st)) exp(temDefault(st) ? 'default' : st.name?.text || 'default', false, st);
      if (st.name && ts.isFunctionDeclaration(st) && st.body) info.declaracoes.push({ nome: st.name.text, corpo: st.getText(sf).replace(/^export\s+(default\s+)?/, ''), linha: linhaDe(sf, st.getStart(sf)) });
    } else if (ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st) || ts.isEnumDeclaration(st)) {
      if (temExport(st)) exp(st.name.text, !ts.isEnumDeclaration(st), st);
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (!ts.isIdentifier(d.name)) continue;
        if (temExport(st)) exp(d.name.text, false, d);
        const ini = d.initializer;
        if (ini && (ts.isArrowFunction(ini) || ts.isFunctionExpression(ini))) {
          info.declaracoes.push({ nome: d.name.text, corpo: ini.getText(sf), linha: linhaDe(sf, d.getStart(sf)) });
        }
      }
    }
  }
  // import('./x') e lazy(() => import('./x')): usa o arquivo inteiro
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
      info.imports.push({ de: n.arguments[0].text, nomes: '*' });
    }
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
  return info;
};

export interface Achados {
  orfaos: string[];
  exportsSemUso: Array<{ arquivo: string; nome: string; linha: number; tipo: boolean; morto: boolean }>;
  funcoesRepetidas: Array<{ nomes: string[]; tamanho: number; locais: Array<{ arquivo: string; linha: number }> }>;
  mesmoNome: Array<{ nome: string; locais: Array<{ arquivo: string; linha: number }> }>;
  blocosRepetidos: Array<{ linhas: number; a: { arquivo: string; linha: number }; b: { arquivo: string; linha: number } }>;
}

/** Quantas vezes o identificador aparece no texto (fora a própria declaração = usado no arquivo). */
// x.nome (propriedade de outro objeto) não conta; ...nome (spread) conta
export const ocorrencias = (texto: string, nome: string) => (texto.match(new RegExp(`(?<![\\w$])(?<![^.]\\.)${nome.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')) || []).length;

const ehEntrada = (p: string, entradas: RegExp[]) => entradas.some(r => r.test(p));

/**
 * Roda as análises. "entradas" = arquivos que ninguém importa de propósito (main.tsx, server.ts, testes, scripts).
 * "minimoBloco" = linhas significativas iguais para contar como bloco repetido.
 */
export const auditar = (arquivos: Arquivos, entradas: RegExp[], opcoes: { minimoBloco?: number; minimoCorpo?: number; minimoMesmoNome?: number } = {}): Achados => {
  const minimoBloco = opcoes.minimoBloco ?? 10;
  const minimoCorpo = opcoes.minimoCorpo ?? 80;
  const minimoMesmoNome = opcoes.minimoMesmoNome ?? 3;
  const caminhos = Object.keys(arquivos).sort();
  const existe = (p: string) => p in arquivos;
  const info: Record<string, InfoArquivo> = Object.fromEntries(caminhos.map(c => [c, analisarArquivo(c, arquivos[c])]));

  // Grafo: quem importa quem e quais nomes
  const usados: Record<string, Set<string>> = Object.fromEntries(caminhos.map(c => [c, new Set<string>()]));
  const tudoUsado = new Set<string>();
  const arestas: Record<string, string[]> = Object.fromEntries(caminhos.map(c => [c, [] as string[]]));
  for (const c of caminhos) {
    for (const imp of info[c].imports) {
      const alvo = resolver(c, imp.de, existe);
      if (!alvo) continue;
      arestas[c].push(alvo);
      if (imp.nomes === '*') tudoUsado.add(alvo); else imp.nomes.forEach(n => usados[alvo].add(n));
    }
  }

  // Órfãos: não alcançados a partir das entradas
  const alcancado = new Set<string>();
  const pilha = caminhos.filter(c => ehEntrada(c, entradas));
  while (pilha.length) {
    const c = pilha.pop()!;
    if (alcancado.has(c)) continue;
    alcancado.add(c);
    pilha.push(...arestas[c]);
  }
  const orfaos = caminhos.filter(c => !alcancado.has(c));

  // Exports sem uso (só nos arquivos alcançados: órfão já aparece inteiro)
  const exportsSemUso: Achados['exportsSemUso'] = [];
  for (const c of caminhos) {
    if (!alcancado.has(c) || tudoUsado.has(c) || ehEntrada(c, entradas)) continue;
    for (const e of info[c].exports) {
      if (usados[c].has(e.nome)) continue;
      const morto = e.nome !== 'default' && ocorrencias(arquivos[c], e.nome) <= 1;
      exportsSemUso.push({ arquivo: c, nome: e.nome, linha: e.linha, tipo: e.tipo, morto });
    }
  }

  // Funções com o mesmo corpo em arquivos diferentes
  const porCorpo = new Map<string, Array<{ arquivo: string; linha: number; nome: string }>>();
  const porNome = new Map<string, Array<{ arquivo: string; linha: number }>>();
  for (const c of caminhos) {
    if (ehEntrada(c, entradas) && /\.test\.tsx?$/.test(c)) continue;
    for (const d of info[c].declaracoes) {
      const corpo = normalizarCorpo(d.corpo);
      if (corpo.length >= minimoCorpo) {
        const l = porCorpo.get(corpo) || [];
        l.push({ arquivo: c, linha: d.linha, nome: d.nome });
        porCorpo.set(corpo, l);
      }
      if (!/^[A-Z]/.test(d.nome) && !/^(use|handle|on)[A-Z]/.test(d.nome)) {
        const l = porNome.get(d.nome) || [];
        if (!l.some(x => x.arquivo === c)) l.push({ arquivo: c, linha: d.linha });
        porNome.set(d.nome, l);
      }
    }
  }
  const funcoesRepetidas = [...porCorpo.entries()]
    .filter(([, l]) => new Set(l.map(x => x.arquivo)).size > 1)
    .map(([corpo, l]) => ({ nomes: [...new Set(l.map(x => x.nome))], tamanho: corpo.length, locais: l.map(({ arquivo, linha }) => ({ arquivo, linha })) }))
    .sort((a, b) => b.locais.length - a.locais.length || b.tamanho - a.tamanho);
  const mesmoNome = [...porNome.entries()]
    .filter(([, l]) => l.length >= minimoMesmoNome)
    .map(([nome, locais]) => ({ nome, locais }))
    .sort((a, b) => b.locais.length - a.locais.length || a.nome.localeCompare(b.nome));

  // Blocos repetidos: janelas de N linhas significativas com o mesmo texto, em arquivos diferentes
  const significativas = (c: string) => arquivos[c].split('\n').map((t, i) => ({ t: t.trim().replace(/\s+/g, ' '), n: i + 1 }))
    .filter(({ t }) => t.length > 3 && !/^(import |export \{|\/\/|\*|\/\*)/.test(t) && !/^[\])};,<>/]+$/.test(t) && !/^<\/\w+>$/.test(t));
  const janelas = new Map<string, Array<{ arquivo: string; i: number }>>();
  const linhasDe: Record<string, Array<{ t: string; n: number }>> = {};
  for (const c of caminhos) {
    if (/\.test\.tsx?$/.test(c)) continue;
    const l = significativas(c);
    linhasDe[c] = l;
    for (let i = 0; i + minimoBloco <= l.length; i++) {
      const chave = l.slice(i, i + minimoBloco).map(x => x.t).join('\n');
      const lista = janelas.get(chave) || [];
      lista.push({ arquivo: c, i });
      janelas.set(chave, lista);
    }
  }
  // Junta janelas seguidas do mesmo par de arquivos num bloco só
  const pares = new Map<string, Array<[number, number]>>();
  for (const lista of janelas.values()) {
    if (lista.length < 2 || lista.length > 6) continue; // >6 = padrão comum (ex.: cabeçalho de tabela), não cópia
    for (let x = 0; x < lista.length; x++) for (let y = x + 1; y < lista.length; y++) {
      const [a, b] = [lista[x], lista[y]];
      if (a.arquivo === b.arquivo) continue;
      const chave = `${a.arquivo}|${b.arquivo}`;
      const l = pares.get(chave) || [];
      l.push([a.i, b.i]);
      pares.set(chave, l);
    }
  }
  const blocosRepetidos: Achados['blocosRepetidos'] = [];
  for (const [chave, l] of pares) {
    const [fa, fb] = chave.split('|');
    l.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    let ini = l[0];
    let ant = l[0];
    const fechar = () => blocosRepetidos.push({
      linhas: linhasDe[fa][ant[0] + minimoBloco - 1].n - linhasDe[fa][ini[0]].n + 1,
      a: { arquivo: fa, linha: linhasDe[fa][ini[0]].n }, b: { arquivo: fb, linha: linhasDe[fb][ini[1]].n },
    });
    for (const p of l.slice(1)) {
      if (p[0] === ant[0] + 1 && p[1] === ant[1] + 1) { ant = p; continue; }
      fechar();
      ini = p; ant = p;
    }
    fechar();
  }
  blocosRepetidos.sort((a, b) => b.linhas - a.linhas);

  return { orfaos, exportsSemUso, funcoesRepetidas, mesmoNome, blocosRepetidos };
};
