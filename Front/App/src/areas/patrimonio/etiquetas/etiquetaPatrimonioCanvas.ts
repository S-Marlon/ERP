// Desenho de uma linha do rolo de patrimônio (todas as colunas lado a lado) num canvas. k = pontos por mm (térmica: 8);
// o código de barras usa módulos de pontos inteiros para sair nítido. A pré-visualização usa o mesmo desenho.
import { escolherCodigo } from '../../../shared/core/impressao/codigoBarras';
import { EtiquetaPatrimonio, inicioDaColuna, larguraDaLinha, moduloDoCodigo, RoloEtiqueta } from './etiquetaPatrimonio';

const FONTE = 'Arial, Helvetica, sans-serif';
type Ctx = CanvasRenderingContext2D;

/** Texto centrado que diminui até caber na largura. */
const textoCentrado = (ctx: Ctx, texto: string, centroX: number, topo: number, tamanho: number, largura: number, peso: number) => {
  let t = tamanho;
  ctx.font = `${peso} ${t}px ${FONTE}`;
  while (t > 6 && ctx.measureText(texto).width > largura) { t -= 1; ctx.font = `${peso} ${t}px ${FONTE}`; }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(texto, Math.round(centroX), Math.round(topo));
};

const desenharUma = (ctx: Ctx, e: EtiquetaPatrimonio, x0: number, r: RoloEtiqueta, k: number) => {
  const W = r.larguraMm * k;
  const H = r.alturaMm * k;
  const util = W - 3 * k; // 1,5 mm de margem de cada lado
  const centro = x0 + W / 2;
  ctx.fillStyle = '#000';
  // Com o nome do bem, o título diminui e o código de barras fica um pouco mais baixo (continua legível)
  const L = e.nome
    ? { titulo: [0.03, 0.1], nome: [0.14, 0.12], codigo: [0.28, 0.32], numero: [0.62, 0.19], rodape: [0.84, 0.11] }
    : { titulo: [0.05, 0.12], nome: [0, 0], codigo: [0.2, 0.4], numero: [0.62, 0.2], rodape: [0.85, 0.11] };
  textoCentrado(ctx, e.titulo, centro, L.titulo[0] * H, L.titulo[1] * H, util, 700);
  if (e.nome) textoCentrado(ctx, e.nome, centro, L.nome[0] * H, L.nome[1] * H, util, 400);

  const codigo = escolherCodigo(null, e.numero);
  if (codigo) {
    const m = Math.max(1, moduloDoCodigo(codigo.modulos.length, Math.floor(util)));
    const largura = (codigo.modulos.length + 20) * m;
    let x = Math.round(centro - largura / 2) + 10 * m;
    const topo = Math.round(L.codigo[0] * H);
    const altura = Math.round(L.codigo[1] * H);
    for (const bit of codigo.modulos) { if (bit === '1') ctx.fillRect(x, topo, m, altura); x += m; }
  }

  textoCentrado(ctx, e.numero, centro, L.numero[0] * H, L.numero[1] * H, util, 700);
  if (e.rodape) textoCentrado(ctx, e.rodape, centro, L.rodape[0] * H, L.rodape[1] * H, util, 400);
};

const novaLinha = (r: RoloEtiqueta, k: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(larguraDaLinha(r) * k);
  canvas.height = Math.round(r.alturaMm * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(Math.round(r.deslocXmm * k), Math.round(r.deslocYmm * k));
  return { canvas, ctx };
};

/** Uma linha do rolo; posição null fica em branco (etiqueta não usada). */
export const renderizarLinha = (linha: Array<EtiquetaPatrimonio | null>, r: RoloEtiqueta, k: number) => {
  const { canvas, ctx } = novaLinha(r, k);
  linha.forEach((e, coluna) => { if (e) desenharUma(ctx, e, Math.round(inicioDaColuna(r, coluna) * k), r, k); });
  return canvas;
};

/** Linha de teste: moldura a 1 mm da borda de cada coluna e o número da coluna, para acertar posição e vão. */
export const renderizarLinhaTeste = (r: RoloEtiqueta, k: number) => {
  const { canvas, ctx } = novaLinha(r, k);
  ctx.fillStyle = '#000';
  const t = Math.max(2, Math.round(0.3 * k));
  const W = r.larguraMm * k;
  const H = r.alturaMm * k;
  for (let c = 0; c < r.colunas; c++) {
    const x = Math.round(inicioDaColuna(r, c) * k);
    ctx.fillRect(x + k, k, W - 2 * k, t);
    ctx.fillRect(x + k, H - k - t, W - 2 * k, t);
    ctx.fillRect(x + k, k, t, H - 2 * k);
    ctx.fillRect(x + W - k - t, k, t, H - 2 * k);
    textoCentrado(ctx, `COLUNA ${c + 1}`, x + W / 2, 0.3 * H, 0.18 * H, W - 4 * k, 700);
    textoCentrado(ctx, `${r.larguraMm} x ${r.alturaMm} mm`, x + W / 2, 0.58 * H, 0.13 * H, W - 4 * k, 400);
  }
  return canvas;
};
