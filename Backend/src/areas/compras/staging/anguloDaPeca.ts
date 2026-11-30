// Vínculo errado entre peça reta e curva: a descrição do fornecedor diz o ângulo (90°, 45°) ou "reto" e o item
// vinculado diz outra coisa. Caso real: "ADAPT. 90 M/FG 9/16 JIC" (HA90MJ06FJ06) vinculado ao ADAPTADOR RETO.
// Só avisa: o operador confere e decide.

const ANGULOS = ['45', '90', '135', '180'];

// Número solto (não parte de medida como 9/16, 1.1/4, 6090) e não seguido de unidade (90 MM, 90CM, 90 BAR).
// "90 M/FG" é macho/fêmea giratória, não metro: a unidade não pode vir seguida de "/" ou de outra letra.
// Valor de grandeza ("BAR=180", "PSI 90", "TEMP: 90") também não é ângulo.
const RE_ANGULO = /(?<![\d.,/])(?<!(?:BAR|PSI|KGF|TEMP|[=:])\s*)(45|90|135|180)(?![\d.,/])(?!\s*(?:MM|CM|MT|M|ML|KG|G|BAR|PSI|W|V|A|L|LTS?|PC|UN)(?![A-Z/]))/g;
const RE_RETO = /\bRET[OA]S?\b/;

const normalizar = (t: string) => String(t || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Ângulos citados no texto (sem repetir) e se ele diz "reto". */
export const formaNoTexto = (texto: string): { angulos: string[]; reto: boolean } => {
  const t = normalizar(texto);
  const angulos = [...new Set([...t.matchAll(RE_ANGULO)].map(m => m[1]))].filter(a => ANGULOS.includes(a));
  return { angulos, reto: RE_RETO.test(t) };
};

/**
 * Mensagem quando a forma da peça na nota não bate com a do item vinculado; null quando bate ou não dá para saber
 * (texto sem ângulo nem "reto").
 */
export const divergenciaDeAngulo = (descricaoNota: string | null | undefined, nomeItem: string | null | undefined): string | null => {
  if (!descricaoNota || !nomeItem) return null;
  const nota = formaNoTexto(descricaoNota);
  const item = formaNoTexto(nomeItem);
  const faltando = nota.angulos.filter(a => !item.angulos.includes(a));
  if (faltando.length > 0) {
    const noItem = item.angulos.length ? `${item.angulos.map(a => `${a}°`).join('/')}` : item.reto ? 'reto' : 'sem ângulo no nome';
    return `A nota diz ${faltando.map(a => `${a}°`).join('/')} e o item vinculado é ${noItem} ("${nomeItem}"): confira se o vínculo está certo.`;
  }
  if (nota.reto && nota.angulos.length === 0 && item.angulos.length > 0) {
    return `A nota diz reto e o item vinculado é ${item.angulos.map(a => `${a}°`).join('/')} ("${nomeItem}"): confira se o vínculo está certo.`;
  }
  return null;
};
