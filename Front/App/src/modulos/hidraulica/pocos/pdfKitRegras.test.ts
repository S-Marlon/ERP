import assert from 'assert';
import { ehContrato, mensagemKit, nomeArquivoKit, planejarCortes } from './pdfKitRegras';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('cortes das páginas', () => {
  // documento de 2,5 páginas (página = 100), linhas em branco a cada 7 px
  const branco = (y: number) => y % 7 === 0;
  const c = planejarCortes(250, 100, [], branco);
  assert.deepStrictEqual(c, [[0, 98], [98, 196], [196, 250]], JSON.stringify(c));
  // quebra de folha do documento vira corte obrigatório
  assert.deepStrictEqual(planejarCortes(250, 100, [60], branco)[0], [0, 60]);
  // sem linha em branco perto do fim: corta na altura da página
  assert.deepStrictEqual(planejarCortes(150, 100, [], () => false), [[0, 100], [100, 150]]);
  // cabe numa página: um corte só
  assert.deepStrictEqual(planejarCortes(80, 100, [], branco), [[0, 80]]);
  // quebra fora do documento é ignorada
  assert.deepStrictEqual(planejarCortes(80, 100, [0, 500], branco), [[0, 80]]);
});

teste('nome do arquivo e mensagem', () => {
  const dia = new Date(2026, 11, 2);
  assert.strictEqual(nomeArquivoKit(['Proposta comercial'], 'José da Silva', dia), 'Proposta comercial - Jose da Silva - 02-12-2026.pdf');
  assert.strictEqual(nomeArquivoKit(['Proposta comercial', 'Contrato'], '', dia), 'Kit de visita - 02-12-2026.pdf');
  assert.strictEqual(nomeArquivoKit(['Contrato'], 'Ana/Maria: "X"', dia), 'Contrato - AnaMaria X - 02-12-2026.pdf');
  const m = mensagemKit(['Proposta comercial'], 'José da Silva', 'MAC Poços');
  assert.ok(m.startsWith('Olá, José!') && m.includes('a proposta comercial da MAC Poços'));
  assert.ok(mensagemKit(['Proposta comercial', 'Contrato', 'Tabela de preços de referência'], null, null)
    .includes('os documentos: proposta comercial, contrato e tabela de preços de referência'));
});

teste('contrato pelo elemento, não pelo estilo', () => {
  const estilo = '<style>.pagina-contrato { page: contrato; }</style>';
  assert.strictEqual(ehContrato(`${estilo}<div class="compacta folha-unica">Proposta</div>`), false, 'proposta não é contrato');
  assert.strictEqual(ehContrato(`${estilo}<div class="pagina-contrato">Contrato</div>`), true);
});
