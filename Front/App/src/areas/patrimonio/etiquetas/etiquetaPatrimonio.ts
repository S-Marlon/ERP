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

export interface EtiquetaPatrimonio { numero: string; titulo: string; nome: string; rodape: string }

/** Nome do bem na etiqueta: no máximo isto (numa etiqueta de 39 mm, uma linha legível). */
export const MAX_NOME_ETIQUETA = 24;

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Corta o nome no limite, de preferência no fim de uma palavra. */
export const limitarNome = (texto: string, max = MAX_NOME_ETIQUETA) => {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max + 1).lastIndexOf(' ');
  return (corte >= max / 2 ? t.slice(0, corte) : t.slice(0, max)).trim();
};

export interface OpcoesEtiquetas {
  mostrarNome: boolean;
  porUnidade: boolean;            // bem com quantidade N sai em N etiquetas numeradas 1/N
  nomes?: Record<number, string>; // nome editado por bem (idAtivo); sem edição = nome da ficha cortado
}

type BemEtiqueta = Pick<Ativo, 'idAtivo' | 'numero' | 'descricao' | 'proprietario' | 'quantidade'>;

/** Nome que vai na etiqueta: o editado (se houver) ou o da ficha, sempre dentro do limite. */
export const nomeNaEtiqueta = (a: Pick<Ativo, 'idAtivo' | 'descricao'>, nomes?: Record<number, string>) =>
  limitarNome(nomes?.[a.idAtivo] ?? a.descricao);

/** Unidades do bem para etiquetar (no máximo 999 por bem). */
export const unidadesDoBem = (a: Pick<Ativo, 'quantidade'>) => Math.min(999, Math.max(1, Math.floor(Number(a.quantidade) || 1)));

/** Texto de uma etiqueta: "PATRIMÔNIO", o nome (opcional), o número (vai no código de barras) e embaixo 1/N e o dono. */
export const etiquetaDoBem = (a: BemEtiqueta, loja: string, opcoes: OpcoesEtiquetas, unidade?: { i: number; n: number }): EtiquetaPatrimonio => {
  const dono = (a.proprietario?.trim() || loja.trim()).slice(0, 40);
  const fracao = unidade && unidade.n > 1 ? `${unidade.i}/${unidade.n}` : '';
  return {
    numero: semAcento(String(a.numero || '').trim()).toUpperCase(),
    titulo: 'PATRIMÔNIO',
    nome: opcoes.mostrarNome ? nomeNaEtiqueta(a, opcoes.nomes) : '',
    rodape: [fracao, dono].filter(Boolean).join(' · '),
  };
};

/** Todas as etiquetas dos bens, na ordem: com "por unidade", o bem de quantidade N vira N etiquetas (1/N…N/N). */
export const etiquetasDosBens = (bens: BemEtiqueta[], loja: string, opcoes: OpcoesEtiquetas): EtiquetaPatrimonio[] =>
  bens.flatMap(a => {
    if (!opcoes.porUnidade) return [etiquetaDoBem(a, loja, opcoes)];
    const n = unidadesDoBem(a);
    return Array.from({ length: n }, (_, i) => etiquetaDoBem(a, loja, opcoes, { i: i + 1, n }));
  });

export const CHAVE_OPCOES = 'erp.patrimonio.etiquetaOpcoes';

/** Opções guardadas no navegador (nomes editados só com texto e dentro do limite). */
export const lerOpcoes = (bruto: unknown): OpcoesEtiquetas => {
  const o = (bruto && typeof bruto === 'object' ? bruto : {}) as Partial<OpcoesEtiquetas>;
  const nomes: Record<number, string> = {};
  if (o.nomes && typeof o.nomes === 'object') {
    for (const [id, nome] of Object.entries(o.nomes)) if (typeof nome === 'string' && Number(id) > 0) nomes[Number(id)] = nome.slice(0, MAX_NOME_ETIQUETA);
  }
  return { mostrarNome: o.mostrarNome !== false, porUnidade: o.porUnidade === true, nomes };
};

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
