// Armazenagem › etiquetas das gavetas em folha A4 de adesivo (impressora comum). Cada etiqueta: a medida grande (forma,
// macho/fêmea e medida), o SKU e o endereço da gaveta. Combinado com o dono em 2026-12-23: folha A4, só medida + SKU +
// endereço, sem as vagas. A folha é configurável (modelos Pimaco comuns ou personalizado), dá para pular as etiquetas
// já usadas de uma folha começada e acertar a posição em mm. Regra pura: monta o HTML, quem imprime é a tela.
import type { Gaveta } from './armazenagemApi';
import { endereco, FORMAS } from './armazenagemRegras';
import { esc } from '../../../shared/utils/formatar';

/** Folha de etiquetas: tamanho de cada uma, quantas por linha e coluna, margem e passo (distância de uma ao começo da outra). */
export interface FolhaEtiquetas {
  larguraMm: number; alturaMm: number; colunas: number; linhas: number;
  margemTopoMm: number; margemEsquerdaMm: number; passoHorizontalMm: number; passoVerticalMm: number;
}
export interface ModeloFolha extends FolhaEtiquetas { id: string; nome: string }

// Medidas das folhas Pimaco A4 (a A4351 é igual à Avery L7651; a A4356 é 11 linhas de 25,4 mm centradas). Conferir com a primeira impressão em papel comum
// por cima da folha; o ajuste fino corrige o que a impressora deslocar.
export const MODELOS_FOLHA: ModeloFolha[] = [
  { id: 'A4351', nome: 'Pimaco A4351 · 38,2 × 21,2 mm · 65 por folha', larguraMm: 38.2, alturaMm: 21.2, colunas: 5, linhas: 13, margemTopoMm: 10.7, margemEsquerdaMm: 4.7, passoHorizontalMm: 40.6, passoVerticalMm: 21.2 },
  { id: 'A4356', nome: 'Pimaco A4356 · 63,5 × 25,4 mm · 33 por folha', larguraMm: 63.5, alturaMm: 25.4, colunas: 3, linhas: 11, margemTopoMm: 8.8, margemEsquerdaMm: 7.2, passoHorizontalMm: 66, passoVerticalMm: 25.4 },
];
export const FOLHA_PERSONALIZADA = 'PERSONALIZADA';

export interface EtiquetaGaveta { medida: string; sku: string; endereco: string }

/** As etiquetas do móvel: só gaveta com item, na ordem do endereço. A medida é a do mapa ("RED M×M 3/4×1/2"). */
export const etiquetasDasGavetas = (gavetas: Gaveta[], tipoMovel: string): EtiquetaGaveta[] => {
  const empilha = tipoMovel !== 'ESTANTE';
  return gavetas.filter(g => g.situacao === 'ITEM' && g.item)
    .sort((a, b) => a.linha - b.linha || a.coluna - b.coluna || a.andar - b.andar)
    .map(g => {
      const it = g.item!;
      const medida = it.tipo === 'ROLAMENTO' ? it.rotulo
        : [FORMAS[it.forma]?.curto ?? '', it.lados ?? '', it.rotulo.replace(/^\S+\s*/, '')].filter(Boolean).join(' ');
      return { medida, sku: it.sku, endereco: endereco(g, empilha) };
    });
};

/** Quantas folhas vão: as etiquetas mais as puladas da primeira folha. */
export const folhasNecessarias = (quantidade: number, folha: FolhaEtiquetas, pular = 0) =>
  quantidade ? Math.ceil((quantidade + pular) / (folha.colunas * folha.linhas)) : 0;

/** Confere a folha: as etiquetas cabem no A4 (210 × 297 mm) e não se sobrepõem. Devolve o problema ou null. */
export const problemaDaFolha = (f: FolhaEtiquetas): string | null => {
  const numeros = [f.larguraMm, f.alturaMm, f.colunas, f.linhas, f.passoHorizontalMm, f.passoVerticalMm];
  if (numeros.some(n => !(n > 0))) return 'Preencha o tamanho, as colunas, as linhas e o passo.';
  if (f.passoHorizontalMm < f.larguraMm || f.passoVerticalMm < f.alturaMm) return 'O passo não pode ser menor que a etiqueta.';
  const direita = f.margemEsquerdaMm + (f.colunas - 1) * f.passoHorizontalMm + f.larguraMm;
  const baixo = f.margemTopoMm + (f.linhas - 1) * f.passoVerticalMm + f.alturaMm;
  if (direita > 210.5 || baixo > 297.5) return `As etiquetas passam da folha A4 (${direita.toFixed(1)} × ${baixo.toFixed(1)} mm).`;
  return null;
};

/** Folha de teste: todas as posições com o contorno, para pôr o papel comum por cima da folha de adesivo e conferir. */
export const htmlTesteFolha = (f: FolhaEtiquetas, desloc: { deslocXmm?: number; deslocYmm?: number } = {}) =>
  htmlEtiquetasGavetas(Array.from({ length: f.colunas * f.linhas }, (_, i) => ({ medida: 'TESTE DE POSIÇÃO', sku: `${f.larguraMm} × ${f.alturaMm} mm`, endereco: `#${i + 1}` })),
    f, { ...desloc, contorno: true, titulo: 'Teste da folha de etiquetas' });

/** HTML das folhas. pular: etiquetas já usadas da primeira folha; desloc: ajuste fino em mm (+ direita / + para baixo). */
export const htmlEtiquetasGavetas = (etiquetas: EtiquetaGaveta[], f: FolhaEtiquetas, opcoes: { pular?: number; deslocXmm?: number; deslocYmm?: number; titulo?: string; contorno?: boolean } = {}) => {
  const porFolha = f.colunas * f.linhas;
  const pular = Math.max(0, Math.min(porFolha - 1, Math.floor(opcoes.pular ?? 0)));
  const dx = opcoes.deslocXmm ?? 0, dy = opcoes.deslocYmm ?? 0;
  // a letra acompanha a altura da etiqueta (21 mm: medida 4,2 mm)
  const k = f.alturaMm / 21.2;
  const mm = (n: number) => `${Math.round(n * 100) / 100}mm`;
  const folhas: string[] = [];
  const posicoes = [...Array(pular).fill(null), ...etiquetas] as Array<EtiquetaGaveta | null>;
  for (let i = 0; i < posicoes.length; i += porFolha) {
    const etqs = posicoes.slice(i, i + porFolha).map((e, j) => {
      if (!e) return '';
      const x = f.margemEsquerdaMm + dx + (j % f.colunas) * f.passoHorizontalMm;
      const y = f.margemTopoMm + dy + Math.floor(j / f.colunas) * f.passoVerticalMm;
      return `<div class="e" style="left:${mm(x)};top:${mm(y)}"><div class="m">${esc(e.medida)}</div>`
        + `<div class="r"><span class="s">${esc(e.sku)}</span><span class="d">${esc(e.endereco)}</span></div></div>`;
    }).join('');
    folhas.push(`<div class="f">${etqs}</div>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(opcoes.titulo ?? 'Etiquetas das gavetas')}</title><style>
  @page{size:A4 portrait;margin:0}
  html,body{margin:0;padding:0} body{font-family:Arial,Helvetica,sans-serif;color:#000}
  .f{position:relative;width:210mm;height:296.5mm;overflow:hidden;break-after:page;page-break-after:always}
  .f:last-child{break-after:auto;page-break-after:auto}
  .e{position:absolute;width:${mm(f.larguraMm)};height:${mm(f.alturaMm)};box-sizing:border-box;padding:${mm(1.4 * k)} ${mm(1.8 * k)};overflow:hidden;
     display:grid;grid-template-rows:1fr auto}
  .m{font-weight:700;font-size:${mm(4.2 * k)};line-height:1.08;overflow:hidden;align-self:center;word-break:break-word}
  .r{display:grid;grid-template-columns:1fr auto;column-gap:${mm(1.5 * k)};align-items:end;font-size:${mm(2.7 * k)};line-height:1.1}
  .s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .d{font-weight:700}
${opcoes.contorno ? '  .e{outline:0.25mm solid #000;outline-offset:-0.125mm}\n' : ''}</style></head><body>${folhas.join('')}</body></html>`;
};
