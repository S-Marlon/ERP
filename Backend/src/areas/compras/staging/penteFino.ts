// Pente-fino do lote de staging: decide se a NF-e pode dar entrada definitiva no estoque.
// Função pura (sem banco) para ser usada tanto na análise da tela quanto na aprovação.
import { gtinEfetivo, isSemGtin, validarGtin } from './gtin';
import { destinoIncompativel, lerDestinos, validarDestinos } from './destinos';
import { canonizar, normalizarSigla, ResolvedorUnidade } from './unidadesEntrada';
import { divergenciaDeAngulo } from './anguloDaPeca';

export interface StagingItemRow {
  id: number;
  item_nfe_seq: string | null;
  codigo_fornecedor: string | null;
  nome_fornecedor: string | null;
  quantidade: number | string | null;
  quantidade_recebida: number | string | null;
  custo_unitario_final: number | string | null;
  preco_custo_unitario: number | string | null;
  valor_total_nfe: number | string | null;
  produto_id_sistema: number | null;
  sku_sugerido: string | null;
  nome_item_sugerido: string | null;
  is_confirmed: number | null;
  mapeamento_json: string | null;
  unidade_original?: string | null;
  ean?: string | null; // cEAN do XML
  ncm_original?: string | null;
  cest_original?: string | null;
}

export interface LoteRow {
  id: number;
  status: string;
  valor_total_nf_xml: number | string | null; // vNF lido do dados_nota_fiscal
  frete_adicional_valor: number | string | null;
}

export interface PenteFinoContexto {
  idsItensExistentes: Set<number>;   // produto_id_sistema que existem em itens_core
  skusExistentes: Set<string>;       // SKUs já usados (raiz ou customizado) — comparados com o SKU customizado planejado
  fornecedorCadastrado: boolean;
  gtinsEmUso?: Map<string, number>; // GTIN -> id_item que já usa esse código
  unidades?: ResolvedorUnidade;     // sigla da NF -> unidade interna (dicionário de unidades de entrada)
  // Duplicatas do XML x títulos lançados no contas a pagar (ausente = não verifica)
  cobranca?: { duplicatas: number; totalDuplicatas: number; titulos: number; totalTitulos: number; dispensado: boolean; motivoDispensa: string | null };
  // Itens já cadastrados que a nota vincula: unidade base e custos de hoje (ausente = não verifica conversão nem custo)
  itensVinculados?: Map<number, DadosItemVinculado>;
}

export interface DadosItemVinculado {
  unidadeBase: string | null; custoMedio: number | null; custoGerencial: number | null;
  /** Nome do item (confere reto x 90° com a descrição da nota) */
  nome?: string | null;
}

/** Custo por unidade base desta nota tantas vezes acima ou abaixo do custo de hoje gera aviso de conversão. */
export const VEZES_CUSTO_FORA_DO_PADRAO = 3;

/**
 * Nota numa unidade diferente da base do item com fator 1 ("1 UN = 1 MT"): quase sempre a conversão esquecida
 * (ex.: rolo de 240 m vindo como UN). As siglas já estão traduzidas pelo dicionário de unidades.
 */
export const conversaoFaltando = (unidadeCompra: string, unidadeBase: string | null | undefined, fator: number) =>
  !!unidadeBase && unidadeCompra.toUpperCase() !== unidadeBase.toUpperCase() && Math.abs(fator - 1) < 0.000001;

/** Quantas vezes o custo por unidade base desta nota se afasta do custo de hoje (médio; sem ele, o gerencial). */
export const desvioDoCusto = (custoNota: number, fator: number, item: DadosItemVinculado | undefined): number | null => {
  const referencia = item && Number(item.custoMedio) > 0 ? Number(item.custoMedio) : Number(item?.custoGerencial) || 0;
  if (!(referencia > 0) || !(custoNota > 0) || !(fator > 0)) return null;
  const porBase = custoNota / fator;
  return Math.max(porBase / referencia, referencia / porBase);
};

export interface Verificacao {
  codigo: string;
  mensagem: string;
  itens?: string[]; // sequências da NF afetadas
}

export interface ResultadoPenteFino {
  aprovavel: boolean;
  bloqueios: Verificacao[];
  avisos: Verificacao[];
  resumo: {
    totalItens: number;
    conferidos: number;
    novos: number;
    vinculados: number;
    valorItens: number;
    valorNota: number;
  };
}

export const STATUS_LOTE_FINALIZADO = ['IMPORTADO', 'DESCARTADO'];
const TOLERANCIA_TOTAL = 0.05;

const num = (value: unknown): number => Number(value) || 0;
const seq = (item: StagingItemRow): string => String(item.item_nfe_seq || item.id);
const texto = (value: unknown): string => String(value ?? '').trim();

export const lerMapeamento = (item: StagingItemRow): Record<string, any> => {
  if (!item.mapeamento_json) return {};
  try {
    return JSON.parse(item.mapeamento_json) || {};
  } catch {
    return {};
  }
};

export const isItemNovo = (item: StagingItemRow): boolean => !item.produto_id_sistema;

// ------------------------------------------------------------------ SKU do item novo
// Raiz (itens_core.sku): sempre gerado pelo sistema, sequencial e oculto (IT-000123).
// Customizado (o que o operador vê): o digitado no mapeamento; se vazio, código do fornecedor para itens de venda
// e sequencial (CON-000045 / ATV-000012) para consumo e patrimônio.
const TIPOS_FORA_DA_VENDA = ['CONSUMO', 'INSUMO', 'ATIVO'];

export const tipoRecursoDoMapeamento = (item: StagingItemRow): string => {
  const m = lerMapeamento(item);
  return String(m.tipo_recurso || m.draftIdentity?.tipo_recurso || 'PRODUTO').toUpperCase();
};

export const skuCustomizadoPlanejado = (item: StagingItemRow): string | null => {
  const draft = lerMapeamento(item).draftIdentity || {};
  const digitado = texto(draft.sku_comercial);
  if (digitado) return digitado;
  // Vazio: sequência gerada na aprovação com o id do banco (IT-/CON-/ATV-000123).
  // sku_interno/sku_sugerido são só a chave da linha na staging (LINHA-n) e nunca viram SKU.
  return null;
};

/** Chave do item novo na aprovação: linhas com o mesmo SKU customizado viram um item só (produto repetido na nota). */
export const chaveItemNovo = (item: StagingItemRow): string => {
  const sku = skuCustomizadoPlanejado(item);
  return sku ? `SKU:${sku.toUpperCase()}` : `LINHA:${texto(item.sku_sugerido).toUpperCase()}`;
};

// Formato das sequências geradas pelo sistema: digitado assim, colidiria com um código gerado depois
export const skuNoFormatoReservado = (sku: string | null | undefined) => /^(IT|CON|ATV|TMP)-\d+$/i.test(String(sku || '').trim());

export const prefixoSkuSequencial = (tipoRecurso: string): string => {
  const t = String(tipoRecurso || '').toUpperCase();
  if (t === 'CONSUMO' || t === 'INSUMO') return 'CON';
  if (t === 'ATIVO') return 'ATV';
  return 'IT';
};

export const skuSequencial = (prefixo: string, idItem: number): string => `${prefixo}-${String(idItem).padStart(6, '0')}`;

// Destinos da linha (depósitos); para item vinculado o tipo vem do catálogo na aprovação
export const destinosDoItem = (item: StagingItemRow, tipoRecurso?: string) =>
  lerDestinos(lerMapeamento(item).destinos, num(item.quantidade_recebida), tipoRecurso || tipoRecursoDoMapeamento(item));

// GTIN que será gravado no item (manual tem prioridade sobre o XML)
export const gtinDoItem = (item: StagingItemRow): string | null =>
  gtinEfetivo(lerMapeamento(item).gtin_manual, item.ean);

export interface ConversaoCompra {
  unidadeCompra: string;  // unidade da NF (uCom)
  unidadeBase: string;    // unidade de estoque do item
  fator: number;          // unidades base em 1 unidade da NF
}

// Sigla da unidade como veio na nota (ou a escolhida no mapeamento), sem tradução
export const siglaDaNota = (item: StagingItemRow): string =>
  normalizarSigla(lerMapeamento(item).conversaoCompra?.unidade_compra || item.unidade_original || 'UN');

// Conversão escolhida no mapeamento; sem ela, 1 unidade da NF = 1 unidade base.
// `canon` traduz as siglas para a unidade interna (dicionário de unidades de entrada: M -> MT).
export const lerConversaoCompra = (item: StagingItemRow, canon: (s: string) => string = normalizarSigla): ConversaoCompra => {
  const conv = lerMapeamento(item).conversaoCompra || {};
  const unidadeCompra = canon(siglaDaNota(item));
  const fatorInformado = conv.fator === undefined || conv.fator === null ? 1 : Number(conv.fator);
  return {
    unidadeCompra,
    unidadeBase: conv.unidade_base ? canon(normalizarSigla(conv.unidade_base)) : unidadeCompra,
    fator: Number.isFinite(fatorInformado) ? fatorInformado : NaN,
  };
};

export const avaliarPenteFino = (
  lote: LoteRow,
  itens: StagingItemRow[],
  ctx: PenteFinoContexto
): ResultadoPenteFino => {
  const bloqueios: Verificacao[] = [];
  const avisos: Verificacao[] = [];
  const canon = canonizar(ctx.unidades);
  const conversao = (i: StagingItemRow) => lerConversaoCompra(i, canon);

  const coletar = (lista: Verificacao[], codigo: string, mensagem: string, filtro: (i: StagingItemRow) => boolean) => {
    const afetados = itens.filter(filtro).map(seq);
    if (afetados.length > 0) lista.push({ codigo, mensagem, itens: afetados });
  };

  if (STATUS_LOTE_FINALIZADO.includes(lote.status)) {
    bloqueios.push({ codigo: 'LOTE_FINALIZADO', mensagem: `Lote já está ${lote.status}.` });
  }
  if (itens.length === 0) {
    bloqueios.push({ codigo: 'SEM_ITENS', mensagem: 'Lote sem itens na staging.' });
  }

  // Boletos da nota: duplicatas do XML precisam estar no contas a pagar (ou dispensadas com motivo)
  const cob = ctx.cobranca;
  if (cob && cob.duplicatas > 0 && cob.titulos === 0 && !cob.dispensado) {
    bloqueios.push({
      codigo: 'COBRANCA_NAO_LANCADA',
      mensagem: `A nota tem ${cob.duplicatas} duplicata(s) (R$ ${cob.totalDuplicatas.toFixed(2).replace('.', ',')}) que não foram lançadas no contas a pagar. Abra "Cobrança" no topo da nota e lance os boletos (ou dispense, se já foi paga).`,
    });
  }
  if (cob && cob.duplicatas > 0 && cob.titulos > 0 && Math.abs(cob.totalTitulos - cob.totalDuplicatas) > 0.009) {
    avisos.push({
      codigo: 'COBRANCA_DIVERGENTE',
      mensagem: `Total lançado no contas a pagar (R$ ${cob.totalTitulos.toFixed(2).replace('.', ',')}) diferente das duplicatas da nota (R$ ${cob.totalDuplicatas.toFixed(2).replace('.', ',')}).`,
    });
  }
  if (cob && cob.duplicatas > 0 && cob.dispensado) {
    avisos.push({ codigo: 'COBRANCA_DISPENSADA', mensagem: `Cobrança da nota dispensada: ${cob.motivoDispensa || 'sem motivo'}.` });
  }

  coletar(bloqueios, 'ITEM_SEM_VINCULO', 'Itens sem vínculo (nem item do catálogo nem cadastro novo).',
    i => isItemNovo(i) && !texto(i.sku_sugerido));
  coletar(bloqueios, 'ITEM_NOVO_SEM_NOME', 'Itens novos sem nome interno definido.',
    i => isItemNovo(i) && !!texto(i.sku_sugerido) && !texto(i.nome_item_sugerido));
  coletar(bloqueios, 'ITEM_NAO_CONFERIDO', 'Itens ainda não conferidos.',
    i => Number(i.is_confirmed) !== 1);
  coletar(bloqueios, 'PRODUTO_INEXISTENTE', 'Itens vinculados a um produto que não existe mais no catálogo.',
    i => !isItemNovo(i) && !ctx.idsItensExistentes.has(Number(i.produto_id_sistema)));
  coletar(bloqueios, 'SKU_JA_EXISTE', 'SKU customizado do novo item já existe no catálogo (vincule ao existente ou altere o SKU).',
    i => {
      const sku = isItemNovo(i) ? skuCustomizadoPlanejado(i) : null;
      return !!sku && ctx.skusExistentes.has(sku.toUpperCase());
    });
  coletar(bloqueios, 'SKU_RESERVADO', 'SKU customizado no formato das sequências do sistema (IT-/CON-/ATV-000123): deixe vazio para gerar ou use outro código.',
    i => isItemNovo(i) && skuNoFormatoReservado(skuCustomizadoPlanejado(i)));
  // Mesmo SKU customizado em mais de uma linha nova: só agrupa num item depois que o operador confirma na
  // conferência que são o mesmo produto (o fornecedor pode repetir código em produtos diferentes)
  const skuRepetido = (i: StagingItemRow) => {
    const sku = isItemNovo(i) ? skuCustomizadoPlanejado(i)?.toUpperCase() : null;
    return sku && itens.filter(o => isItemNovo(o) && skuCustomizadoPlanejado(o)?.toUpperCase() === sku).length > 1 ? sku : null;
  };
  const agrupamentoConfirmado = (i: StagingItemRow, sku: string) =>
    texto(lerMapeamento(i).agrupamentoConfirmado).toUpperCase() === sku;
  const grupoConfirmado = (sku: string) =>
    itens.filter(o => isItemNovo(o) && skuCustomizadoPlanejado(o)?.toUpperCase() === sku).every(o => agrupamentoConfirmado(o, sku));
  coletar(bloqueios, 'SKU_REPETIDO_NA_NOTA', 'Itens novos com o mesmo SKU customizado: confirme na conferência se são o mesmo produto (agrupa num item só) ou mude o SKU de um deles.',
    i => { const sku = skuRepetido(i); return !!sku && !grupoConfirmado(sku); });
  coletar(avisos, 'SKU_AGRUPADO', 'Linhas confirmadas como o mesmo produto: entram como um único item no catálogo, com as quantidades somadas no estoque.',
    i => { const sku = skuRepetido(i); return !!sku && grupoConfirmado(sku); });
  coletar(bloqueios, 'DESTINO_INVALIDO', 'Divisão entre depósitos não confere com a quantidade recebida.',
    i => validarDestinos(lerMapeamento(i).destinos, num(i.quantidade_recebida)) !== null);
  coletar(bloqueios, 'DESTINO_INCOMPATIVEL', 'Destino não combina com o tipo de entrada (ex.: produto de venda inteiro no almoxarifado). Ajuste o destino ou o tipo.',
    i => validarDestinos(lerMapeamento(i).destinos, num(i.quantidade_recebida)) === null
      && destinoIncompativel(lerMapeamento(i).destinos, num(i.quantidade_recebida), tipoRecursoDoMapeamento(i)) !== null);
  coletar(bloqueios, 'CUSTO_INVALIDO', 'Itens recebidos com custo unitário zerado.',
    i => num(i.quantidade_recebida) > 0 && num(i.custo_unitario_final || i.preco_custo_unitario) <= 0);

  coletar(bloqueios, 'FATOR_INVALIDO', 'Itens com fator de conversão de compra inválido (precisa ser maior que zero).',
    i => !(conversao(i).fator > 0));

  // Item já cadastrado: a conversão é conferida contra a unidade base real dele (não a que veio no mapeamento)
  const baseReal = (i: StagingItemRow) => {
    const dados = isItemNovo(i) ? undefined : ctx.itensVinculados?.get(Number(i.produto_id_sistema));
    return dados?.unidadeBase ? canon(normalizarSigla(dados.unidadeBase)) : null;
  };
  const desvio = (i: StagingItemRow) => (isItemNovo(i) || num(i.quantidade_recebida) <= 0 ? null
    : desvioDoCusto(num(i.custo_unitario_final || i.preco_custo_unitario), conversao(i).fator, ctx.itensVinculados?.get(Number(i.produto_id_sistema))));
  const custoForaDoPadrao = (i: StagingItemRow) => { const d = desvio(i); return d !== null && d > VEZES_CUSTO_FORA_DO_PADRAO; };
  const semConversao = (i: StagingItemRow) => !isItemNovo(i) && conversaoFaltando(conversao(i).unidadeCompra, baseReal(i), conversao(i).fator);
  // Unidade diferente com fator 1 e custo fora do padrão: conversão esquecida (rolo de 240 m entrando como 1 m)
  coletar(bloqueios, 'CONVERSAO_FALTANDO', `Unidade da nota diferente da unidade do item, com fator 1, e custo por unidade mais de ${VEZES_CUSTO_FORA_DO_PADRAO}x fora do atual (ex.: rolo de 240 m vindo como UN). Na conferência, diga quanto da unidade do item vem em 1 unidade da nota (rolo de 240 m: fator 240).`,
    i => semConversao(i) && custoForaDoPadrao(i));
  // Só a unidade diferente (M x MT, UN x PC) com custo normal: costuma ser a mesma coisa com outro nome
  coletar(avisos, 'UNIDADE_SEM_CONVERSAO', 'Unidade da nota diferente da unidade do item, com fator 1. Se for a mesma coisa (M e MT, UN e PC), está certo; se for embalagem (caixa, rolo, pacote), informe o fator na conferência.',
    i => semConversao(i) && !custoForaDoPadrao(i));
  coletar(bloqueios, 'UNIDADE_BASE_DIFERENTE', 'A conversão aponta para uma unidade base diferente da que o item usa no catálogo. Abra o item na conferência e refaça a conversão.',
    i => {
      const base = baseReal(i);
      return !isItemNovo(i) && !!base && conversao(i).unidadeBase !== base && !semConversao(i);
    });
  coletar(avisos, 'CUSTO_FORA_DO_PADRAO', `Custo por unidade do item mais de ${VEZES_CUSTO_FORA_DO_PADRAO}x acima ou abaixo do custo atual: confira a conversão (fator) antes de dar entrada.`,
    i => custoForaDoPadrao(i) && !semConversao(i));

  coletar(bloqueios, 'CONFIG_VENDAS_INCOERENTE', 'Configuração de vendas do item novo não bate com a conversão de compra (unidade base ou fator).',
    i => {
      const config = lerMapeamento(i).configVendas;
      if (!isItemNovo(i) || !config || !Array.isArray(config.unidades) || config.unidades.length === 0) return false;
      const conv = conversao(i);
      const unidades = config.unidades as Array<{ sigla: string; fator: number; is_base: boolean }>;
      const base = unidades.find(u => u.is_base);
      if (!base || canon(base.sigla) !== conv.unidadeBase) return true;
      if (conv.unidadeCompra === conv.unidadeBase) return false;
      const compra = unidades.find(u => canon(u.sigla) === conv.unidadeCompra);
      return !compra || Math.abs(Number(compra.fator) - conv.fator) > 0.000001;
    });

  // Peça reta vinculada à curva (ou 45° na de 90°): a descrição da nota fala de um ângulo que o item não tem
  coletar(avisos, 'ANGULO_DIVERGENTE', 'A descrição da nota fala de um ângulo (90°, 45°, reto) que o item vinculado não tem: confira se o vínculo está certo (ex.: adaptador 90° vinculado ao reto).',
    i => !isItemNovo(i) && divergenciaDeAngulo(i.nome_fornecedor, ctx.itensVinculados?.get(Number(i.produto_id_sistema))?.nome) !== null);
  coletar(avisos, 'GTIN_INVALIDO', 'Itens com GTIN inválido (dígito verificador): o código não será gravado. Corrija na conferência.',
    i => {
      const gtin = gtinDoItem(i);
      return gtin !== null && !validarGtin(gtin);
    });
  coletar(avisos, 'GTIN_EM_USO', 'Itens com GTIN já usado por outro item do catálogo: o código não será gravado neste item.',
    i => {
      const gtin = gtinDoItem(i);
      if (!gtin || !validarGtin(gtin) || !ctx.gtinsEmUso) return false;
      const dono = ctx.gtinsEmUso.get(gtin);
      return dono !== undefined && (isItemNovo(i) || dono !== Number(i.produto_id_sistema));
    });
  coletar(avisos, 'SEM_GTIN', 'Itens sem código de barras (XML "SEM GTIN" e nenhum informado).',
    i => isSemGtin(lerMapeamento(i).gtin_manual) && isSemGtin(i.ean));

  coletar(avisos, 'CONVERSAO_UNIDADE', 'Itens com conversão de unidade: a quantidade da NF será multiplicada pelo fator no estoque.',
    i => conversao(i).fator > 0 && conversao(i).fator !== 1);
  coletar(avisos, 'DIVERGENCIA_QUANTIDADE', 'Quantidade recebida diferente da nota (entra a quantidade recebida).',
    i => Math.abs(num(i.quantidade_recebida) - num(i.quantidade)) > 0.0001);
  coletar(avisos, 'QUANTIDADE_ZERO', 'Itens com quantidade recebida zero não geram movimento de estoque.',
    i => num(i.quantidade_recebida) <= 0);
  coletar(avisos, 'FORA_DA_VENDA', 'Itens (ou parte deles) que entram no almoxarifado ou patrimônio: não ficam disponíveis no PDV.',
    i => destinosDoItem(i).some(d => d.deposito !== 'VENDA'));

  const valorItens = itens.reduce((acc, i) => acc + num(i.valor_total_nfe), 0);
  const valorNota = num(lote.valor_total_nf_xml) + num(lote.frete_adicional_valor);
  if (itens.length > 0 && valorNota > 0 && Math.abs(valorItens - valorNota) > TOLERANCIA_TOTAL) {
    avisos.push({
      codigo: 'TOTAL_DIVERGENTE',
      mensagem: `Soma dos custos dos itens (R$ ${valorItens.toFixed(2)}) difere do total da nota + frete adicional (R$ ${valorNota.toFixed(2)}).`,
    });
  }

  // Unidade da nota: precisa ser do cadastro ou ter equivalência no dicionário (senão cria unidades duplicadas: M, MT, MTS)
  if (ctx.unidades) {
    const resolver = ctx.unidades;
    const naoReconhecidas = [...new Set(itens.map(siglaDaNota).filter(sg => resolver(sg).origem === null))];
    if (naoReconhecidas.length > 0) {
      coletar(bloqueios, 'UNIDADE_NAO_RECONHECIDA',
        `Unidade da nota não reconhecida (${naoReconhecidas.join(', ')}): diga na conferência a qual unidade do cadastro ela equivale.`,
        i => resolver(siglaDaNota(i)).origem === null);
    }
    const traduzidas = [...new Set(itens.map(siglaDaNota)
      .filter(sg => { const r = resolver(sg); return r.origem !== null && r.siglaInterna !== sg; })
      .map(sg => `${sg} → ${resolver(sg).siglaInterna}`))];
    if (traduzidas.length > 0) {
      coletar(avisos, 'UNIDADE_TRADUZIDA', `Unidades da nota traduzidas pelo dicionário (${traduzidas.join(', ')}).`,
        i => { const r = resolver(siglaDaNota(i)); return r.origem !== null && r.siglaInterna !== siglaDaNota(i); });
    }
  }

  // Sem o fornecedor cadastrado a entrada fica sem vínculo item x fornecedor (as próximas notas não reconhecem
  // os itens) e sem a quem atribuir a compra: bloqueia até cadastrar (botão Cadastrar no card do fornecedor)
  if (!ctx.fornecedorCadastrado) {
    bloqueios.push({
      codigo: 'FORNECEDOR_NAO_CADASTRADO',
      mensagem: 'Fornecedor da NF não cadastrado: cadastre-o (card do Fornecedor, botão Cadastrar) antes de dar entrada.',
    });
  }

  const novos = itens.filter(isItemNovo).length;
  return {
    aprovavel: bloqueios.length === 0,
    bloqueios,
    avisos,
    resumo: {
      totalItens: itens.length,
      conferidos: itens.filter(i => Number(i.is_confirmed) === 1).length,
      novos,
      vinculados: itens.length - novos,
      valorItens: Number(valorItens.toFixed(2)),
      valorNota: Number(valorNota.toFixed(2)),
    },
  };
};

// Custo médio após estornar uma entrada (tira do saldo o que entrou, pelo custo com que entrou).
// Saldo zerado ou conta sem sentido (custo negativo) mantém o custo médio anterior.
export const calcularCustoMedioEstorno = (saldoAnterior: number, custoMedioAnterior: number, quantidade: number, custoUnitario: number): number => {
  const saldoPosterior = saldoAnterior - quantidade;
  if (saldoPosterior <= 0.0000001) return custoMedioAnterior;
  const resultado = (saldoAnterior * custoMedioAnterior - quantidade * custoUnitario) / saldoPosterior;
  return resultado > 0 ? resultado : custoMedioAnterior;
};

// Custo médio ponderado após uma entrada
export const calcularCustoMedio = (saldoAnterior: number, custoMedioAnterior: number, quantidade: number, custoUnitario: number): number => {
  const saldoPosterior = saldoAnterior + quantidade;
  if (saldoAnterior <= 0 || saldoPosterior <= 0) return custoUnitario;
  return (saldoAnterior * custoMedioAnterior + quantidade * custoUnitario) / saldoPosterior;
};
