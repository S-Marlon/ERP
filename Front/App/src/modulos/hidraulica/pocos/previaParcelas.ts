// Prévia das parcelas na tela de lançar o saldo (mesma conta do backend: cobranca.ts › planejarParcelas): as datas e
// os valores de cada parcela, para conferir e digitar o cheque de cada uma. Regras puras, com teste.

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lerIso = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };

/** Mesmo dia do mês, `meses` adiante; dia que o mês não tem vira o último dia do mês. */
export const somarMeses = (d: Date, meses: number) => {
  const alvo = new Date(d.getFullYear(), d.getMonth() + meses, 1);
  alvo.setDate(Math.min(d.getDate(), new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()));
  return alvo;
};

/** Datas e valores das parcelas (a sobra dos centavos na 1ª). Sem 1º vencimento: daqui a 30 dias ou um mês. */
export const previaParcelas = (total: number, quantidade: number, hoje: Date, primeiro: string | null, mensal: boolean) => {
  const n = Math.max(1, Math.floor(quantidade || 1));
  const totalC = Math.round((total || 0) * 100);
  if (totalC <= 0) return [];
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const inicio = (primeiro && lerIso(primeiro)) || (mensal ? somarMeses(base, 1) : new Date(base.getFullYear(), base.getMonth(), base.getDate() + 30));
  const cada = Math.floor(totalC / n);
  return Array.from({ length: n }, (_, i) => ({
    parcela: i + 1,
    vencimento: iso(mensal ? somarMeses(inicio, i) : new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 30 * i)),
    valor: (cada + (i === 0 ? totalC - cada * n : 0)) / 100,
  }));
};
