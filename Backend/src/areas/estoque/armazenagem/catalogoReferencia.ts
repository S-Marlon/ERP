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

// DKO (métrico DIN 24°, DIN 3865), linhas leve (L) e pesada (S): o código traz tubo, rosca e mangueira (HPAS06M1204 =
// tubo 6, M12, mangueira 1/4"). O site mistura códigos da L e da S e tem roscas trocadas em algumas linhas; aqui vale a
// tabela da DIN (na S: tubo 6 = M14, 8 = M16, 10 = M18, 12 = M20, 14 = M22, 16 = M24, 20 = M30, 25 = M36, 30 = M42,
// 38 = M52) e o código é montado a partir dela. A 90° longa (HPAS90L… leve) é especial e fica de fora. Ponta de tubo
// DIN 2353 sem porca e anilha (HPL, HPL90) entra como macho: o tubo de 15, 18, 22, 28 e 35 mm e os de 6 a 12 mm na L; o
// de 16, 20, 25, 30 e 38 mm na S.
type Tripla = { forma: Forma; rosca: string; codigo: (t: string, r: string, m: string) => string; itens: string; tubo?: boolean };
const HYLIK_DKO: Tripla[] = [
  { forma: 'FEMEA_RETA', rosca: 'DKO_L', codigo: (t, r, m) => `HPAS${t}M${r}${m}`, itens: '06 12 04, 08 14 04, 08 14 06, 10 16 04, 10 16 05, 10 16 06, 12 18 05, 12 18 06, 12 18 08, 15 22 05, 15 22 06, 15 22 08, 18 26 10, 18 26 12, 22 30 10, 22 30 12, 28 36 12, 35 45 16, 35 45 20, 42 52 20, 42 52 24, 42 52 32' },
  { forma: 'FEMEA_45', rosca: 'DKO_L', codigo: (t, r, m) => `HPAS45${t}M${r}${m}`, itens: '08 14 04, 10 16 05, 10 16 06, 12 18 05, 12 18 06, 15 22 05, 15 22 06, 15 22 08, 18 26 08, 18 26 10, 18 26 12, 22 30 10, 22 30 12, 28 36 12, 35 45 20, 42 52 20, 42 52 24' },
  { forma: 'FEMEA_90', rosca: 'DKO_L', codigo: (t, r, m) => `HPAS90${t}M${r}${m}`, itens: '06 12 03, 06 12 04, 08 14 04, 10 16 04, 10 16 05, 10 16 06, 12 18 05, 12 18 06, 15 22 06, 15 22 08, 18 26 08, 18 26 10, 18 26 12, 22 30 10, 22 30 12, 28 36 12, 35 45 16, 35 45 20, 42 52 20, 42 52 24' },
  { forma: 'FEMEA_RETA', rosca: 'DKO_S', codigo: (t, r, m) => `HPAS${t}M${r}${m}`, itens: '06 14 04, 08 16 04, 08 16 05, 10 18 04, 10 18 06, 12 20 06, 12 20 08, 14 22 06, 14 22 08, 16 24 06, 16 24 08, 20 30 10, 20 30 12, 25 36 12, 30 42 12, 30 42 16, 38 52 20, 38 52 24' },
  { forma: 'FEMEA_45', rosca: 'DKO_S', codigo: (t, r, m) => `HPAS45${t}M${r}${m}`, itens: '06 14 04, 08 16 04, 10 18 04, 10 18 06, 12 20 06, 12 20 08, 14 22 06, 14 22 08, 16 24 08, 20 30 10, 20 30 12, 25 36 12, 30 42 16, 38 52 20, 38 52 24' },
  { forma: 'FEMEA_90', rosca: 'DKO_S', codigo: (t, r, m) => `HPAS90L${t}M${r}${m}`, itens: '06 14 04, 08 16 04, 08 16 05, 10 18 04, 10 18 05, 10 18 06, 12 20 06, 12 20 08, 14 22 06, 14 22 08, 16 24 08, 16 24 10, 20 30 10, 20 30 12, 25 36 12, 30 42 16, 38 52 20, 38 52 24' },
  { forma: 'MACHO', rosca: 'DKO_L', tubo: true, codigo: (t, _r, m) => `HPL${t}${m}`, itens: '06 - 04, 08 - 04, 08 - 06, 10 - 04, 12 - 04, 12 - 06, 12 - 08, 15 - 06, 15 - 08, 18 - 08, 18 - 10, 22 - 10, 22 - 12, 22 - 16, 28 - 16, 35 - 20' },
  { forma: 'MACHO_90', rosca: 'DKO_L', tubo: true, codigo: (t, _r, m) => `HPL90${t}${m}`, itens: '06 - 04, 08 - 04, 08 - 06, 10 - 04, 12 - 04, 12 - 06, 12 - 08, 15 - 06, 15 - 08, 18 - 08, 18 - 10, 22 - 10, 22 - 12, 22 - 16, 28 - 16, 35 - 20' },
  { forma: 'MACHO', rosca: 'DKO_S', tubo: true, codigo: (t, _r, m) => `HPL${t}${m}`, itens: '16 - 08, 16 - 10, 20 - 10, 20 - 12, 25 - 12, 25 - 16, 30 - 16, 30 - 20, 38 - 16, 38 - 20' },
  { forma: 'MACHO_90', rosca: 'DKO_S', tubo: true, codigo: (t, _r, m) => `HPL90${t}${m}`, itens: '16 - 08, 16 - 10, 20 - 10, 20 - 12, 25 - 12, 25 - 16, 30 - 16, 30 - 20, 38 - 16, 38 - 20' },
];
const expandirTriplas = (fornecedor: string, linhas: Tripla[]): ReferenciaCatalogo[] =>
  linhas.flatMap(l => l.itens.split(',').map(x => x.trim().split(/\s+/)).map(([t, r, m]) => ({
    fornecedor, codigo: l.codigo(t, r, m), forma: l.forma, rosca: l.rosca,
    dashRosca: l.tubo ? 200 + Number(t) : 100 + Number(r), dashMangueira: Number(m),
  })));

const expandir = (fornecedor: string, rosca: string, linhas: typeof HYLIK_JIC): ReferenciaCatalogo[] =>
  linhas.flatMap(l => l.finais.split(/\s+/).map(f => ({
    fornecedor, codigo: `${l.prefixo}${f}`, forma: l.forma, rosca, dashRosca: Number(f.slice(0, 2)) + (l.metrica ? 100 : 0), dashMangueira: Number(f.slice(2, 4)),
  })));

const CATALOGO: ReferenciaCatalogo[] = [...expandir('Hylik', 'JIC', HYLIK_JIC), ...expandir('Hylik', 'BSP', HYLIK_BSP), ...expandir('Hylik', 'ORFS', HYLIK_ORFS), ...expandir('Hylik', 'NPT', HYLIK_NPT), ...expandir('Hylik', 'JIS_BSP', HYLIK_JIS_BSP), ...expandir('Hylik', 'JIS_METRICA', HYLIK_JIS_METRICA),
  ...expandirTriplas('Hylik', HYLIK_DKO)];

/** Fornecedores com catálogo de referência: a vaga reservada que começa com o nome dele foi gerada pela montagem. */
export const FORNECEDORES_REFERENCIA = [...new Set(CATALOGO.map(r => r.fornecedor))];
export const ehVagaDoCatalogo = (descricao: string | null | undefined) =>
  FORNECEDORES_REFERENCIA.some(f => String(descricao || '').startsWith(`${f} `));

/** As referências de terminais de uma rosca (vazio quando não há catálogo dela). */
export const referenciasDaRosca = (rosca: string | null | undefined): ReferenciaCatalogo[] =>
  CATALOGO.filter(r => r.rosca === String(rosca || '').toUpperCase());
