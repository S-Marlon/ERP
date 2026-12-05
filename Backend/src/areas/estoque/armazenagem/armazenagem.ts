// Armazenagem (Estoque › Armazenagem): regras puras para arrumar terminais e adaptadores hidráulicos nos móveis.
// Linha = medida dash (−4, −6, −8…; terminal pela mangueira, adaptador pela rosca do móvel), colunas numa ordem fixa de
// formas. Prateleira (gavetinhas empilháveis): cada nível uma bitola, cada torre uma medida de rosca e cada andar uma
// forma. Estante de bins: a grade é física (gavetas já existentes) e as bitolas ocupam as linhas de cima para baixo.
// Ver docs/plano-armazenagem.md.

export class ErroArmazenagem extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type TipoMovel = 'PRATELEIRA' | 'ESTANTE' | 'ANEXO';
export type SituacaoMovel = 'PLANEJADO' | 'MONTADO' | 'DESATIVADO';
export type Conteudo = 'TERMINAIS' | 'ADAPTADORES' | 'MISTO';
export type SituacaoPosicao = 'LIVRE' | 'ITEM' | 'RESERVADA' | 'BLOQUEADA';
export type Forma = 'MACHO' | 'FEMEA_RETA' | 'FEMEA_45' | 'FEMEA_90' | 'FEMEA_90_COMPACTA'
  | 'RETO' | 'REDUCAO' | 'COTOVELO_90' | 'COTOVELO_45' | 'TEE' | 'TAMPAO' | 'OUTRO';

export const TIPOS_MOVEL: TipoMovel[] = ['PRATELEIRA', 'ESTANTE', 'ANEXO'];
export const SITUACOES_MOVEL: SituacaoMovel[] = ['PLANEJADO', 'MONTADO', 'DESATIVADO'];
export const CONTEUDOS: Conteudo[] = ['TERMINAIS', 'ADAPTADORES', 'MISTO'];
export const SITUACOES_POSICAO: SituacaoPosicao[] = ['LIVRE', 'ITEM', 'RESERVADA', 'BLOQUEADA'];
export const ROSCAS = ['JIC', 'BSP', 'NPT', 'ORFS', 'ORB', 'DKO', 'JIS', 'METRICA'] as const;
export type Rosca = typeof ROSCAS[number];

export const FORMAS: Record<Forma, { rotulo: string; curto: string }> = {
  MACHO: { rotulo: 'Macho', curto: 'M' },
  FEMEA_RETA: { rotulo: 'Fêmea reta', curto: 'F' },
  FEMEA_45: { rotulo: 'Fêmea 45°', curto: 'F45' },
  FEMEA_90: { rotulo: 'Fêmea 90°', curto: 'F90' },
  FEMEA_90_COMPACTA: { rotulo: 'Fêmea 90° compacta', curto: 'F90C' },
  RETO: { rotulo: 'Reto (união)', curto: 'R' },
  REDUCAO: { rotulo: 'Redução', curto: 'RED' },
  COTOVELO_90: { rotulo: 'Cotovelo 90°', curto: 'C90' },
  COTOVELO_45: { rotulo: 'Cotovelo 45°', curto: 'C45' },
  TEE: { rotulo: 'Tee', curto: 'T' },
  TAMPAO: { rotulo: 'Tampão / bujão', curto: 'TP' },
  OUTRO: { rotulo: 'Outro', curto: '?' },
};

/** Ordem padrão das colunas (combinada com o dono): terminais macho → fêmea reta → 45° → 90° (BSP com a 90° compacta);
 *  adaptadores reto → redução → cotovelo 90° → cotovelo 45° → tee → tampão. */
export const ORDEM_PADRAO: Record<'TERMINAIS' | 'ADAPTADORES', Forma[]> = {
  TERMINAIS: ['MACHO', 'FEMEA_RETA', 'FEMEA_45', 'FEMEA_90', 'FEMEA_90_COMPACTA'],
  ADAPTADORES: ['RETO', 'REDUCAO', 'COTOVELO_90', 'COTOVELO_45', 'TEE', 'TAMPAO'],
};

/** Ordem das formas do móvel: a gravada (lista separada por vírgula) ou a padrão do conteúdo; o que faltar vai no fim. */
export const ordemDasFormas = (gravada: string | null | undefined, conteudo: Conteudo): Forma[] => {
  const validas = new Set(Object.keys(FORMAS));
  const lista = String(gravada || '').split(',').map(s => s.trim().toUpperCase()).filter(s => validas.has(s)) as Forma[];
  const base = lista.length ? lista
    : conteudo === 'ADAPTADORES' ? ORDEM_PADRAO.ADAPTADORES
      : conteudo === 'TERMINAIS' ? ORDEM_PADRAO.TERMINAIS : [...ORDEM_PADRAO.TERMINAIS, ...ORDEM_PADRAO.ADAPTADORES];
  const resto = (Object.keys(FORMAS) as Forma[]).filter(f => !base.includes(f));
  return [...new Set([...base, ...resto])];
};

// ---------- medidas ----------
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** "1.1/16\"-12" → "1.1/16"; "3/4\"" → "3/4"; "2\"" → "2". A parte da medida, sem aspas e sem os fios por polegada. */
export const medidaBase = (valor: string | null | undefined): string => {
  const s = String(valor || '').replace(/[″”]/g, '"').trim();
  const m = s.match(/^\s*(\d+(?:[.,\s-]\d+\/\d+|\/\d+|[.,]\d+)?)/);
  return m ? m[1].replace(/[\s-]/, '.').replace(',', '.') : '';
};

/** Medida em polegadas: "1.1/16" → 1.0625; "3/4" → 0.75; "2" → 2; "1.5" (decimal) → 1.5. null quando não dá para ler. */
export const polegadas = (valor: string | null | undefined): number | null => {
  const b = medidaBase(valor);
  if (!b) return null;
  let m = b.match(/^(\d+)\.(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = b.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  const n = Number(b);
  return Number.isFinite(n) ? n : null;
};

const DASH_UNF: Record<string, number> = {
  '5/16': 2, '3/8': 3, '7/16': 4, '1/2': 5, '9/16': 6, '3/4': 8, '7/8': 10, '1.1/16': 12, '1.3/16': 14, '1.5/16': 16,
  '1.5/8': 20, '1.7/8': 24, '2.1/2': 32,
};
const DASH_ORFS: Record<string, number> = {
  '9/16': 4, '11/16': 6, '13/16': 8, '1': 10, '1.3/16': 12, '1.7/16': 16, '1.11/16': 20, '2': 24,
};

/** Dash da mangueira (e de rosca nominal NPT/BSP): polegadas × 16 (3/8" → −6, 1" → −16, 2" → −32). */
export const dashNominal = (valor: string | null | undefined): number | null => {
  const p = polegadas(valor);
  return p && p > 0 && p <= 4 ? Math.round(p * 16) : null;
};

/** Dash de uma rosca: JIC/ORB pela tabela UNF (9/16" → −6), ORFS pela própria tabela (11/16" → −6), NPT/BSP nominal.
 *  Métrica e sem tabela: null (a ordem usa a medida). */
export const dashDaRosca = (rosca: string | null | undefined, valor: string | null | undefined): number | null => {
  const r = String(rosca || '').toUpperCase(), b = medidaBase(valor);
  if (!b) return null;
  if (r === 'JIC' || r === 'ORB') return DASH_UNF[b] ?? null;
  if (r === 'ORFS') return DASH_ORFS[b] ?? null;
  if (r === 'NPT' || r === 'BSP') return dashNominal(b);
  return null;
};

/** Rótulo da linha: "−6 · 3/8\"". */
export const rotuloDash = (dash: number | null) => {
  if (dash === null) return 'sem medida';
  const pol = dash / 16, inteiro = Math.floor(pol), resto = Math.round((pol - inteiro) * 16);
  const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
  const fr = resto ? `${resto / mdc(resto, 16)}/${16 / mdc(resto, 16)}` : '';
  const txt = inteiro && fr ? `${inteiro}.${fr}` : inteiro ? `${inteiro}` : fr;
  return `−${dash} · ${txt}"`;
};

// ---------- o item ----------
export interface AtributoItem { codigo: string | null; nome: string; valor: string | null }
export interface ItemArmazenagem { idItem: number; sku: string; nome: string; categoria: string | null; atributos: AtributoItem[]; estoque?: number }
export interface LadoRosca { rosca: Rosca | string; valor: string; dash: number | null; ordem: number }
export interface ItemClassificado {
  idItem: number; sku: string; nome: string; tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma;
  roscas: LadoRosca[]; dashMangueira: number | null; mangueira: string | null; rotulo: string;
}

/** "rosca_jic" → JIC; "rosca_jic_2" → JIC (lado 2); "Rosca métrica" → METRICA. */
export const roscaDoAtributo = (a: AtributoItem): { rosca: string; lado: number } | null => {
  const cod = String(a.codigo || '').toLowerCase();
  let m = cod.match(/^rosca_([a-z]+?)(?:_(\d))?$/);
  if (!m) {
    const nome = semAcento(a.nome).trim();
    const n = nome.match(/^ROSCA\s+([A-Z]+)(?:\s+(\d))?$/);
    if (!n) return null;
    m = ['', n[1].toLowerCase(), n[2]] as unknown as RegExpMatchArray;
  }
  const r = m[1].toUpperCase();
  return { rosca: r === 'METRICA' || r === 'METRICO' ? 'METRICA' : r, lado: m[2] ? Number(m[2]) : 1 };
};

const ehAtributo = (a: AtributoItem, codigo: string, nome: string) =>
  String(a.codigo || '').toLowerCase() === codigo || semAcento(a.nome).trim() === nome;

/** A forma pelo nome do item (e pelo atributo Ângulo nos terminais). */
export const formaDoItem = (nome: string, tipo: 'TERMINAL' | 'ADAPTADOR', angulo: string | null, ladosDiferentes: boolean): Forma => {
  const n = semAcento(nome), a = semAcento(angulo || '');
  const tem90 = /\b90/.test(a) || /\b90\s*°?/.test(n), tem45 = /\b45/.test(a) || /\b45\s*°?/.test(n);
  if (tipo === 'TERMINAL') {
    if (/FEMEA/.test(n)) {
      if (tem90 && /COMPACT/.test(n)) return 'FEMEA_90_COMPACTA';
      if (tem90) return 'FEMEA_90';
      if (tem45) return 'FEMEA_45';
      return 'FEMEA_RETA';
    }
    return /MACHO/.test(n) ? 'MACHO' : 'OUTRO';
  }
  if (/TAMPAO|BUJAO|\bCAP\b|\bPLUG\b/.test(n)) return 'TAMPAO';
  if (/\bTEE?\b/.test(n)) return 'TEE';
  if (/COTOVELO|CURVA/.test(n)) return tem45 ? 'COTOVELO_45' : 'COTOVELO_90';
  if (/REDUCAO/.test(n) || ladosDiferentes) return 'REDUCAO';
  return 'RETO';
};

/** Classifica o item: terminal (tem bitola de mangueira) ou adaptador, roscas com o dash de cada lado e a forma. */
export const classificar = (item: ItemArmazenagem): ItemClassificado => {
  const mang = item.atributos.find(a => ehAtributo(a, 'terminal_mangueira', 'MANGUEIRA'))?.valor ?? null;
  const angulo = item.atributos.find(a => ehAtributo(a, 'terminal_angulo', 'ANGULO'))?.valor ?? null;
  const roscas: LadoRosca[] = [];
  for (const a of item.atributos) {
    const r = roscaDoAtributo(a);
    if (!r || !a.valor) continue;
    roscas.push({ rosca: r.rosca, valor: a.valor, dash: dashDaRosca(r.rosca, a.valor), ordem: r.lado });
  }
  roscas.sort((x, y) => x.ordem - y.ordem);
  const tipo = mang ? 'TERMINAL' : 'ADAPTADOR';
  const ladosDiferentes = roscas.length >= 2 && medidaBase(roscas[0].valor) !== medidaBase(roscas[1].valor);
  const forma = formaDoItem(item.nome, tipo, angulo, ladosDiferentes);
  const medidas = roscas.map(r => medidaBase(r.valor)).filter(Boolean);
  const rotulo = `${FORMAS[forma].curto} ${medidas.length ? [...new Set(medidas)].join('×') : (mang ? medidaBase(mang) : '')}`.trim();
  return { idItem: item.idItem, sku: item.sku, nome: item.nome, tipo, forma, roscas, dashMangueira: dashNominal(mang), mangueira: mang, rotulo };
};

// ---------- o móvel ----------
export interface RegraMovel { tipo: TipoMovel; rosca: string | null; conteudo: Conteudo; exclusivo: boolean; ordemFormas: string | null }

/** O item pode ficar neste móvel? Respeita a rosca (quando exclusivo) e o conteúdo (terminais / adaptadores). */
export const aceitaItem = (m: RegraMovel, c: ItemClassificado): { ok: boolean; motivo?: string } => {
  if (m.conteudo === 'TERMINAIS' && c.tipo !== 'TERMINAL') return { ok: false, motivo: 'o móvel é só de terminais' };
  if (m.conteudo === 'ADAPTADORES' && c.tipo !== 'ADAPTADOR') return { ok: false, motivo: 'o móvel é só de adaptadores' };
  if (m.rosca && m.exclusivo) {
    const roscas = c.roscas.map(r => r.rosca);
    if (c.tipo === 'TERMINAL' ? roscas[0] !== m.rosca : !roscas.includes(m.rosca)) return { ok: false, motivo: `o móvel é exclusivo de ${m.rosca}` };
  }
  return { ok: true };
};

/** Linha do item no móvel: terminal pela mangueira; adaptador pelo maior dash do lado da rosca do móvel (redução: o
 *  lado maior). Sem dash: null. */
export const dashNoMovel = (m: RegraMovel, c: ItemClassificado): number | null => {
  if (c.tipo === 'TERMINAL') return c.dashMangueira;
  const lados = c.roscas.filter(r => !m.rosca || r.rosca === m.rosca).map(r => r.dash).filter((d): d is number => d !== null);
  return lados.length ? Math.max(...lados) : null;
};

/** Medida da rosca para ordenar dentro da linha (e para a torre da prateleira): dash da rosca do móvel, senão a medida. */
export const medidaParaOrdem = (m: RegraMovel, c: ItemClassificado): number => {
  const lado = c.roscas.find(r => !m.rosca || r.rosca === m.rosca) || c.roscas[0];
  if (!lado) return 0;
  return lado.dash ?? (polegadas(lado.valor) ?? 0) * 16;
};

// ---------- montar pela regra ----------
export interface PosicaoExistente {
  linha: number; coluna: number; andar: number; situacao: SituacaoPosicao; idItem: number | null; idRecipiente: number | null;
}
export interface PosicaoPlano {
  linha: number; coluna: number; andar: number; situacao: SituacaoPosicao; idItem: number | null; dash: number | null; forma: Forma | null;
  idRecipiente: number | null;
}
export interface SobraPlano { idItem: number; nome: string; sku: string; motivo: string }
export interface LinhaPlano { linha: number; dash: number | null; rotulo: string; capacidade: number | null; usadas: number }
export interface Plano { posicoes: PosicaoPlano[]; sobras: SobraPlano[]; linhas: LinhaPlano[] }

const chaveLugar = (p: { linha: number; coluna: number; andar: number }) => `${p.linha}|${p.coluna}|${p.andar}`;

/** Grupos de itens por linha (dash), em ordem crescente, cada grupo ordenado por forma, medida e nome. */
const agrupar = (m: RegraMovel, itens: ItemClassificado[], sobras: SobraPlano[]) => {
  const ordem = ordemDasFormas(m.ordemFormas, m.conteudo);
  const grupos = new Map<number, ItemClassificado[]>();
  for (const c of itens) {
    const aceito = aceitaItem(m, c);
    if (!aceito.ok) { sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: aceito.motivo! }); continue; }
    const d = dashNoMovel(m, c);
    if (d === null) { sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: 'sem medida (bitola ou rosca) para achar a linha' }); continue; }
    if (!grupos.has(d)) grupos.set(d, []);
    grupos.get(d)!.push(c);
  }
  const porForma = (c: ItemClassificado) => ordem.indexOf(c.forma);
  for (const lista of grupos.values()) {
    lista.sort((a, b) => porForma(a) - porForma(b) || medidaParaOrdem(m, a) - medidaParaOrdem(m, b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  return { ordem, grupos: [...grupos.entries()].sort((a, b) => a[0] - b[0]) };
};

/** Prateleira de gavetinhas empilháveis: um nível por bitola (de cima para baixo), uma torre por medida de rosca e um
 *  andar por forma (na ordem do móvel). As gavetas reservadas e bloqueadas ficam onde estão; o que cairia nelas sobe
 *  um andar. */
export const montarPrateleira = (m: RegraMovel, itens: ItemClassificado[], fixas: PosicaoExistente[], idRecipiente: number | null = null): Plano => {
  const sobras: SobraPlano[] = [];
  const { ordem, grupos } = agrupar(m, itens, sobras);
  const ocupadas = new Set(fixas.map(chaveLugar));
  const posicoes: PosicaoPlano[] = [];
  const linhas: LinhaPlano[] = [];
  grupos.forEach(([dash, lista], i) => {
    const linha = i + 1;
    const torres = new Map<number, ItemClassificado[]>();
    for (const c of lista) {
      const k = medidaParaOrdem(m, c);
      if (!torres.has(k)) torres.set(k, []);
      torres.get(k)!.push(c);
    }
    let coluna = 0;
    for (const [, daTorre] of [...torres.entries()].sort((a, b) => a[0] - b[0])) {
      coluna++;
      daTorre.sort((a, b) => ordem.indexOf(a.forma) - ordem.indexOf(b.forma) || a.nome.localeCompare(b.nome, 'pt-BR'));
      let andar = 0;
      for (const c of daTorre) {
        do { andar++; } while (ocupadas.has(chaveLugar({ linha, coluna, andar })));
        posicoes.push({ linha, coluna, andar, situacao: 'ITEM', idItem: c.idItem, dash, forma: c.forma, idRecipiente });
      }
    }
    linhas.push({ linha, dash, rotulo: rotuloDash(dash), capacidade: null, usadas: lista.length });
  });
  return { posicoes, sobras, linhas };
};

/** Estante de bins (grade física): as bitolas ocupam as linhas de cima para baixo. Uma bitola começa numa linha nova; se
 *  sobrar espaço numa linha, a próxima bitola só divide a linha quando cabe inteira nela; bitola maior que a linha
 *  continua na linha seguinte. O que não couber vira sobra (vai para um anexo). Gavetas reservadas e bloqueadas ficam. */
export const montarEstante = (m: RegraMovel, itens: ItemClassificado[], grade: PosicaoExistente[]): Plano => {
  const sobras: SobraPlano[] = [];
  const { grupos } = agrupar(m, itens, sobras);
  const porLinha = new Map<number, PosicaoExistente[]>();
  for (const p of grade) {
    if (!porLinha.has(p.linha)) porLinha.set(p.linha, []);
    porLinha.get(p.linha)!.push(p);
  }
  const numLinhas = [...porLinha.keys()].sort((a, b) => a - b);
  const livresDa = (l: number) => (porLinha.get(l) || []).filter(p => p.situacao !== 'RESERVADA' && p.situacao !== 'BLOQUEADA')
    .sort((a, b) => a.coluna - b.coluna || a.andar - b.andar);
  const filas = new Map(numLinhas.map(l => [l, livresDa(l)]));
  const usadas = new Map<number, number>();
  const dashDaLinha = new Map<number, number[]>();
  const posicoes: PosicaoPlano[] = [];
  let atual = 0;   // índice da linha em uso
  for (const [dash, lista] of grupos) {
    const resto = [...lista];
    // a bitola começa numa linha nova, a não ser que caiba inteira no que sobrou da linha em uso
    if (atual < numLinhas.length && (usadas.get(numLinhas[atual]) || 0) > 0 && filas.get(numLinhas[atual])!.length < resto.length) atual++;
    while (resto.length && atual < numLinhas.length) {
      const l = numLinhas[atual], fila = filas.get(l)!;
      if (!fila.length) { atual++; continue; }
      while (resto.length && fila.length) {
        const lugar = fila.shift()!, c = resto.shift()!;
        posicoes.push({ linha: l, coluna: lugar.coluna, andar: lugar.andar, situacao: 'ITEM', idItem: c.idItem, dash, forma: c.forma, idRecipiente: lugar.idRecipiente });
        usadas.set(l, (usadas.get(l) || 0) + 1);
        dashDaLinha.set(l, [...new Set([...(dashDaLinha.get(l) || []), dash])]);
      }
      if (!fila.length) atual++;
    }
    for (const c of resto) sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: `não coube na estante (${rotuloDash(dash)})` });
  }
  // as gavetas livres que sobraram continuam na grade como livres
  for (const l of numLinhas) {
    for (const p of filas.get(l)!) posicoes.push({ linha: l, coluna: p.coluna, andar: p.andar, situacao: 'LIVRE', idItem: null, dash: null, forma: null, idRecipiente: p.idRecipiente });
  }
  const linhas: LinhaPlano[] = numLinhas.map(l => {
    const ds = dashDaLinha.get(l) || [];
    return { linha: l, dash: ds[0] ?? null, rotulo: ds.length ? ds.map(rotuloDash).join(' + ') : 'livre', capacidade: livresDa(l).length, usadas: usadas.get(l) || 0 };
  });
  return { posicoes, sobras, linhas };
};

// ---------- validações e endereço ----------
const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export interface MovelEntrada {
  nome: string; tipo: TipoMovel; situacao: SituacaoMovel; rosca: string | null; conteudo: Conteudo; exclusivo: boolean;
  ordemFormas: string | null; lugar: string | null; ordem: number; observacao: string | null;
}
export const validarMovel = (b: any): MovelEntrada => {
  const nome = texto(b?.nome, 60);
  if (!nome) throw new ErroArmazenagem('Informe o nome do móvel (ex.: Prateleira JIC).');
  const tipo = String(b?.tipo || 'PRATELEIRA').toUpperCase() as TipoMovel;
  if (!TIPOS_MOVEL.includes(tipo)) throw new ErroArmazenagem('Tipo de móvel inválido.');
  const situacao = String(b?.situacao || 'PLANEJADO').toUpperCase() as SituacaoMovel;
  if (!SITUACOES_MOVEL.includes(situacao)) throw new ErroArmazenagem('Situação inválida.');
  const conteudo = String(b?.conteudo || 'TERMINAIS').toUpperCase() as Conteudo;
  if (!CONTEUDOS.includes(conteudo)) throw new ErroArmazenagem('Conteúdo inválido.');
  const rosca = b?.rosca ? String(b.rosca).toUpperCase().slice(0, 20) : null;
  if (rosca && !(ROSCAS as readonly string[]).includes(rosca)) throw new ErroArmazenagem('Rosca inválida.');
  const formas = Array.isArray(b?.ordemFormas) ? b.ordemFormas : String(b?.ordemFormas || '').split(',');
  const validas = formas.map((f: unknown) => String(f).trim().toUpperCase()).filter((f: string) => f in FORMAS);
  return {
    nome, tipo, situacao, rosca, conteudo, exclusivo: b?.exclusivo === undefined ? true : !!b.exclusivo,
    ordemFormas: validas.length ? validas.join(',').slice(0, 255) : null,
    lugar: texto(b?.lugar, 60) || null, ordem: Number.isFinite(Number(b?.ordem)) ? Math.trunc(Number(b.ordem)) : 0,
    observacao: texto(b?.observacao, 255) || null,
  };
};

/** Grade de uma estante nova: linhas com a quantidade de gavetas e o modelo (ex.: EF82 = 3×15 nº 3, 3×10 nº 5, 1×7 nº 7). */
export const validarGrade = (lista: unknown): Array<{ quantidade: number; idRecipiente: number | null }> => {
  const linhas = (Array.isArray(lista) ? lista : []).map((l: any) => ({
    quantidade: Math.trunc(Number(l?.quantidade)), idRecipiente: Number(l?.idRecipiente) > 0 ? Number(l.idRecipiente) : null,
  }));
  if (linhas.length > 40) throw new ErroArmazenagem('No máximo 40 linhas.');
  for (const l of linhas) if (!(l.quantidade >= 1 && l.quantidade <= 60)) throw new ErroArmazenagem('Cada linha tem de 1 a 60 gavetas.');
  return linhas;
};

/** Endereço que vai para o estoque (PDV e inventário): "Prateleira JIC · L2 C3 A1" (até 60 letras). */
export const enderecoTexto = (movel: string, p: { linha: number; coluna: number; andar: number }, empilha: boolean) => {
  const lugar = `L${p.linha} C${p.coluna}${empilha ? ` A${p.andar}` : ''}`;
  return `${movel.slice(0, 60 - lugar.length - 3)} · ${lugar}`;
};
