import assert from 'assert';
import type { ConfigProcesso, DocumentoObra } from './obrasApi';
import { CAMPOS_DO_MODELO, camposDoModelo, comPadroes, espacoDasSecoes, htmlEmBranco, juntarPaginas, MODELOS_BRANCO, PADRAO_PROPOSTA, semImpressao, valoresAutorizacaoDaObra } from './documentosEmBranco';
import { camposVazios, campoDe, destaquePrevia } from './camposKit';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

const empresa = {
  empresaNome: 'Mac Poços', empresaDocumento: '65860414000136', empresaTelefone: '11999935060', empresaWhatsapp: null, empresaEmail: null,
  empresaEndereco: 'R. dos Faveiros, 1125, Atibaia/SP', logo: null, textoGarantia: null, formaPagamentoPadrao: null, validadeOrcamentoDias: 15,
  linkAvaliacao: null, msgAvaliacao: '', msgRevisao: '', respostaLeadMin: 60, orcamentoHoras: 24, avaliacaoDias: 7, revisaoMeses: 11, horaAbre: '08:00',
  horaFecha: '18:00', sabadoFecha: null, configurado: true, modeloContrato: null, modeloAditivo: null, foroCidade: 'Atibaia', responsavelTecnico: null,
  registroTecnico: null, usaMonitoramento: false, usaMapa: false, empresaRepresentante: 'José M. Santos', empresaRepresentanteCpf: '12057232859',
} as ConfigProcesso;

teste('modelos em branco do kit de visita', () => {
  for (const m of MODELOS_BRANCO) {
    const h = htmlEmBranco(m.id, empresa, null);
    assert.ok(h.startsWith('<!doctype html>') && h.includes('Mac Poços'), m.id);
    assert.ok(!/\{[a-z_]+\}/.test(h) && !h.includes('⟦'), `${m.id}: nenhum campo sobrando`);
    // todo campo do formulário existe
    for (const g of CAMPOS_DO_MODELO[m.id]) for (const k of g.chaves) assert.ok(campoDe(k), `${m.id}: campo ${k}`);
  }
  const fb = htmlEmBranco('FICHA', empresa, null);
  assert.ok(fb.includes('Ficha de campo da perfuração') && fb.includes('Recuperação') && /data-campo="rev_material_3"/.test(fb), 'ficha de campo em branco');
  const p = htmlEmBranco('PROPOSTA', empresa, null);
  assert.ok(p.includes('Metragem base') && /R\$\s280,00/.test(p), 'excedente de referência da planilha');
  // metro excedente em destaque: padrão R$ 280 (em branco também) e editável
  assert.ok(/class="destaque-valor"><span class="cp" data-campo="valor_excedente"><b>R\$\s280,00<\/b><\/span> <b>por metro<\/b>/.test(p), 'padrão 280 em negrito');
  const outro = htmlEmBranco('PROPOSTA', empresa, null, { valor_excedente: 320 });
  assert.ok(/<b>R\$\s320,00<\/b><\/span> <b>por metro/.test(outro) && !/R\$\s280,00/.test(outro), 'valor digitado');
  assert.strictEqual(camposVazios(['valor_excedente'], comPadroes('PROPOSTA', {}) || {}), 0, 'padrão não conta como faltando');
  assert.strictEqual(comPadroes('CONTRATO', null), null, 'o contrato não ganha o padrão');
  assert.ok(!p.includes('opção B') && !/R\$\s18\.000,00/.test(p), 'uma opção só, em branco');
  const t = htmlEmBranco('TABELA', empresa, null);
  assert.ok(t.includes('rocha consolidada (40 a 60 m)') && t.includes('class="pill">Incluso') && /R\$\s1\.800,00/.test(t));
  const c = htmlEmBranco('CONTRATO', empresa, null);
  assert.ok(c.includes('CLÁUSULA 11ª – DO FORO') && c.includes('Comarca de Atibaia') && c.includes('neste ato representada por José M. Santos, CPF nº 120.572.328-59'));
  assert.ok(htmlEmBranco('AUTORIZACAO', empresa, null).includes('obrigação de meio'));
  const sv = htmlEmBranco('SERVICO', empresa, null);
  assert.ok(sv.includes('Autorização de serviço') && sv.includes('reconheço como devido') && sv.includes('serviços adicionais') && sv.includes('WhatsApp ou e-mail') && sv.includes('duas vias') && sv.includes('CEP'), 'autorização de serviço em branco');
  const svp = htmlEmBranco('SERVICO', empresa, null, { cliente_nome: 'Ana Souza', cliente_doc: '123.456.789-09', servico_valor: 1500 });
  assert.ok(svp.includes('Ana Souza') && svp.includes('123.456.789-09') && /R\$\s1\.500,00/.test(svp), 'autorização de serviço preenchida');
});

teste('modelos preenchidos em parte', () => {
  // proposta com o padrão e o cliente; o resto continua em linha (e marcado como vazio)
  const v = { ...PADRAO_PROPOSTA, cliente_nome: 'José da Silva', motobomba: 'INCLUSO', ass_data: '2026-11-11' };
  const p = htmlEmBranco('PROPOSTA', empresa, null, v);
  assert.ok(p.includes('<b>60 m</b>') && /<b>R\$\s18\.000,00<\/b>/.test(p) && /<b>R\$\s19\.000,00<\/b>/.test(p) && p.includes('<b>José da Silva</b>'));
  // motobomba escolhida: só a frase, sem as três caixinhas nem a linha do valor
  assert.ok(p.includes('Instalada · <b>inclusa</b>') && !p.includes('Não incluso') && !/data-campo="motobomba_valor"/.test(p) && p.includes('11 de novembro de 2026'));
  assert.ok(htmlEmBranco('PROPOSTA', empresa, null, { motobomba: 'NAO' }).includes('<b>Não inclusa</b>'));
  const aParte = htmlEmBranco('PROPOSTA', empresa, null, { motobomba: 'A_PARTE', motobomba_valor: 3500 });
  assert.ok(aParte.includes('cobrada <b>à parte</b>') && /<b>R\$\s3\.500,00<\/b>/.test(aParte), 'à parte com o valor');
  // sem escolha (em branco): as três opções para marcar à mão
  const branca = htmlEmBranco('PROPOSTA', empresa, null);
  assert.ok(branca.includes('Incluso') && branca.includes('Não incluso') && branca.includes('À parte') && /data-campo="motobomba_valor"/.test(branca));
  assert.ok(/class="cp cp-vazio" data-campo="cliente_doc"/.test(p), 'o que falta fica marcado');
  // contrato: valor por extenso sai sozinho; o nome entra na assinatura
  const c = htmlEmBranco('CONTRATO', empresa, null, { valor_vista: 18000, valor_parcelado: 19000, cliente_nome: 'José' });
  assert.ok(c.includes('dezoito mil reais') && c.includes('dezenove mil reais') && c.includes('>José</span></b>CONTRATANTE'));
  // tabela: total da linha e total geral pelas quantidades (incluso não soma)
  const t = htmlEmBranco('TABELA', empresa, null, { qtd_4: 10, qtd_5: 20, qtd_9: 6 });
  assert.ok(/<b>R\$\s3\.000,00<\/b>/.test(t) && /<b>R\$\s5\.800,00<\/b>/.test(t) && /<b>R\$\s8\.800,00<\/b>/.test(t));
  // autorização: profundidade total e valor máximo calculados
  const a = htmlEmBranco('AUTORIZACAO', empresa, null, { prof_contratada: 60, metros_adicionais: 20, valor_metro: 280 });
  assert.ok(a.includes('>80</span>') && /R\$\s5\.600,00/.test(a));
  // ficha de campo: o cliente da proposta já aparece; números com a unidade
  const f = htmlEmBranco('FICHA', empresa, null, { ...v, prof_atingida: 84, perf_de_1: 0, perf_ate_1: 12, perf_diam_1: '10"', ocorrencia: 'NENHUMA' });
  assert.ok(f.includes('<b>José da Silva</b>') && f.includes('<b>84 m</b>') && f.includes('<b>0 m</b>') && f.includes('<b>10&quot;</b>') && f.includes('caixa marcada"></span>Nenhuma'));
  assert.ok(/class="cp cp-vazio" data-campo="perf_de_2"/.test(f));
  assert.strictEqual(camposVazios(['metros', 'valor_vista', 'cliente_nome'], v), 0);
  assert.strictEqual(camposVazios(['cliente_doc', 'metros'], v), 1);
});

teste('proposta modular: partes tiradas do documento', () => {
  const completa = htmlEmBranco('PROPOSTA', empresa, null);
  assert.ok(completa.includes('Valor parcelado') && completa.includes('Forma de pagamento') && completa.includes('Condições gerais'), 'padrão: tudo');
  assert.ok(completa.includes('<span class="n">4</span>Condições gerais'));
  const o = { valor_parcelado: false, pagamento: false, condicoes: false };
  const p = htmlEmBranco('PROPOSTA', empresa, null, { ...PADRAO_PROPOSTA }, o);
  assert.ok(!p.includes('Valor parcelado') && !p.includes('Forma de pagamento') && !p.includes('Condições gerais'), 'partes tiradas');
  assert.ok(!/R\$\s19\.000,00/.test(p) && /R\$\s18\.000,00/.test(p), 'sem a coluna do parcelado');
  assert.ok(p.includes('<span class="n">2</span>Observações da negociação'), 'seções renumeradas');
  assert.ok(p.includes('<th class="n">Valor total</th>') && !p.includes('Valor à vista'), 'sem o parcelado, o valor é o total');
  assert.ok(completa.includes('<th class="n">Valor à vista</th>'), 'com o parcelado ao lado, à vista');
  assert.ok(p.includes('Conjunto motobomba') && p.includes('Metragem adicional'), 'o resto continua');
  const so = htmlEmBranco('PROPOSTA', empresa, null, null, { motobomba: false, prazo: false, metragem_adicional: false, observacoes: false });
  assert.ok(!so.includes('Conjunto motobomba') && !so.includes('Prazo estimado') && !so.includes('Metragem adicional (caso') && !so.includes('Observações da negociação'));
  // pagamento sem o parcelado: o saldo não fala em parcelas no cartão
  const semParc = htmlEmBranco('PROPOSTA', empresa, null, null, { valor_parcelado: false });
  assert.ok(semParc.includes('Forma de pagamento') && !semParc.includes('no cartão <small>'));
  // formulário: os campos das partes tiradas somem
  const chaves = camposDoModelo('PROPOSTA', o).flatMap(g => g.chaves);
  assert.ok(!chaves.includes('valor_parcelado') && !chaves.includes('sinal_pct') && chaves.includes('valor_vista') && chaves.includes('observacoes'));
  assert.ok(!camposDoModelo('PROPOSTA', o).some(g => g.grupo === 'Pagamento'), 'grupo vazio some');
  assert.strictEqual(camposDoModelo('CONTRATO', o), CAMPOS_DO_MODELO.CONTRATO, 'outros modelos não mudam');
  // data e assinaturas fixas no pé da folha, também impressa junto com outros documentos
  assert.ok(/class="fim-folha">[\s\S]*Cliente · nome e assinatura/.test(p) && p.includes('.folha-unica .fim-folha { margin-top: auto'));
  assert.ok(juntarPaginas([p, htmlEmBranco('TABELA', empresa, null)]).includes('.folha-unica'), 'estilo vai junto');
  // espaço entre as seções: padrão 3,5 mm, o escolhido, e dentro dos limites
  assert.ok(completa.includes('.folha-unica h2 { margin-top: 3.5mm; }'), 'espaço padrão');
  assert.ok(htmlEmBranco('PROPOSTA', empresa, null, null, { espacoSecoes: 8 }).includes('.folha-unica h2 { margin-top: 8mm; }'), 'espaço escolhido');
  assert.strictEqual(espacoDasSecoes({ espacoSecoes: 50 }), 20);
  assert.strictEqual(espacoDasSecoes({ espacoSecoes: -2 }), 0);
  assert.strictEqual(espacoDasSecoes({ espacoSecoes: null }), 3.5);
});

teste('pré-visualização, destaque e impressão de vários', () => {
  const p = htmlEmBranco('PROPOSTA', empresa, null);
  assert.ok(p.includes('window.print') && !semImpressao(p).includes('window.print'));
  const d = destaquePrevia(semImpressao(p), 'metros', true);
  assert.ok(d.includes('.cp-vazio { background: #fff59d') && d.includes('[data-campo="metros"]') && d.includes('scrollIntoView'));
  assert.ok(!destaquePrevia(p, null, false).includes('fff59d'), 'em branco não marca nada');
  const juntos = juntarPaginas([p, htmlEmBranco('TABELA', empresa, null)]);
  assert.strictEqual(juntos.match(/window\.print/g)?.length, 1);
  assert.strictEqual(juntos.match(/<!doctype html>/g)?.length, 1);
  assert.ok(juntos.includes('page-break-before: always') && juntos.includes('Tabela de preços de referência'));
  assert.strictEqual(juntarPaginas([p]), p);
});

teste('autorização de serviço preenchida pela obra', () => {
  const d = {
    empresa,
    obra: { idObra: 42, titulo: null, servicos: ['LIMPEZA', 'TROCA_BOMBA'], valorContratado: 1500, adicionais: [{ descricao: 'Cabo', valor: 120.5 }], formaPagamento: 'PIX em 2 vezes' },
    cliente: { nome: 'Ana Souza', documento: '52998224725', rgIe: null, telefone: '11999990000', email: null, endereco: 'R. A, 10', bairro: 'Centro', cidade: 'Atibaia', uf: 'SP', cep: '12940000' },
    poco: null,
  } as unknown as DocumentoObra;
  const v = valoresAutorizacaoDaObra(d, '2026-12-28');
  assert.strictEqual(v.cliente_doc, '529.982.247-25');
  assert.strictEqual(v.servico_valor, 1620.5);
  assert.strictEqual(v.servico_descricao, 'Limpeza + Troca de bomba');
  assert.strictEqual(v.obra_endereco, 'R. A, 10');
  assert.strictEqual(v.obra_cidade, 'Atibaia/SP');
  assert.strictEqual(v.ass_cidade, 'Atibaia');
  const h = htmlEmBranco('SERVICO', empresa, null, v);
  assert.ok(h.includes('Ana Souza') && h.includes('529.982.247-25') && /R\$\s1\.620,50/.test(h) && h.includes('PIX em 2 vezes'));
  const sem = valoresAutorizacaoDaObra({ ...d, cliente: null } as DocumentoObra, '2026-12-28');
  assert.strictEqual(sem.cliente_nome, null);
});
