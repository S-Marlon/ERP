// Conta do cliente (regras puras): prévia de como um recebimento solto abate as parcelas (mesma ordem do servidor,
// em Backend/src/areas/financeiro/receber/receber.ts) e o recibo para imprimir.
import { brl, brlTexto, dataBr, esc } from '../../../shared/utils/formatar';
import { formatarLinhaDigitavel } from '../../../shared/utils/boleto';

export interface ParcelaCobranca { descricao: string | null; parcela: number; totalParcelas: number; vencimento: string | null; saldo: number; diasAtraso: number; codigoBarras?: string | null }

/**
 * Mensagem de cobrança para o WhatsApp: as parcelas vencidas (e as que vencem hoje), o total e a linha digitável
 * de cada boleto. Sem vencidas, vira lembrete das que vencem nos próximos dias.
 */
export const mensagemCobranca = (d: { empresa: string; cliente: string; parcelas: ParcelaCobranca[]; hoje: string }) => {
  const vencidas = d.parcelas.filter(p => p.vencimento && p.vencimento <= d.hoje && p.saldo > 0);
  const lista = vencidas.length ? vencidas : d.parcelas.filter(p => p.vencimento && p.saldo > 0);
  const nome = d.cliente.split(' ')[0] || d.cliente;
  const linhas = lista.map(p => {
    const quando = p.vencimento! < d.hoje ? `venceu em ${dataBr(p.vencimento!)} (${p.diasAtraso} dia${p.diasAtraso === 1 ? '' : 's'})`
      : p.vencimento === d.hoje ? 'vence hoje' : `vence em ${dataBr(p.vencimento!)}`;
    const boleto = p.codigoBarras ? `\n  Boleto: ${formatarLinhaDigitavel(p.codigoBarras)}` : '';
    return `• ${p.descricao || `Parcela ${p.parcela}/${p.totalParcelas}`}: ${brlTexto(p.saldo)}, ${quando}${boleto}`;
  });
  const total = lista.reduce((a, p) => a + Math.round(p.saldo * 100), 0) / 100;
  const abertura = vencidas.length
    ? `Olá, ${nome}! Aqui é da ${d.empresa}. Consta em aberto conosco:`
    : `Olá, ${nome}! Aqui é da ${d.empresa}. Passando para lembrar das parcelas:`;
  return [abertura, '', ...linhas, '', `Total: ${brlTexto(total)}`, '',
    vencidas.length ? 'Se já pagou, por favor desconsidere e nos envie o comprovante. Obrigado!' : 'Qualquer dúvida, estamos à disposição. Obrigado!'].join('\n');
};

export interface ParcelaAberta { idTitulo: number; vencimento: string | null; saldo: number }
export interface AbatimentoPrevia { idTitulo: number; valor: number; quita: boolean }

const c = (v: number) => Math.round((Number(v) || 0) * 100);

/** Vencimento mais antigo primeiro (vencidas primeiro); sem prazo por último. */
export const ordemDeQuitacao = <T extends ParcelaAberta>(titulos: T[]): T[] => [...titulos].sort((a, b) => {
  if (!a.vencimento !== !b.vencimento) return a.vencimento ? -1 : 1;
  if (a.vencimento && b.vencimento && a.vencimento !== b.vencimento) return a.vencimento < b.vencimento ? -1 : 1;
  return a.idTitulo - b.idTitulo;
});

/** Quanto cada parcela recebe de um valor (o que passa da dívida fica de fora: o servidor recusa). */
export const previaAbatimento = (titulos: ParcelaAberta[], valor: number): AbatimentoPrevia[] => {
  let resto = Math.max(0, c(valor));
  const r: AbatimentoPrevia[] = [];
  for (const t of ordemDeQuitacao(titulos.filter(x => c(x.saldo) > 0))) {
    if (resto <= 0) break;
    const usa = Math.min(c(t.saldo), resto);
    r.push({ idTitulo: t.idTitulo, valor: usa / 100, quita: usa >= c(t.saldo) });
    resto -= usa;
  }
  return r;
};

export interface LinhaRecibo { descricao: string; idVenda: number | null; vencimento: string | null; forma: string; valor: number; quitou: boolean }

/** Recibo do recebimento pela conta (A4/retrato; bordas em mm para não sumirem na impressão). */
export const htmlRecibo = (d: {
  empresa: string; cliente: string; data: string; operador: string; linhas: LinhaRecibo[];
  recebido: number; usadoCredito: number; devidoAntes: number; devidoDepois: number; rotuloForma: (f: string) => string;
}) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo</title><style>
  @page { size: A4; margin: 15mm; }
  body { font-family: Arial, sans-serif; font-size: 12px; color: #111; }
  h1 { font-size: 18px; margin: 0 0 4px; } .sub { color: #444; margin-bottom: 12px; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; border-top: 0.3mm solid #888; border-left: 0.3mm solid #888; margin: 8px 0; }
  th, td { border-right: 0.3mm solid #888; border-bottom: 0.3mm solid #888; padding: 4px 6px; text-align: left; }
  th { background: #eee; } td.n { text-align: right; white-space: nowrap; }
  .tot td { font-weight: bold; } .ass { margin-top: 50px; width: 60%; border-top: 0.3mm solid #000; text-align: center; padding-top: 3px; }
</style></head><body>
  <h1>Recibo de pagamento</h1>
  <div class="sub">${esc(d.empresa)} · ${esc(d.data)} · operador ${esc(d.operador)}</div>
  <p>Recebemos de <b>${esc(d.cliente)}</b> o valor de <b>${brl(d.recebido + d.usadoCredito)}</b>${d.usadoCredito > 0 ? ` (${brl(d.recebido)} pago agora e ${brl(d.usadoCredito)} do crédito que tinha na loja)` : ''}, referente a:</p>
  <table><thead><tr><th>Compra</th><th>Vencimento</th><th>Forma</th><th>Valor</th><th>Situação</th></tr></thead><tbody>
  ${d.linhas.map(l => `<tr><td>${esc(l.descricao)}</td><td>${l.vencimento ? dataBr(l.vencimento) : 'sem prazo'}</td><td>${esc(d.rotuloForma(l.forma))}</td><td class="n">${brl(l.valor)}</td><td>${l.quitou ? 'quitada' : 'parcial'}</td></tr>`).join('')}
  </tbody></table>
  <table><tbody>
    <tr><td>Devia antes</td><td class="n">${brl(d.devidoAntes)}</td></tr>
    <tr><td>Pago</td><td class="n">${brl(d.recebido + d.usadoCredito)}</td></tr>
    <tr class="tot"><td>Fica devendo</td><td class="n">${brl(d.devidoDepois)}</td></tr>
  </tbody></table>
  <div class="ass">${esc(d.empresa)}</div>
</body></html>`;
