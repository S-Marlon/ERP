// Contas da obra que o operador quer ver montadas: a metragem (contratado + excedente = perfurado, com o valor do
// excedente) e o saldo (valor da obra − o que entrou por forma de pagamento = o que falta, separando os cheques a
// compensar, as outras parcelas abertas e o que nem foi parcelado). Regras puras, com teste.
import type { FormaRecebimento, ParcelaObra, RecebimentoObra, ResumoCobranca } from './obrasApi';

const c = (v: number) => Math.round((v || 0) * 100);
const r = (centavos: number) => centavos / 100;

/** 60 m contratados + 60 m a mais = 120 m perfurados; excedente 60 m × R$ 280 = R$ 16.800 (o que o adicional deve cobrar). */
export const contaMetragem = (contratadoM: number | null, perfuradoM: number | null, valorMetro: number | null) => {
  if (!contratadoM || !perfuradoM) return null;
  const excedenteM = Math.max(0, Math.round((perfuradoM - contratadoM) * 100) / 100);
  return { contratadoM, perfuradoM, excedenteM, valorExcedente: excedenteM && valorMetro ? r(Math.round(excedenteM * c(valorMetro))) : null, faltou: perfuradoM < contratadoM };
};

export interface LinhaSaldo { rotulo: string; valor: number; detalhe?: string }

/** Parcela aberta paga com cheque pré-datado (o cheque vai na descrição da parcela). */
export const ehCheque = (p: Pick<ParcelaObra, 'descricao'>) => /\bcheque\b/i.test(p.descricao || '');

/**
 * A conta do saldo: o valor da obra (contratado + adicionais aprovados), o que entrou por forma de pagamento, o que está
 * em cheques a compensar, em outras parcelas abertas e o que nem foi parcelado; no fim, o que falta (ou tudo pago).
 */
export const contaSaldo = (resumo: ResumoCobranca, recebimentos: RecebimentoObra[], parcelas: ParcelaObra[], nomes: Record<FormaRecebimento, string>) => {
  const valeu = recebimentos.filter(x => !x.estornadoEm);
  const porForma = new Map<FormaRecebimento, number>();
  for (const x of valeu) porForma.set(x.forma, (porForma.get(x.forma) || 0) + c(x.valor));
  const recebidoPorForma: LinhaSaldo[] = [...porForma.entries()].sort((a, b) => b[1] - a[1])
    .map(([forma, centavos]) => ({ rotulo: nomes[forma] || forma, valor: r(centavos) }));
  const abertas = parcelas.filter(p => p.status === 'ABERTO');
  const cheques = abertas.filter(ehCheque);
  const outras = abertas.filter(p => !ehCheque(p));
  const soma = (ps: ParcelaObra[]) => r(ps.reduce((s, p) => s + c(p.saldo), 0));
  const falta = r(Math.max(0, c(resumo.total) - c(resumo.recebido)));
  return {
    valorObra: resumo.total, contratado: resumo.contratado, adicionais: resumo.adicionaisAprovados, adicionaisPendentes: resumo.adicionaisPendentes,
    recebido: resumo.recebido, recebidoPorForma,
    chequesACompensar: { valor: soma(cheques), quantidade: cheques.length },
    outrasParcelas: { valor: soma(outras), quantidade: outras.length },
    semParcela: Math.max(0, resumo.semParcela),
    falta, quitado: falta === 0 && resumo.total > 0,
    // recebeu mais que o valor da obra (troco, valor errado): avisa
    excesso: r(Math.max(0, c(resumo.recebido) - c(resumo.total))),
  };
};
