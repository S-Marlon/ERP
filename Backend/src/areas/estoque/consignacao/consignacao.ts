// Consignação: mercadoria de outra loja (parceiro) que fica na nossa prateleira e vendemos por comissão.
// O saldo físico total continua em estoque_saldos_itens; a parte de cada parceiro fica em estoque_consignacao_saldos
// e o que é nosso = total − parceiros. Regras puras (sem banco), com teste. Ver docs/plano-consignacao.md.
import { cnpjValido, limparCnpj } from '../../parceiros/cnpj';
import { r2, r4 } from '../../../infra/numeros';

export class ErroConsignacao extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const FREQUENCIAS_ACERTO = ['SEMANAL', 'QUINZENAL', 'MENSAL'] as const;
export type FrequenciaAcerto = typeof FREQUENCIAS_ACERTO[number];
export const DIRECOES_TROCA = ['PARA_PARCEIRO', 'DO_PARCEIRO'] as const;
export type DirecaoTroca = typeof DIRECOES_TROCA[number];

export const ORIGEM_RECEBIMENTO = 'CONSIGNACAO_RECEBIMENTO';
export const ORIGEM_RETORNO = 'CONSIGNACAO_RETORNO';
export const ORIGEM_TROCA = 'CONSIGNACAO_TROCA';
export const ORIGEM_ENTREGA = 'CONSIGNACAO_ENTREGA';
export const ORIGEM_COMPRA = 'CONSIGNACAO_COMPRA';

/**
 * Movimento entre as lojas: TROCA só muda o dono (fica na prateleira); ENTREGA é o nosso que sai da prateleira para a
 * loja dele (sempre PARA_PARCEIRO); COMPRA é o dele que chega já como nosso (sempre DO_PARCEIRO).
 */
export const TIPOS_TROCA = ['TROCA', 'ENTREGA', 'COMPRA'] as const;
export type TipoTroca = typeof TIPOS_TROCA[number];
export const conferirTipoTroca = (tipo: unknown, direcao: unknown): TipoTroca => {
  const t = String(tipo || 'TROCA').toUpperCase() as TipoTroca;
  if (!TIPOS_TROCA.includes(t)) throw new ErroConsignacao('Tipo de movimento inválido.');
  if (!DIRECOES_TROCA.includes(direcao as DirecaoTroca)) throw new ErroConsignacao('Direção da troca inválida.');
  if (t === 'ENTREGA' && direcao !== 'PARA_PARCEIRO') throw new ErroConsignacao('A entrega é sempre do nosso para o parceiro.');
  if (t === 'COMPRA' && direcao !== 'DO_PARCEIRO') throw new ErroConsignacao('A compra é sempre do parceiro para nós.');
  return t;
};

const pctOuNulo = (v: unknown, max: number, rotulo: string): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new ErroConsignacao(`${rotulo} inválida (0 a ${Math.round(max * 100)}%).`);
  return r4(n);
};

export interface DadosParceiro {
  nome: string; cnpj: string | null; contato: string | null; chavePix: string | null;
  comissaoPct: number; margemPadrao: number | null; margemMinima: number | null;
  acertoFrequencia: FrequenciaAcerto; ativo: boolean; observacao: string | null;
}

/** Cadastro do parceiro e o acordo: comissão (fração, 0.08 = 8%), margem de preço, margem mínima e frequência do acerto. */
export const lerParceiro = (b: any): DadosParceiro => {
  const nome = String(b?.nome ?? '').trim().slice(0, 150);
  if (!nome) throw new ErroConsignacao('Informe o nome do parceiro.');
  const cnpj = limparCnpj(b?.cnpj) || null;
  if (cnpj && !cnpjValido(cnpj)) throw new ErroConsignacao('CNPJ inválido.');
  const comissao = pctOuNulo(b?.comissaoPct, 0.5, 'Comissão');
  if (comissao === null) throw new ErroConsignacao('Informe a comissão.');
  const margemPadrao = pctOuNulo(b?.margemPadrao, 0.9, 'Margem padrão');
  const margemMinima = pctOuNulo(b?.margemMinima, 0.9, 'Margem mínima');
  if (margemPadrao !== null && margemMinima !== null && margemMinima > margemPadrao) {
    throw new ErroConsignacao('A margem mínima não pode ser maior que a margem padrão.');
  }
  const freq = String(b?.acertoFrequencia || 'MENSAL').toUpperCase() as FrequenciaAcerto;
  if (!FREQUENCIAS_ACERTO.includes(freq)) throw new ErroConsignacao('Frequência do acerto inválida.');
  const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
  return {
    nome, cnpj, contato: texto(b?.contato, 100), chavePix: texto(b?.chavePix, 100),
    comissaoPct: comissao, margemPadrao, margemMinima, acertoFrequencia: freq,
    ativo: b?.ativo === undefined ? true : Boolean(b.ativo), observacao: texto(b?.observacao, 255),
  };
};

/** Dono da categoria: o dela ou, sem dono próprio, o da categoria de cima mais próxima. null = nossa. */
export const donoDaCategoria = (
  arvore: Array<{ id: string; pai: string | null }>, donos: Map<string, number>, idCategoria: string | number | null | undefined,
): { idParceiro: number | null; herdado: boolean; deCategoria: string | null } => {
  const pais = new Map(arvore.map(c => [String(c.id), c.pai]));
  let atual: string | null = idCategoria === null || idCategoria === undefined ? null : String(idCategoria);
  const vistos = new Set<string>();
  let primeiro = true;
  while (atual && !vistos.has(atual)) {
    vistos.add(atual);
    if (donos.has(atual)) return { idParceiro: donos.get(atual)!, herdado: !primeiro, deCategoria: atual };
    atual = pais.get(atual) ?? null;
    primeiro = false;
  }
  return { idParceiro: null, herdado: false, deCategoria: null };
};

/**
 * Dono da linha do item: o marcado no próprio item (item do parceiro numa categoria nossa) ou, sem ele, o da categoria
 * (herdado das categorias de cima). null = nosso. Não depende de estoque: vale para item ainda sem saldo.
 */
export const donoDoItem = (
  donoMarcado: number | null | undefined,
  arvore: Array<{ id: string; pai: string | null }>, donosCategoria: Map<string, number>, idCategoria: string | number | null | undefined,
): { idParceiro: number | null; origem: 'ITEM' | 'CATEGORIA' | null } => {
  if (donoMarcado) return { idParceiro: Number(donoMarcado), origem: 'ITEM' };
  const c = donoDaCategoria(arvore, donosCategoria, idCategoria);
  return c.idParceiro ? { idParceiro: c.idParceiro, origem: 'CATEGORIA' } : { idParceiro: null, origem: null };
};

/** Partes do item: o total físico, quanto é dos parceiros e quanto é nosso. Parceiro acima do físico = inconsistente. */
export const partesDoItem = (total: number, parceiros: Array<{ quantidade: number }>) => {
  const doParceiro = r4(parceiros.reduce((a, p) => a + (Number(p.quantidade) || 0), 0));
  const nosso = r4((Number(total) || 0) - doParceiro);
  return { total: r4(Number(total) || 0), doParceiro, nosso: Math.max(0, nosso), inconsistente: nosso < -0.0001 };
};

/** Custo médio do parceiro depois de uma entrada (média ponderada; sem saldo anterior vale o custo novo). */
export const custoMedioAposEntrada = (qAnterior: number, custoAnterior: number, q: number, custo: number) => {
  const depois = qAnterior + q;
  if (qAnterior <= 0 || depois <= 0) return r4(custo);
  return r4((qAnterior * custoAnterior + q * custo) / depois);
};

/** Linhas de um recebimento ou retorno: soma itens repetidos e recusa quantidade zerada ou negativa. */
export const juntarLinhas = (itens: any): Array<{ idItem: number; quantidade: number; custoUnitario: number }> => {
  if (!Array.isArray(itens) || !itens.length) throw new ErroConsignacao('Sem itens.');
  const m = new Map<number, { idItem: number; quantidade: number; custoUnitario: number }>();
  for (const i of itens) {
    const idItem = Number(i?.idItem);
    const q = Number(i?.quantidade);
    if (!(idItem > 0)) throw new ErroConsignacao('Item inválido.');
    if (!(q > 0)) throw new ErroConsignacao('Quantidade deve ser maior que zero.');
    const custo = Math.max(0, Number(i?.custoUnitario) || 0);
    const atual = m.get(idItem);
    if (atual) atual.quantidade = r4(atual.quantidade + q);
    else m.set(idItem, { idItem, quantidade: r4(q), custoUnitario: r4(custo) });
  }
  return [...m.values()];
};

export interface DisponivelTroca { nosso: number; doParceiro: number; custoNosso: number; custoParceiro: number; nome?: string }

/**
 * Troca de dono (sem sair da prateleira): PARA_PARCEIRO tira do nosso e passa ao parceiro; DO_PARCEIRO o contrário.
 * Vale o custo de quem entrega (o nosso custo médio ou o custo médio do parceiro). Recusa quantidade acima do disponível.
 */
export const linhasDaTroca = (direcao: DirecaoTroca, itens: any, disponiveis: Map<number, DisponivelTroca>, tipo: TipoTroca = 'TROCA') => {
  if (!DIRECOES_TROCA.includes(direcao)) throw new ErroConsignacao('Direção da troca inválida.');
  const linhas = juntarLinhas(itens).map(l => {
    const d = disponiveis.get(l.idItem);
    // compra: a mercadoria chega agora (não precisa ter saldo); vale o custo dele, informado na linha
    if (tipo === 'COMPRA') {
      if (!(l.custoUnitario > 0)) throw new ErroConsignacao(`${d?.nome || `Item ${l.idItem}`}: informe o custo (o que o parceiro pagou).`);
      return { idItem: l.idItem, quantidade: l.quantidade, custoUnitario: l.custoUnitario, valorTotal: r2(l.custoUnitario * l.quantidade) };
    }
    const tem = d ? (direcao === 'PARA_PARCEIRO' ? d.nosso : d.doParceiro) : 0;
    if (l.quantidade > tem + 0.0001) {
      throw new ErroConsignacao(`${d?.nome || `Item ${l.idItem}`}: só há ${tem} ${direcao === 'PARA_PARCEIRO' ? 'nosso' : 'do parceiro'} para trocar.`, 409);
    }
    const custo = d ? (direcao === 'PARA_PARCEIRO' ? d.custoNosso : d.custoParceiro) : 0;
    return { idItem: l.idItem, quantidade: l.quantidade, custoUnitario: r4(custo), valorTotal: r2(custo * l.quantidade) };
  });
  return { linhas, valorTotal: r2(linhas.reduce((a, l) => a + l.valorTotal, 0)) };
};

export const DIRECOES_ACERTO = ['PAGAMOS', 'RECEBEMOS'] as const;
export const FORMAS_ACERTO = ['PIX', 'DINHEIRO', 'TRANSFERENCIA', 'MERCADORIA', 'OUTRO'] as const;

/** Pagamento ou acerto entre as lojas: data (AAAA-MM-DD), quem pagou, valor, forma e observação. */
export const lerAcerto = (b: any) => {
  const data = String(b?.data || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(new Date(`${data}T12:00:00`).getTime())) throw new ErroConsignacao('Informe a data.');
  const direcao = String(b?.direcao || '').toUpperCase();
  if (!DIRECOES_ACERTO.includes(direcao as any)) throw new ErroConsignacao('Informe quem pagou.');
  const valor = r2(Number(b?.valor) || 0);
  if (!(valor > 0)) throw new ErroConsignacao('Informe o valor.');
  const forma = String(b?.forma || 'PIX').toUpperCase();
  if (!FORMAS_ACERTO.includes(forma as any)) throw new ErroConsignacao('Forma inválida.');
  return { data, direcao: direcao as typeof DIRECOES_ACERTO[number], valor, forma, observacao: String(b?.observacao ?? '').trim().slice(0, 255) || null };
};

export interface LancamentoConta {
  chave: string; data: string; origem: 'MOVIMENTO' | 'ACERTO' | 'VENDA' | 'RECEBIDO'; tipo: string; direcao: string; valor: number; valido: boolean;
}

/** Formas em que o cliente pode pagar direto na conta do parceiro (PIX dele, maquininha dele, transferência). */
export const FORMAS_NA_CONTA_DO_PARCEIRO = ['PIX', 'DEBITO', 'CREDITO', 'TRANSFERENCIA'];

/** Conta que recebeu o pagamento: null = conta da loja; id do parceiro = entrou na conta dele (só nas formas acima). */
export const recebedorDoPagamento = (forma: string, idParceiro: unknown): number | null => {
  const id = Number(idParceiro) || 0;
  if (!id) return null;
  if (!FORMAS_NA_CONTA_DO_PARCEIRO.includes(String(forma).toUpperCase())) {
    throw new ErroConsignacao('Só PIX, cartão ou transferência podem entrar na conta do parceiro.');
  }
  return id;
};

/**
 * Pagamentos de vendas que entraram na conta do parceiro, agrupados por dia: ele recebeu o dinheiro todo da venda
 * (o nosso e o dele), então o valor soma na conta (ele nos deve); o repasse da parte dele desconta como sempre.
 * Ex.: venda de R$ 100 só de itens dele paga no PIX dele = +100 recebido − 92 repasse = ele nos deve os 8% (R$ 8).
 */
export const recebidosPeloParceiro = (pagamentos: Array<{ idVenda: number; dia: string; valor: number }>) => {
  const porDia = new Map<string, { valor: number; vendas: Array<{ idVenda: number; valor: number }> }>();
  for (const p of pagamentos) {
    if (!(p.valor > 0)) continue;
    const dia = p.dia.slice(0, 10);
    if (!porDia.has(dia)) porDia.set(dia, { valor: 0, vendas: [] });
    const d = porDia.get(dia)!;
    d.valor = r2(d.valor + p.valor);
    const v = d.vendas.find(x => x.idVenda === p.idVenda);
    if (v) v.valor = r2(v.valor + p.valor); else d.vendas.push({ idVenda: p.idVenda, valor: r2(p.valor) });
  }
  return [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, d]) => ({ dia, valor: d.valor, vendas: d.vendas }));
};

/**
 * Período da prestação de contas: `inicio` e `fim` (AAAA-MM-DD, ex.: a semana) ou o mês (`mes` AAAA-MM).
 * Sem nada, o mês de `hoje`.
 */
export const periodoDaPrestacao = (q: { mes?: unknown; inicio?: unknown; fim?: unknown }, hoje: string) => {
  const data = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
  const inicio = data(q.inicio);
  const fim = data(q.fim);
  if (inicio && fim) {
    if (fim < inicio) throw new ErroConsignacao('O fim do período é antes do início.');
    return { inicio, fim, mes: null as string | null };
  }
  const mes = /^\d{4}-\d{2}$/.test(String(q.mes || '')) ? String(q.mes) : hoje.slice(0, 7);
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, '0')}`, mes };
};

/**
 * Conta corrente com o parceiro, em ordem de data. Saldo positivo = o parceiro nos deve.
 * Mercadoria que passamos a ele (troca ou entrega) soma; a que recebemos dele (troca ou compra) diminui;
 * pagamento que ele nos fez diminui; pagamento que fizemos a ele soma; o repasse das vendas dele (o que é dele do que
 * entrou) diminui (devemos a ele); pagamento de venda que entrou na conta dele soma (ele recebeu o que era nosso).
 * Estornados não contam.
 */
export const extratoDaConta = <T extends LancamentoConta>(lancamentos: T[]) => {
  const sinal = (l: LancamentoConta) => (l.origem === 'VENDA' ? -1
    : l.origem === 'RECEBIDO' ? 1
    : l.origem === 'ACERTO' ? (l.direcao === 'PAGAMOS' ? 1 : -1)
      : (l.direcao === 'PARA_PARCEIRO' ? 1 : -1));
  let saldo = 0;
  const linhas = [...lancamentos].sort((a, b) => a.data.localeCompare(b.data) || a.chave.localeCompare(b.chave)).map(l => {
    const efeito = l.valido ? r2(sinal(l) * l.valor) : 0;
    saldo = r2(saldo + efeito);
    return { ...l, efeito, saldo };
  });
  const soma = (f: (l: LancamentoConta) => boolean) => r2(lancamentos.filter(l => l.valido && f(l)).reduce((a, l) => a + l.valor, 0));
  return {
    linhas,
    passamos: soma(l => l.origem === 'MOVIMENTO' && l.direcao === 'PARA_PARCEIRO'),
    recebemos: soma(l => l.origem === 'MOVIMENTO' && l.direcao === 'DO_PARCEIRO'),
    pagamos: soma(l => l.origem === 'ACERTO' && l.direcao === 'PAGAMOS'),
    recebidoDele: soma(l => l.origem === 'ACERTO' && l.direcao === 'RECEBEMOS'),
    repasses: soma(l => l.origem === 'VENDA'),
    recebidoPeloParceiro: soma(l => l.origem === 'RECEBIDO'),
    saldo,
    aFavorDe: saldo > 0.004 ? 'NOS' as const : saldo < -0.004 ? 'PARCEIRO' as const : null,
  };
};

/** Posição por dono: o que é nosso e o que é do parceiro na prateleira, por categoria, com o custo e os totais. */
export const posicaoPorCategoria = (itens: Array<{ categoria: string | null; nosso: number; doParceiro: number; custoNosso: number; custoParceiro: number }>) => {
  const grupos = new Map<string, { categoria: string; itens: number; qtdNosso: number; valorNosso: number; qtdParceiro: number; valorParceiro: number }>();
  for (const i of itens) {
    const k = i.categoria || 'Sem categoria';
    if (!grupos.has(k)) grupos.set(k, { categoria: k, itens: 0, qtdNosso: 0, valorNosso: 0, qtdParceiro: 0, valorParceiro: 0 });
    const g = grupos.get(k)!;
    g.itens += 1;
    g.qtdNosso = r4(g.qtdNosso + Math.max(0, i.nosso));
    g.valorNosso = r2(g.valorNosso + r2(Math.max(0, i.nosso) * i.custoNosso));
    g.qtdParceiro = r4(g.qtdParceiro + Math.max(0, i.doParceiro));
    g.valorParceiro = r2(g.valorParceiro + r2(Math.max(0, i.doParceiro) * i.custoParceiro));
  }
  const lista = [...grupos.values()].sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR'));
  return {
    categorias: lista,
    valorNosso: r2(lista.reduce((a, g) => a + g.valorNosso, 0)),
    valorParceiro: r2(lista.reduce((a, g) => a + g.valorParceiro, 0)),
  };
};

/** Do XML da NF de entrada: o CNPJ do destinatário e os CFOPs das linhas (para sugerir o dono da nota). */
export const dadosDoXmlParaDono = (xml: string | null | undefined) => {
  const x = String(xml || '');
  const dest = x.match(/<dest>([\s\S]*?)<\/dest>/i)?.[1] || '';
  const cnpjDestinatario = dest.match(/<CNPJ>(\d{14})<\/CNPJ>/i)?.[1] || null;
  const cfops = [...new Set([...x.matchAll(/<CFOP>(\d{4})<\/CFOP>/gi)].map(m => m[1]))];
  return { cnpjDestinatario, cfops };
};

/** CFOP de remessa em consignação (saída do fornecedor/parceiro). */
export const CFOPS_CONSIGNACAO = ['5917', '6917'];

/**
 * Sugestão do dono da nota (o operador confirma): emitida para o CNPJ do parceiro; CFOP de consignação com um só parceiro
 * ativo; ou todos os itens vinculados em categorias de um mesmo parceiro. Sem sinal claro: nenhuma sugestão.
 */
export const sugerirDonoDaNota = (p: {
  cnpjDestinatario: string | null; cfops: string[]; donosDasLinhas: Array<number | null>;
  parceiros: Array<{ id: number; nome: string; cnpj: string | null; ativo: boolean }>;
}): { idParceiro: number; motivo: string } | null => {
  const ativos = p.parceiros.filter(x => x.ativo);
  const porCnpj = p.cnpjDestinatario ? ativos.find(x => x.cnpj && x.cnpj === p.cnpjDestinatario) : null;
  if (porCnpj) return { idParceiro: porCnpj.id, motivo: `A nota foi emitida para o CNPJ de ${porCnpj.nome}.` };
  if (p.cfops.some(c => CFOPS_CONSIGNACAO.includes(c)) && ativos.length === 1) {
    return { idParceiro: ativos[0].id, motivo: `A nota tem CFOP de remessa em consignação (${p.cfops.filter(c => CFOPS_CONSIGNACAO.includes(c)).join(', ')}).` };
  }
  const donos = p.donosDasLinhas;
  if (donos.length && donos.every(d => d !== null && d === donos[0])) {
    const dono = ativos.find(x => x.id === donos[0]);
    if (dono) return { idParceiro: dono.id, motivo: `Todos os itens são de categorias de ${dono.nome}.` };
  }
  return null;
};

export interface VendaComRepasse {
  idVenda: number; data: string; repasse: number;
  /** O que a venda vale hoje (total − devolvido). */
  total: number;
  /** Parcelas a prazo ativas (valor atual) e os recebimentos delas (data AAAA-MM-DD e valor). */
  prazo: number; recebimentos: Array<{ data: string; valor: number }>;
}

/**
 * Repasse das vendas ao parceiro quando o dinheiro entra: a parte à vista (dinheiro, PIX, cartão) conta no dia da venda;
 * a parte a prazo, no dia de cada recebimento, na proporção do valor recebido. O que falta receber fica pendente.
 * Lançamentos agrupados por dia (com as vendas de cada um).
 */
export const repassesDasVendas = (vendas: VendaComRepasse[]) => {
  const porDia = new Map<string, { valor: number; vendas: Array<{ idVenda: number; valor: number; aPrazo: boolean }> }>();
  let pendente = 0;
  const lancar = (dia: string, idVenda: number, valor: number, aPrazo: boolean) => {
    if (Math.abs(valor) < 0.005) return;
    if (!porDia.has(dia)) porDia.set(dia, { valor: 0, vendas: [] });
    const d = porDia.get(dia)!;
    d.valor = r2(d.valor + valor);
    d.vendas.push({ idVenda, valor, aPrazo });
  };
  for (const v of vendas) {
    if (!(v.total > 0) || Math.abs(v.repasse) < 0.005) continue;
    const prazo = Math.min(Math.max(0, v.prazo), v.total);
    const aVista = v.total - prazo;
    lancar(v.data.slice(0, 10), v.idVenda, r2((v.repasse * aVista) / v.total), false);
    let recebido = 0;
    for (const b of v.recebimentos) {
      const valor = Math.min(b.valor, prazo - recebido);
      if (!(valor > 0)) continue;
      recebido += valor;
      lancar(b.data.slice(0, 10), v.idVenda, r2((v.repasse * valor) / v.total), true);
    }
    pendente = r2(pendente + (v.repasse * (prazo - recebido)) / v.total);
  }
  return {
    lancamentos: [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, d]) => ({ dia, valor: d.valor, vendas: d.vendas })),
    pendente: r2(pendente),
  };
};

/**
 * Ajuste de estoque (inventário, ajuste manual, consumo interno) num item com mercadoria de parceiro: de quem é a diferença.
 * - Contagem com a parte do parceiro acima do físico (saiu por fora, ex.: Mercado Livre): primeiro acerta a parte dele
 *   até o físico (`acerto`, sem mexer no físico).
 * - Falta (saída): sai primeiro do nosso (a guarda é nossa); faltando, do parceiro. Consumo interno só pode usar o nosso.
 * - Sobra (entrada): na contagem de item que é só do parceiro, é dele; senão, nossa.
 * `pecas` somam a quantidade do movimento físico, todas no mesmo sentido.
 */
export const dividirAjuste = (p: {
  total: number; parceiros: Array<{ idParceiro: number; quantidade: number }>; tipo: 'ENTRADA' | 'SAIDA'; quantidade: number;
  contagem: boolean; somenteNosso?: boolean;
  /** Parceiro dono da linha (marcado no item ou pela categoria): a sobra da contagem é dele, mesmo sem saldo dele ainda. */
  donoDaLinha?: number | null;
  /** Entrada ou saída lançada pelo próprio parceiro (acesso dele): tudo na parte dele; a saída não passa do que é dele. */
  doParceiro?: number | null;
}) => {
  const parceiros = p.parceiros.filter(x => x.quantidade > 0).map(x => ({ ...x })).sort((a, b) => b.quantidade - a.quantidade);
  const acerto: Array<{ idParceiro: number; quantidade: number }> = [];
  if (p.doParceiro && !p.contagem) {
    const q = r4(p.quantidade);
    if (q <= 0) return { acerto, pecas: [] as Array<{ idParceiro: number | null; quantidade: number }> };
    const dele = r4(parceiros.find(x => x.idParceiro === p.doParceiro)?.quantidade || 0);
    if (p.tipo === 'SAIDA' && q > dele + 0.0001) {
      throw new ErroConsignacao(`Só ${dele} deste item é seu na prateleira: a saída não pode passar disso.`, 409);
    }
    return { acerto, pecas: [{ idParceiro: p.doParceiro as number | null, quantidade: q }] };
  }
  if (p.contagem) {
    let excesso = r4(parceiros.reduce((a, x) => a + x.quantidade, 0) - Math.max(0, p.total));
    for (const x of parceiros) {
      if (excesso <= 0) break;
      const tira = r4(Math.min(x.quantidade, excesso));
      x.quantidade = r4(x.quantidade - tira);
      excesso = r4(excesso - tira);
      acerto.push({ idParceiro: x.idParceiro, quantidade: tira });
    }
  }
  const somaParceiros = r4(parceiros.reduce((a, x) => a + x.quantidade, 0));
  const nosso = Math.max(0, r4(p.total - somaParceiros));
  const q = r4(p.quantidade);
  const pecas: Array<{ idParceiro: number | null; quantidade: number }> = [];
  if (p.tipo === 'SAIDA') {
    if (p.somenteNosso && q > nosso + 0.0001) throw new ErroConsignacao(`Só ${nosso} é nosso; o resto é mercadoria do parceiro (não pode ir para consumo/outro depósito).`, 409);
    const doNosso = r4(Math.min(nosso, q));
    let resta = r4(q - doNosso);
    if (doNosso > 0) pecas.push({ idParceiro: null, quantidade: doNosso });
    for (const x of parceiros) {
      if (resta <= 0) break;
      const tira = r4(Math.min(x.quantidade, resta));
      if (tira > 0) { pecas.push({ idParceiro: x.idParceiro, quantidade: tira }); resta = r4(resta - tira); }
    }
    if (resta > 0) {
      const meu = pecas.find(x => x.idParceiro === null);
      if (meu) meu.quantidade = r4(meu.quantidade + resta); else pecas.unshift({ idParceiro: null, quantidade: resta });
    }
  } else if (q > 0) {
    const dele = p.contagem && p.donoDaLinha ? { idParceiro: p.donoDaLinha }
      : p.contagem && nosso <= 0 && somaParceiros > 0 ? parceiros.find(x => x.quantidade > 0) : null;
    pecas.push({ idParceiro: dele ? dele.idParceiro : null, quantidade: q });
  }
  return { acerto, pecas };
};
