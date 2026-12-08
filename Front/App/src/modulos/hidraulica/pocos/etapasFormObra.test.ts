import assert from 'assert';
import { etapasDoFormObra, faltaObrigatorio } from './etapasFormObra';
import type { ObraForm, Servico } from './obrasApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const SERVICOS = { PERFURACAO: 'Perfuração', INSTALACAO: 'Instalação da bomba' } as unknown as Record<Servico, string>;
const vazia: ObraForm = {
  idCliente: null, idPoco: null, servicos: ['PERFURACAO'], titulo: null, dataPrevisao: null, garantiaMeses: 12, metrosPrevistos: null,
  valorContratado: null, valorParcelado: null, valorMetroExcedente: null, valorSinal: null, sinalQuando: 'ANTES', observacao: null,
  escopo: null, prazoExecucaoDias: null, formaPagamento: null, validadeOrcamentoDias: null,
};
const base = { f: vazia, cliente: null as string | null, servicos: SERVICOS, modoPoco: 'DEPOIS' as const, nomePoco: null, novoPocoNome: null };

teste('formulário da obra em etapas: completa, resumo e o que falta', () => {
  const nova = etapasDoFormObra(base);
  assert.deepStrictEqual(nova.map(e => `${e.etapa}:${e.completa}`), ['CLIENTE:false', 'POCO:false', 'VALORES:false', 'PAGAMENTO:true', 'PDF:false', 'OUTROS:false']);
  assert.strictEqual(faltaObrigatorio(nova)?.etapa, 'CLIENTE', 'sem cliente não salva');
  // obra da Elevcom
  const elevcom = etapasDoFormObra({
    ...base, cliente: 'Elevcom', modoPoco: 'EXISTENTE', nomePoco: 'Poço de Elevcom',
    f: { ...vazia, idPoco: 11, servicos: ['PERFURACAO', 'INSTALACAO'], metrosPrevistos: 60, valorContratado: 18000, valorSinal: 10000 },
  });
  const r = Object.fromEntries(elevcom.map(e => [e.etapa, e.resumo]));
  assert.strictEqual(r.CLIENTE, 'Elevcom · Perfuração + Instalação da bomba');
  assert.strictEqual(r.POCO, 'Poço de Elevcom');
  assert.ok(r.VALORES!.startsWith('60 m · R$') && r.VALORES!.includes('18.000'));
  assert.ok(r.PAGAMENTO!.includes('sinal R$') && r.PAGAMENTO!.includes('garantia 12 meses'));
  assert.strictEqual(faltaObrigatorio(elevcom), null);
  // poço "já cadastrado" sem escolher: não está completa
  assert.strictEqual(etapasDoFormObra({ ...base, modoPoco: 'EXISTENTE' }).find(e => e.etapa === 'POCO')!.completa, false);
  // poço a perfurar: completa quando diz onde é a obra (e o resumo mostra o local)
  const perfurar = etapasDoFormObra({ ...base, localDepois: 'Estrada do Sítio, Itu' }).find(e => e.etapa === 'POCO')!;
  assert.deepStrictEqual([perfurar.completa, perfurar.resumo], [true, 'a perfurar · Estrada do Sítio, Itu']);
  assert.strictEqual(etapasDoFormObra(base).find(e => e.etapa === 'POCO')!.resumo, 'a perfurar (sem local)');
  // sem serviço também impede
  assert.strictEqual(faltaObrigatorio(etapasDoFormObra({ ...base, cliente: 'X', f: { ...vazia, servicos: [] } }))?.etapa, 'CLIENTE');
});
