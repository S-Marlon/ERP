// Obra › Orçamento › "Trazer os materiais da obra": cada material lançado vira uma linha do orçamento a PREÇO DE VENDA.
// O custo é só por dentro (resultado da obra) e nunca vai para o PDF. Regras puras, com teste.
import type { GrupoItem, ItemOrcamentoForm, LinhaMaterialObra } from './obrasApi';
import { linhaItem } from './obrasApi';

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const chave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Preço de venda do material: o do cadastro; sem ele, o custo + a margem padrão (100% = dobra o custo). */
export const precoDeVenda = (l: Pick<LinhaMaterialObra, 'precoVenda' | 'custoUnitario'>, margemPct: number) => (
  l.precoVenda !== null && l.precoVenda > 0
    ? { valor: r2(l.precoVenda), pelaMargem: false }
    : { valor: r2((Number(l.custoUnitario) || 0) * (1 + (Number(margemPct) || 0) / 100)), pelaMargem: true }
);

export interface MateriaisParaOrcamento {
  itens: ItemOrcamentoForm[];
  /** Quantos entraram pelo custo + margem (o cadastro não tem preço de venda). */
  pelaMargem: number;
  /** Já estavam no orçamento (mesma descrição): não repete. */
  repetidos: number;
  /** Já cobrados à parte como adicional: não entram de novo (seria cobrar duas vezes). */
  cobradosAParte: number;
}

/**
 * As linhas de material da obra viram itens do orçamento: quantidade usada (ou a prevista, se ainda não lançou o uso),
 * bomba no grupo "Bomba" e o resto em "Material".
 */
export const materiaisParaOrcamento = (linhas: LinhaMaterialObra[], margemPct: number, existentes: ItemOrcamentoForm[]): MateriaisParaOrcamento => {
  const ja = new Set(existentes.map(i => chave(i.descricao)));
  const out: MateriaisParaOrcamento = { itens: [], pelaMargem: 0, repetidos: 0, cobradosAParte: 0 };
  for (const l of linhas) {
    const quantidade = l.qtdUsada ?? l.qtdPrevista;
    if (!(quantidade > 0)) continue;
    if (l.idAdicional && (l.adicionalSituacao === 'PENDENTE' || l.adicionalSituacao === 'APROVADO')) { out.cobradosAParte++; continue; }
    if (ja.has(chave(l.descricao))) { out.repetidos++; continue; }
    ja.add(chave(l.descricao));
    const preco = precoDeVenda(l, margemPct);
    if (preco.pelaMargem) out.pelaMargem++;
    const grupo: GrupoItem = l.categoria === 'BOMBA' ? 'BOMBA' : 'MATERIAL';
    out.itens.push(linhaItem({ grupo, descricao: l.descricao, quantidade, unidade: l.unidade, valorUnitario: preco.valor, opcional: false, incluso: false }));
  }
  return out;
};
