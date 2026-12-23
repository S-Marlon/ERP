import assert from 'assert';
import { lerEmpresa, podeInativar } from './empresas';

const t = (nome: string, f: () => void) => { f(); console.log(`${nome}: ok`); };
const falha = (f: () => void, trecho: string) => assert.throws(f, (e: any) => String(e.message).includes(trecho));

t('lê a empresa: limpa espaços, CNPJ só números, padrões LOJA e ATIVA', () => {
  assert.deepEqual(lerEmpresa({ nome: '  JS   Poços ', cnpj: '11.222.333/0001-81' }),
    { nome: 'JS Poços', razaoSocial: null, cnpj: '11222333000181', pacote: 'LOJA', situacao: 'ATIVA' });
  assert.equal(lerEmpresa({ nome: 'Mac', pacote: 'servicos', situacao: 'inativa' }).pacote, 'SERVICOS');
});

t('recusa nome curto/longo, CNPJ errado e pacote ou situação desconhecidos', () => {
  falha(() => lerEmpresa({ nome: 'A' }), 'pelo menos 2');
  falha(() => lerEmpresa({ nome: 'x'.repeat(61) }), '60 letras');
  falha(() => lerEmpresa({ nome: 'Mac', cnpj: '11.222.333/0001-82' }), 'CNPJ inválido');
  falha(() => lerEmpresa({ nome: 'Mac', pacote: 'PDV' }), 'Pacote');
  falha(() => lerEmpresa({ nome: 'Mac', situacao: 'X' }), 'Situação');
});

t('inativar: nunca a aberta nem a última ativa', () => {
  falha(() => podeInativar(2, 2, 2), 'empresa aberta');
  falha(() => podeInativar(3, 1, 0), 'pelo menos uma');
  podeInativar(3, 1, 2);
});
