// Etiquetas de patrimônio na térmica (Elgin): rolo com várias colunas (o padrão é o da loja: 2 colunas de 39 × 19,5 mm).
// Cada linha do rolo vai para a impressora como uma imagem só (as colunas lado a lado), pelo mesmo PRN da Etiquetagem.
// Regras puras (sem canvas): medidas, perfil da impressora, distribuição nas linhas e o texto de cada etiqueta.
import { PerfilTermica } from '../../../shared/core/impressao/prnBitmap';
import type { Ativo } from '../patrimonioApi';

export interface RoloEtiqueta {
  larguraMm: number;     // largura de uma etiqueta
  alturaMm: number;      // altura de uma etiqueta
  colunas: number;       // etiquetas lado a lado no rolo
  vaoColunasMm: number;  // vão entre uma coluna e outra
  espacoMm: number;      // espaço entre uma linha e a próxima (gap que o sensor lê)
  deslocXmm: number;     // ajuste fino: + direita / − esquerda
  deslocYmm: number;     // ajuste fino: + para baixo / − para cima
  escurecimento: number; // D0..D15
  velocidade: number;    // S1..S6
  girar180: boolean;
  limiar: number;
}

export const ROLO_PADRAO: RoloEtiqueta = {
  larguraMm: 39, alturaMm: 19.5, colunas: 2, vaoColunasMm: 0.4, espacoMm: 3,
  deslocXmm: 0, deslocYmm: 0, escurecimento: 10, velocidade: 3, girar180: true, limiar: 150,
};

export const CHAVE_ROLO = 'erp.patrimonio.etiquetaRolo';

const num = (v: unknown, padrao: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};

/** Lê o rolo guardado no navegador; valor estranho volta para o padrão. */
export const lerRolo = (bruto: unknown): RoloEtiqueta => {
  const r = (bruto && typeof bruto === 'object' ? bruto : {}) as Partial<RoloEtiqueta>;
  const p = ROLO_PADRAO;
  return {
    larguraMm: num(r.larguraMm, p.larguraMm, 10, 104),
    alturaMm: num(r.alturaMm, p.alturaMm, 8, 100),
    colunas: Math.round(num(r.colunas, p.colunas, 1, 4)),
    vaoColunasMm: num(r.vaoColunasMm, p.vaoColunasMm, 0, 20),
    espacoMm: num(r.espacoMm, p.espacoMm, 0, 10),
    deslocXmm: num(r.deslocXmm, p.deslocXmm, -20, 20),
    deslocYmm: num(r.deslocYmm, p.deslocYmm, -20, 20),
    escurecimento: Math.round(num(r.escurecimento, p.escurecimento, 0, 15)),
    velocidade: Math.round(num(r.velocidade, p.velocidade, 1, 6)),
    girar180: typeof r.girar180 === 'boolean' ? r.girar180 : p.girar180,
    limiar: Math.round(num(r.limiar, p.limiar, 50, 250)),
  };
};

/** Largura da linha inteira do rolo (todas as colunas e os vãos). */
export const larguraDaLinha = (r: RoloEtiqueta) => Math.round((r.colunas * r.larguraMm + (r.colunas - 1) * r.vaoColunasMm) * 100) / 100;

/** Onde começa cada coluna (mm a partir da borda esquerda da linha). */
export const inicioDaColuna = (r: RoloEtiqueta, coluna: number) => coluna * (r.larguraMm + r.vaoColunasMm);

/** Perfil da impressora para a linha inteira (a impressora vê a linha como uma etiqueta só). */
export const perfilDoRolo = (r: RoloEtiqueta): PerfilTermica => ({
  larguraMm: larguraDaLinha(r), alturaMm: r.alturaMm, espacoMm: r.espacoMm, larguraMaxMm: 104,
  deslocXmm: r.deslocXmm, deslocYmm: r.deslocYmm, escurecimento: r.escurecimento, velocidade: r.velocidade,
  girar180: r.girar180, inverter: false, limiar: r.limiar,
});

export interface EtiquetaPatrimonio { numero: string; titulo: string; rodape: string }

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Texto da etiqueta: "PATRIMÔNIO", o número (vai no código de barras) e a loja ou o proprietário embaixo. */
export const etiquetaDoBem = (a: Pick<Ativo, 'numero' | 'proprietario'>, loja: string): EtiquetaPatrimonio => ({
  numero: semAcento(String(a.numero || '').trim()).toUpperCase(),
  titulo: 'PATRIMÔNIO',
  rodape: (a.proprietario?.trim() || loja.trim()).slice(0, 40),
});

/**
 * Distribui as etiquetas nas linhas do rolo. "pular" deixa em branco as primeiras posições (linha já usada pela
 * metade); "copias" repete cada etiqueta. Posição vazia = null.
 */
export const montarLinhas = <T,>(etiquetas: T[], colunas: number, opcoes: { pular?: number; copias?: number } = {}): Array<Array<T | null>> => {
  const copias = Math.max(1, Math.floor(opcoes.copias || 1));
  const pular = Math.max(0, Math.min(colunas - 1, Math.floor(opcoes.pular || 0)));
  const posicoes: Array<T | null> = [...Array(pular).fill(null), ...etiquetas.flatMap(e => Array(copias).fill(e) as T[])];
  if (posicoes.length === pular) return [];
  const linhas: Array<Array<T | null>> = [];
  for (let i = 0; i < posicoes.length; i += colunas) {
    const linha = posicoes.slice(i, i + colunas);
    while (linha.length < colunas) linha.push(null);
    linhas.push(linha);
  }
  return linhas;
};

/** Tamanho do módulo do código de barras em pontos inteiros (leitura nítida); 0 = não cabe. */
export const moduloDoCodigo = (modulos: number, larguraPontos: number) => Math.floor(larguraPontos / (modulos + 20));
