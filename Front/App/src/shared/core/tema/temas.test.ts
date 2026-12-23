import assert from 'assert';
import { TEMAS, temaDaEmpresa, temaPadraoDaEmpresa } from './temas';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };

t('padrão por empresa: Atimang vinho, Mac oceano, JS floresta, as outras giram', () => {
  assert.equal(temaPadraoDaEmpresa(1).id, 'VINHO');
  assert.equal(temaPadraoDaEmpresa(2).id, 'OCEANO');
  assert.equal(temaPadraoDaEmpresa(3).id, 'FLORESTA');
  assert.ok(TEMAS.includes(temaPadraoDaEmpresa(9)));
});

t('escolhido vale; vazio ou desconhecido cai no padrão da empresa', () => {
  assert.equal(temaDaEmpresa('ROXO', 1).id, 'ROXO');
  assert.equal(temaDaEmpresa('', 2).id, 'OCEANO');
  assert.equal(temaDaEmpresa('XYZ', 3).id, 'FLORESTA');
  assert.equal(new Set(TEMAS.map(x => x.id)).size, TEMAS.length, 'ids únicos');
});
