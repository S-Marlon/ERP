// Kit de visita: modelos para imprimir e levar ao cliente (proposta, tabela de preços de referência, contrato e
// autorização de metragem adicional), em branco ou já preenchidos com o que o vendedor souber (o resto sai em linha para
// preencher à mão). Usam o logo, os dados da empresa e o modelo de contrato da configuração. Os campos ficam em
// camposKit.ts. Funções puras: devolvem a página HTML (a mesma montagem dos documentos da obra).
import type { ConfigProcesso, DocumentoObra } from './obrasApi';
import { formatarCep, formatarDocumento, formatarTelefone } from '../../../shared/formularios/documentos';
import { ITENS_PRONTOS } from './obrasApi';
import {
  blocoAssinaturas, brl, cabecalho, celula, CONDICOES_ORCAMENTO, escapar, listaCondicoes, modeloEmHtml, MODELO_CONTRATO_PADRAO, pagina,
  qualificacaoEmpresa, RODAPE_PAGINAS, RODAPE_VISTO, SERVICOS_TXT, valorPorExtenso,
} from './documentosPocos';
import { aplicarCampos, K, ValoresKit } from './camposKit';

export type ModeloBranco = 'PROPOSTA' | 'TABELA' | 'CONTRATO' | 'AUTORIZACAO' | 'SERVICO' | 'FICHA';

export const MODELOS_BRANCO: { id: ModeloBranco; titulo: string; descricao: string }[] = [
  { id: 'PROPOSTA', titulo: 'Proposta comercial', descricao: 'Uma folha: cliente, local, metragem base e valor, motobomba, prazo, pagamento e condições gerais.' },
  { id: 'TABELA', titulo: 'Tabela de preços de referência', descricao: 'Os itens da planilha da empresa com o valor de referência; com as quantidades, os totais saem calculados.' },
  { id: 'CONTRATO', titulo: 'Contrato', descricao: 'O contrato da configuração com os dados do cliente, valores (por extenso) e datas.' },
  { id: 'AUTORIZACAO', titulo: 'Autorização de metragem adicional', descricao: 'Para o cliente assinar na obra quando for preciso perfurar além do contratado.' },
  { id: 'SERVICO', titulo: 'Autorização de serviço', descricao: 'Uma folha simples: nome, CPF/CNPJ e endereço do cliente, o serviço, o valor e a forma de pagamento, com a assinatura.' },
  { id: 'FICHA', titulo: 'Ficha de campo da perfuração', descricao: 'Para anotar na obra a perfuração, o revestimento, a motobomba e o teste de vazão (as leituras saem em tabela para anotar à mão).' },
];

/** Campos de cada modelo, em grupos (a ordem do formulário). As quantidades da tabela são qtd_0, qtd_1... */
export const CAMPOS_DO_MODELO: Record<ModeloBranco, { grupo: string; chaves: string[] }[]> = {
  PROPOSTA: [
    { grupo: 'Documento', chaves: ['doc_numero', 'doc_data'] },
    { grupo: 'Cliente', chaves: ['cliente_nome', 'cliente_doc', 'obra_endereco', 'cliente_tel'] },
    { grupo: 'Escopo e investimento', chaves: ['metros', 'valor_vista', 'valor_parcelado', 'motobomba', 'motobomba_valor', 'prazo_dias', 'valor_excedente'] },
    { grupo: 'Pagamento', chaves: ['sinal_pct', 'sinal_valor', 'sinal_quando', 'saldo_valor', 'saldo_forma', 'parcelas', 'parcela_valor'] },
    { grupo: 'Observações e assinatura', chaves: ['observacoes', 'ass_cidade', 'ass_data'] },
  ],
  TABELA: [
    { grupo: 'Cliente', chaves: ['cliente_nome', 'obra_endereco', 'doc_data'] },
    { grupo: 'Quantidades', chaves: ITENS_PRONTOS.map((_, i) => `qtd_${i}`) },
  ],
  CONTRATO: [
    { grupo: 'Documento', chaves: ['doc_numero', 'doc_data'] },
    { grupo: 'Contratante', chaves: ['cliente_nome', 'cliente_doc', 'cliente_rg', 'cliente_endereco', 'cliente_num', 'cliente_bairro', 'cliente_cidade', 'cliente_uf', 'cliente_cep'] },
    { grupo: 'Obra', chaves: ['obra_endereco', 'obra_cidade', 'data_inicio', 'prazo_dias', 'metros', 'garantia_meses'] },
    { grupo: 'Valores', chaves: ['valor_vista', 'valor_parcelado', 'valor_excedente', 'sinal_valor', 'sinal_pct', 'saldo_valor', 'saldo_quando'] },
    { grupo: 'Assinatura', chaves: ['ass_data'] },
  ],
  AUTORIZACAO: [
    { grupo: 'Documento', chaves: ['doc_numero'] },
    { grupo: 'Cliente', chaves: ['cliente_nome', 'cliente_doc', 'cliente_rg', 'cliente_tel', 'cliente_email', 'obra_endereco', 'obra_cidade', 'obra_ref'] },
    { grupo: 'Situação na obra', chaves: ['prof_contratada', 'prof_atingida', 'vazao', 'solo'] },
    { grupo: 'Autorização', chaves: ['metros_adicionais', 'valor_metro', 'pagamento_adicional', 'ass_cidade', 'ass_data'] },
  ],
  SERVICO: [
    { grupo: 'Documento', chaves: ['doc_numero', 'doc_data'] },
    { grupo: 'Cliente', chaves: ['cliente_nome', 'cliente_doc', 'cliente_rg', 'cliente_tel', 'cliente_email'] },
    { grupo: 'Endereço do cliente', chaves: ['cliente_endereco', 'cliente_num', 'cliente_bairro', 'cliente_cidade', 'cliente_uf', 'cliente_cep'] },
    { grupo: 'Serviço', chaves: ['obra_endereco', 'obra_cidade', 'servico_descricao', 'servico_valor', 'servico_pagamento'] },
    { grupo: 'Assinatura', chaves: ['ass_cidade', 'ass_data'] },
  ],
  FICHA: [
    { grupo: 'Obra', chaves: ['doc_numero', 'doc_data', 'cliente_nome', 'cliente_tel', 'obra_endereco', 'obra_cidade', 'obra_ref'] },
    { grupo: 'Perfuração', chaves: ['perf_inicio', 'perf_termino', 'perf_sonda', 'perf_responsavel', 'prof_contratada', 'prof_atingida', 'poco_diametro', 'vazao', 'ocorrencia', 'solo'] },
    { grupo: 'Etapas de perfuração', chaves: [1, 2, 3].flatMap(i => [`perf_de_${i}`, `perf_ate_${i}`, `perf_diam_${i}`]) },
    { grupo: 'Revestimento', chaves: [1, 2, 3].flatMap(i => [`rev_de_${i}`, `rev_ate_${i}`, `rev_diam_${i}`, `rev_material_${i}`]) },
    { grupo: 'Conjunto motobomba', chaves: ['bomba_marca', 'bomba_motor', 'bomba_cabo', 'bomba_prof', 'nivel_estatico', 'nivel_dinamico', 'bomba_tubulacao', 'bomba_vazao', 'bomba_data'] },
    { grupo: 'Teste de vazão', chaves: ['teste_duracao', 'teste_metodo', 'teste_vazao'] },
    { grupo: 'Observações', chaves: ['ficha_obs'] },
  ],
};

/**
 * Partes da proposta que dá para tirar do documento (nem toda proposta tem pagamento combinado, valor parcelado ou
 * condições gerais). Tirada, a parte some da folha e os campos dela somem do formulário; as seções se renumeram.
 */
export type ParteProposta = 'valor_parcelado' | 'motobomba' | 'prazo' | 'metragem_adicional' | 'pagamento' | 'observacoes' | 'condicoes';
export const PARTES_PROPOSTA: { id: ParteProposta; rotulo: string; campos: string[] }[] = [
  { id: 'valor_parcelado', rotulo: 'Valor parcelado (no escopo)', campos: ['valor_parcelado'] },
  { id: 'motobomba', rotulo: 'Conjunto motobomba', campos: ['motobomba', 'motobomba_valor'] },
  { id: 'prazo', rotulo: 'Prazo estimado', campos: ['prazo_dias'] },
  { id: 'metragem_adicional', rotulo: 'Nota de metragem adicional', campos: ['valor_excedente'] },
  { id: 'pagamento', rotulo: 'Forma de pagamento', campos: ['sinal_pct', 'sinal_valor', 'sinal_quando', 'saldo_valor', 'saldo_forma', 'parcelas', 'parcela_valor'] },
  { id: 'observacoes', rotulo: 'Observações da negociação', campos: ['observacoes'] },
  { id: 'condicoes', rotulo: 'Condições gerais', campos: [] },
];
/** false = a parte sai do documento; ausente = entra (o documento completo é o padrão). */
export type OpcoesProposta = Partial<Record<ParteProposta, boolean>> & {
  /** Espaço acima de cada seção numerada, em mm (padrão 3,5; de 0 a 20) */
  espacoSecoes?: number | null;
};
const temParte = (o: OpcoesProposta | null | undefined, p: ParteProposta) => o?.[p] !== false;

export const ESPACO_SECOES_PADRAO = 3.5;
/** Espaço entre as seções da proposta (mm), dentro dos limites; vazio ou inválido = o padrão. */
export const espacoDasSecoes = (o: OpcoesProposta | null | undefined) => {
  const v = Number(o?.espacoSecoes);
  return o?.espacoSecoes === null || o?.espacoSecoes === undefined || !Number.isFinite(v) ? ESPACO_SECOES_PADRAO : Math.min(20, Math.max(0, v));
};

/** Coluna do valor na proposta: "Valor à vista" só quando há o parcelado ao lado; sozinho, é o valor total. */
export const rotuloValorProposta = (o: OpcoesProposta | null | undefined) => (temParte(o, 'valor_parcelado') ? 'Valor à vista' : 'Valor total');

/** Campos do formulário do modelo sem os das partes tiradas da proposta. */
export const camposDoModelo = (id: ModeloBranco, opcoes?: OpcoesProposta | null) => {
  if (id !== 'PROPOSTA') return CAMPOS_DO_MODELO[id];
  const fora = new Set(PARTES_PROPOSTA.filter(p => !temParte(opcoes, p.id)).flatMap(p => p.campos));
  return CAMPOS_DO_MODELO.PROPOSTA.map(g => ({ ...g, chaves: g.chaves.filter(k => !fora.has(k)) })).filter(g => g.chaves.length);
};

/** Pacote padrão da proposta (das propostas da empresa): preenche metragem e valores de uma vez. */
export const PADRAO_PROPOSTA: ValoresKit = { metros: 60, valor_vista: 18000, valor_parcelado: 19000 };

const fichaCliente = () => `<div class="ficha branco">
  ${celula('Cliente (contratante)', K('cliente_nome'), true)}
  ${celula('CPF / CNPJ', K('cliente_doc'))}${celula('RG / IE', K('cliente_rg'))}
  ${celula('Telefone / WhatsApp', K('cliente_tel'))}${celula('E-mail', K('cliente_email'))}
  ${celula('Local da obra (endereço)', K('obra_endereco'), true)}
  ${celula('Cidade / UF', K('obra_cidade'))}${celula('Referência / GPS', K('obra_ref'))}
</div>`;

/** Proposta "basicão" (uma folha): só o essencial do cliente. */
const fichaClienteCurta = () => `<div class="ficha branco">
  ${celula('Cliente (contratante)', K('cliente_nome'))}${celula('CPF / CNPJ', K('cliente_doc'))}
  ${celula('Local da obra (endereço e cidade)', K('obra_endereco'))}${celula('Telefone / WhatsApp', K('cliente_tel'))}
</div>`;

const localData = () => `<p class="local-data">${K('ass_cidade')}, ${K('ass_data')}.</p>`;

/** Valor de referência do metro excedente (da planilha da empresa): o padrão da proposta (R$ 280). */
export const excedenteReferencia = () => ITENS_PRONTOS.find(p => p.item.opcional && p.item.grupo === 'PERFURACAO')?.item.valorUnitario || null;

const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === '';
/**
 * Valores da proposta com os padrões: sem o metro excedente digitado, vale o de referência (em branco também, porque é
 * o preço da casa). Os outros modelos ficam como vieram.
 */
export const comPadroes = (id: ModeloBranco, valores: ValoresKit | null): ValoresKit | null => {
  const exc = excedenteReferencia();
  if (id !== 'PROPOSTA' || !exc || !vazio(valores?.valor_excedente)) return valores;
  return { ...(valores || {}), valor_excedente: exc };
};

const proposta = (e: ConfigProcesso, logo: string | null, o: OpcoesProposta | null) => {
  const tem = (p: ParteProposta) => temParte(o, p);
  let n = 0;
  const secao = (titulo: string) => `<h2><span class="n">${++n}</span>${titulo}</h2>`;
  const extras = [
    tem('motobomba') ? celula('Conjunto motobomba', K('motobomba_frase')) : '',
    tem('prazo') ? celula('Prazo estimado', `${K('prazo_dias')} dias úteis após o início <small>· sujeito ao clima e ao solo</small>`) : '',
  ].filter(Boolean);
  // sem o valor parcelado, o saldo não fala em parcelas no cartão
  const saldo = tem('valor_parcelado')
    ? `${K('saldo_valor')} &nbsp; ${K('saldo_forma')} em ${K('parcelas')}× de ${K('parcela_valor')} no cartão <small>(com o repasse das taxas da maquininha)</small>`
    : `${K('saldo_valor')} &nbsp; ${K('saldo_forma')}`;
  return pagina('Proposta comercial', `<style>${FOLHA_UNICA}
    .folha-unica h2 { margin-top: ${espacoDasSecoes(o)}mm; }</style><div class="compacta folha-unica">${cabecalho({ empresa: e }, logo, { tipo: 'Proposta comercial', numero: `Nº ${K('doc_numero')}`, data: `Data: ${K('doc_data')}` })}
    <h1>Proposta comercial · perfuração de poço artesiano</h1>
    <div class="sub">Prestação de serviços de perfuração de poço tubular profundo</div>
    ${fichaClienteCurta()}
    ${secao('Escopo e investimento')}
    <table class="itens"><tr><th>Descrição do serviço</th><th class="n">Metragem base</th><th class="n">${rotuloValorProposta(o)}</th>${tem('valor_parcelado') ? '<th class="n">Valor parcelado</th>' : ''}</tr>
      <tr><td>Perfuração de poço artesiano<br><span class="nota">Inclui os materiais da metragem base e o teste de vazão.</span></td>
        <td class="n">${K('metros')}</td><td class="n">${K('valor_vista')}</td>${tem('valor_parcelado') ? `<td class="n">${K('valor_parcelado')}</td>` : ''}</tr>
    </table>
    ${extras.length ? `<div class="ficha branco" style="margin-top:3mm">${extras.join('')}</div>` : ''}
    ${tem('metragem_adicional') ? `<p class="nota" style="margin-top:2.5mm"><b>Metragem adicional (caso necessário):</b> se a metragem base for atingida sem vazão suficiente, a continuidade dependerá de nova
      autorização do cliente, ao valor inicial de <span class="destaque-valor">${K('valor_excedente')} <b>por metro</b></span>, podendo ser readequado conforme o solo e a profundidade, com o preço final aprovado antes do reinício.</p>` : ''}
    ${tem('pagamento') ? `${secao('Forma de pagamento')}
    <div class="ficha branco">
      ${celula('Sinal / entrada', `${K('sinal_pct')}% = ${K('sinal_valor')} &nbsp; ${K('sinal_quando')}`, true)}
      ${celula('Saldo', saldo, true)}
    </div>` : ''}
    ${tem('observacoes') ? `${secao('Observações da negociação')}
    ${K('observacoes')}` : ''}
    ${tem('condicoes') ? `${secao('Condições gerais')}${listaCondicoes(CONDICOES_ORCAMENTO.filter(t => !t.startsWith('Metragem adicional')))}` : ''}
    <div class="fim-folha">
    ${localData()}
    ${blocoAssinaturas([{ nome: escapar(e.empresaNome || 'Empresa'), papel: 'Contratada' }, { nome: '', papel: 'Cliente · nome e assinatura' }])}</div></div>`);
};

/**
 * Proposta de uma folha: o conteúdo ocupa a altura útil do A4 (297 - 13 - 15 mm de margem, um pouco menos para não
 * empurrar uma folha em branco) e a data com as assinaturas ficam fixas no pé, com ou sem as partes opcionais. O estilo vai
 * no corpo (não no head) para valer também na impressão de vários documentos juntos.
 */
const FOLHA_UNICA = `.folha-unica { display: flex; flex-direction: column; min-height: 267mm; }
  .folha-unica .fim-folha { margin-top: auto; padding-top: 4mm; break-inside: avoid; }
  .destaque-valor { font-size: 9.5pt; white-space: nowrap; } .destaque-valor b { color: var(--a); }`;

const L = (n: number) => '_'.repeat(n);            // linha de preencher sem campo (vira linha na página)
const LINHA = '<span class="campo" style="width:100%"></span>';

const tabela = (e: ConfigProcesso, logo: string | null, v: ValoresKit | null) => {
  const qtd = (i: number) => (v && Number(v[`qtd_${i}`]) > 0 ? Number(v[`qtd_${i}`]) : null);
  const total = (i: number) => { const q = qtd(i); const p = ITENS_PRONTOS[i].item; return q !== null && !p.incluso ? Math.round(q * p.valorUnitario * 100) / 100 : null; };
  const celTotal = (i: number) => {
    const p = ITENS_PRONTOS[i].item;
    if (p.incluso) return '<span class="pill">Incluso</span>';
    const t = total(i);
    return `<span class="cp${t === null ? ' cp-vazio' : ''}" data-campo="qtd_${i}">${t === null ? `R$ ${L(8)}` : `<b>${brl(t)}</b>`}</span>`;
  };
  const linha = (i: number) => { const p = ITENS_PRONTOS[i].item; return `<tr${p.opcional ? ' class="opcional"' : ''}><td>${escapar(p.descricao)}</td>
    <td class="n">${K(`qtd_${i}`)}</td><td class="n">${escapar(p.unidade)}</td><td class="n">${p.valorUnitario ? brl(p.valorUnitario) : '—'}</td>
    <td class="n">${celTotal(i)}</td></tr>`; };
  const indices = ITENS_PRONTOS.map((_, i) => i);
  const base = indices.filter(i => !ITENS_PRONTOS[i].item.opcional), opc = indices.filter(i => ITENS_PRONTOS[i].item.opcional);
  const somados = base.map(total).filter((t): t is number => t !== null);
  const geral = somados.length ? `<b>${brl(somados.reduce((s, t) => s + Math.round(t * 100), 0) / 100)}</b>` : `R$ ${L(9)}`;
  const livre = `<tr><td>${LINHA}</td><td class="n">${L(4)}</td><td class="n">${L(2)}</td><td class="n">R$ ${L(7)}</td><td class="n">R$ ${L(8)}</td></tr>`;
  return pagina('Tabela de preços de referência', `${cabecalho({ empresa: e }, logo, { tipo: 'Tabela de preços', numero: 'Referência', data: `Data: ${K('doc_data')}` })}
    <h1>Tabela de preços de referência</h1>
    <div class="sub">Perfuração 6" por faixa de solo, materiais e serviços · preencha a quantidade e o total com o cliente</div>
    <div class="ficha branco">${celula('Cliente', K('cliente_nome'))}${celula('Local da obra', K('obra_endereco'))}</div>
    <h2><span class="n">1</span>Itens</h2>
    <table class="itens"><tr><th>Item</th><th class="n">Qtd.</th><th class="n">Un.</th><th class="n">Valor unit. (ref.)</th><th class="n">Total</th></tr>
      ${base.map(linha).join('')}${livre}${livre}
      <tr class="total"><td colspan="4">Total geral${somados.length ? ' <span class="nota">(itens com quantidade)</span>' : ''}</td><td class="n">${geral}</td></tr>
      <tr class="grupo"><td colspan="5">Se necessário, não incluso no total · cobrado só se for usado</td></tr>
      ${opc.map(linha).join('')}
    </table>
    <p class="rodape">Valores de referência da empresa: podem mudar conforme o solo, a profundidade, a cidade e o acesso ao local. Itens "incluso" fazem parte
      do pacote e não somam no total.</p>`);
};

const contrato = (e: ConfigProcesso, logo: string | null) => {
  const campos: Record<string, string> = {
    numero: K('doc_numero'), empresa: e.empresaNome || L(25), empresa_qualificacao: qualificacaoEmpresa({ empresa: e }), cliente: K('cliente_nome'),
    cliente_qualificacao: `${K('cliente_nome')}, CPF/CNPJ nº ${K('cliente_doc')}, RG/IE nº ${K('cliente_rg')}, residente/sediado em ${K('cliente_endereco')}, nº ${K('cliente_num')}, bairro ${K('cliente_bairro')}, cidade ${K('cliente_cidade')}/${K('cliente_uf')}, CEP ${K('cliente_cep')}`,
    local_obra: `${K('obra_endereco')}, ${K('obra_cidade')}`, servicos: 'perfuração de poço tubular profundo (poço artesiano), instalação de bomba submersa e teste de vazão',
    escopo: '', metros: `${K('metros')}`, valor_total: K('valor_vista'), valor_total_extenso: K('valor_vista_extenso'),
    condicao_parcelada: ` à vista, ou ${K('valor_parcelado')} (${K('valor_parcelado_extenso')}) se parcelado no cartão de crédito`, valor_parcelado: K('valor_parcelado'),
    valor_metro_excedente: K('valor_excedente'), sinal: `Sinal/entrada: ${K('sinal_valor')} (${K('sinal_pct')}%), pago no ato da assinatura deste contrato.`,
    forma_pagamento: `Saldo restante: ${K('saldo_valor')}, pago ${K('saldo_quando')}.`, prazo_dias: K('prazo_dias'), data_inicio: K('data_inicio'), garantia_meses: K('garantia_meses'),
    texto_garantia: e.textoGarantia || '', foro: e.foroCidade || L(20), responsavel_tecnico: e.responsavelTecnico || '', registro_tecnico: e.registroTecnico || '',
    cidade_data: `${e.foroCidade || L(20)}, ${K('ass_data')}`, data_contrato: K('doc_data'),
  };
  const corpo = modeloEmHtml(e.modeloContrato || MODELO_CONTRATO_PADRAO, campos, { tabela_itens: '' });
  return pagina('Contrato', `<div class="pagina-contrato">${cabecalho({ empresa: e }, logo, { tipo: 'Contrato', numero: `Nº ${K('doc_numero')}`, data: `Data: ${K('doc_data')}` })}<div class="contrato" style="text-align:left">${corpo}</div>
    ${blocoAssinaturas([
      { nome: escapar(e.empresaNome || ''), papel: `CONTRATADA${e.empresaRepresentante ? `<br>${escapar(e.empresaRepresentante)}` : ''}` },
      { nome: K('nome_assinatura'), papel: 'CONTRATANTE · nome e assinatura' }, { nome: '', papel: 'Testemunha 1 · nome e CPF' }, { nome: '', papel: 'Testemunha 2 · nome e CPF' },
    ], true)}</div>`, RODAPE_VISTO + RODAPE_PAGINAS);
};

const autorizacao = (e: ConfigProcesso, logo: string | null) => pagina('Autorização de metragem adicional', `${cabecalho({ empresa: e }, logo,
  { tipo: 'Autorização', numero: 'Metragem adicional', data: `Contrato nº ${K('doc_numero')}` })}
  <h1>Autorização de continuidade da perfuração</h1>
  <div class="sub">Metragem adicional além da profundidade contratada</div>
  ${fichaCliente()}
  <h2><span class="n">1</span>Situação na obra</h2>
  <div class="ficha tres branco">
    ${celula('Profundidade contratada', K('prof_contratada'))}${celula('Profundidade atingida', K('prof_atingida'))}${celula('Vazão observada', K('vazao'))}
  </div>
  <p style="margin-top:2.5mm">Condições do solo: ${K('solo')}</p>
  <h2><span class="n">2</span>Autorização</h2>
  <p>Eu, cliente acima identificado, autorizo <b>${escapar(e.empresaNome || 'a empresa contratada')}</b> a continuar a perfuração do poço além da profundidade
    contratada, até no máximo ${K('metros_adicionais')} <b>metros adicionais</b> (profundidade total de até ${K('prof_total')} m), ao valor de ${K('valor_metro')} <b>por metro</b>
    adicional perfurado, totalizando no máximo ${K('total_adicional')}.</p>
  <p>Estou ciente de que a perfuração é obrigação de meio e não de resultado: não há garantia de vazão, quantidade ou qualidade da água, e os metros
    efetivamente perfurados serão cobrados mesmo que não se encontre a vazão desejada.</p>
  <p>O valor da metragem adicional será pago ${K('pagamento_adicional')}.</p>
  ${localData()}
  ${blocoAssinaturas([{ nome: K('nome_assinatura'), papel: 'Cliente · nome e assinatura' }, { nome: escapar(e.empresaNome || ''), papel: 'Responsável pela obra' }])}`);

/**
 * Autorização de serviço: uma folha para o cliente conferir e assinar, com a identificação completa (nome, CPF/CNPJ e
 * endereço com CEP, os dados que o boleto registrado pede), o serviço, o valor e a forma de pagamento; o cliente reconhece
 * o valor combinado e os adicionais que autorizar como devidos.
 */
const servico = (e: ConfigProcesso, logo: string | null) => pagina('Autorização de serviço', `${cabecalho({ empresa: e }, logo,
  { tipo: 'Autorização de serviço', numero: `Nº ${K('doc_numero')}`, data: `Data: ${K('doc_data')}` })}
  <h1>Autorização de serviço</h1>
  <div class="sub">Confirmação dos dados do cliente e do serviço contratado</div>
  <h2><span class="n">1</span>Dados do cliente</h2>
  <div class="ficha branco">
    ${celula('Nome completo / razão social', K('cliente_nome'), true)}
    ${celula('CPF / CNPJ', K('cliente_doc'))}${celula('RG / IE', K('cliente_rg'))}
    ${celula('Endereço (rua / avenida)', K('cliente_endereco'), true)}
    ${celula('Número', K('cliente_num'))}${celula('Bairro', K('cliente_bairro'))}
    ${celula('Cidade / UF', `${K('cliente_cidade')} / ${K('cliente_uf')}`)}${celula('CEP', K('cliente_cep'))}
    ${celula('Telefone / WhatsApp', K('cliente_tel'))}${celula('E-mail', K('cliente_email'))}
  </div>
  <h2><span class="n">2</span>Serviço</h2>
  <div class="ficha branco">
    ${celula('Local do serviço (endereço)', K('obra_endereco'))}${celula('Cidade / UF', K('obra_cidade'))}
    ${celula('Serviço autorizado', K('servico_descricao'), true)}
    ${celula('Valor', K('servico_valor'))}${celula('Meios de pagamento e vencimentos', K('servico_pagamento'))}
  </div>
  <h2><span class="n">3</span>Autorização</h2>
  <p>Autorizo <b>${escapar(e.empresaNome || 'a empresa contratada')}</b> a executar o serviço acima e reconheço como devido o valor combinado, a ser pago
    pelos meios de pagamento indicados, além dos serviços adicionais que eu autorizar durante a obra, se forem necessários.
    Declaro que meus dados estão corretos.</p>
  <p>Combinações feitas depois pelo WhatsApp ou e-mail informados acima fazem parte deste acordo.</p>
  <p>Feito em duas vias de igual teor, uma para cada parte.</p>
  ${localData()}
  ${blocoAssinaturas([{ nome: K('nome_assinatura'), papel: 'Cliente · nome e assinatura' }, { nome: escapar(e.empresaNome || ''), papel: 'Empresa' }])}`);

/**
 * A autorização de serviço preenchida com a obra (documentos da obra): cliente, local, serviço, valor (contratado +
 * adicionais aprovados) e pagamento. O que a obra não tem sai em linha para preencher à mão.
 */
export const valoresAutorizacaoDaObra = (d: DocumentoObra, hoje: string): ValoresKit => {
  const c = d.cliente, o = d.obra, p = d.poco;
  const cidadeUf = (cidade?: string | null, uf?: string | null) => (cidade ? `${cidade}${uf ? `/${uf}` : ''}` : null);
  const centavos = Math.round((o.valorContratado || 0) * 100) + o.adicionais.reduce((t, a) => t + Math.round(a.valor * 100), 0);
  return {
    doc_numero: String(o.idObra), doc_data: hoje,
    cliente_nome: c?.nome || null, cliente_doc: c?.documento ? formatarDocumento(c.documento) : null, cliente_rg: c?.rgIe || null,
    cliente_tel: c?.telefone ? formatarTelefone(c.telefone) : null, cliente_email: c?.email || null,
    // o cadastro guarda o número junto com a rua
    cliente_endereco: c?.endereco || null, cliente_num: c?.endereco ? '—' : null, cliente_bairro: c?.bairro || null,
    cliente_cidade: c?.cidade || null, cliente_uf: c?.uf || null, cliente_cep: c?.cep ? formatarCep(c.cep) : null,
    obra_endereco: p?.endereco || c?.endereco || null, obra_cidade: cidadeUf(p?.cidade, p?.uf) || cidadeUf(c?.cidade, c?.uf),
    servico_descricao: o.titulo || o.servicos.map(x => SERVICOS_TXT[x] || x).join(' + ') || null,
    servico_valor: centavos ? centavos / 100 : null, servico_pagamento: o.formaPagamento || null,
    ass_cidade: d.empresa.foroCidade || c?.cidade || null, ass_data: hoje,
  };
};

/** Tabela com linhas em branco para anotar à mão (as leituras do teste de vazão). */
const tabelaMao = (titulo: string, colunas: string[], linhas: number) => `<table class="itens mao">
  <tr><th colspan="${colunas.length}">${titulo}</th></tr><tr class="sub">${colunas.map(c => `<td>${c}</td>`).join('')}</tr>
  ${Array.from({ length: linhas }, () => `<tr>${colunas.map(() => '<td></td>').join('')}</tr>`).join('')}</table>`;

const ficha = (e: ConfigProcesso, logo: string | null) => {
  const etapas = [1, 2, 3].map(i => `<tr><td>${K(`perf_de_${i}`)}</td><td>${K(`perf_ate_${i}`)}</td><td>${K(`perf_diam_${i}`)}</td></tr>`).join('');
  const revest = [1, 2, 3].map(i => `<tr><td>${K(`rev_de_${i}`)}</td><td>${K(`rev_ate_${i}`)}</td><td>${K(`rev_diam_${i}`)}</td><td class="mat">${K(`rev_material_${i}`)}</td></tr>`).join('');
  return pagina('Ficha de campo da perfuração', `<div class="compacta">${cabecalho({ empresa: e }, logo, { tipo: 'Ficha de campo', numero: `Obra nº ${K('doc_numero')}`, data: `Data: ${K('doc_data')}` })}
    <h1>Ficha de campo da perfuração</h1>
    <div class="sub">Anotações da obra: perfuração, revestimento, conjunto motobomba e teste de vazão</div>
    <div class="ficha branco">
      ${celula('Cliente', K('cliente_nome'))}${celula('Telefone / WhatsApp', K('cliente_tel'))}
      ${celula('Local da obra (endereço)', K('obra_endereco'), true)}
      ${celula('Cidade / UF', K('obra_cidade'))}${celula('Referência / GPS', K('obra_ref'))}
    </div>
    <h2><span class="n">1</span>Perfuração</h2>
    <div class="ficha tres branco">
      ${celula('Início', K('perf_inicio'))}${celula('Conclusão', K('perf_termino'))}${celula('Vazão observada', K('vazao'))}
      ${celula('Profundidade contratada', K('prof_contratada'))}${celula('Profundidade atingida', K('prof_atingida'))}${celula('Diâmetro interno', K('poco_diametro'))}
      ${celula('Sonda / equipe', K('perf_sonda'))}${celula('Responsável técnico', K('perf_responsavel')).replace('<div>', '<div style="grid-column: span 2">')}
      ${celula('Ocorrências na obra', K('ocorrencia'), true)}
      ${celula('Formação / solo', K('solo'), true)}
    </div>
    <div class="duas-tabelas">
      <table class="itens"><tr><th>Perfuração · de</th><th>Até</th><th>Diâm.</th></tr>${etapas}</table>
      <table class="itens"><tr><th>Revestimento · de</th><th>Até</th><th>Diâm.</th><th class="mat">Material</th></tr>${revest}</table>
    </div>
    <h2><span class="n">2</span>Conjunto motobomba</h2>
    <div class="ficha tres branco">
      ${celula('Marca da bomba', K('bomba_marca'))}${celula('Motor (modelo / potência)', K('bomba_motor'))}${celula('Cabo elétrico', K('bomba_cabo'))}
      ${celula('Profundidade da bomba', K('bomba_prof'))}${celula('Nível estático (NE)', K('nivel_estatico'))}${celula('Nível dinâmico (ND)', K('nivel_dinamico'))}
      ${celula('Tubulação edutora', K('bomba_tubulacao'))}${celula('Vazão regulada', K('bomba_vazao'))}${celula('Instalação', K('bomba_data'))}
    </div>
    <h2 class="nova-folha"><span class="n">3</span>Teste de vazão</h2>
    <div class="ficha tres branco">
      ${celula('Duração', K('teste_duracao'))}${celula('Método', K('teste_metodo'))}${celula('Vazão estabilizada', K('teste_vazao'))}
    </div>
    <div class="duas-tabelas">
      ${tabelaMao('Bombeamento', ['Tempo (min)', 'Nível (m)', 'Vazão (L/h)'], 18)}
      ${tabelaMao('Recuperação', ['Tempo (min)', 'Nível (m)'], 18)}
    </div>
    <h2><span class="n">4</span>Observações</h2>
    ${K('ficha_obs')}
    ${blocoAssinaturas([{ nome: '', papel: 'Responsável técnico' }, { nome: K('nome_assinatura'), papel: 'Cliente · ciente' }])}</div>`, `
    .nova-folha { break-before: page; page-break-before: always; margin-top: 0; }
    .duas-tabelas { display: grid; grid-template-columns: 1fr 1.7fr; gap: 4mm; margin-top: 2.5mm; break-inside: avoid; }
    .duas-tabelas table.itens td { height: 6mm; vertical-align: bottom; }
    .duas-tabelas table.itens th, .duas-tabelas table.itens td { white-space: nowrap; } .duas-tabelas table.itens .mat { white-space: normal; width: 40%; }
    table.itens.mao th { text-align: center; } table.itens.mao tr.sub td { height: auto; font-size: 7pt; text-transform: uppercase; color: var(--m); background: #f7f9fb; }
    table.itens.mao td { border: 1px solid var(--b); } table.itens.mao tr:nth-child(even) td { background: #fff; }`);
};

/**
 * Página HTML do modelo (com a impressão automática, como os outros documentos). valores = null: tudo em branco;
 * com valores, o que estiver preenchido sai escrito e o resto em linha para preencher à mão. `opcoes`: partes da
 * proposta tiradas do documento (só a proposta usa).
 */
export const htmlEmBranco = (id: ModeloBranco, empresa: ConfigProcesso, logo: string | null, valores: ValoresKit | null = null, opcoes: OpcoesProposta | null = null) => {
  const html = id === 'PROPOSTA' ? proposta(empresa, logo, opcoes) : id === 'TABELA' ? tabela(empresa, logo, valores)
    : id === 'CONTRATO' ? contrato(empresa, logo) : id === 'FICHA' ? ficha(empresa, logo) : id === 'SERVICO' ? servico(empresa, logo) : autorizacao(empresa, logo);
  return aplicarCampos(html, comPadroes(id, valores), valorPorExtenso);
};

/** Para a pré-visualização: a mesma página sem abrir a impressão sozinha. */
export const semImpressao = (html: string) => html.replace(/<script>window\.onload[\s\S]*?<\/script>/g, '');

/** Vários documentos numa impressão só: um estilo e cada documento começando numa folha nova. */
export const juntarPaginas = (htmls: string[]) => {
  if (htmls.length <= 1) return htmls[0] || '';
  const corpo = (h: string) => semImpressao(h).match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] || '';
  const juntas = htmls.map((h, i) => `<div style="${i ? 'break-before: page; page-break-before: always;' : ''}">${corpo(h)}</div>`).join('');
  // impressos juntos, o contrato mantém o visto em todas as folhas; a paginação contaria o kit inteiro, então fica de fora
  return pagina(`Kit de visita (${htmls.length} documentos)`, juntas, htmls.some(h => h.includes('class="pagina-contrato"')) ? RODAPE_VISTO : '');
};
