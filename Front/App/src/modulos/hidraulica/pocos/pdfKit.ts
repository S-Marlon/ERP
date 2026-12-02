// Kit de visita em PDF, no próprio navegador: cada documento é desenhado numa área escondida (o mesmo HTML da
// impressão, na largura útil do A4), vira imagem (html2canvas) e é fatiado em páginas A4 com as margens da impressão,
// cortando entre as linhas (pdfKitRegras.ts). O contrato leva no rodapé o visto e a paginação, como na impressão.
// O texto do PDF é imagem (não dá para selecionar), mas sai igual à folha impressa.
import { jsPDF } from 'jspdf';
import { semImpressao } from './documentosEmBranco';
import { ehContrato, planejarCortes } from './pdfKitRegras';

const A4 = { largura: 210, altura: 297 };
const MARGEM = { topo: 13, lado: 14, base: 15, baseContrato: 24 };
const LARGURA_UTIL = A4.largura - 2 * MARGEM.lado; // 182 mm
const ESCALA = 2;

// Na área escondida: sem a "folha" da tela (sombra, margem e padding), só a largura útil
const ESTILO_CAPTURA = `<style>
  html { background: #fff !important; }
  body { width: ${LARGURA_UTIL}mm !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; background: #fff !important; }
</style>`;

const esperarCarregar = async (doc: Document) => {
  const imagens = Array.from(doc.images).filter(i => !i.complete);
  await Promise.all(imagens.map(i => new Promise(ok => { i.onload = ok; i.onerror = ok; })));
  try { await (doc as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready; } catch { /* sem fontes: segue */ }
};

/** Desenha um documento e devolve a imagem, a escala px/mm e onde o documento manda quebrar a folha. */
const desenhar = async (html: string) => {
  const { default: html2canvas } = await import('html2canvas');
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  Object.assign(quadro.style, { position: 'fixed', left: '-10000px', top: '0', width: '1000px', height: '1400px', border: '0' });
  document.body.appendChild(quadro);
  try {
    const doc = quadro.contentDocument!;
    doc.open();
    doc.write(semImpressao(html).replace('</head>', `${ESTILO_CAPTURA}</head>`));
    doc.close();
    await esperarCarregar(doc);
    // o html2canvas escreve o texto alternativo junto com a imagem ("logo" ao lado do logo)
    Array.from(doc.images).forEach(i => { i.alt = ''; });
    const corpo = doc.body;
    const topo = corpo.getBoundingClientRect().top;
    const quebras = Array.from(corpo.querySelectorAll<HTMLElement>('*'))
      .filter(el => { const s = quadro.contentWindow!.getComputedStyle(el); return ['page', 'always'].includes(s.breakBefore) || s.pageBreakBefore === 'always'; })
      .map(el => (el.getBoundingClientRect().top - topo) * ESCALA);
    const canvas = await html2canvas(corpo, {
      scale: ESCALA, backgroundColor: '#ffffff', useCORS: true, logging: false,
      windowWidth: corpo.scrollWidth, windowHeight: corpo.scrollHeight,
    });
    return { canvas, pxPorMm: canvas.width / LARGURA_UTIL, quebras };
  } finally {
    quadro.remove();
  }
};

/** Linha da imagem toda branca (para cortar a página entre as linhas do texto). */
const leitorDeBranco = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return (y: number) => {
    const linha = ctx.getImageData(0, y, canvas.width, 1).data;
    for (let i = 0; i < linha.length; i += 16) if (linha[i] < 245 || linha[i + 1] < 245 || linha[i + 2] < 245) return false;
    return true;
  };
};

const rodapeContrato = (pdf: jsPDF, pagina: number, total: number) => {
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(55, 65, 81);
  const y = A4.altura - MARGEM.baseContrato + 9;
  pdf.text('CONTRATANTE: ________________________', MARGEM.lado, y);
  pdf.text('CONTRATADA:  ________________________', MARGEM.lado, y + 4.5);
  pdf.text(`${pagina} de ${total}`, A4.largura - MARGEM.lado, y + 2, { align: 'right' });
};

/** PDF com os documentos (cada um começando numa página nova). */
export const gerarPdfKit = async (htmls: string[]): Promise<Blob> => {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let primeira = true;
  for (const html of htmls) {
    const contrato = ehContrato(html);
    const base = contrato ? MARGEM.baseContrato : MARGEM.base;
    const { canvas, pxPorMm, quebras } = await desenhar(html);
    const alturaPagina = Math.floor((A4.altura - MARGEM.topo - base) * pxPorMm);
    const cortes = planejarCortes(canvas.height, alturaPagina, quebras, leitorDeBranco(canvas))
      .filter(([ini, fim]) => fim - ini > 3 * pxPorMm); // sobra de poucos mm (fim da folha em branco) não vira página
    cortes.forEach(([ini, fim], i) => {
      if (!primeira) pdf.addPage();
      primeira = false;
      const fatia = document.createElement('canvas');
      fatia.width = canvas.width;
      fatia.height = fim - ini;
      const ctx = fatia.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, fatia.width, fatia.height);
      ctx.drawImage(canvas, 0, ini, canvas.width, fim - ini, 0, 0, canvas.width, fim - ini);
      pdf.addImage(fatia.toDataURL('image/jpeg', 0.92), 'JPEG', MARGEM.lado, MARGEM.topo, LARGURA_UTIL, (fim - ini) / pxPorMm);
      if (contrato) rodapeContrato(pdf, i + 1, cortes.length);
    });
  }
  return pdf.output('blob');
};

export const baixarArquivo = (f: Blob, nome: string) => {
  const url = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** O navegador sabe compartilhar este arquivo (celular, Windows com o WhatsApp instalado)? */
export const podeCompartilhar = (f: File) => {
  try { return typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] }); } catch { return false; }
};
