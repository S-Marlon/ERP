// Códigos das opções de um atributo (os usados por {Atributo:cod} no SKU): sugestão pela linha de encanamento
// (bitola em polegada → medida em mm do tubo: 3/4" = 25) e o que mudou em relação ao cadastro.

/** Polegada nominal → mm do tubo soldável equivalente (linha de encanamento / PVC). */
export const MM_DA_POLEGADA: Record<string, string> = {
  '1/2': '20', '3/4': '25', '1': '32', '1.1/4': '40', '1.1/2': '50', '2': '60', '2.1/2': '75', '3': '85', '4': '110',
};

/** Polegada do texto da opção ('3/4"', '3/4"-14', '1 1/4"', '1.1/4 POL') → chave de MM_DA_POLEGADA ('' quando não é polegada). */
export const polegadaDoValor = (valor: string): string => {
  const t = String(valor || '').trim().replace(',', '.').replace(/\s+(?=\d+\/\d+)/, '.');
  const m = t.match(/^(\d+(?:\.\d+\/\d+)?|\d+\/\d+)\s*("|''|pol\b|polegadas?\b)/i);
  return m ? m[1] : '';
};

/** Código em mm da opção pela linha de encanamento ('' quando não reconhece a bitola). */
export const codigoEncanamento = (valor: string): string => MM_DA_POLEGADA[polegadaDoValor(valor)] || '';

/** Opções com código diferente do cadastrado (para gravar só o que mudou). */
export const codigosAlterados = <T extends { id: number; valor: string; codigo: string }>(opcoes: T[], codigos: Record<number, string>) =>
  opcoes
    .filter(o => codigos[o.id] !== undefined && codigos[o.id].trim() !== String(o.codigo || '').trim())
    .map(o => ({ id: o.id, valor: o.valor, codigo: codigos[o.id].trim() }));

/** Códigos repetidos entre as opções (o SKU de duas bitolas ficaria igual). */
export const codigosRepetidos = (opcoes: Array<{ id: number; codigo: string }>, codigos: Record<number, string>): Set<string> => {
  const vistos = new Map<string, number>();
  opcoes.forEach(o => {
    const c = String(codigos[o.id] ?? o.codigo ?? '').trim().toUpperCase();
    if (c) vistos.set(c, (vistos.get(c) || 0) + 1);
  });
  return new Set([...vistos.entries()].filter(([, n]) => n > 1).map(([c]) => c));
};
