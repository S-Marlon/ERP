// Impressões da consignação (A4): a conta com o parceiro (extrato com o saldo, os itens de cada movimento e as assinaturas)
// e a posição por dono (o que é nosso e o que é dele na prateleira, por categoria). Puro (textos e HTML), com teste.
import type { DadosEmpresa } from '../../../shared/core/configuracoes/configuracoes';
import type { ContaParceiro, LinhaConta, PosicaoDono, PrestacaoContas } from './consignacaoApi';
import { esc } from '../../../shared/utils/formatar';

export const brlDoc = (v: number) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtd = (v: number) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const dataHoraBr = (s: string) => `${s.slice(0, 10).split('-').reverse().join('/')}${s.length > 10 ? ` ${s.slice(11, 16)}` : ''}`;
const ROTULO_FORMA: Record<string, string> = { PIX: 'PIX', DINHEIRO: 'dinheiro', TRANSFERENCIA: 'transferência', MERCADORIA: 'mercadoria', OUTRO: 'outro' };

/** O que aconteceu, em palavras: "Entregue a Loja X", "Troca de dono: nosso → Loja X", "Loja X nos pagou (PIX)"... */
export const descricaoLinha = (l: Pick<LinhaConta, 'tipo' | 'direcao' | 'forma'>, parceiro: string) => {
  const forma = l.forma ? ` (${ROTULO_FORMA[l.forma] || l.forma})` : '';
  if (l.tipo === 'REPASSE') return `Repasse das vendas de ${parceiro} (o que é dele do que entrou)`;
  if (l.tipo === 'RECEBIDO') return `Vendas pagas na conta de ${parceiro} (ele recebeu o dinheiro todo)`;
  if (l.tipo === 'ACERTO') return l.direcao === 'PAGAMOS' ? `Pagamos a ${parceiro}${forma}` : `${parceiro} nos pagou${forma}`;
  if (l.tipo === 'ENTREGA') return `Entregue a ${parceiro} (saiu da nossa prateleira)`;
  if (l.tipo === 'COMPRA') return `Comprado de ${parceiro} (entrou como nosso)`;
  return l.direcao === 'PARA_PARCEIRO' ? `Troca de dono: nosso → ${parceiro}` : `Troca de dono: ${parceiro} → nosso`;
};

/** Quem deve a quem, em uma frase. */
export const conclusaoDaConta = (c: Pick<ContaParceiro, 'saldo' | 'aFavorDe'>, nossaLoja: string, parceiro: string) =>
  (c.aFavorDe === 'NOS' ? `${parceiro} deve ${brlDoc(c.saldo)} a ${nossaLoja}.`
    : c.aFavorDe === 'PARCEIRO' ? `${nossaLoja} deve ${brlDoc(-c.saldo)} a ${parceiro}.`
      : 'Conta zerada: ninguém deve nada.');

const ESTILO = `
  @page { size: A4; margin: 12mm 13mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 8.8pt; color: #222; margin: 0; }
  .topo { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.2pt solid #1f3a5f; padding-bottom: 5pt; margin-bottom: 8pt; }
  .marca { color: #1f3a5f; font-size: 12pt; font-weight: bold; } .doc { text-align: right; } .doc h1 { color: #1f3a5f; font-size: 14pt; margin: 0; }
  .meta { font-size: 8.3pt; color: #555; }
  h2 { color: #1f3a5f; font-size: 9.3pt; margin: 11pt 0 3pt; text-transform: uppercase; letter-spacing: 0.5pt; }
  table { width: 100%; border-collapse: collapse; font-size: 8.3pt; }
  th { background: #1f3a5f; color: #fff; text-align: left; padding: 3pt 5pt; } td { padding: 2.3pt 5pt; border-bottom: 1px solid #e8ebef; vertical-align: top; }
  tr { break-inside: avoid; } .r { text-align: right; white-space: nowrap; } .neg { color: #b42318; } .pos { color: #1f6b2e; }
  tfoot td { font-weight: bold; background: #eef2f6; color: #1f3a5f; } .estornado td { color: #999; text-decoration: line-through; }
  .sub td { background: #f6f8fa; font-weight: bold; color: #1f3a5f; }
  .resumo { display: flex; gap: 8pt; margin: 6pt 0; } .resumo div { flex: 1; border: 0.8pt solid #d5dde6; border-radius: 4pt; padding: 4pt 7pt; }
  .resumo small { display: block; color: #6b7785; font-size: 7.3pt; text-transform: uppercase; } .resumo b { font-size: 10.5pt; color: #1f3a5f; }
  .resumo .fim { background: #1f3a5f; } .resumo .fim small, .resumo .fim b { color: #fff; }
  .conclusao { font-weight: bold; color: #1f3a5f; font-size: 10pt; margin: 4pt 0 2pt; }
  .ass { display: flex; gap: 30pt; margin-top: 36pt; font-size: 8pt; color: #555; text-align: center; break-inside: avoid; }
  .ass div { flex: 1; border-top: 0.8pt solid #555; padding-top: 3pt; }`;

const topo = (nossa: string, titulo: string, parceiro: string, hoje: string) => `
  <div class="topo"><div class="marca">${esc(nossa)}</div>
    <div class="doc"><h1>${esc(titulo)}</h1><div class="meta">Parceiro: <b>${esc(parceiro)}</b> · ${esc(hoje)}</div></div></div>`;

/** Linha que resume um dia de vendas (repasse ou pagas na conta dele): mostra só a data. */
export const ehDia = (l: Pick<LinhaConta, 'origem'>) => l.origem === 'VENDA' || l.origem === 'RECEBIDO';

export const htmlConta = (c: ContaParceiro, e: Partial<DadosEmpresa>, hoje: string) => {
  const nossa = e.nomeFantasia || e.razaoSocial || 'Nossa loja';
  const parc = c.parceiro.nome;
  const movimentos = c.linhas.filter(l => l.origem === 'MOVIMENTO' && l.valido && (l.itens || []).length);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Conta ${esc(parc)}</title><style>${ESTILO}</style></head><body>
  ${topo(nossa, 'CONTA COM O PARCEIRO', parc, hoje)}
  ${c.repassePendente > 0.004 ? `<div class="meta">A receber de vendas a prazo: ${brlDoc(c.repassePendente)} de repasse, que entra na conta quando o cliente pagar.</div>` : ''}
  <div class="resumo">
    <div><small>Mercadoria que passamos</small><b>${brlDoc(c.passamos)}</b></div>
    <div><small>Mercadoria que recebemos</small><b>${brlDoc(c.recebemos)}</b></div>
    <div><small>Repasse das vendas dele</small><b>${brlDoc(c.repasses)}</b></div>
    ${c.recebidoPeloParceiro > 0.004 ? `<div><small>Vendas pagas na conta dele</small><b>${brlDoc(c.recebidoPeloParceiro)}</b></div>` : ''}
    <div><small>Ele nos pagou / pagamos</small><b>${brlDoc(c.recebidoDele)} / ${brlDoc(c.pagamos)}</b></div>
    <div class="fim"><small>Saldo</small><b>${brlDoc(Math.abs(c.saldo))}</b></div>
  </div>
  <div class="conclusao">${esc(conclusaoDaConta(c, nossa, parc))}</div>
  <div class="meta">Mercadoria pelo custo de entrada de quem entregou. Saldo positivo = o parceiro nos deve.</div>
  <h2>Extrato</h2>
  <table><thead><tr><th>Data</th><th>Nº</th><th>O que foi</th><th>Observação</th><th class="r">Valor</th><th class="r">Saldo</th></tr></thead><tbody>
    ${c.linhas.map(l => `<tr class="${l.valido ? '' : 'estornado'}"><td>${ehDia(l) ? dataHoraBr(l.data.slice(0, 10)) : dataHoraBr(l.data)}</td><td>${l.origem === 'ACERTO' ? `P${l.id}` : ehDia(l) ? 'V' : `M${l.id}`}</td>
      <td>${esc(descricaoLinha(l, parc))}${l.valido ? '' : ' (estornado)'}</td><td>${esc(l.observacao || '')}</td>
      <td class="r ${l.efeito < 0 ? 'neg' : 'pos'}">${l.efeito < 0 ? '− ' : '+ '}${brlDoc(Math.abs(l.valido ? l.efeito : l.valor))}</td><td class="r">${brlDoc(l.saldo)}</td></tr>`).join('')}
  </tbody></table>
  ${movimentos.length ? `<h2>Itens de cada movimento</h2>
  <table><thead><tr><th>Nº</th><th>Código</th><th>Item</th><th class="r">Qtd</th><th class="r">Custo un.</th><th class="r">Total</th></tr></thead><tbody>
    ${movimentos.map(l => `<tr class="sub"><td colspan="5">M${l.id} · ${esc(descricaoLinha(l, parc))} · ${dataHoraBr(l.data)}</td><td class="r">${brlDoc(l.valor)}</td></tr>
      ${(l.itens || []).map(i => `<tr><td></td><td>${esc(i.sku)}</td><td>${esc(i.nome)}</td><td class="r">${qtd(i.quantidade)} ${esc(i.unidade)}</td>
        <td class="r">${brlDoc(i.custoUnitario)}</td><td class="r">${brlDoc(i.valorTotal)}</td></tr>`).join('')}`).join('')}
  </tbody></table>` : ''}
  <div class="ass"><div>${esc(nossa)}</div><div>${esc(parc)}</div></div>
</body></html>`;
};

export const htmlPosicao = (p: PosicaoDono, e: Partial<DadosEmpresa>, hoje: string) => {
  const nossa = e.nomeFantasia || e.razaoSocial || 'Nossa loja';
  const dele = p.itens.filter(i => i.doParceiro > 0);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Posição por dono</title><style>${ESTILO}</style></head><body>
  ${topo(nossa, 'POSIÇÃO POR DONO', p.parceiro.nome, hoje)}
  <div class="resumo">
    <div><small>Nosso na prateleira (nosso custo)</small><b>${brlDoc(p.valorNosso)}</b></div>
    <div class="fim"><small>De ${esc(p.parceiro.nome)} (custo dele)</small><b>${brlDoc(p.valorParceiro)}</b></div>
  </div>
  <h2>Por categoria</h2>
  <table><thead><tr><th>Categoria</th><th class="r">Itens</th><th class="r">Qtd nossa</th><th class="r">Valor nosso</th><th class="r">Qtd dele</th><th class="r">Valor dele</th></tr></thead><tbody>
    ${p.categorias.map(g => `<tr><td>${esc(g.categoria)}</td><td class="r">${g.itens}</td><td class="r">${qtd(g.qtdNosso)}</td><td class="r">${brlDoc(g.valorNosso)}</td>
      <td class="r">${qtd(g.qtdParceiro)}</td><td class="r">${brlDoc(g.valorParceiro)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan="3">Total</td><td class="r">${brlDoc(p.valorNosso)}</td><td></td><td class="r">${brlDoc(p.valorParceiro)}</td></tr></tfoot></table>
  ${dele.length ? `<h2>Itens de ${esc(p.parceiro.nome)} na prateleira</h2>
  <table><thead><tr><th>Código</th><th>Item</th><th>Categoria</th><th class="r">Qtd dele</th><th class="r">Custo dele</th><th class="r">Valor</th><th class="r">Nosso (mesmo item)</th></tr></thead><tbody>
    ${dele.map(i => `<tr><td>${esc(i.sku)}</td><td>${esc(i.nome)}</td><td>${esc(i.categoria || '')}</td><td class="r">${qtd(i.doParceiro)} ${esc(i.unidade)}</td>
      <td class="r">${brlDoc(i.custoParceiro)}</td><td class="r">${brlDoc(i.valorParceiro)}</td><td class="r">${i.nosso > 0 ? qtd(i.nosso) : '—'}</td></tr>`).join('')}
  </tbody></table>` : ''}
  <div class="ass"><div>${esc(nossa)}</div><div>${esc(p.parceiro.nome)}</div></div>
</body></html>`;
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] || ''} de ${mes.slice(0, 4)}`;
/** Nome do período da prestação: o mês ("dezembro de 2026") ou o intervalo ("14/12 a 20/12/2026"). */
export const nomeDoPeriodo = (p: Pick<PrestacaoContas, 'mes' | 'inicio' | 'fim'>) => (p.mes ? nomeDoMes(p.mes)
  : `${dataHoraBr(p.inicio).slice(0, p.inicio.slice(0, 4) === p.fim.slice(0, 4) ? 5 : 10)} a ${dataHoraBr(p.fim)}`);
const ROTULO_TIPO_VENDA: Record<string, string> = { VENDA: 'Venda', DEVOLUCAO: 'Devolução', CANCELAMENTO: 'Cancelamento' };

/** Prestação de contas do período (A4): resumo, vendas dele com comissão e repasse, mercadoria, trocas, pagamentos e a conta. */
export const htmlPrestacao = (p: PrestacaoContas, e: Partial<DadosEmpresa>, hoje: string) => {
  const nossa = e.nomeFantasia || e.razaoSocial || 'Nossa loja';
  const parc = p.parceiro.nome;
  const t = p.vendas.totais;
  const pct = `${(p.parceiro.comissaoPct * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  const merc = (titulo: string, linhas: PrestacaoContas['mercadoria']['recebida']) => (linhas.length ? `<h2>${titulo}</h2>
    <table><thead><tr><th>Código</th><th>Item</th><th class="r">Qtd</th><th class="r">Valor (custo dele)</th></tr></thead><tbody>
    ${linhas.map(l => `<tr><td>${esc(l.sku)}</td><td>${esc(l.nome)}</td><td class="r">${qtd(l.quantidade)}</td><td class="r">${brlDoc(l.valor)}</td></tr>`).join('')}
    </tbody></table>` : '');
  const saldoTxt = (v: number) => (v > 0.004 ? `${parc} deve ${brlDoc(v)} a ${nossa}` : v < -0.004 ? `${nossa} deve ${brlDoc(-v)} a ${parc}` : 'zerado');
  const fechamento = (v: number) => (Math.abs(v) < 0.005 ? 'Acerto do período: conta zerada, ninguém deve nada.' : `Acerto do período: ${saldoTxt(v)}.`);
  const rec = p.recebidoPeloParceiro || { total: 0, vendas: [] };
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prestação de contas ${esc(parc)} ${esc(nomeDoPeriodo(p))}</title><style>${ESTILO}</style></head><body>
  ${topo(nossa, `PRESTAÇÃO DE CONTAS · ${nomeDoPeriodo(p).toUpperCase()}`, parc, hoje)}
  <div class="resumo">
    <div><small>Vendido dele (com descontos)</small><b>${brlDoc(t.valorVenda)}</b></div>
    <div><small>Base (+ frete − taxas)</small><b>${brlDoc(t.base)}</b></div>
    <div><small>Nossa comissão (${pct})</small><b>${brlDoc(t.comissao)}</b></div>
    <div class="fim"><small>Repasse a ele</small><b>${brlDoc(t.repasse)}</b></div>
  </div>
  <div class="conclusao">${esc(fechamento(p.conta.saldoFimDoMes))}</div>
  <div class="meta">Saldo da conta no começo do período: ${esc(saldoTxt(p.conta.saldoInicio))}.</div>
  <div class="meta">Repasse que entrou no período (à vista e parcelas recebidas): <b>${brlDoc(p.repasse.entrouNoMes)}</b>${p.repasse.pendenteAPrazo > 0.004 ? ` · a receber de vendas a prazo (entra quando o cliente pagar): <b>${brlDoc(p.repasse.pendenteAPrazo)}</b>` : ''}.</div>
  <h2>Vendas dos itens dele</h2>
  ${p.vendas.linhas.length ? `<table><thead><tr><th>Data</th><th>Venda</th><th>Item</th><th class="r">Qtd</th><th class="r">Valor</th><th class="r">Frete</th><th class="r">Taxa</th><th class="r">Base</th><th class="r">Comissão</th><th class="r">Repasse</th></tr></thead><tbody>
    ${p.vendas.linhas.map(l => `<tr><td>${dataHoraBr(l.quando)}</td><td>${l.idVenda}${l.tipo !== 'VENDA' ? ` <i>(${ROTULO_TIPO_VENDA[l.tipo]})</i>` : ''}</td><td>${esc(l.sku)} · ${esc(l.nome)}</td>
      <td class="r">${qtd(l.quantidade)} ${esc(l.unidade)}</td><td class="r">${brlDoc(l.valorVenda)}</td><td class="r">${brlDoc(l.frete)}</td><td class="r">${brlDoc(l.taxa)}</td>
      <td class="r">${brlDoc(l.base)}</td><td class="r">${brlDoc(l.comissao)}</td><td class="r">${brlDoc(l.repasse)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan="4">Total</td><td class="r">${brlDoc(t.valorVenda)}</td><td class="r">${brlDoc(t.frete)}</td><td class="r">${brlDoc(t.taxa)}</td>
    <td class="r">${brlDoc(t.base)}</td><td class="r">${brlDoc(t.comissao)}</td><td class="r">${brlDoc(t.repasse)}</td></tr></tfoot></table>` : '<div class="meta">Nenhuma venda de item dele no período.</div>'}
  ${rec.vendas.length ? `<h2>Vendas pagas na conta de ${esc(parc)} (PIX ou maquininha dele)</h2>
    <div class="meta">Ele recebeu o dinheiro todo destas vendas (o dele e o nosso): o valor soma a nosso favor e o repasse da parte dele desconta.</div>
    <table><thead><tr><th>Data</th><th>Venda</th><th class="r">Valor recebido por ele</th></tr></thead><tbody>
    ${rec.vendas.map(v => `<tr><td>${dataHoraBr(v.dia)}</td><td>${v.idVenda}</td><td class="r">${brlDoc(v.valor)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td colspan="2">Total</td><td class="r">${brlDoc(rec.total)}</td></tr></tfoot></table>` : ''}
  ${merc('Mercadoria dele que chegou', p.mercadoria.recebida)}
  ${merc('Mercadoria devolvida a ele', p.mercadoria.devolvida)}
  ${merc('Diferenças de inventário na parte dele (negativo = falta, positivo = sobra)', p.mercadoria.ajustes || [])}
  ${p.trocas.length ? `<h2>Mercadoria entre as lojas</h2><table><thead><tr><th>Data</th><th>Nº</th><th>O que foi</th><th class="r">Valor</th></tr></thead><tbody>
    ${p.trocas.map(x => `<tr><td>${dataHoraBr(x.criada)}</td><td>M${x.id}</td><td>${esc(descricaoLinha({ tipo: x.tipo, direcao: x.direcao }, parc))}</td><td class="r">${brlDoc(x.valorTotal)}</td></tr>`).join('')}
    </tbody></table>` : ''}
  ${p.pagamentos.length ? `<h2>Pagamentos no período</h2><table><thead><tr><th>Data</th><th>O que foi</th><th>Observação</th><th class="r">Valor</th></tr></thead><tbody>
    ${p.pagamentos.map(x => `<tr><td>${dataHoraBr(x.data)}</td><td>${esc(descricaoLinha({ tipo: 'ACERTO', direcao: x.direcao, forma: x.forma }, parc))}</td><td>${esc(x.observacao || '')}</td><td class="r">${brlDoc(x.valor)}</td></tr>`).join('')}
    </tbody></table>` : ''}
  <h2>Conta e estoque</h2>
  <div class="resumo">
    <div><small>Saldo da conta no fim do período</small><b>${esc(saldoTxt(p.conta.saldoFimDoMes))}</b></div>
    <div><small>Saldo hoje</small><b>${esc(saldoTxt(p.conta.saldoHoje))}</b></div>
    <div><small>Estoque dele na prateleira hoje</small><b>${p.estoqueHoje.itens} itens · ${brlDoc(p.estoqueHoje.valor)}</b></div>
  </div>
  <div class="ass"><div>${esc(nossa)}</div><div>${esc(parc)}</div></div>
</body></html>`;
};
