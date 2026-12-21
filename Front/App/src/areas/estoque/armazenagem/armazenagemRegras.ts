// Armazenagem: regras puras da tela (rótulos, ordem das formas, a grade do mapa e o modelo da EF82). A regra de montar
// fica no backend (armazenagem.ts); aqui só o que a tela precisa para desenhar.
import type { Arranjo, Forma, Gaveta, LinhaGrade, Recipiente, TipoMovel } from './armazenagemApi';

export const FORMAS: Record<Forma, { rotulo: string; curto: string; cor: string }> = {
  MACHO: { rotulo: 'Macho', curto: 'M', cor: '#2563eb' },
  MACHO_90: { rotulo: 'Macho 90°', curto: 'M90', cor: '#1d4ed8' },
  FEMEA_RETA: { rotulo: 'Fêmea reta', curto: 'F', cor: '#16a34a' },
  FEMEA_45: { rotulo: 'Fêmea 45°', curto: 'F45', cor: '#ca8a04' },
  FEMEA_90: { rotulo: 'Fêmea 90°', curto: 'F90', cor: '#ea580c' },
  FEMEA_90_COMPACTA: { rotulo: 'Fêmea 90° compacta', curto: 'F90C', cor: '#c2410c' },
  FLANGE: { rotulo: 'Flange reto', curto: 'FL', cor: '#0f766e' },
  FLANGE_45: { rotulo: 'Flange 45°', curto: 'FL45', cor: '#0d9488' },
  FLANGE_90: { rotulo: 'Flange 90°', curto: 'FL90', cor: '#115e59' },
  EMENDA: { rotulo: 'Emenda dupla', curto: 'EM', cor: '#9333ea' },
  SALVA_VIDA: { rotulo: 'Salva-vida (solda em tubo)', curto: 'SV', cor: '#be123c' },
  BANJO: { rotulo: 'Banjo (olhal)', curto: 'BJ', cor: '#a16207' },
  RETO: { rotulo: 'Reto (união)', curto: 'R', cor: '#2563eb' },
  REDUCAO: { rotulo: 'Redução', curto: 'RED', cor: '#7c3aed' },
  COTOVELO_90: { rotulo: 'Cotovelo 90°', curto: 'C90', cor: '#ea580c' },
  COTOVELO_45: { rotulo: 'Cotovelo 45°', curto: 'C45', cor: '#ca8a04' },
  TEE: { rotulo: 'Tee', curto: 'T', cor: '#0891b2' },
  TAMPAO: { rotulo: 'Tampão / bujão', curto: 'TP', cor: '#64748b' },
  OUTRO: { rotulo: 'Outro', curto: '?', cor: '#94a3b8' },
};
export const ORDEM_PADRAO = {
  TERMINAIS: ['MACHO', 'MACHO_90', 'FEMEA_RETA', 'FEMEA_45', 'FEMEA_90'] as Forma[],
  ADAPTADORES: ['RETO', 'REDUCAO', 'COTOVELO_90', 'COTOVELO_45', 'TEE', 'TAMPAO'] as Forma[],
};
/** Rolamentos (caixa por código): como os níveis se dividem (igual ao backend). */
export const ARRANJOS: Record<Arranjo, { rotulo: string; ajuda: string }> = {
  SERIE: { rotulo: 'Por série', ajuda: 'Um nível por série (miniaturas, 60, 62, 63…), do menor furo ao maior.' },
  FURO: { rotulo: 'Por furo', ajuda: 'Um nível por furo: todos os de 15 mm juntos (6002, 6202, 6302…).' },
  CODIGO: { rotulo: 'Código corrido', ajuda: '608, 6000, 6001… 6200…, quebrando o nível pela quantidade de caixas.' },
};
export const CONTEUDOS: Array<{ value: string; label: string }> = [
  { value: 'TERMINAIS', label: 'Terminais' }, { value: 'ADAPTADORES', label: 'Adaptadores' }, { value: 'MISTO', label: 'Misto' }, { value: 'ROLAMENTOS', label: 'Rolamentos' },
];
export const ROSCAS = ['JIC', 'BSP', 'NPT', 'ORFS', 'ORB', 'DKO_L', 'DKO_S', 'JIS_BSP', 'JIS_METRICA', 'METRICA', 'METPLANA', 'SAE61', 'SAE62', 'DIVERSOS'];
/** Como a rosca aparece (igual ao backend). */
export const rotuloRosca = (r: string): string => r.includes(',') ? r.split(',').map(rotuloRosca).join(' + ') : ({ JIS_BSP: 'BSP JIS', JIS_METRICA: 'JIS métrico', DKO_L: 'DKO leve (L)', DKO_S: 'DKO pesada (S)', METRICA: 'Métrica', METPLANA: 'Métrica plana', DIVERSOS: 'Diversos (sem rosca)', SAE61: 'Flange SAE 61 (3000)', SAE62: 'Flange SAE 62 (6000)' } as Record<string, string>)[r] ?? r;
export const TIPOS: Record<TipoMovel, { rotulo: string; ajuda: string }> = {
  PRATELEIRA: {
    rotulo: 'Prateleira (gavetinhas empilháveis)',
    ajuda: 'Um nível por bitola de mangueira (3/16, 1/4 e 5/16 juntas), uma torre por forma e as gavetas de cima para baixo pela mangueira e depois pela rosca. '
      + 'As gavetas nascem ao montar; o que está no catálogo do fornecedor e a loja não tem vira vaga reservada com o código. '
      + 'Terminais especiais (sextavado duplo, 90° longa, inox) vão para uma prateleira com "especiais" no nome; '
      + 'os sem rosca (flange, emenda, salva-vida) e de rosca sem prateleira própria, para a de rosca "Diversos".',
  },
  ESTANTE: { rotulo: 'Estante de bins', ajuda: 'Grade fixa de gavetas (ex.: EF82). As bitolas ocupam as linhas de cima para baixo.' },
  ANEXO: { rotulo: 'Anexo', ajuda: 'O que não coube no móvel principal (caixa no chão, na parede), com endereço oficial.' },
};

/** "−6 · 3/8\"" (igual ao backend). */
export const rotuloDash = (dash: number | null | undefined) => {
  if (dash === null || dash === undefined) return 'sem medida';
  const pol = dash / 16, inteiro = Math.floor(pol), resto = Math.round((pol - inteiro) * 16);
  const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
  const fr = resto ? `${resto / mdc(resto, 16)}/${16 / mdc(resto, 16)}` : '';
  const txt = inteiro && fr ? `${inteiro}.${fr}` : inteiro ? `${inteiro}` : fr;
  return `−${dash} · ${txt}"`;
};

/** Endereço curto mostrado na gaveta: "L2 C3 A1" (prateleira/anexo) ou "L2 C3" (estante). */
export const endereco = (g: { linha: number; coluna: number; andar: number }, empilha: boolean) => `L${g.linha} C${g.coluna}${empilha ? ` A${g.andar}` : ''}`;

export interface LinhaMapa { linha: number; rotulo: string; colunas: Array<{ coluna: number; gavetas: Gaveta[] }> }
/** Agrupa as gavetas em linhas → colunas (torres) → andares, na ordem; o rótulo da linha vem das bitolas que estão nela. */
/** Altura da prateleira de aço em furos (o dono contou em 2026-12-15): a coluna tem 40 furos; cada bandeja ocupa 1 e
 *  cada gaveta da torre mais alta do nível ocupa 1 (torre de 4 gavetas = 4 furos). Embaixo cabem dois bins nº 8 (até
 *  conexões de 2"), um em cima do outro: 1 caixa ocupa 3 furos, 2 caixas 5. */
export const FUROS_COLUNA = 40;
/** Os 2 furos de baixo ficam livres para limpar embaixo da prateleira: sobram 38 para usar. */
export const FUROS_LIMPEZA = 2;
export const FUROS_PRATELEIRA = FUROS_COLUNA - FUROS_LIMPEZA;
export const FUROS_BINS_8 = 5;
/** Os bins nº 8 ficam um em cima do outro: 1 caixa ocupa 3 furos, 2 caixas ocupam 5. */
export const furosDosBins8 = (caixas: number) => (caixas <= 0 ? 0 : caixas === 1 ? 3 : FUROS_BINS_8);
/** Modelo de gaveta do bin nº 8 (pelo nome: "Bin nº 8"): no pé da prateleira, várias peças grandes em cada um. */
export const ehBin8 = (nome: string | null | undefined) => /\bn\s*[ºo°.]?\s*8\b/i.test(nome || '');
/** Gaveta bin nº 5 (o terminal de 1.1/2"; o dono, 2026-12-15): caixas lado a lado (até 5), várias peças em cada; a
 *  fileira ocupa 2 furos. */
export const FUROS_BIN_5 = 2;
export const ehBin5 = (nome: string | null | undefined) => /\bn\s*[ºo°.]?\s*5\b/i.test(nome || '');
/** Torre grande (o dono, 2026-12-15): mesma largura da média, gaveta mais alta — 3 gavetas em 4 furos, 4 em 5. Nos
 *  níveis de 3/4" e 1". Modelo pelo nome ("Gaveta da torre grande"). */
export const furosDaTorreGrande = (gavetas: number) => Math.ceil(gavetas * 5 / 4);
export const ehGavetaGrande = (nome: string | null | undefined) => /\bgrande\b/i.test(nome || '');
export const nivelDeTorreGrande = (gavetas: Array<Pick<Gaveta, 'recipiente'>>) => gavetas.length > 0 && gavetas.every(g => ehGavetaGrande(g.recipiente));
/** O nível é o das gavetas bin nº 5 (as gavetas dele são do modelo bin nº 5). */
export const nivelDeBin5 = (gavetas: Array<Pick<Gaveta, 'recipiente'>>) => gavetas.length > 0 && gavetas.every(g => ehBin5(g.recipiente));
/** O nível é o dos bins nº 8 do pé (as gavetas dele são do modelo bin nº 8). */
export const nivelDeBins8 = (gavetas: Array<Pick<Gaveta, 'recipiente'>>) => gavetas.length > 0 && gavetas.every(g => ehBin8(g.recipiente));

export const furosDaPrateleira = (gavetas: Array<Pick<Gaveta, 'linha' | 'coluna' | 'andar' | 'recipiente'>>) => {
  const porNivel = new Map<number, Array<Pick<Gaveta, 'linha' | 'coluna' | 'andar' | 'recipiente'>>>();
  for (const g of gavetas) porNivel.set(g.linha, [...(porNivel.get(g.linha) ?? []), g]);
  // nível dos bins nº 8: os furos do pé (1 caixa 3, 2 caixas 5); os outros: bandeja + torre mais alta. O nível de cima
  // fica em cima da bandeja que fecha o topo: só a bandeja ocupa furo, a torre fica acima da coluna (`acima`)
  const ordenados = [...porNivel.entries()].sort((a, b) => a[0] - b[0]);
  const topo = ordenados.find(([, gs]) => !nivelDeBins8(gs))?.[0];
  const niveis = ordenados.map(([linha, gs]) => {
    if (nivelDeBins8(gs)) return { linha, furos: furosDosBins8(new Set(gs.map(g => g.coluna)).size), acima: 0 };
    const andares = Math.max(...gs.map(g => g.andar));
    const h = nivelDeBin5(gs) ? FUROS_BIN_5 : nivelDeTorreGrande(gs) ? furosDaTorreGrande(andares) : andares;
    return linha === topo ? { linha, furos: 1, acima: h } : { linha, furos: 1 + h, acima: 0 };
  });
  const temBins8 = [...porNivel.values()].some(nivelDeBins8);
  const total = niveis.reduce((t, n) => t + n.furos, 0);
  return { niveis, total, sobram: FUROS_PRATELEIRA - total, temBins8, cabemBins8: temBins8 || FUROS_PRATELEIRA - total >= furosDosBins8(1) };
};

/** Um trecho da coluna de furos: bandeja do nível, gavetas da torre mais alta, os bins nº 8 do pé ou furo livre. */
export type TipoFuro = 'BANDEJA' | 'TORRE' | 'BIN5' | 'BINS' | 'LIVRE' | 'LIMPEZA';
export interface TrechoFuros { tipo: TipoFuro; furos: number; linha: number | null; /** torre grande: quantas gavetas */ grande?: number }
/** A coluna de 40 furos de cima para baixo: cada nível é a bandeja e a torre mais alta em cima dela; os livres ficam
 *  embaixo do último nível e os bins nº 8 no pé. Passou de 40: `passou` diz quantos. */
export const colunaDeFuros = (gavetas: Array<Pick<Gaveta, 'linha' | 'coluna' | 'andar' | 'recipiente'>>) => {
  const f = furosDaPrateleira(gavetas);
  const porNivel = new Map<number, Array<Pick<Gaveta, 'linha' | 'coluna' | 'andar' | 'recipiente'>>>();
  for (const g of gavetas) porNivel.set(g.linha, [...(porNivel.get(g.linha) ?? []), g]);
  const trechos: TrechoFuros[] = [];
  let bins: TrechoFuros | null = null;
  for (const n of f.niveis) {
    if (nivelDeBins8(porNivel.get(n.linha) ?? [])) { bins = { tipo: 'BINS', furos: n.furos, linha: n.linha }; continue; }
    const gs = porNivel.get(n.linha) ?? [];
    if (n.furos > 1) trechos.push(nivelDeTorreGrande(gs) ? { tipo: 'TORRE', furos: n.furos - 1, linha: n.linha, grande: Math.max(...gs.map(g => g.andar)) }
      : { tipo: nivelDeBin5(gs) ? 'BIN5' : 'TORRE', furos: n.furos - 1, linha: n.linha });
    trechos.push({ tipo: 'BANDEJA', furos: 1, linha: n.linha });
  }
  if (f.sobram > 0) trechos.push({ tipo: 'LIVRE', furos: f.sobram, linha: null });
  if (bins) trechos.push(bins);
  trechos.push({ tipo: 'LIMPEZA', furos: FUROS_LIMPEZA, linha: null });
  const soma = (t: TipoFuro) => trechos.filter(x => x.tipo === t).reduce((a, x) => a + x.furos, 0);
  const acima = f.niveis.find(n => n.acima > 0) ?? null;
  return { trechos, total: f.total, passou: Math.max(0, -f.sobram), torre: soma('TORRE'), bin5: soma('BIN5'), bandejas: soma('BANDEJA'), bins: soma('BINS'), livres: soma('LIVRE'),
    /** torre do nível de cima, em cima da bandeja do topo (fora da coluna) */
    acima: acima ? { linha: acima.linha, gavetas: acima.acima } : null };
};

export const montarMapa = (gavetas: Gaveta[]): LinhaMapa[] => {
  const linhas = new Map<number, Map<number, Gaveta[]>>();
  for (const g of gavetas) {
    if (!linhas.has(g.linha)) linhas.set(g.linha, new Map());
    const cols = linhas.get(g.linha)!;
    if (!cols.has(g.coluna)) cols.set(g.coluna, []);
    cols.get(g.coluna)!.push(g);
  }
  return [...linhas.entries()].sort((a, b) => a[0] - b[0]).map(([linha, cols]) => {
    const todas = [...cols.values()].flat();
    const dashes = [...new Set(todas.map(g => g.dash).filter((d): d is number => d !== null && d !== undefined))].sort((a, b) => a - b);
    return {
      linha, rotulo: dashes.length ? dashes.map(rotuloDash).join(' + ') : 'livre',
      colunas: [...cols.entries()].sort((a, b) => a[0] - b[0]).map(([coluna, gs]) => ({ coluna, gavetas: gs.sort((a, b) => a.andar - b.andar) })),
    };
  });
};

/** EF82 da Marcon (foto do dono): 3 linhas de 15 gavetas pequenas, 3 de 10 médias e 1 de 7 grandes. Os modelos são
 *  escolhidos pelo nome (nº 3, nº 5, nº 7) quando existem. */
export const gradeEf82 = (recipientes: Recipiente[]): LinhaGrade[] => {
  const achar = (n: number) => recipientes.find(r => r.ativo && /marcon/i.test(r.nome) && new RegExp(`n[ºo°]?\\s*${n}\\b`, 'i').test(r.nome))?.idRecipiente
    ?? recipientes.find(r => r.ativo && new RegExp(`n[ºo°]?\\s*${n}\\b`, 'i').test(r.nome))?.idRecipiente ?? null;
  const [p, m, g] = [achar(3), achar(5), achar(7)];
  return [15, 15, 15, 10, 10, 10, 7].map((quantidade, i) => ({ quantidade, idRecipiente: i < 3 ? p : i < 6 ? m : g }));
};

/** Ordem das formas para editar: a gravada ou a padrão do conteúdo. */
export const formasDoMovel = (gravada: string | null | undefined, conteudo: string): Forma[] => {
  const lista = String(gravada || '').split(',').map(s => s.trim()).filter(s => s in FORMAS) as Forma[];
  if (lista.length) return lista;
  return conteudo === 'ADAPTADORES' ? ORDEM_PADRAO.ADAPTADORES : conteudo === 'TERMINAIS' ? ORDEM_PADRAO.TERMINAIS : [...ORDEM_PADRAO.TERMINAIS, ...ORDEM_PADRAO.ADAPTADORES];
};

/** Ordem dos modelos (tela): move o item da posição `de` para `para` (vale para subir, descer e mandar para o topo). */
export const moverNaLista = <T,>(lista: T[], de: number, para: number): T[] => {
  if (de < 0 || de >= lista.length) return lista;
  const alvo = Math.max(0, Math.min(lista.length - 1, para));
  if (alvo === de) return lista;
  const nova = [...lista];
  const [x] = nova.splice(de, 1);
  nova.splice(alvo, 0, x);
  return nova;
};

/** Linhas que têm adaptadores para ordenar (a rosca principal da peça). */
export const ROSCAS_DE_ADAPTADOR = ['JIC', 'NPT', 'BSP', 'ORFS', 'ORB', 'METRICA', 'DKO_L', 'DKO_S', 'SAE61', 'SAE62'];
