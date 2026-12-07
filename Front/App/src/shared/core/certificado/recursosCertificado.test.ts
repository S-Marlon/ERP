import assert from 'assert';
import { bloqueioDoRecurso, RECURSOS_CERTIFICADO, TEXTO_CERTIFICADO_NECESSARIO } from './recursosCertificado';

const teste = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

teste('bloqueio sem certificado e com a função ainda por fazer', () => {
  assert.strictEqual(bloqueioDoRecurso('XML_PELA_CHAVE', false)?.titulo, TEXTO_CERTIFICADO_NECESSARIO);
  assert.strictEqual(bloqueioDoRecurso('XML_PELA_CHAVE', true)?.titulo, 'Em desenvolvimento');
});

teste('plano sem códigos repetidos e com o que desenvolver', () => {
  const codigos = RECURSOS_CERTIFICADO.map(r => r.codigo);
  assert.strictEqual(new Set(codigos).size, codigos.length);
  assert.ok(RECURSOS_CERTIFICADO.every(r => r.desenvolver.length > 0 && r.resumo && r.onde && r.servico));
});
