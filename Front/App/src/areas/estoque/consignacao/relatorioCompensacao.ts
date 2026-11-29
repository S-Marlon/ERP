// Relatório de compensação das trocas de dono (impressão A4): o que passamos ao parceiro, o que recebemos dele e a
// diferença a compensar, com as assinaturas das duas lojas. Puro (o modelo e o HTML), com teste.
import type { DadosEmpresa } from '../../../shared/core/configuracoes/configuracoes';
import type { Compensacao, DirecaoTroca } from './consignacaoApi';

const brl = (v: number) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtd = (v: number) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataBr = (s: string) => s.slice(0, 10).split('-').reverse().join('/');
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const modeloCompensacao = (c: Compensacao, nossaLoja: string) => {
  const secao = (direcao: DirecaoTroca) => {
    const linhas = c.trocas.filter(t => t.direcao === direcao && t.status === 'CONCLUIDA')
      .flatMap(t => (t.itens || []).map(i => ({
        troca: t.id, data: dataBr(t.criada), sku: i.sku, nome: i.nome, quantidade: `${qtd(i.quantidade)} ${i.unidade}`,
        custo: brl(i.custoUnitario), total: brl(i.valorTotal),
      })));
    return { linhas, total: brl(direcao === 'PARA_PARCEIRO' ? c.passamos : c.recebemos) };
  };
  const parceiro = c.parceiro.nome;
  return {
    nossaLoja, parceiro,
    passamos: { titulo: `${nossaLoja} → ${parceiro} (passou a ser do parceiro)`, ...secao('PARA_PARCEIRO') },
    recebemos: { titulo: `${parceiro} → ${nossaLoja} (passou a ser nosso)`, ...secao('DO_PARCEIRO') },
    diferenca: brl(Math.abs(c.diferenca)),
    conclusao: c.aFavorDe === 'NOS' ? `${parceiro} deve compensar ${brl(c.diferenca)} a ${nossaLoja}.`
      : c.aFavorDe === 'PARCEIRO' ? `${nossaLoja} deve compensar ${brl(-c.diferenca)} a ${parceiro}.`
        : 'Os valores se equilibram: nada a compensar.',
  };
};

export const htmlCompensacao = (c: Compensacao, e: Partial<DadosEmpresa>, hoje: string) => {
  const nossa = e.nomeFantasia || e.razaoSocial || 'Nossa loja';
  const m = modeloCompensacao(c, nossa);
  const tabela = (s: typeof m.passamos) => `
    <h2>${esc(s.titulo)}</h2>
    ${s.linhas.length ? `<table><thead><tr><th>Troca</th><th>Data</th><th>Código</th><th>Item</th><th class="r">Qtd</th><th class="r">Custo un.</th><th class="r">Total</th></tr></thead><tbody>
      ${s.linhas.map(l => `<tr><td>${l.troca}</td><td>${l.data}</td><td>${esc(l.sku)}</td><td>${esc(l.nome)}</td><td class="r">${esc(l.quantidade)}</td><td class="r">${l.custo}</td><td class="r">${l.total}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="6">Total</td><td class="r">${s.total}</td></tr></tfoot></table>` : '<p class="vazio">Nada nesta direção.</p>'}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Compensação ${esc(m.parceiro)}</title><style>
  @page { size: A4; margin: 12mm 13mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #222; margin: 0; }
  .topo { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.2pt solid #1f3a5f; padding-bottom: 5pt; margin-bottom: 8pt; }
  .marca { color: #1f3a5f; font-size: 12pt; font-weight: bold; } .doc { text-align: right; } .doc h1 { color: #1f3a5f; font-size: 14pt; margin: 0; }
  .meta { font-size: 8.5pt; color: #555; }
  h2 { color: #1f3a5f; font-size: 9.5pt; margin: 10pt 0 3pt; }
  table { width: 100%; border-collapse: collapse; font-size: 8.4pt; }
  th { background: #1f3a5f; color: #fff; text-align: left; padding: 3pt 5pt; } td { padding: 2.4pt 5pt; border-bottom: 1px solid #e8ebef; }
  .r { text-align: right; white-space: nowrap; } tfoot td { font-weight: bold; background: #eef2f6; color: #1f3a5f; }
  .vazio { color: #888; font-style: italic; margin: 2pt 0; }
  .resumo { margin-top: 14pt; border: 0.8pt solid #d5dde6; border-radius: 4pt; overflow: hidden; break-inside: avoid; }
  .resumo div { display: flex; justify-content: space-between; padding: 3pt 8pt; font-size: 9.5pt; }
  .resumo .fim { background: #1f3a5f; color: #fff; font-weight: bold; font-size: 11pt; padding: 5pt 8pt; }
  .conclusao { margin-top: 6pt; font-weight: bold; color: #1f3a5f; }
  .ass { display: flex; gap: 30pt; margin-top: 40pt; font-size: 8pt; color: #555; text-align: center; break-inside: avoid; }
  .ass div { flex: 1; border-top: 0.8pt solid #555; padding-top: 3pt; }
</style></head><body>
  <div class="topo"><div class="marca">${esc(nossa)}</div>
    <div class="doc"><h1>COMPENSAÇÃO DA TROCA DE DONO</h1><div class="meta">Parceiro: <b>${esc(m.parceiro)}</b> · ${esc(hoje)}</div></div></div>
  <div class="meta">Mercadoria que mudou de dono sem sair da prateleira, pelo custo de entrada de quem entregou.</div>
  ${tabela(m.passamos)}
  ${tabela(m.recebemos)}
  <div class="resumo">
    <div><span>Passamos ao parceiro</span><span>${m.passamos.total}</span></div>
    <div><span>Recebemos do parceiro</span><span>${m.recebemos.total}</span></div>
    <div class="fim"><span>Diferença a compensar</span><span>${m.diferenca}</span></div>
  </div>
  <div class="conclusao">${esc(m.conclusao)}</div>
  <div class="ass"><div>${esc(nossa)}</div><div>${esc(m.parceiro)}</div></div>
</body></html>`;
};
