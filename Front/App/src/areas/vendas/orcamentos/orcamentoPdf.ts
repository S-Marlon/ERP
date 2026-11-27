// Orçamento em arquivo PDF (A4) para baixar ou mandar pelo WhatsApp, e a mensagem que acompanha o arquivo.
// Mesmo conteúdo do orçamento impresso (pedidosAbertosApi.imprimirOrcamento). Sem acesso a tela: roda também no teste.
import { jsPDF } from 'jspdf';
import type { DadosEmpresa } from '../../../shared/core/configuracoes/configuracoes';
import type { PedidoAbertoDetalhe } from '../pdv/services/pedidosAbertosApi';
import { modeloOrcamento } from './modeloOrcamento';

const brl = (v: number) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBr = (iso?: string | null) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '-');
// A fonte padrão do PDF só tem Latin-1: troca o que ficaria em branco (travessão, reticências, aspas curvas)
const texto = (v: unknown) => String(v ?? '')
  .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/[^\x00-\xFF]/g, '');

// Cliente sem cadastro ("CONSUMIDOR", "Consumidor Final") não vai no nome do arquivo nem na saudação
const semNome = (cliente?: string | null) => !cliente || /^consumidor(\s|$)/i.test(cliente.trim());

export const nomeEmpresa = (e: Partial<DadosEmpresa>) => e.nomeFantasia || e.razaoSocial || '';

/** Nome do arquivo: Orcamento_123_Joao_Silva.pdf (sem acento nem espaço, para qualquer celular abrir). */
export const nomeArquivoOrcamento = (o: Pick<PedidoAbertoDetalhe, 'id' | 'cliente'>) => {
  const cliente = String(o.cliente || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '').slice(0, 30);
  return `Orcamento_${o.id}${cliente && !semNome(o.cliente) ? `_${cliente}` : ''}.pdf`;
};

/** Texto que vai junto do PDF no WhatsApp. */
export const mensagemOrcamento = (o: Pick<PedidoAbertoDetalhe, 'id' | 'cliente' | 'total' | 'validade'>, loja: string) => {
  const primeiro = semNome(o.cliente) ? '' : ` ${o.cliente.trim().split(/\s+/)[0]}`;
  return `Olá${primeiro}! Segue o orçamento Nº ${o.id}${loja ? ` da ${loja}` : ''}, no total de ${brl(o.total)}` +
    `${o.validade ? `, válido até ${dataBr(o.validade)}` : ''}. Qualquer dúvida estamos à disposição.`;
};

/** Monta o PDF do orçamento e devolve os bytes. */
export const gerarPdfOrcamento = (o: PedidoAbertoDetalhe, e: Partial<DadosEmpresa>): Uint8Array => {
  // o mesmo modelo da impressão (modeloOrcamento), compacto para caber numa folha: uma tabela só, com cada categoria
  // numa faixa fina (número, nome e subtotal), e os totais ao lado das condições
  const m = modeloOrcamento(o, e);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 13, L = 210 - M, FIM = 297 - 12;
  const azul: [number, number, number] = [31, 58, 95];
  let y = 15;
  const novaPagina = (precisa: number) => { if (y + precisa > FIM) { doc.addPage(); y = 15; return true; } return false; };

  // cabeçalho: empresa à esquerda, ORÇAMENTO / Nº / data / validade à direita
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...azul).text(texto(m.empresa.nome), M, y);
  doc.setFontSize(17).text(texto(m.titulo), L, y + 1, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(7.8).setTextColor(85);
  let yE = y;
  for (const l of [m.empresa.razao, m.empresa.documentos, m.empresa.endereco, m.empresa.contato].filter(Boolean) as string[]) { yE += 3.4; doc.text(texto(l), M, yE); }
  const meta = `Nº ${m.numero}  ·  ${m.data}${m.validade ? `  ·  Validade: ${m.validade}` : ''}`;
  doc.setFontSize(8.5).setTextColor(40).text(texto(meta), L, y + 6, { align: 'right' });
  y = Math.max(yE, y + 6) + 2.5;
  doc.setDrawColor(...azul).setLineWidth(0.4).line(M, y, L, y);
  y += 5;
  doc.setFontSize(9).setTextColor(30).text('Cliente: ', M, y);
  doc.setFont('helvetica', 'bold').text(texto(m.cliente), M + doc.getTextWidth('Cliente: '), y);
  const extrasCli = [m.contato && `Contato: ${m.contato}`, m.atendente && `Atendente: ${m.atendente}`].filter(Boolean).join('  ·  ');
  if (extrasCli) {
    const xExtras = M + doc.setFont('helvetica', 'normal').getTextWidth('Cliente: ') + doc.setFont('helvetica', 'bold').getTextWidth(texto(m.cliente));
    doc.setFont('helvetica', 'normal').setTextColor(90).text(texto(`  ·  ${extrasCli}`), xExtras, y);
  }
  y += 5;

  // tabela única
  const col = { n: M + 2, desc: M + 8.5, qtd: 136, un: 139.5, unit: 168, total: L - 2 };
  const larguraDesc = col.qtd - 9 - col.desc;
  const cabecalho = () => {
    doc.setFillColor(...azul).rect(M, y - 3.8, L - M, 6, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(8.3).setTextColor(255);
    doc.text('#', col.n, y); doc.text('Descrição', col.desc, y); doc.text('Qtd', col.qtd, y, { align: 'right' }); doc.text('Un', col.un, y);
    doc.text('Valor unit.', col.unit, y, { align: 'right' }); doc.text('Total', col.total, y, { align: 'right' });
    y += 5.6;
  };
  cabecalho();
  for (const s of m.secoes) {
    if (m.secoes.length > 1) {
      if (novaPagina(10)) cabecalho();
      doc.setFillColor(238, 242, 246).rect(M, y - 3.4, L - M, 5, 'F');
      doc.setFont('helvetica', 'bold').setFontSize(8.3).setTextColor(...azul)
        .text(texto(`${s.numero}. ${s.titulo}`), col.n, y).text(texto(s.subtotal), col.total, y, { align: 'right' });
      y += 5;
    }
    if (s.descricao) {
      // descrição da seção: logo abaixo da faixa, em itálico
      doc.setFont('helvetica', 'italic').setFontSize(7.8);
      const linhasDesc: string[] = doc.splitTextToSize(texto(s.descricao), L - 2 - col.desc);
      if (novaPagina(linhasDesc.length * 3.2 + 1.5)) cabecalho();
      doc.setFont('helvetica', 'italic').setFontSize(7.8).setTextColor(85).text(linhasDesc, col.desc, y - 0.4);
      y += linhasDesc.length * 3.2 + 1.5;
      doc.setDrawColor(232, 235, 239).setLineWidth(0.15).line(M, y - 3.3, L, y - 3.3);
    }
    for (const l of s.linhas) {
      doc.setFont('helvetica', 'normal').setFontSize(8.8);
      const desc: string[] = doc.splitTextToSize(texto(l.descricao), larguraDesc);
      doc.setFontSize(7.5);
      const extras: string[] = l.extras.flatMap(x => doc.splitTextToSize(texto(x), larguraDesc));
      const altura = desc.length * 3.7 + extras.length * 3.1 + 1.6;
      if (novaPagina(altura)) cabecalho();
      doc.setFont('helvetica', 'normal').setFontSize(8.8).setTextColor(100).text(String(l.n), col.n, y);
      doc.setTextColor(30).text(desc, col.desc, y);
      if (extras.length) doc.setFontSize(7.5).setTextColor(105).text(extras, col.desc, y + desc.length * 3.7);
      doc.setFontSize(8.8).setTextColor(30);
      doc.text(texto(l.qtd), col.qtd, y, { align: 'right' }); doc.text(texto(l.un), col.un, y);
      doc.text(texto(l.unitario), col.unit, y, { align: 'right' }); doc.text(texto(l.total), col.total, y, { align: 'right' });
      y += altura;
      doc.setDrawColor(232, 235, 239).setLineWidth(0.15).line(M, y - 3.3, L, y - 3.3);
    }
  }

  // rodapé no pé da folha: condições comerciais (rótulo e valor) à esquerda, o quadro "Resumo financeiro" à direita,
  // o aceite do cliente (assinatura e data) e a faixa azul com a empresa e o número do orçamento
  const xCondFim = 118, xBox = 124, wBox = L - xBox, xValor = M + 23;
  doc.setFont('helvetica', 'normal').setFontSize(8.4);
  const conds = m.condicoes.map(c => ({ rotulo: c.rotulo, linhas: doc.splitTextToSize(texto(c.valor), xCondFim - xValor) as string[] }));
  const alturaCond = 6 + conds.reduce((a, c) => a + c.linhas.length * 3.5 + 1.4, 0);
  const alturaLinha = (t: typeof m.totais[number]) => (t.destaque ? 7.2 : t.saldo ? 6 : t.secundario ? 4.2 : 4.8);
  const alturaBox = 6.5 + m.totais.reduce((a, t) => a + alturaLinha(t), 0) + 1.2;
  const alturaRodape = Math.max(alturaCond, alturaBox) + 24 + 9;
  if (y + alturaRodape + 4 > FIM) { doc.addPage(); y = 15; }
  y = FIM - alturaRodape;
  const topo = y;

  // condições comerciais
  doc.setFont('helvetica', 'bold').setFontSize(7.6).setTextColor(...azul).text('CONDIÇÕES COMERCIAIS', M, y + 3, { charSpace: 0.25 });
  doc.setDrawColor(...azul).setLineWidth(0.4).line(M, y + 4.6, xCondFim, y + 4.6);
  let yC = y + 9;
  for (const c of conds) {
    doc.setFont('helvetica', 'normal').setFontSize(7.2).setTextColor(107, 119, 133).text(texto(c.rotulo.toUpperCase()), M, yC);
    doc.setFontSize(8.4).setTextColor(34).text(c.linhas, xValor, yC);
    yC += c.linhas.length * 3.5 + 1.4;
    doc.setDrawColor(213, 221, 230).setLineWidth(0.2).setLineDashPattern([0.4, 0.6], 0).line(M, yC - 3, xCondFim, yC - 3).setLineDashPattern([], 0);
  }

  // resumo financeiro
  doc.setFillColor(244, 246, 249).rect(xBox, y, wBox, 6, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(7.6).setTextColor(...azul).text('RESUMO FINANCEIRO', xBox + 3, y + 4.1, { charSpace: 0.25 });
  doc.setDrawColor(213, 221, 230).setLineWidth(0.25).line(xBox, y + 6, L, y + 6);
  let yT = y + 6.5;
  for (const t of m.totais) {
    const h = alturaLinha(t);
    if (t.destaque) {
      doc.setFillColor(...azul).rect(xBox, yT, wBox, h, 'F');
      doc.setFont('helvetica', 'bold').setFontSize(11.5).setTextColor(255);
    } else if (t.saldo) {
      doc.setDrawColor(184, 196, 209).setLineWidth(0.25).setLineDashPattern([1, 0.8], 0).line(xBox + 2, yT + 0.4, L - 2, yT + 0.4).setLineDashPattern([], 0);
      doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...azul);
    } else if (t.pago) doc.setFont('helvetica', 'bold').setFontSize(8.4).setTextColor(46, 125, 50);
    else if (t.secundario) doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(107, 119, 133);
    else doc.setFont('helvetica', 'normal').setFontSize(8.8).setTextColor(34);
    const base = yT + h / 2 + (t.destaque ? 1.4 : t.saldo ? 1.6 : 1.1);
    doc.text(texto(t.rotulo), xBox + 3, base).text(texto(t.valor), L - 3, base, { align: 'right' });
    yT += h;
  }
  doc.setDrawColor(213, 221, 230).setLineWidth(0.3).roundedRect(xBox, y, wBox, alturaBox, 1.4, 1.4, 'S');

  // aceite do cliente
  y = topo + Math.max(alturaCond, alturaBox) + 18;
  const xData = L - 44;
  doc.setDrawColor(85).setLineWidth(0.25).line(M, y, xData - 8, y).line(xData, y, L, y);
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(51).text(texto(m.cliente), (M + xData - 8) / 2, y + 3.3, { align: 'center' });
  doc.setFontSize(7).setTextColor(138, 148, 159).text('Aceite do cliente (assinatura)', (M + xData - 8) / 2, y + 6.4, { align: 'center' });
  doc.setFontSize(9).setTextColor(51).text('____/____/______', (xData + L) / 2, y - 1.2, { align: 'center' });
  doc.setFontSize(7.8).setTextColor(85).text('Data', (xData + L) / 2, y + 3.3, { align: 'center' });

  // faixa da empresa
  y += 9.5;
  doc.setFillColor(...azul).roundedRect(M, y, L - M, 6, 1, 1, 'F');
  doc.setFont('helvetica', 'normal').setFontSize(7.3).setTextColor(255)
    .text(texto([m.empresa.nome, m.empresa.contato].filter(Boolean).join('  ·  ')), M + 3, y + 4)
    .text(texto(`Orçamento Nº ${m.numero}  ·  ${m.data}`), L - 3, y + 4, { align: 'right' });
  doc.setFont('helvetica', 'italic').setTextColor(214, 224, 236).text('Obrigado pela preferência!', (M + L) / 2, y + 4, { align: 'center' });

  return new Uint8Array(doc.output('arraybuffer'));
};
