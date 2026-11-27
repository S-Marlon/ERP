// Impressão do orçamento (HTML A4) no modelo da empresa, compacta para caber numa folha: cabeçalho, "ORÇAMENTO" com
// data e validade, cliente, uma tabela só (cabeçalho azul-marinho uma vez; cada categoria é uma faixa fina com o número,
// o nome e o subtotal) e, no rodapé (embaixo da folha), as condições, os totais e o aceite do cliente. O PDF (orcamentoPdf) desenha o mesmo a partir de modeloOrcamento.
import type { ModeloOrcamento } from './modeloOrcamento';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const htmlOrcamento = (m: ModeloOrcamento) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Orçamento ${m.numero}</title><style>
  @page { size: A4; margin: 12mm 13mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #222; margin: 0; }
  @media screen { body { max-width: 210mm; margin: 0 auto; padding: 12mm 13mm; } }
  /* a folha inteira: o rodapé (parte financeira) vai para o pé da página, sem o branco embaixo */
  .pagina { min-height: 270mm; display: flex; flex-direction: column; }
  .rodape { margin-top: auto; padding-top: 8pt; break-inside: avoid; }
  .topo { display: flex; justify-content: space-between; align-items: flex-end; gap: 12pt; border-bottom: 1.2pt solid #1f3a5f; padding-bottom: 5pt; margin-bottom: 7pt; }
  .marca { color: #1f3a5f; font-size: 12pt; font-weight: bold; }
  .emp { font-size: 7.8pt; color: #555; line-height: 1.3; }
  .doc { text-align: right; } .doc h1 { color: #1f3a5f; font-size: 17pt; margin: 0; line-height: 1; }
  .doc .meta { font-size: 8.5pt; margin-top: 2pt; } .doc .num { color: #1f3a5f; font-weight: bold; }
  .cli { font-size: 9pt; margin-bottom: 6pt; }
  table.itens { width: 100%; border-collapse: collapse; font-size: 8.8pt; table-layout: fixed; }
  table.itens th { background: #1f3a5f; color: #fff; text-align: left; padding: 3.5pt 5pt; font-weight: bold; font-size: 8.3pt; }
  table.itens td { padding: 2.6pt 5pt; border-bottom: 1px solid #e8ebef; vertical-align: top; }
  table.itens .r { text-align: right; white-space: nowrap; } table.itens td.c { color: #666; }
  table.itens tr.cat td { background: #eef2f6; color: #1f3a5f; font-weight: bold; font-size: 8.3pt; padding: 2.2pt 5pt; border-bottom: 1px solid #d5dde6; }
  .extra { font-size: 7.5pt; color: #666; }
  table.itens tr.desc td { font-size: 7.8pt; color: #555; font-style: italic; padding: 1.6pt 5pt 2.4pt; border-bottom: 1px solid #e8ebef; }
  tr { break-inside: avoid; }
  /* rodapé: condições comerciais (rótulo e valor), quadro dos totais, aceite e a faixa da empresa */
  .fim { display: flex; justify-content: space-between; align-items: stretch; gap: 14pt; }
  .tit { color: #1f3a5f; font-size: 7.6pt; font-weight: bold; letter-spacing: 0.8pt; text-transform: uppercase;
    border-bottom: 1.2pt solid #1f3a5f; padding-bottom: 2pt; margin-bottom: 4pt; }
  .cond { flex: 1; font-size: 8.4pt; }
  .cond table { border-collapse: collapse; width: 100%; }
  .cond td { padding: 1.6pt 0; vertical-align: top; border-bottom: 0.6pt dotted #d5dde6; }
  .cond td.rot { color: #6b7785; font-size: 7.4pt; text-transform: uppercase; letter-spacing: 0.3pt; width: 62pt; padding-right: 6pt; padding-top: 2.2pt; }
  .totais { width: 215pt; border: 0.8pt solid #d5dde6; border-radius: 4pt; overflow: hidden; align-self: flex-start; }
  .totais .tit { margin: 0; padding: 4pt 8pt 3pt; border-bottom: 0.8pt solid #d5dde6; background: #f4f6f9; }
  .totais .l { display: flex; justify-content: space-between; gap: 12pt; padding: 2.2pt 8pt; font-size: 8.8pt; }
  .totais .l.destaque { background: #1f3a5f; color: #fff; font-size: 11.5pt; font-weight: bold; padding: 4.5pt 8pt; }
  .totais .l.secundario { color: #6b7785; font-size: 8pt; }
  .totais .l.pago { color: #2e7d32; font-weight: bold; }
  .totais .l.saldo { color: #1f3a5f; font-weight: bold; font-size: 10pt; border-top: 0.8pt dashed #b8c4d1; padding-top: 3.5pt; padding-bottom: 3.5pt; }
  .aceite { display: flex; gap: 22pt; margin-top: 22pt; font-size: 7.8pt; color: #555; align-items: flex-end; }
  .aceite .ass { flex: 1; border-top: 0.8pt solid #555; padding-top: 2.5pt; text-align: center; }
  .aceite .ass small { display: block; color: #8a949f; font-size: 7pt; }
  .aceite .data { flex: 0 0 120pt; text-align: center; font-size: 9pt; color: #333; letter-spacing: 1pt; }
  .aceite .data small { display: block; border-top: 0.8pt solid #555; padding-top: 2.5pt; margin-top: 1pt; color: #555; font-size: 7.8pt; letter-spacing: 0; }
  .base { margin-top: 8pt; background: #1f3a5f; color: #fff; border-radius: 3pt; padding: 3.5pt 8pt; font-size: 7.3pt;
    display: flex; justify-content: space-between; gap: 10pt; }
  .base .obg { font-style: italic; color: #d6e0ec; }
</style></head><body><div class="pagina">
  <div class="topo">
    <div>
      <div class="marca">${esc(m.empresa.nome)}</div>
      <div class="emp">${[m.empresa.razao, m.empresa.documentos, m.empresa.endereco, m.empresa.contato].filter(Boolean).map(esc).join('<br>')}</div>
    </div>
    <div class="doc">
      <h1>${esc(m.titulo)}</h1>
      <div class="meta"><span class="num">Nº ${m.numero}</span> · ${esc(m.data)}${m.validade ? ` · Validade: ${esc(m.validade)}` : ''}</div>
    </div>
  </div>
  <div class="cli">Cliente: <b>${esc(m.cliente)}</b>${m.contato ? ` · Contato: ${esc(m.contato)}` : ''}${m.atendente ? ` · Atendente: ${esc(m.atendente)}` : ''}</div>
  <table class="itens">
    <colgroup><col style="width:20pt"><col><col style="width:38pt"><col style="width:26pt"><col style="width:68pt"><col style="width:74pt"></colgroup>
    <thead><tr><th>#</th><th>Descrição</th><th class="r">Qtd</th><th>Un</th><th class="r">Valor unit.</th><th class="r">Total</th></tr></thead>
    <tbody>
      ${m.secoes.map(s => `
        ${m.secoes.length > 1 ? `<tr class="cat"><td colspan="5">${s.numero}. ${esc(s.titulo)}</td><td class="r">${esc(s.subtotal)}</td></tr>` : ''}
        ${s.descricao ? `<tr class="desc"><td></td><td colspan="5">${esc(s.descricao)}</td></tr>` : ''}
        ${s.linhas.map(l => `<tr><td class="c">${l.n}</td><td>${esc(l.descricao)}${l.extras.map(x => `<div class="extra">${esc(x)}</div>`).join('')}</td>
          <td class="r">${esc(l.qtd)}</td><td>${esc(l.un)}</td><td class="r">${esc(l.unitario)}</td><td class="r">${esc(l.total)}</td></tr>`).join('')}`).join('')}
    </tbody>
  </table>
  <div class="rodape">
    <div class="fim">
      <div class="cond"><div class="tit">Condições comerciais</div>
        <table>${m.condicoes.map(c => `<tr><td class="rot">${esc(c.rotulo)}</td><td>${esc(c.valor)}</td></tr>`).join('')}</table>
      </div>
      <div class="totais"><div class="tit">Resumo financeiro</div>
        ${m.totais.map(t => `<div class="l ${[t.destaque && 'destaque', t.secundario && 'secundario', t.pago && 'pago', t.saldo && 'saldo'].filter(Boolean).join(' ')}"><span>${esc(t.rotulo)}</span><span>${esc(t.valor)}</span></div>`).join('')}
      </div>
    </div>
    <div class="aceite">
      <div class="ass">${esc(m.cliente)}<small>Aceite do cliente (assinatura)</small></div>
      <div class="data">____/____/______<small>Data</small></div>
    </div>
    <div class="base"><span>${esc([m.empresa.nome, m.empresa.contato].filter(Boolean).join(' · '))}</span><span class="obg">Obrigado pela preferência!</span><span>Orçamento Nº ${m.numero} · ${esc(m.data)}</span></div>
  </div>
</div></body></html>`;
