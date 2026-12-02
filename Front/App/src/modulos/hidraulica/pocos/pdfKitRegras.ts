// Kit de visita em PDF: regras puras (sem DOM) de onde cortar as páginas, nome do arquivo e mensagem do WhatsApp.
// A montagem com o navegador (html2canvas + jsPDF) fica em pdfKit.ts.

/**
 * Faixas [início, fim) da imagem do documento, uma por página. Corta numa linha em branco perto do fim da página
 * (procura até `procura` da altura da página para cima), nunca no meio de um texto; quebra de folha do documento
 * (break-before: page) vira corte obrigatório. Sem linha em branco na faixa, corta na altura da página.
 */
export const planejarCortes = (
  altura: number, alturaPagina: number, quebras: number[], emBranco: (y: number) => boolean, procura = 0.2,
): Array<[number, number]> => {
  const cortes: Array<[number, number]> = [];
  const obrigatorias = [...new Set(quebras.map(Math.round))].filter(q => q > 0 && q < altura).sort((a, b) => a - b);
  let inicio = 0;
  while (inicio < altura - 1) {
    let fim = Math.min(altura, inicio + alturaPagina);
    const quebra = obrigatorias.find(q => q > inicio + 1 && q <= fim);
    if (quebra !== undefined) fim = quebra;
    else if (fim < altura) {
      const limite = fim - Math.floor(alturaPagina * procura);
      let y = fim;
      while (y > limite && !emBranco(y)) y--;
      if (y > limite) fim = y;
    }
    cortes.push([inicio, fim]);
    inicio = fim;
  }
  return cortes;
};

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "Proposta comercial - José da Silva - 02-12-2026.pdf"; vários documentos: "Kit de visita - ...". */
export const nomeArquivoKit = (titulos: string[], cliente: string | null | undefined, hoje: Date) => {
  const dia = `${String(hoje.getDate()).padStart(2, '0')}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${hoje.getFullYear()}`;
  const doc = titulos.length === 1 ? titulos[0] : 'Kit de visita';
  const nome = semAcento(String(cliente || '').trim()).replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return `${[semAcento(doc), nome, dia].filter(Boolean).join(' - ')}.pdf`;
};

/** Texto da mensagem do WhatsApp com o que vai anexo. */
export const mensagemKit = (titulos: string[], cliente: string | null | undefined, empresa: string | null | undefined) => {
  const primeiro = String(cliente || '').trim().split(/\s+/)[0];
  const lista = titulos.map(t => t.toLowerCase());
  const docs = lista.length <= 1 ? `a ${lista[0] || 'documentação'}` : `os documentos: ${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`;
  return `Olá${primeiro ? `, ${primeiro}` : ''}! Segue ${docs}${empresa ? ` da ${empresa}` : ''} para a perfuração do seu poço. Qualquer dúvida, estou à disposição.`;
};

/**
 * O documento é um contrato (folhas com visto e paginação)? Procura o elemento da folha do contrato, não o nome da
 * classe: o estilo comum de todos os documentos também cita "pagina-contrato".
 */
export const ehContrato = (html: string) => /class="pagina-contrato"/.test(html);
