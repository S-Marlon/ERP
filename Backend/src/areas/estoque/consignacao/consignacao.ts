// Consignação: mercadoria de outra loja (parceiro) que fica na nossa prateleira e vendemos por comissão.
// O saldo físico total continua em estoque_saldos_itens; a parte de cada parceiro fica em estoque_consignacao_saldos
// e o que é nosso = total − parceiros. Regras puras (sem banco), com teste. Ver docs/plano-consignacao.md.
import { cnpjValido, limparCnpj } from '../../parceiros/cnpj';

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

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const r2 = (v: number) => Math.round(v * 100) / 100;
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
export const linhasDaTroca = (direcao: DirecaoTroca, itens: any, disponiveis: Map<number, DisponivelTroca>) => {
  if (!DIRECOES_TROCA.includes(direcao)) throw new ErroConsignacao('Direção da troca inválida.');
  const linhas = juntarLinhas(itens).map(l => {
    const d = disponiveis.get(l.idItem);
    const tem = d ? (direcao === 'PARA_PARCEIRO' ? d.nosso : d.doParceiro) : 0;
    if (l.quantidade > tem + 0.0001) {
      throw new ErroConsignacao(`${d?.nome || `Item ${l.idItem}`}: só há ${tem} ${direcao === 'PARA_PARCEIRO' ? 'nosso' : 'do parceiro'} para trocar.`, 409);
    }
    const custo = d ? (direcao === 'PARA_PARCEIRO' ? d.custoNosso : d.custoParceiro) : 0;
    return { idItem: l.idItem, quantidade: l.quantidade, custoUnitario: r4(custo), valorTotal: r2(custo * l.quantidade) };
  });
  return { linhas, valorTotal: r2(linhas.reduce((a, l) => a + l.valorTotal, 0)) };
};

/**
 * Compensação das trocas: o que passamos ao parceiro (ele nos deve) menos o que recebemos dele (nós devemos).
 * Diferença positiva = a nosso favor.
 */
export const compensacaoDasTrocas = (trocas: Array<{ direcao: string; valorTotal: number; status?: string }>) => {
  const validas = trocas.filter(t => (t.status || 'CONCLUIDA') === 'CONCLUIDA');
  const passamos = r2(validas.filter(t => t.direcao === 'PARA_PARCEIRO').reduce((a, t) => a + Number(t.valorTotal || 0), 0));
  const recebemos = r2(validas.filter(t => t.direcao === 'DO_PARCEIRO').reduce((a, t) => a + Number(t.valorTotal || 0), 0));
  const diferenca = r2(passamos - recebemos);
  return { passamos, recebemos, diferenca, aFavorDe: diferenca > 0.004 ? 'NOS' as const : diferenca < -0.004 ? 'PARCEIRO' as const : null };
};
