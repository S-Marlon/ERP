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

// Multiconexões (site conferido em 2026-12-18): só as ORFS que a Hylik não tem. Código "145FO-08-10" = fêmea 45°,
// rosca ORFS −08 (13/16") e mangueira −10 (5/8"); "190FO-12-08" = fêmea 90°, rosca −12 (1.3/16") e mangueira −08 (1/2").
const MULTI_ORFS: Array<{ forma: Forma; rosca: string; itens: string }> = [
  { forma: 'FEMEA_45', rosca: 'ORFS', itens: '145FO-08-10 08 10' },
  { forma: 'FEMEA_90', rosca: 'ORFS', itens: '190FO-12-08 12 08' },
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
// Flange SAE (terminal) cód. 61 (3000 psi, HFL1…) e cód. 62 (6000 psi, HFL2…): código, tamanho do flange e mangueira
// (dash). Lido do site em 2026-12-09; o 90° longo (HFL190L/HFL290L, várias alturas) é especial e fica de fora, assim
// como o 9000 lbs (Super Cat) e o interlock. O site traz "HFL29088" (é o 90° 1/2 × 1/2) e repete o HFL1208 (= HFL11208).
const HYLIK_FLANGE: Array<{ forma: Forma; rosca: string; itens: string }> = [
  { forma: 'FLANGE', rosca: 'SAE61', itens: 'HFL10808 08 08, HFL11008 10 08, HFL11208 12 08, HFL11210 12 10, HFL11212 12 12, HFL11216 12 16, HFL11612 16 12, HFL11616 16 16, HFL11620 16 20, HFL12016 20 16, HFL12020 20 20, HFL12420 24 20, HFL12424 24 24, HFL13224 32 24, HFL13232 32 32, HFL14032 40 32, HFL14040 40 40' },
  { forma: 'FLANGE_45', rosca: 'SAE61', itens: 'HFL1450808 08 08, HFL1451008 10 08, HFL1451208 12 08, HFL1451210 12 10, HFL1451212 12 12, HFL1451216 12 16, HFL1451612 16 12, HFL1451616 16 16, HFL1451620 16 20, HFL1452016 20 16, HFL1452020 20 20, HFL1452420 24 20, HFL1452424 24 24, HFL1453224 32 24, HFL1453232 32 32, HFL1454032 40 32, HFL1454040 40 40' },
  { forma: 'FLANGE_90', rosca: 'SAE61', itens: 'HFL1900808 08 08, HFL1901008 10 08, HFL1901208 12 08, HFL1901210 12 10, HFL1901212 12 12, HFL1901216 12 16, HFL1901612 16 12, HFL1901616 16 16, HFL1901620 16 20, HFL1902016 20 16, HFL1902020 20 20, HFL1902420 24 20, HFL1902424 24 24, HFL1903224 32 24, HFL1903232 32 32, HFL1904032 40 32, HFL1904040 40 40' },
  { forma: 'FLANGE', rosca: 'SAE62', itens: 'HFL20808 08 08, HFL21212 12 12, HFL21216 12 16, HFL21612 16 12, HFL21616 16 16, HFL22016 20 16, HFL22020 20 20, HFL22024 20 24, HFL22420 24 20, HFL22424 24 24, HFL23224 32 24, HFL23232 32 32' },
  { forma: 'FLANGE_45', rosca: 'SAE62', itens: 'HFL2450808 08 08, HFL2451208 12 08, HFL2451212 12 12, HFL2451216 12 16, HFL2451612 16 12, HFL2451616 16 16, HFL2452016 20 16, HFL2452020 20 20, HFL2452024 20 24, HFL2452420 24 20, HFL2452424 24 24, HFL2453224 32 24, HFL2453232 32 32' },
  { forma: 'FLANGE_90', rosca: 'SAE62', itens: 'HFL29088 08 08, HFL290128 12 08, HFL2901212 12 12, HFL2901216 12 16, HFL2901612 16 12, HFL2901616 16 16, HFL2902016 20 16, HFL2902020 20 20, HFL2902024 20 24, HFL2902420 24 20, HFL2902424 24 24, HFL2903224 32 24, HFL2903232 32 32' },
];
// Métrica 60° multiseal (HFMB), métrica plana (HFMP), terminal ORB (HMO, macho) e banjo (olhal) BSP (HOB, pelo furo
// em BSP) e métrico (HO, furo em mm), lidos em 2026-12-09. Código, rosca (dash; métrica = mm) e mangueira. Os códigos
// do site são irregulares (HFMP45124 = M12 × 1/4"); a mangueira vem do código quando a tabela repete a linha de cima
// (HOB23 = 1/8 × 3/16, HO1003 = furo 10 × 3/16).
const HYLIK_LISTAS: Array<{ forma: Forma; rosca: string; itens: string; metrica?: boolean }> = [
  ...([['FEMEA_RETA', 'HFMB'], ['FEMEA_45', 'HFMB45'], ['FEMEA_90', 'HFMB90']] as Array<[Forma, string]>).map(([forma, p]) => ({
    forma, rosca: 'METRICA', metrica: true, itens: '1404 14 04, 1606 16 06, 1806 18 06, 2006 20 06, 2008 20 08, 2208 22 08, 2410 24 10, 2610 26 10, 3012 30 12, 3616 36 16'.replace(/(^|, )(\d)/g, `$1${p}$2`),
  })),
  { forma: 'FEMEA_RETA', rosca: 'METPLANA', metrica: true, itens: 'HFMP1204 12 04, HFMP1404 14 04, HFMP1606 16 06, HFMP1806 18 06, HFMP2006 20 06, HFMP2008 20 08, HFMP2408 24 08, HFMP2610 26 10, HFMP2710 27 10, HFMP3010 30 10, HFMP3012 30 12, HFMP3612 36 12, HFMP3616 36 16, HFMP4216 42 16' },
  { forma: 'FEMEA_45', rosca: 'METPLANA', metrica: true, itens: 'HFMP45124 12 04, HFMP45144 14 04, HFMP45166 16 06, HFMP45186 18 06, HFMP45206 20 06, HFMP45228 22 08, HFMP45248 24 08, HFMP452610 26 10, HFMP453010 30 10, HFMP453012 30 12, HFMP453612 36 12, HFMP453616 36 16, HFMP454216 42 16' },
  { forma: 'FEMEA_90', rosca: 'METPLANA', metrica: true, itens: 'HFMP901204 12 04, HFMP901404 14 04, HFMP901606 16 06, HFMP901806 18 06, HFMP902006 20 06, HFMP902208 22 08, HFMP902408 24 08, HFMP902610 26 10, HFMP903010 30 10, HFMP903012 30 12, HFMP903612 36 12, HFMP903616 36 16, HFMP904216 42 16' },
  { forma: 'MACHO', rosca: 'ORB', itens: 'HMO0404 04 04, HMO0604 06 04, HMO0606 06 06, HMO0806 08 06, HMO0808 08 08, HMO1008 10 08, HMO1010 10 10, HMO1210 12 10, HMO1212 12 12, HMO1612 16 12, HMO1616 16 16' },
  { forma: 'BANJO', rosca: 'BSP', itens: 'HOB23 02 03, HOB24 02 04, HOB43 04 03, HOB44 04 04, HOB45 04 05, HOB46 04 06, HOB64 06 04, HOB65 06 05, HOB66 06 06, HOB68 06 08, HOB85 08 05, HOB86 08 06, HOB88 08 08, HOB810 08 10, HOB1010 10 10, HOB1210 12 10, HOB1212 12 12, HOB168 16 08, HOB1612 16 12, HOB1616 16 16' },
  { forma: 'BANJO', rosca: 'METRICA', metrica: true, itens: 'HO1003 10 03, HO1004 10 04, HO1204 12 04, HO1205 12 05, HO1206 12 06, HO1404 14 04, HO1405 14 05, HO1406 14 06, HO1604 16 04, HO1605 16 05, HO1606 16 06, HO1804 18 04, HO1805 18 05, HO1806 18 06, HO1808 18 08, HO2006 20 06, HO2206 22 06, HO2208 22 08, HO2210 22 10, HO2612 26 12, HO3016 30 16, HO3020 30 20' },
];
/** Lista "código rosca mangueira" (flange: tamanho do flange; métrica: mm, que vira 100 + mm). */
const expandirLista = (fornecedor: string, linhas: Array<{ forma: Forma; rosca: string; itens: string; metrica?: boolean }>): ReferenciaCatalogo[] =>
  linhas.flatMap(l => l.itens.split(',').map(x => x.trim().split(/\s+/)).map(([codigo, f, m]) => ({
    fornecedor, codigo, forma: l.forma, rosca: l.rosca, dashRosca: Number(f) + (l.metrica ? 100 : 0), dashMangueira: Number(m),
  })));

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
  ...expandirTriplas('Hylik', HYLIK_DKO), ...expandirLista('Hylik', HYLIK_FLANGE), ...expandirLista('Hylik', HYLIK_LISTAS), ...expandirLista('Multiconexões', MULTI_ORFS)];

/** Fornecedores com catálogo de referência: a vaga reservada que começa com o nome dele foi gerada pela montagem. */
// "Conversor" e "Lenz": vagas de adaptador de outro fornecedor (catalogoAdaptadores.ts), também refeita pela montagem
export const FORNECEDORES_REFERENCIA = [...new Set([...CATALOGO.map(r => r.fornecedor), 'Conversor', 'Lenz'])];
export const ehVagaDoCatalogo = (descricao: string | null | undefined) =>
  FORNECEDORES_REFERENCIA.some(f => String(descricao || '').startsWith(`${f} `));

/** As referências de terminais das roscas do móvel ("SAE61,SAE62"; vazio quando não há catálogo delas). */
export const referenciasDaRosca = (rosca: string | null | undefined): ReferenciaCatalogo[] => {
  const roscas = String(rosca || '').toUpperCase().split(',').map(r => r.trim()).filter(Boolean);
  return CATALOGO.filter(r => roscas.includes(r.rosca));
};
