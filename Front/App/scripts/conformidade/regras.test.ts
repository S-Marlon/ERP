import assert from 'assert';
import { excecoesSobrando, REGRAS, verificarArquivo } from './regras';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const regra = (c: string) => REGRAS.find(r => r.codigo === c)!;

teste('envio de arquivo sem arrastar', () => {
  assert.strictEqual(regra('ARQUIVO_ARRASTAR').detectar('<Upload beforeUpload={x}>', 'a.tsx').length, 1);
  assert.strictEqual(regra('ARQUIVO_ARRASTAR').detectar('<Upload.Dragger>', 'a.tsx').length, 0);
  assert.strictEqual(regra('ARQUIVO_ARRASTAR').detectar('<Upload /> <SoltarXml />', 'a.tsx').length, 0);
});

teste('padrões detectados por linha', () => {
  assert.strictEqual(regra('CAMPO_DO_KIT').detectar('<InputNumber min={0} />\n<CampoDinheiro />', 'a').length, 1);
  assert.strictEqual(regra('ANTD6').detectar('<Modal destroyOnClose>\n<Card bordered={false}>\n<Divider orientation="left">\n<Table bordered />', 'a').length, 3);
  assert.strictEqual(regra('NAVEGAR_SEM_RECARREGAR').detectar("<Button href='/parceiros'>\n<a href=\"https://x\">\nhref={n.urlDanfe}", 'a').length, 1);
  assert.strictEqual(regra('CONFIRMACAO_DO_SISTEMA').detectar("if (confirm('x'))\nModal.confirm({})\nimport Swal from 'sweetalert2';", 'a').length, 2);
  assert.strictEqual(regra('ENDERECO_DO_BACKEND').detectar("fetch('http://localhost:3001/api')", 'src/x.tsx').length, 1);
  assert.strictEqual(regra('ENDERECO_DO_BACKEND').detectar("'http://localhost:3001'", 'src/shared/api/config.ts').length, 0);
});

teste('exceções da tela', () => {
  const texto = '<InputNumber />\nconsole.log(1)';
  assert.deepStrictEqual(verificarArquivo('t.tsx', texto).map(p => p.regra), ['CAMPO_DO_KIT', 'SEM_CONSOLE_LOG']);
  assert.deepStrictEqual(verificarArquivo('t.tsx', texto, { 't.tsx': { CAMPO_DO_KIT: 'motivo' } }).map(p => p.regra), ['SEM_CONSOLE_LOG']);
  const sobra = excecoesSobrando({ 't.tsx': { ANTD6: 'x', CAMPO_DO_KIT: 'y', ICONE_COM_DICA: 'manual', XPTO: '?' }, 'sumiu.tsx': { ANTD6: 'z' } }, { 't.tsx': texto });
  assert.deepStrictEqual(sobra.map(s => `${s.arquivo}:${s.regra}`), ['t.tsx:ANTD6', 't.tsx:XPTO', 'sumiu.tsx:ANTD6']);
});
