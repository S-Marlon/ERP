import assert from 'assert';
import { localDaObra, relatorioComLocal, validarProfundidade, validarDatasObra, garantiaAte, lerGps, nomePadraoPoco, nomePadraoPocoSemDono, precisaFechamento, validarFechamento, lerServicos, podeIrPara, pocoDoRelatorio, relatorioInicial, validarCliente, validarObra, validarPoco } from './obras';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('obras de poços: obra e serviços', () => {
  const o = validarObra({ idCliente: 7, servicos: ['instalacao', 'PERFURACAO', 'instalacao'], metrosPrevistos: '120', valorContratado: '18000', garantiaMeses: 12 });
  assert.deepStrictEqual(o.servicos, ['PERFURACAO', 'INSTALACAO']);      // sem repetir, na ordem padrão
  assert.deepStrictEqual([o.metrosPrevistos, o.valorContratado, o.garantiaMeses, o.idPoco], [120, 18000, 12, null]);
  assert.deepStrictEqual([o.valorSinal, o.sinalQuando], [null, 'ANTES']);
  const s = validarObra({ idCliente: 7, servicos: ['PERFURACAO'], valorSinal: '5000', sinalQuando: 'no_ato' });
  assert.deepStrictEqual([s.valorSinal, s.sinalQuando], [5000, 'NO_ATO']);
  const orc = validarObra({ idCliente: 7, servicos: ['PERFURACAO'], escopo: '  Perfuração de 120 m\r\nRevestimento 6"  ', prazoExecucaoDias: '10', formaPagamento: '50% de sinal' });
  assert.deepStrictEqual([orc.escopo, orc.prazoExecucaoDias, orc.formaPagamento, orc.validadeOrcamentoDias], ['Perfuração de 120 m\nRevestimento 6"', 10, '50% de sinal', null]);
  assert.throws(() => validarObra({ idCliente: 7, servicos: ['PERFURACAO'], prazoExecucaoDias: 0 }), /1 a 365/);
  assert.deepStrictEqual(lerServicos('LIMPEZA, troca_bomba'), ['LIMPEZA', 'TROCA_BOMBA']);
  assert.throws(() => validarObra({ servicos: ['PERFURACAO'] }), /cliente/);
  // sem cliente só marcando: serviço para outra empresa (o nome dela é opcional; com cliente, não guarda contratante)
  const sem = validarObra({ semCliente: true, contratante: '  Perfuradora   Alfa ', servicos: ['PERFURACAO'] });
  assert.deepStrictEqual([sem.idCliente, sem.contratante], [null, 'Perfuradora Alfa']);
  assert.strictEqual(validarObra({ semCliente: true, servicos: ['LIMPEZA'] }).contratante, null);
  assert.strictEqual(validarObra({ idCliente: 7, contratante: 'Outra', servicos: ['LIMPEZA'] }).contratante, null);
  assert.throws(() => validarObra({ idCliente: 1, servicos: [] }), /ao menos um serviço/);
  assert.throws(() => validarObra({ idCliente: 1, servicos: ['VOAR'] }), /Serviço inválido/);
});

teste('obras de poços: passagens de situação', () => {
  assert.ok(podeIrPara('ORCAMENTO', 'AGUARDANDO_SINAL'));
  assert.ok(podeIrPara('AGUARDANDO_SINAL', 'EM_EXECUCAO'));
  assert.ok(podeIrPara('EM_EXECUCAO', 'CONCLUIDA'));
  assert.ok(!podeIrPara('ORCAMENTO', 'CONCLUIDA'));      // não conclui sem executar
  assert.ok(!podeIrPara('CONCLUIDA', 'CANCELADA'));
  assert.ok(podeIrPara('CANCELADA', 'ORCAMENTO'));
});

teste('obras de poços: ficha do poço e GPS', () => {
  assert.deepStrictEqual(lerGps('-23.550520, -46.633308'), { latitude: -23.55052, longitude: -46.633308 });
  assert.deepStrictEqual(lerGps('-23,5505; -46,6333'), { latitude: -23.5505, longitude: -46.6333 });
  assert.strictEqual(lerGps('rua tal'), null);
  // graus/minutos/segundos (com S/W ou S/O), vírgula decimal e link do Google Maps: o mesmo ponto
  for (const g of [`23°08'20.7"S 46°33'25.9"W`, `23º08'20.7"S 46º33'25.9"O`, '-23,139081 -46,557203', 'https://www.google.com/maps/@-23.139081,-46.557203,17z']) {
    const r = lerGps(g);
    assert.ok(r && Math.abs(r.latitude + 23.139081) < 1e-5 && Math.abs(r.longitude + 46.557203) < 1e-5, g);
  }
  assert.strictEqual(lerGps(`23°70'00"S 46°00'00"W`), null, 'minuto acima de 59');
  const p = validarPoco({ identificacao: ' Sítio  São José - poço 1 ', gps: '-23.05, -47.04', uf: 'sp', perfuradoPor: 'terceiro', profundidadeM: '150' });
  assert.deepStrictEqual([p.identificacao, p.latitude, p.longitude, p.uf, p.perfuradoPor, p.profundidadeM, p.situacao],
    ['Sítio São José - poço 1', -23.05, -47.04, 'SP', 'TERCEIRO', 150, 'ATIVO']);
  assert.strictEqual(validarPoco({}).identificacao, null, 'sem nome: sai automático ao gravar');
  assert.throws(() => validarPoco({ identificacao: 'P1', gps: 'sem número' }), /GPS/);
});

teste('obras de poços: relatório inicial e o que volta para o poço', () => {
  const r = relatorioInicial({ nome: 'José', telefone: '(54) 99123-4567' }, { cidade: 'Jundiaí', uf: 'SP', latitude: -23.1, longitude: -46.9 }, { metrosPrevistos: 120, valorContratado: 18000 });
  assert.deepStrictEqual([r.cliente, r.celular, r.cidade, r.localizacao, r.finMetrosContratados, r.finValorContratado], ['José', '(54) 99123-4567', 'Jundiaí', '-23.1, -46.9', 120, 18000]);
  const p = pocoDoRelatorio({ perfuracoes: [{ perfDe: 0, perfAte: 60 }, { perfDe: 60, perfAte: 132 }], vazaoAprox: 4500, bombaNivelEstatico: 18, bombaNivelDinamico: 62,
    tipoSolo: 'Cristalino', dtTermino: '2026-10-20', localizacao: '-23.1, -46.9', diametroInterno: 6 });
  assert.deepStrictEqual(p, { profundidadeM: 132, vazaoLh: 4500, nivelEstaticoM: 18, nivelDinamicoM: 62, tipoSolo: 'Cristalino', diametro: '6"', dataPerfuracao: '2026-10-20', latitude: -23.1, longitude: -46.9 });
  assert.deepStrictEqual(pocoDoRelatorio({}), {});
});

teste('obras de poços: qualificação do cliente', () => {
  const pf = validarCliente({ nome: 'José', documento: '123.456.789-01', rgIe: '12.345.678-9', estadoCivil: 'casado', profissao: 'agricultor', cep: '13250000', representante: 'x' });
  assert.deepStrictEqual([pf.tipoPessoa, pf.documento, pf.estadoCivil, pf.cep, pf.representante], ['PF', '12345678901', 'casado', '13250-000', null]);
  const pj = validarCliente({ nome: 'Fazenda Boa Vista Ltda', tipoPessoa: 'pj', documento: '12.345.678/0001-90', representante: 'Maria', representanteDocumento: '98765432100', estadoCivil: 'x' });
  assert.deepStrictEqual([pj.tipoPessoa, pj.representante, pj.representanteDocumento, pj.estadoCivil], ['PJ', 'Maria', '98765432100', null]);
  assert.throws(() => validarCliente({ nome: 'A', tipoPessoa: 'PJ', documento: '12345678901' }), /CNPJ tem 14/);
  assert.throws(() => validarCliente({ nome: 'A', documento: '12345678000190' }), /marque PJ/);
  assert.throws(() => validarCliente({ nome: 'A', cep: '1325' }), /CEP/);
});

teste('obras de poços: garantia', () => {
  assert.strictEqual(garantiaAte('2026-10-20', 12), '2027-10-20');
  assert.strictEqual(garantiaAte('2026-08-31', 6), '2027-02-28');
  assert.strictEqual(garantiaAte(null, 12), null);
});

teste('poço sem nome: "Poço de <cliente>" e depois #2', () => {
  assert.strictEqual(nomePadraoPoco('José  da Silva', []), 'Poço de José da Silva');
  assert.strictEqual(nomePadraoPoco('José da Silva', ['Poço de José da Silva']), 'Poço de José da Silva #2');
  assert.strictEqual(nomePadraoPoco('José da Silva', ['poço de josé da silva', 'Poço de José da Silva #2', 'Sítio']), 'Poço de José da Silva #3');
  assert.strictEqual(nomePadraoPoco('José da Silva', ['Poço de José da Silva #2']), 'Poço de José da Silva', 'o primeiro nome livre');
  assert.strictEqual(nomePadraoPoco(null, []), 'Poço de cliente');
  assert.ok(nomePadraoPoco('X'.repeat(200), []).length <= 94);
  assert.strictEqual(validarPoco({ identificacao: '', idProprietario: 5 }).identificacao, null);
  assert.strictEqual(validarPoco({ identificacao: '', cidade: 'Igaratá' }).identificacao, null, 'sem dono: nome pela cidade');
});

teste('fechamento do contrato: escrito ou informal', () => {
  const hoje = '2026-11-11';
  assert.deepStrictEqual(validarFechamento({ formaContrato: 'escrito' }, hoje), { formaContrato: 'ESCRITO', fechadoEm: hoje, combinadoComo: null });
  assert.strictEqual(validarFechamento({ formaContrato: 'INFORMAL', fechadoEm: '2026-09-10', combinadoComo: 'por WhatsApp com o João' }, hoje).fechadoEm, '2026-09-10');
  assert.throws(() => validarFechamento({ formaContrato: 'INFORMAL' }, hoje), /como foi combinado/);
  assert.throws(() => validarFechamento({}, hoje), /escrito/);
  assert.throws(() => validarFechamento({ formaContrato: 'ESCRITO', fechadoEm: '2026-12-01' }, hoje), /futuro/);
  assert.strictEqual(precisaFechamento('ORCAMENTO', 'AGUARDANDO_SINAL', null), true);
  assert.strictEqual(precisaFechamento('ORCAMENTO', 'EM_EXECUCAO', 'ESCRITO'), false);
  assert.strictEqual(precisaFechamento('ORCAMENTO', 'CANCELADA', null), false);
  assert.strictEqual(precisaFechamento('AGUARDANDO_SINAL', 'EM_EXECUCAO', null), false, 'obra antiga já fechada segue sem travar');
});

teste('poço sem dono: "Poço (<cidade>) #1", "#2"...', () => {
  assert.strictEqual(nomePadraoPocoSemDono('Igaratá', []), 'Poço (Igaratá) #1');
  assert.strictEqual(nomePadraoPocoSemDono(' Igaratá ', ['Poço (Igaratá) #1', 'poço (igaratá) #2', 'Poço (Atibaia) #1']), 'Poço (Igaratá) #3');
  assert.strictEqual(nomePadraoPocoSemDono('Atibaia', ['Poço (Igaratá) #1']), 'Poço (Atibaia) #1');
  assert.strictEqual(nomePadraoPocoSemDono(null, []), 'Poço (sem local) #1');
  assert.ok(nomePadraoPocoSemDono('X'.repeat(200), []).length <= 100);
});

teste('obras de poços: datas reais (obra já feita lançada depois)', () => {
  const hoje = '2026-12-02';
  assert.deepStrictEqual(validarDatasObra({ dataInicio: '2026-03-10', dataTermino: '2026-03-14' }, 'CONCLUIDA', hoje), { dataInicio: '2026-03-10', dataTermino: '2026-03-14' });
  assert.deepStrictEqual(validarDatasObra({ dataInicio: '2026-11-30' }, 'EM_EXECUCAO', hoje), { dataInicio: '2026-11-30', dataTermino: null });
  const falha = (b: any, s: any, trecho: string) => assert.throws(() => validarDatasObra(b, s, hoje), (e: any) => e.message.includes(trecho));
  falha({ dataInicio: '2026-12-10' }, 'EM_EXECUCAO', 'futuro');
  falha({ dataInicio: '2026-03-10', dataTermino: '2026-12-03' }, 'CONCLUIDA', 'futuro');
  falha({ dataInicio: '2026-03-14', dataTermino: '2026-03-10' }, 'CONCLUIDA', 'antes do início');
  falha({ dataInicio: '2026-03-10' }, 'CONCLUIDA', 'precisa da data de conclusão');
  falha({ dataInicio: '2026-03-10', dataTermino: '2026-03-12' }, 'EM_EXECUCAO', 'Só obra concluída');
  falha({ dataInicio: '2026-03-10' }, 'ORCAMENTO', 'Só obra iniciada');
  falha({ dataInicio: '10/03/2026' }, 'EM_EXECUCAO', 'data inválida');
});

teste('obras de poços: profundidade corrigida pela conferência', () => {
  assert.strictEqual(validarProfundidade('120,5'), 120.5);
  assert.strictEqual(validarProfundidade(60), 60);
  assert.throws(() => validarProfundidade(0), /1 a 2000/);
  assert.throws(() => validarProfundidade('abc'), /1 a 2000/);
});

teste('obras de poços: onde é a obra (poço criado ao concluir)', () => {
  const l = localDaObra({ endereco: ' Estrada  do Sítio, km 4 ', cidade: 'Itu', uf: 'sp', cep: '13.300-000', gps: '-23.26, -47.29' })!;
  assert.deepStrictEqual(l, { endereco: 'Estrada do Sítio, km 4', bairro: null, cidade: 'Itu', uf: 'SP', cep: '13300000', latitude: -23.26, longitude: -47.29 });
  assert.strictEqual(localDaObra(undefined), undefined, 'não veio = não mexe');
  assert.throws(() => localDaObra({ gps: 'perto da ponte' }), /latitude, longitude/);
  // vai para o relatório sem apagar o que ele já tem; o que ficou vazio sai
  const rel = relatorioComLocal({ cliente: 'Ana', profundidade: 80, bairro: 'Velho' }, l);
  assert.deepStrictEqual([rel.cliente, rel.profundidade, rel.cidade, rel.bairro, rel.localizacao], ['Ana', 80, 'Itu', undefined, '-23.26, -47.29']);
});
