// Armazenagem: catálogo de referência dos terminais (o que o fornecedor oferece). Serve para deixar a vaga reservada,
// com o código e o nome, do que a loja ainda não tem: quando o item for cadastrado, ele cai nessa vaga pela forma, pela
// rosca e pela mangueira. Fonte: site da Hylik (Terminais), conferido em 2026-12-08. Ficam de fora as linhas especiais
// (sextavado duplo, 90° longa, inox) e as interlock, que vão para outro móvel.
// O código diz as medidas: HFJ0805 = rosca −08 (3/4") e mangueira −05 (5/16"); na BSP a rosca é nominal (HFB0604 =
// rosca 3/8" e mangueira 1/4"). No site, o macho BSP 3/4" × 1/2" aparece como "HMB128" (é o HMB1208).
import type { Forma } from './armazenagem';

export interface ReferenciaCatalogo {
  fornecedor: string; codigo: string; forma: Forma; rosca: string;
  /** dash da rosca (JIC: 9/16" = −6) e da mangueira (3/8" = −6) */
  dashRosca: number; dashMangueira: number;
}

/** Linhas do catálogo: forma, prefixo do código e os finais (rosca + mangueira, dois dígitos cada). */
const HYLIK_JIC: Array<{ forma: Forma; prefixo: string; finais: string; metrica?: boolean }> = [
  { forma: 'MACHO', prefixo: 'HMJ', finais: '0403 0404 0504 0505 0506 0604 0605 0606 0706 0806 0808 1006 1008 1010 1208 1210 1212 1216 1410 1412 1612 1616 2016 2020 2420 2424 3232' },
  { forma: 'FEMEA_RETA', prefixo: 'HFJ', finais: '0403 0404 0406 0504 0505 0506 0604 0605 0606 0608 0706 0804 0805 0806 0808 0810 0812 1006 1008 1010 1012 1208 1210 1212 1216 1412 1612 1616 1620 2016 2020 2024 2420 2424 3224 3232' },
  { forma: 'FEMEA_45', prefixo: 'HFJ45', finais: '0403 0404 0406 0504 0505 0506 0604 0605 0606 0608 0804 0806 0808 0810 1006 1008 1010 1012 1208 1210 1212 1216 1412 1612 1616 2016 2020 2420 2424 3224 3232' },
  { forma: 'FEMEA_90', prefixo: 'HFJ90', finais: '0403 0404 0406 0504 0505 0506 0604 0605 0606 0608 0706 0804 0805 0806 0808 0810 1006 1008 1010 1012 1208 1210 1212 1216 1412 1612 1616 2016 2020 2420 2424 3224 3232' },
];

const HYLIK_BSP: typeof HYLIK_JIC = [
  { forma: 'MACHO', prefixo: 'HMB', finais: '0403 0404 0405 0604 0605 0606 0608 0806 0808 0810 1008 1010 1208 1210 1212 1612 1616 2016 2020 2424 3232' },
  { forma: 'FEMEA_RETA', prefixo: 'HFB', finais: '0203 0204 0403 0404 0405 0406 0604 0605 0606 0608 0806 0808 1008 1010 1208 1210 1212 1612 1616 2016 2020 2420 2424 3224 3232' },
  { forma: 'FEMEA_45', prefixo: 'HFB45', finais: '0404 0604 0605 0606 0806 0808 1008 1010 1208 1210 1212 1612 1616 2016 2020 2424 3232' },
  { forma: 'FEMEA_90', prefixo: 'HFB90', finais: '0203 0204 0403 0404 0405 0406 0604 0605 0606 0806 0808 0810 1008 1010 1208 1210 1212 1612 1616 2016 2020 2424 3232' },
  { forma: 'FEMEA_90_COMPACTA', prefixo: 'HFB90C', finais: '0404 0604 0605 0606 0806 0808 1010 1212 1616' },
];

// ORFS: a rosca segue a tabela da ORFS (HFP0604 = rosca 11/16" e mangueira 1/4").
const HYLIK_ORFS: typeof HYLIK_JIC = [
  { forma: 'MACHO', prefixo: 'HMP', finais: '0404 0604 0606 0806 0808 0810 1008 1010 1208 1210 1212 1612 1616 2020 2424' },
  { forma: 'FEMEA_RETA', prefixo: 'HFP', finais: '0404 0405 0406 0604 0605 0606 0608 0805 0806 0808 0810 1008 1010 1012 1208 1210 1212 1216 1612 1616 1620 2016 2020 2024 2420 2424' },
  { forma: 'FEMEA_45', prefixo: 'HFP45', finais: '0404 0406 0604 0606 0806 0808 1008 1010 1208 1210 1212 1612 1616 2016 2020 2420 2424' },
  { forma: 'FEMEA_90', prefixo: 'HFP90', finais: '0404 0406 0604 0606 0608 0806 0808 0810 1008 1010 1012 1210 1212 1216 1612 1616 2016 2020 2420 2424' },
];

// NPT(F): rosca nominal (HMN0604 = rosca 3/8" e mangueira 1/4"). A fêmea fixa só tem o HFF0204 confiável: a página
// do HFF0504 traz a rosca "1/2 · −5" e o texto do ORFS, então ficou de fora até conferir com o fornecedor.
const HYLIK_NPT: typeof HYLIK_JIC = [
  { forma: 'MACHO', prefixo: 'HMN', finais: '0203 0204 0403 0404 0405 0406 0604 0605 0606 0608 0806 0808 0810 1208 1210 1212 1216 1610 1612 1616 2016 2020 2424 3232' },
  { forma: 'FEMEA_RETA', prefixo: 'HFF', finais: '0204' },
];

// JIS (assento 30°): BSP JIS em polegada (HFBJ0604 = rosca 3/8" × mangueira 1/4") e métrica JIS, a Komatsu
// (HFMJ1404 = M14 × mangueira 1/4"; a rosca métrica vira 100 + mm). A página da 45° métrica diz "60° multiseal" no
// texto, mas está na categoria JIS 30° com o código HFMJ45; o HFMJ45248 do site é o HFMJ452408.
const HYLIK_JIS_BSP: typeof HYLIK_JIC = [
  { forma: 'FEMEA_RETA', prefixo: 'HFBJ', finais: '0404 0604 0606 0806 0808 1008 1010 1210 1212 1612 1616' },
  { forma: 'FEMEA_90', prefixo: 'HFBJ90', finais: '0404 0604 0606 0806 0808 1008 1010 1210 1212 1612 1616' },
];
const HYLIK_JIS_METRICA: typeof HYLIK_JIC = [
  { forma: 'FEMEA_RETA', prefixo: 'HFMJ', metrica: true, finais: '1204 1404 1406 1604 1605 1606 1806 1808 2006 2008 2208 2408 2410 3012 3312 3316 3620 4224' },
  { forma: 'FEMEA_45', prefixo: 'HFMJ45', metrica: true, finais: '1204 1404 1406 1604 1605 1606 1806 1808 2006 2008 2208 2408 2410 3012 3312 3316 3620 4224' },
  { forma: 'FEMEA_90', prefixo: 'HFMJ90', metrica: true, finais: '1204 1404 1406 1604 1605 1606 1806 1808 2006 2008 2208 2408 2410 3012 3312 3316 3620 4224' },
];

const expandir = (fornecedor: string, rosca: string, linhas: typeof HYLIK_JIC): ReferenciaCatalogo[] =>
  linhas.flatMap(l => l.finais.split(/\s+/).map(f => ({
    fornecedor, codigo: `${l.prefixo}${f}`, forma: l.forma, rosca, dashRosca: Number(f.slice(0, 2)) + (l.metrica ? 100 : 0), dashMangueira: Number(f.slice(2, 4)),
  })));

const CATALOGO: ReferenciaCatalogo[] = [...expandir('Hylik', 'JIC', HYLIK_JIC), ...expandir('Hylik', 'BSP', HYLIK_BSP), ...expandir('Hylik', 'ORFS', HYLIK_ORFS), ...expandir('Hylik', 'NPT', HYLIK_NPT), ...expandir('Hylik', 'JIS_BSP', HYLIK_JIS_BSP), ...expandir('Hylik', 'JIS_METRICA', HYLIK_JIS_METRICA)];

/** Fornecedores com catálogo de referência: a vaga reservada que começa com o nome dele foi gerada pela montagem. */
export const FORNECEDORES_REFERENCIA = [...new Set(CATALOGO.map(r => r.fornecedor))];
export const ehVagaDoCatalogo = (descricao: string | null | undefined) =>
  FORNECEDORES_REFERENCIA.some(f => String(descricao || '').startsWith(`${f} `));

/** As referências de terminais de uma rosca (vazio quando não há catálogo dela). */
export const referenciasDaRosca = (rosca: string | null | undefined): ReferenciaCatalogo[] =>
  CATALOGO.filter(r => r.rosca === String(rosca || '').toUpperCase());
