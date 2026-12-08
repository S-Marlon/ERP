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

teste('chamada ao backend fora do cliente único', () => {
  const r = regra('CHAMADA_PELO_CLIENTE');
  assert.strictEqual(r.detectar("const x = await fetch(`${API_URL}/api/itens`);", 'a.tsx').length, 1);
  assert.strictEqual(r.detectar('const b = await (await fetch(dataUrl)).blob();\nawait pedir(url)', 'a.tsx').length, 0);
});

teste('tabela com paginação fixa', () => {
  const r = regra('TABELA_PAGINACAO_DO_SISTEMA');
  assert.strictEqual(r.detectar('<Table pagination={{ pageSize: 50, hideOnSinglePage: true }} />', 'a').length, 1);
  assert.strictEqual(r.detectar('<Table pagination={paginacao} />\n<Table pagination={false} />', 'a').length, 0);
});

teste('ícone sem dica', () => {
  const r = regra('ICONE_COM_DICA');
  assert.strictEqual(r.detectar('<Button icon={<ReloadOutlined />} onClick={carregar} />', 'a').length, 1);
  assert.strictEqual(r.detectar('<Tooltip title="Atualizar"><Button icon={<ReloadOutlined />} /></Tooltip>', 'a').length, 0);
  assert.strictEqual(r.detectar('<Button icon={<PlusOutlined />}>Novo bem</Button>', 'a').length, 0);
  assert.strictEqual(r.detectar('<Popconfirm title="Excluir?">\n  <Button danger icon={<DeleteOutlined />} />', 'a').length, 0);
});

teste('exceções da tela', () => {
  const texto = '<InputNumber />\nconsole.log(1)';
  assert.deepStrictEqual(verificarArquivo('t.tsx', texto).map(p => p.regra), ['CAMPO_DO_KIT', 'SEM_CONSOLE_LOG']);
  assert.deepStrictEqual(verificarArquivo('t.tsx', texto, { 't.tsx': { CAMPO_DO_KIT: 'motivo' } }).map(p => p.regra), ['SEM_CONSOLE_LOG']);
  const sobra = excecoesSobrando({ 't.tsx': { ANTD6: 'x', CAMPO_DO_KIT: 'y', EXCLUSAO_POR_NIVEL: 'manual', XPTO: '?' }, 'sumiu.tsx': { ANTD6: 'z' } }, { 't.tsx': texto });
  assert.deepStrictEqual(sobra.map(s => `${s.arquivo}:${s.regra}`), ['t.tsx:ANTD6', 't.tsx:XPTO', 'sumiu.tsx:ANTD6']);
});
