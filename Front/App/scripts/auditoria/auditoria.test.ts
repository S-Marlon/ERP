import assert from 'assert';
import { auditar, normalizarCorpo, resolver } from './auditoria';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('resolve import relativo com e sem extensão e index', () => {
  const existe = (p: string) => ['src/a/b.ts', 'src/c/index.tsx'].includes(p);
  assert.strictEqual(resolver('src/a/x.ts', './b', existe), 'src/a/b.ts');
  assert.strictEqual(resolver('src/a/x.ts', '../c', existe), 'src/c/index.tsx');
  assert.strictEqual(resolver('src/a/x.ts', 'antd', existe), null);
});

const brl = `const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });`;

const arquivos = {
  'src/main.tsx': `import { App } from './App';\nimport('./Tela');\nApp();`,
  'src/App.tsx': `import { usado, type Tipo } from './util';\nimport { usa } from './spread';\nimport * as tudo from './tudo';\n${brl}\nexport const App = () => usado(tudo);`,
  'src/util.ts': `export const usado = (x: unknown) => x;\nexport const morto = () => 1;\nexport const interno = () => 2;\nexport const usaInterno = () => interno();\nexport type Tipo = string;`,
  'src/tudo.ts': `export const a = 1;\nexport const b = 2;`,
  'src/spread.ts': `export const LISTA = [1, 2];\nexport const OUTRA = 3;\nexport const usa = (obj: Record<string, number>) => [...LISTA, obj.OUTRA];`,
  'src/Tela.tsx': `${brl}\nexport default function Tela() { return brl(1); }`,
  'src/Outra.tsx': `// ninguém importa\n${brl}\nexport const Outra = () => null;`,
  'src/util.test.ts': `import { usado } from './util';`,
};

teste('órfãos e exports sem uso', () => {
  const r = auditar(arquivos, [/src\/main\.tsx$/, /\.test\.ts$/]);
  assert.deepStrictEqual(r.orfaos, ['src/Outra.tsx']);
  const sem = r.exportsSemUso.map(e => `${e.arquivo}:${e.nome}:${e.morto ? 'morto' : 'interno'}`).sort();
  // morto: ninguém usa; interno: só o próprio arquivo usa (o "export" sobra); tipo importado conta como uso; namespace usa tudo
  // LISTA é usada com spread (...LISTA) = só interna; OUTRA só aparece como propriedade de outro objeto = morta
  assert.deepStrictEqual(sem, ['src/spread.ts:LISTA:interno', 'src/spread.ts:OUTRA:morto', 'src/util.ts:interno:interno', 'src/util.ts:morto:morto', 'src/util.ts:usaInterno:morto']);
});

teste('funções iguais em arquivos diferentes e mesmo nome', () => {
  const r = auditar(arquivos, [/src\/main\.tsx$/], { minimoCorpo: 40 });
  const brlRep = r.funcoesRepetidas.find(f => f.nomes.includes('brl'))!;
  assert.deepStrictEqual(brlRep.locais.map(l => l.arquivo).sort(), ['src/App.tsx', 'src/Outra.tsx', 'src/Tela.tsx']);
  assert.ok(r.mesmoNome.some(m => m.nome === 'brl' && m.locais.length === 3));
  assert.strictEqual(normalizarCorpo('(a) => /* x */ a + 1 // y\n'), '(a)=>a+1');
});

teste('blocos repetidos juntam as linhas seguidas', () => {
  const bloco = Array.from({ length: 14 }, (_, i) => `  const v${i} = calcular(${i}) + ajuste;`).join('\n');
  const r = auditar({
    'src/x.ts': `// x\n${bloco}\nconst so = 1;`,
    'src/y.ts': `const antes = 0;\nconst outra = 2;\n${bloco}`,
  }, [/src\//], { minimoBloco: 5 });
  assert.strictEqual(r.blocosRepetidos.length, 1);
  assert.deepStrictEqual(r.blocosRepetidos[0], { linhas: 14, a: { arquivo: 'src/x.ts', linha: 2 }, b: { arquivo: 'src/y.ts', linha: 3 } });
});
