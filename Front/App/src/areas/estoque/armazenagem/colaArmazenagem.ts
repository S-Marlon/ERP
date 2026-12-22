// Armazenagem › cola para imprimir: a folha que vai na mão de quem está arrumando o móvel. Primeiro o desenho do móvel
// como ele é (linha por linha; na prateleira, cada torre com as gavetas de cima para baixo), cada gaveta com o endereço,
// a forma, a medida, o SKU e um quadradinho para marcar; vaga reservada tracejada com o código a comprar. Depois a lista
// na ordem da arrumação, para conferir item por item. Regra pura: monta o HTML, quem imprime é a tela.
import type { Gaveta, LinhaPlano } from './armazenagemApi';
import { endereco, FORMAS, montarMapa, rotuloRosca } from './armazenagemRegras';
import { esc } from '../../../shared/utils/formatar';

/** Chave da opção "Fotos nas gavetas" do mapa: a cola segue a mesma escolha. */
export const CHAVE_FOTOS_MAPA = 'armazenagem.mapa.fotos';

export interface MovelCola { nome: string; tipo: string; rosca: string | null; lugar: string | null }

/** Medida do rótulo do item ("M 3/4 × 1/2" → "3/4 × 1/2"). */
const medidaDo = (rotulo: string) => rotulo.replace(/^\S+\s*/, '') || '—';
/** Vaga: "Hylik HAMJ05MJ04 · Niple duplo JIC 1/2 × 7/16 — a comprar" → código e medida (o modelo já está nas vizinhas). */
export const partesDaVaga = (d: string) => {
  const [codigo, ...resto] = d.replace(/\s+—\s+a comprar$/, '').split(' · ');
  const texto = resto.join(' · ');
  const medida = texto.match(/(\S+(?: × \S+)+)\s*$/)?.[1];
  return { codigo: codigo.trim(), medida: medida ?? texto };
};

const celula = (g: Gaveta, empilha: boolean, fotos: boolean) => {
  const onde = `<div class="end">${esc(endereco(g, empilha))}</div>`;
  if (g.situacao === 'ITEM' && g.item) {
    const f = FORMAS[g.item.forma] || FORMAS.OUTRO;
    const foto = fotos && g.item.foto ? `<img src="${esc(g.item.foto)}" alt="">` : '';
    const forma = g.item.tipo === 'ROLAMENTO' ? '' : `<b style="color:${f.cor}">${esc(f.curto)}</b>${g.item.lados ? ` ${esc(g.item.lados)}` : ''} `;
    return `<div class="g item">${onde}<span class="ck"></span>${foto}<div class="med">${forma}${esc(g.item.tipo === 'ROLAMENTO' ? g.item.rotulo : medidaDo(g.item.rotulo))}</div>`
      + `<div class="sku">${esc(g.item.sku)}</div></div>`;
  }
  if (g.situacao === 'RESERVADA') {
    const forma = g.forma ? `<b>${esc(FORMAS[g.forma]?.curto ?? '')}</b> ` : '';
    const v = partesDaVaga(String(g.vagaDescricao ?? ''));
    return `<div class="g vaga">${onde}<div class="med">vaga ${forma}${esc(v.medida)}</div><div class="sku">${esc(v.codigo)}</div></div>`;
  }
  return `<div class="g livre">${onde}<div class="med">${g.situacao === 'BLOQUEADA' ? 'bloqueada' : 'livre'}</div></div>`;
};

/** O HTML da cola do móvel (A4 deitado). fotos: põe a foto do item em cada gaveta (a mesma chave do mapa). */
export const colaDoMovel = (movel: MovelCola, gavetas: Gaveta[], opcoes: { fotos?: boolean; hoje?: string; linhas?: LinhaPlano[] } = {}) => {
  const empilha = movel.tipo !== 'ESTANTE';
  const fotos = !!opcoes.fotos;
  const mapa = montarMapa(gavetas);
  // rótulo do nível da prateleira: o do plano (o mesmo do mapa da tela); sem ele, as bitolas. Na estante de bins a linha
  // mistura medidas e modelos: fica só o número.
  const rotulos = new Map((opcoes.linhas || []).filter(l => l.rotulo && l.rotulo !== 'livre').map(l => [l.linha, l.rotulo]));
  const maxCols = Math.max(1, ...mapa.map(l => Math.max(0, ...l.colunas.map(c => c.coluna))));
  const desenho = mapa.map(l => {
    const porColuna = new Map(l.colunas.map(c => [c.coluna, c.gavetas]));
    const cels = Array.from({ length: maxCols }, (_, i) => {
      const gs = porColuna.get(i + 1);
      return `<td>${gs ? [...gs].sort((a, b) => a.andar - b.andar).map(g => celula(g, empilha, fotos)).join('') : ''}</td>`;
    }).join('');
    return `<tr><th>${empilha ? 'Nível' : 'Linha'} ${l.linha}${empilha ? `<div class="rot">${esc(rotulos.get(l.linha) ?? (l.rotulo === 'livre' ? '' : l.rotulo))}</div>` : ''}</th>${cels}</tr>`;
  }).join('');
  const emOrdem = [...gavetas].filter(g => g.situacao === 'ITEM' && g.item)
    .sort((a, b) => a.linha - b.linha || a.coluna - b.coluna || a.andar - b.andar);
  const lista = emOrdem.map(g => `<tr><td class="ck2"><span class="ck"></span></td><td>${esc(endereco(g, empilha))}</td><td>${esc(g.item!.sku)}</td>`
    + `<td>${esc(g.item!.nome)}</td><td class="num">${g.item!.estoque.toLocaleString('pt-BR')}</td></tr>`).join('');
  const vagas = gavetas.filter(g => g.situacao === 'RESERVADA').length;
  const titulo = `Cola da arrumação — ${movel.nome}`;
  const sub = [movel.rosca ? rotuloRosca(movel.rosca) : '', movel.lugar ?? '', `${emOrdem.length} ${emOrdem.length === 1 ? 'item' : 'itens'}`, vagas ? `${vagas} ${vagas === 1 ? 'vaga' : 'vagas'} a comprar` : '', opcoes.hoje ?? '']
    .filter(Boolean).map(esc).join(' · ');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
  @page{size:A4 landscape;margin:7mm}
  body{font-family:Arial,sans-serif;margin:0;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  h1{font-size:15px;margin:0 0 1mm} .sub{font-size:11px;color:#444;margin-bottom:3mm}
  table{border-collapse:separate;border-spacing:0;border-top:0.3mm solid #333;border-left:0.3mm solid #333;width:100%}
  td,th{border-right:0.3mm solid #333;border-bottom:0.3mm solid #333;vertical-align:top}
  tr{break-inside:avoid;page-break-inside:avoid}
  .mapa{table-layout:fixed} .mapa th{width:${empilha ? 17 : 11}mm;font-size:10px;text-align:left;padding:1mm;background:#f1f5f9}
  .mapa td{padding:0.6mm}
  .rot{font-weight:400;color:#444;font-size:9px}
  .g{position:relative;border:0.25mm solid #999;border-radius:1mm;padding:0.5mm 0.8mm;margin-bottom:0.6mm;height:11.5mm;box-sizing:border-box;overflow:hidden}
  .g img{float:right;width:7.5mm;height:7.5mm;object-fit:contain;margin:2.6mm -3.4mm 0 0.5mm}
  .g.item{padding-right:4.2mm}
  .g.vaga{border:0.35mm dashed #c2410c;background:#fff7ed;color:#7c2d12}
  .g.livre{border:0.25mm dashed #bbb;color:#999}
  .end{font-size:8px;color:#555;line-height:1.1} .med{font-size:10px;font-weight:700;line-height:1.12;max-height:2.3em;overflow:hidden} .sku{font-size:8.5px;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ck{display:inline-block;width:3mm;height:3mm;border:0.3mm solid #333;border-radius:0.5mm;background:#fff}
  .g .ck{position:absolute;top:0.5mm;right:0.6mm}
  h2{font-size:13px;margin:5mm 0 2mm;break-before:page;page-break-before:always}
  .lista{font-size:10.5px} .lista td,.lista th{padding:0.8mm 1.5mm} .lista th{background:#f1f5f9;text-align:left}
  .num{text-align:right} .ck2{width:5mm;text-align:center}
</style></head><body>
<h1>${esc(titulo)}</h1><div class="sub">${sub}${empilha ? ' · A1 = gaveta de cima da torre' : ''} · marque o quadradinho quando a peça estiver no lugar</div>
<table class="mapa">${desenho}</table>
${lista ? `<h2>Na ordem da arrumação — ${esc(movel.nome)}</h2>
<table class="lista"><tr><th></th><th>Onde</th><th>SKU</th><th>Item</th><th class="num">Estoque</th></tr>${lista}</table>` : ''}
</body></html>`;
};
