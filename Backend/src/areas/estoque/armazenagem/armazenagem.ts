// Armazenagem (Estoque › Armazenagem): regras puras para arrumar terminais e adaptadores hidráulicos nos móveis.
// Linha = medida dash (−4, −6, −8…; terminal pela mangueira, adaptador pela rosca do móvel), colunas numa ordem fixa de
// formas. Prateleira (gavetinhas empilháveis): cada nível uma bitola de mangueira (3/16, 1/4 e 5/16 juntas), cada torre
// uma forma e as gavetas da torre de cima para baixo pela mangueira e depois pela rosca. Estante de bins: a grade é
// física (gavetas já existentes) e as bitolas ocupam as linhas de cima para baixo. Ver docs/plano-armazenagem.md.
import type { ReferenciaCatalogo } from './catalogoReferencia';

export class ErroArmazenagem extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type TipoMovel = 'PRATELEIRA' | 'ESTANTE' | 'ANEXO';
export type SituacaoMovel = 'PLANEJADO' | 'MONTADO' | 'DESATIVADO';
export type Conteudo = 'TERMINAIS' | 'ADAPTADORES' | 'MISTO' | 'ROLAMENTOS';
export type SituacaoPosicao = 'LIVRE' | 'ITEM' | 'RESERVADA' | 'BLOQUEADA';
export type Forma = 'MACHO' | 'MACHO_90' | 'FEMEA_RETA' | 'FEMEA_45' | 'FEMEA_90' | 'FEMEA_90_COMPACTA'
  | 'FLANGE' | 'FLANGE_45' | 'FLANGE_90' | 'EMENDA' | 'SALVA_VIDA' | 'BANJO'
  | 'RETO' | 'REDUCAO' | 'COTOVELO_90' | 'COTOVELO_45' | 'TEE' | 'TAMPAO' | 'OUTRO';

export const TIPOS_MOVEL: TipoMovel[] = ['PRATELEIRA', 'ESTANTE', 'ANEXO'];
export const SITUACOES_MOVEL: SituacaoMovel[] = ['PLANEJADO', 'MONTADO', 'DESATIVADO'];
export const CONTEUDOS: Conteudo[] = ['TERMINAIS', 'ADAPTADORES', 'MISTO', 'ROLAMENTOS'];
export const SITUACOES_POSICAO: SituacaoPosicao[] = ['LIVRE', 'ITEM', 'RESERVADA', 'BLOQUEADA'];
export const ROSCAS = ['JIC', 'BSP', 'NPT', 'ORFS', 'ORB', 'DKO_L', 'DKO_S', 'JIS_BSP', 'JIS_METRICA', 'METRICA', 'METPLANA', 'SAE61', 'SAE62', 'DIVERSOS'] as const;
/** Como a rosca aparece para o operador (vaga reservada, móvel). */
export const ROTULO_ROSCA: Record<string, string> = {
  JIS_BSP: 'BSP JIS', JIS_METRICA: 'JIS métrico', DKO_L: 'DKO leve (L)', DKO_S: 'DKO pesada (S)', METRICA: 'métrica',
  DIVERSOS: 'Diversos (sem rosca)', SAE61: 'flange SAE 61 (3000)', SAE62: 'flange SAE 62 (6000)', METPLANA: 'métrica plana',
};
/** Roscas métricas (o dash é 100 + mm) e a ponta de tubo DIN 2353 sem rosca (200 + diâmetro do tubo). */
const ROSCAS_METRICAS = ['JIS_METRICA', 'DKO_L', 'DKO_S', 'METRICA', 'METPLANA'];
export const TUBO_BASE = 200;
/** Rótulo da rosca (ou da lista do móvel: "ORFS,ORB" → "ORFS + ORB"). */
export const rotuloRosca = (r: string) => String(r).split(',').map(x => ROTULO_ROSCA[x.trim()] ?? x.trim()).join(' + ');

/** Roscas do móvel: a estante de adaptadores pode juntar várias ("ORFS,ORB,METRICA") e a prateleira também (flange
 *  "SAE61,SAE62": na torre, uma linha depois da outra). */
export const roscasDoMovel = (rosca: string | null | undefined): string[] =>
  String(rosca || '').split(',').map(r => r.trim().toUpperCase()).filter(Boolean);

/** Adaptador de duas roscas fica num lugar só: na estante da rosca que vem primeiro nesta lista (JIC × NPT → JIC;
 *  ORB × ORFS → ORFS). Combinado em 2026-12-08: as estantes de bins são por rosca e a JIC recebe os mistos com JIC. */
// O flange vem antes (2026-12-09): o adaptador JIC × flange fica no móvel do flange, junto dos terminais flange.
// A linha DIN (DKO) vem antes da NPT e da BSP: o reto macho métrico DIN × macho BSP fica no móvel da DIN.
export const PRIORIDADE_ROSCA = ['SAE62', 'SAE61', 'JIC', 'ORFS', 'ORB', 'DKO_L', 'DKO_S', 'NPT', 'BSP', 'JIS_BSP', 'JIS_METRICA', 'METRICA', 'METPLANA'];
export const roscaPrincipal = (roscas: Array<{ rosca: string }>): string | null =>
  PRIORIDADE_ROSCA.find(p => roscas.some(r => r.rosca === p)) ?? roscas[0]?.rosca ?? null;
export type Rosca = typeof ROSCAS[number];

export const FORMAS: Record<Forma, { rotulo: string; curto: string }> = {
  MACHO: { rotulo: 'Macho', curto: 'M' },
  MACHO_90: { rotulo: 'Macho 90°', curto: 'M90' },
  FEMEA_RETA: { rotulo: 'Fêmea reta', curto: 'F' },
  FEMEA_45: { rotulo: 'Fêmea 45°', curto: 'F45' },
  FEMEA_90: { rotulo: 'Fêmea 90°', curto: 'F90' },
  FEMEA_90_COMPACTA: { rotulo: 'Fêmea 90° compacta', curto: 'F90C' },
  FLANGE: { rotulo: 'Flange reto', curto: 'FL' },
  FLANGE_45: { rotulo: 'Flange 45°', curto: 'FL45' },
  FLANGE_90: { rotulo: 'Flange 90°', curto: 'FL90' },
  EMENDA: { rotulo: 'Emenda dupla', curto: 'EM' },
  SALVA_VIDA: { rotulo: 'Salva-vida (solda em tubo)', curto: 'SV' },
  BANJO: { rotulo: 'Banjo (olhal)', curto: 'BJ' },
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
  TERMINAIS: ['MACHO', 'MACHO_90', 'FEMEA_RETA', 'FEMEA_45', 'FEMEA_90', 'FEMEA_90_COMPACTA', 'FLANGE', 'FLANGE_45', 'FLANGE_90', 'EMENDA', 'SALVA_VIDA', 'BANJO'],
  ADAPTADORES: ['RETO', 'REDUCAO', 'COTOVELO_90', 'COTOVELO_45', 'TEE', 'TAMPAO'],
};

/** Quando o nível tem mais formas que torres: quais formas sobem na torre da forma anterior (2026-12-18, o dono: macho e
 *  fêmea um sobre o outro não). Junta primeiro as mais parecidas: conexão com conexão (cotovelo + tee), fêmea com fêmea
 *  (reta + 45°); depois terminal com conexão; macho com fêmea só em último caso; no empate, a torre que fica mais baixa.
 *  Cada junção economiza uma torre e só
 *  vale se tudo couber na torre (`porTorre`). `formas` na ordem das torres; devolve as que vão na torre anterior. */
export const formasQueJuntam = (formas: Array<{ forma: string; n: number; adaptador: boolean }>, porTorre: number, excesso: number) => {
  const classe = (f: { forma: string; adaptador: boolean }) => (f.adaptador ? 'A' : /^MACHO/.test(f.forma) ? 'M' : /^FEMEA/.test(f.forma) ? 'F' : 'O');
  const custo = (a: string, b: string) => (a === b ? 0 : (a === 'M' && b === 'F') || (a === 'F' && b === 'M') ? 3 : a === 'A' || b === 'A' ? 2 : 1);
  // cadeias de formas na mesma torre; cheio = gavetas usadas na última torre da cadeia
  type Cadeia = { formas: typeof formas; cheio: number; inteira: boolean };
  let cadeias: Cadeia[] = formas.map(f => ({ formas: [f], cheio: f.n % porTorre || porTorre, inteira: f.n <= porTorre }));
  const juntam = new Set<string>();
  for (let k = 0; k < excesso; k++) {
    let melhor = -1, melhorCusto = Infinity;
    for (let i = 0; i + 1 < cadeias.length; i++) {
      const a = cadeias[i], b = cadeias[i + 1];
      // a cadeia de cima precisa caber inteira no que sobra da última torre da de baixo
      if (!b.inteira || a.cheio + b.cheio > porTorre) continue;
      // empate: a torre que fica mais baixa (a altura do nível é a da torre mais alta: conta nos furos)
      const c = Math.max(...a.formas.flatMap(x => b.formas.map(y => custo(classe(x), classe(y))))) * 100 + a.cheio + b.cheio;
      if (c < melhorCusto) { melhor = i; melhorCusto = c; }
    }
    if (melhor < 0) break;
    const a = cadeias[melhor], b = cadeias[melhor + 1];
    juntam.add(b.formas[0].forma);
    cadeias = [...cadeias.slice(0, melhor), { formas: [...a.formas, ...b.formas], cheio: a.cheio + b.cheio, inteira: a.inteira }, ...cadeias.slice(melhor + 2)];
  }
  return juntam;
};

/** Modelo do adaptador (2026-12-21, o dono: "todos os niple macho × macho antes de trocar; a redução macho × macho é
 *  niple"): a família do catálogo ("Niple duplo JIC" já junta as reduções) ou, sem família, o nome sem a medida. */
export const modeloPeloNome = (nome: string) =>
  String(nome || '').replace(/^\s*ADAPTADORES?\s+-\s+/i, '').split(/\s+-\s+/)[0].replace(/\s+/g, ' ').trim();
export const modeloDoItem = (c: { tipo: 'TERMINAL' | 'ADAPTADOR'; nome: string; familia?: string }) =>
  (c.tipo === 'ADAPTADOR' ? c.familia || modeloPeloNome(c.nome) : null);
const chaveModelo = (s: string) => semAcento(s).replace(/\s+/g, ' ').trim();

/** Ordem dos modelos: os da lista do dono primeiro, na ordem dela (sem acento nem caixa); os outros depois, pela forma
 *  (reto, redução, cotovelo…), pela combinação de roscas (uma rosca só antes das mistas) e pelo nome. */
export const ordenarModelos = (pecas: Array<{ modelo: string; forma: Forma; combo: string }>, lista: string[] | null | undefined, ordemFormas: Forma[]): string[] => {
  const naLista = new Map((lista || []).map((x, i) => [chaveModelo(x), i]));
  const info = new Map<string, { forma: number; combo: string }>();
  for (const p of pecas) {
    const f = ordemFormas.indexOf(p.forma), atual = info.get(p.modelo);
    if (!atual) info.set(p.modelo, { forma: f, combo: p.combo });
    else if (f < atual.forma) atual.forma = f;
  }
  const pos = (m: string) => naLista.get(chaveModelo(m)) ?? Infinity;
  return [...info.keys()].sort((a, b) => pos(a) - pos(b) || (pos(a) === Infinity
    ? info.get(a)!.forma - info.get(b)!.forma || info.get(a)!.combo.localeCompare(info.get(b)!.combo, 'pt-BR') || a.localeCompare(b, 'pt-BR') : 0));
};

/** Lista de modelos enviada pela tela (uma linha por vez): rosca conhecida, nomes sem repetir, até 120 letras cada. */
export const validarOrdemModelos = (b: any): { rosca: string; modelos: string[] } => {
  const rosca = String(b?.rosca || '').trim().toUpperCase();
  if (!(ROSCAS as readonly string[]).includes(rosca)) throw new ErroArmazenagem('Escolha a linha (rosca) da lista de modelos.');
  if (!Array.isArray(b?.modelos)) throw new ErroArmazenagem('Mande a lista de modelos na ordem.');
  const vistos = new Set<string>(), modelos: string[] = [];
  for (const x of b.modelos) {
    const nome = String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!nome || vistos.has(chaveModelo(nome))) continue;
    vistos.add(chaveModelo(nome)); modelos.push(nome);
  }
  if (modelos.length > 500) throw new ErroArmazenagem('Lista de modelos grande demais (até 500).');
  return { rosca, modelos };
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
export const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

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
  '5/16': 2, '3/8': 3, '7/16': 4, '1/2': 5, '9/16': 6, '5/8': 7, '3/4': 8, '7/8': 10, '1.1/16': 12, '1.3/16': 14, '1.5/16': 16,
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
/** Rosca métrica (JIS métrico): 100 + mm (M14 → 114), para não se confundir com os dashes em polegada. */
export const METRICA_BASE = 100;

export const dashDaRosca = (rosca: string | null | undefined, valor: string | null | undefined): number | null => {
  const r = String(rosca || '').toUpperCase();
  if (ROSCAS_METRICAS.includes(r)) {
    const mm = String(valor || '').match(/^\s*M\s*(\d+)/i);
    if (mm) return METRICA_BASE + Number(mm[1]);
  }
  const b = medidaBase(valor);
  if (!b) return null;
  if (r === 'JIC' || r === 'ORB') return DASH_UNF[b] ?? null;
  if (r === 'ORFS') return DASH_ORFS[b] ?? null;
  // flange SAE: pelo tamanho nominal (3/4" = −12), o mesmo da mangueira que ele recebe
  if (r === 'NPT' || r === 'BSP' || r === 'JIS_BSP' || r === 'SAE61' || r === 'SAE62') return dashNominal(b);
  return null;
};

/** Polegadas de um dash nominal: 6 → "3/8", 20 → "1.1/4". */
export const polDoDash = (dash: number) => {
  const pol = dash / 16, inteiro = Math.floor(pol), resto = Math.round((pol - inteiro) * 16);
  const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
  const fr = resto ? `${resto / mdc(resto, 16)}/${16 / mdc(resto, 16)}` : '';
  return inteiro && fr ? `${inteiro}.${fr}` : inteiro ? `${inteiro}` : fr;
};
/** Polegadas da rosca pelo dash: JIC/ORB pela tabela UNF (−6 → 9/16), ORFS pela dela, NPT/BSP nominal. */
export const polDaRosca = (rosca: string, dash: number) => {
  const r = rosca.toUpperCase();
  if (dash > TUBO_BASE) return `tubo ${dash - TUBO_BASE} mm`;
  if (dash > METRICA_BASE) return `M${dash - METRICA_BASE}`;
  const tabela = r === 'JIC' || r === 'ORB' ? DASH_UNF : r === 'ORFS' ? DASH_ORFS : null;
  return tabela ? Object.keys(tabela).find(k => tabela[k] === dash) ?? `−${dash}` : polDoDash(dash);
};

/** Rótulo da linha: "−6 · 3/8\"". */
export const rotuloDash = (dash: number | null) => (dash === null ? 'sem medida'
  : dash > TUBO_BASE ? `tubo ${dash - TUBO_BASE} mm` : dash > METRICA_BASE ? `M${dash - METRICA_BASE}` : `−${dash} · ${polDoDash(dash)}"`);

// ---------- o item ----------
export interface AtributoItem { codigo: string | null; nome: string; valor: string | null }
export interface ItemArmazenagem { idItem: number; sku: string; nome: string; categoria: string | null; atributos: AtributoItem[]; estoque?: number; foto?: string | null }
export interface LadoRosca { rosca: Rosca | string; valor: string; dash: number | null; ordem: number }
export interface ItemClassificado {
  idItem: number; sku: string; nome: string; tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma;
  roscas: LadoRosca[]; dashMangueira: number | null; mangueira: string | null; rotulo: string;
  /** terminal sem rosca (prateleira de diversos): ordem dentro da torre (flange: ângulo e tamanho; salva-vida: tubo) */
  ordemSemRosca?: number;
  /** adaptador: família do catálogo de referência (o controller preenche) para ficar junto das vagas da mesma família */
  familia?: string;
}

/** "rosca_jic" → JIC; "rosca_jic_2" → JIC (lado 2); "Rosca métrica" → METRICA. */
export const roscaDoAtributo = (a: AtributoItem): { rosca: string; lado: number } | null => {
  const cod = String(a.codigo || '').toLowerCase();
  // métrica JIS (Komatsu): rosca_metrica_jis
  const jis = cod.match(/^rosca_metrica_jis(?:_(\d))?$/) || semAcento(a.nome).trim().match(/^ROSCA\s+METRICA\s+JIS(?:\s+(\d))?$/);
  if (jis) return { rosca: 'JIS_METRICA', lado: jis[1] ? Number(jis[1]) : 1 };
  // rosca_sae61 (flange SAE cód. 61): o número faz parte do nome
  let m = cod.match(/^rosca_([a-z]+?(?:6[12])?)(?:_(\d))?$/);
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
  // o atributo Ângulo vale mais que o nome ("UNF 45° fêmea reta": o 45° é o do assento, não o da curva)
  const tem90 = a ? /\b90/.test(a) : /\b90\s*°?/.test(n), tem45 = a ? /\b45/.test(a) : /\b45\s*°?/.test(n);
  if (tipo === 'TERMINAL') {
    if (/BANJO|OLHAL/.test(n)) return 'BANJO';
    if (/FLANGE/.test(n)) return tem90 ? 'FLANGE_90' : tem45 ? 'FLANGE_45' : 'FLANGE';
    if (/EMENDA/.test(n)) return 'EMENDA';
    if (/SALVA.?VIDA/.test(n)) return 'SALVA_VIDA';
    if (/PONTA\s+(LISA|DE\s+TUBO)/.test(n)) return tem90 ? 'MACHO_90' : 'MACHO';
    if (/FEMEA/.test(n)) {
      if (tem90 && /COMPACT/.test(n)) return 'FEMEA_90_COMPACTA';
      if (tem90) return 'FEMEA_90';
      if (tem45) return 'FEMEA_45';
      return 'FEMEA_RETA';
    }
    return /MACHO/.test(n) ? (tem90 ? 'MACHO_90' : 'MACHO') : 'OUTRO';
  }
  if (/TAMPAO|BUJAO|\bCAP\b|\bPLUG\b/.test(n)) return 'TAMPAO';
  if (/\bTEE?\b/.test(n)) return 'TEE';
  if (/COTOVELO|CURVA/.test(n)) return tem45 ? 'COTOVELO_45' : 'COTOVELO_90';
  if (/REDUCAO/.test(n) || ladosDiferentes) return 'REDUCAO';
  return 'RETO';
};

/** Macho ou fêmea de cada lado do adaptador, pelo nome (2026-12-21, o dono: "cadê os retos macho × macho, fêmea ×
 *  macho"): "ADAPTADOR RETO MACHO ORB X FÊMEA JIC GIRATÓRIA - …" → "M×F"; niple e união sem gênero no nome são
 *  macho × macho; "PARA SOLDA" vira o lado "solda". Vazio quando o nome não diz. */
export const ladosDoNome = (nome: string, roscas: string[] = []): string => {
  const n = semAcento(nome).split(/\s+-\s+/)[0];
  if (/^LUVA\b/.test(n)) return 'F×F';
  if (/^BUCHA/.test(n)) return 'M×F';                                     // rosca macho por fora, fêmea por dentro
  if (/^(CONECTOR|COTOVELO)\s+MACHO\s+\d+\s+X\b/.test(n)) return 'tubo×M';  // "CONECTOR MACHO 08 X 1/4 BSP": tubo 8 mm × macho
  const roscaDe = (t: string) => (/SEDE\s+PLANA|ORFS/.test(t) ? 'ORFS' : /METRIC/.test(t) ? 'METRICA' : (t.match(/\b(JIC|NPT|BSP|ORB)\b/) || [])[1] ?? null);
  let partes = n.split(/\s+X\s+/).map(t => ({ genero: /FEMEA/.test(t) ? 'F' : /MACHO/.test(t) ? 'M' : null as string | null, rosca: roscaDe(t) }));
  // na ordem das roscas do item (a mesma da medida no rótulo): "FÊMEA NPT X MACHO JIC" com o JIC primeiro vira "M×F"
  if (roscas.length >= 2 && partes.length === roscas.length && partes.every(p => p.rosca)) {
    const sobra = [...partes], ordenadas: typeof partes = [];
    for (const r of roscas) { const i = sobra.findIndex(p => p.rosca === r); if (i < 0) break; ordenadas.push(sobra.splice(i, 1)[0]); }
    if (ordenadas.length === partes.length) partes = ordenadas;
  }
  let lados = partes.map(p => p.genero);
  if (/PARA\s+SOLDA/.test(n)) lados = [...lados.filter(Boolean), 'solda'];
  if (/NIPLE|UNIAO/.test(n) && (!lados.some(Boolean) || (lados.length === 1 && lados[0] === 'M'))) return 'M×M';
  if (!lados.some(Boolean)) return '';
  return lados.map(l => l ?? '?').join('×');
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
  // BSP JIS (assento 30°): a rosca é BSP, mas é outra peça; vai para a prateleira JIS BSP, não para a BSP 60°
  if (/\bJIS\b/.test(semAcento(item.nome))) for (const r of roscas) if (r.rosca === 'BSP') r.rosca = 'JIS_BSP';
  // DKO (métrico DIN 24°): terminal de rosca métrica vai para a prateleira da linha leve (L) ou pesada (S)
  if (mang) {
    const n = semAcento(item.nome);
    if (/DKO|DIN|SERIE\s+[LS]\b/.test(n)) {
      const pesada = /SERIE\s+S\b/.test(n) || (!/SERIE\s+L\b/.test(n) && /PESADA/.test(n));
      for (const r of roscas) if (r.rosca === 'METRICA') { r.rosca = pesada ? 'DKO_S' : 'DKO_L'; r.dash = dashDaRosca(r.rosca, r.valor); }
    }
  }
  // métrico plano (sede plana com o-ring, Hylik HFMP): outra peça que o 60°, vai para a linha da métrica plana
  if (mang && /METRIC\w*\s+PLAN|SEDE\s+PLANA/.test(semAcento(item.nome))) for (const r of roscas) if (r.rosca === 'METRICA') { r.rosca = 'METPLANA'; r.dash = dashDaRosca(r.rosca, r.valor); }
  // ponta de tubo DIN 2353 lisa (sem porca e anilha): entra na prateleira DKO como macho, pelo tubo (200 + mm), como a
  // HPL do catálogo; tubo de 6 a 12, 15, 18, 22, 28 e 35 mm na leve (L), os outros na pesada (S)
  const nomeSa = semAcento(item.nome);
  const tubo = nomeSa.match(/\bTUBO\s+(\d+)\s*MM/);
  if (mang && !roscas.length && /PONTA\s+(LISA|DE\s+TUBO)/.test(nomeSa) && tubo) {
    const mm = Number(tubo[1]);
    const pesada = /SERIE\s+S\b|PESADA/.test(nomeSa) || (!/SERIE\s+L\b|LEVE/.test(nomeSa) && !TUBOS_DKO_LEVE.includes(mm));
    roscas.push({ rosca: pesada ? 'DKO_S' : 'DKO_L', valor: `tubo ${mm} mm`, dash: TUBO_BASE + mm, ordem: 1 });
  }
  // terminal flange SAE: o flange vira a "rosca" (cód. 61 = 3000 psi, cód. 62 = 6000), pelo tamanho entre parênteses
  // ("38.1 MM (3/4\")" → 3/4); o 9000 (Super Cat) fica nos diversos
  const flange = nomeSa.match(/\((\d+(?:[.,]\d+\/\d+|\/\d+)?)\s*"\)/);
  if (mang && !roscas.length && /FLANGE/.test(nomeSa) && flange && !/9000|SUPER\s*CAT/.test(nomeSa)) {
    const rosca = /6000|COD.?\s*62/.test(nomeSa) ? 'SAE62' : 'SAE61';
    roscas.push({ rosca, valor: flange[1], dash: dashDaRosca(rosca, flange[1]), ordem: 1 });
  }
  const tipo = mang ? 'TERMINAL' : 'ADAPTADOR';
  const ladosDiferentes = roscas.length >= 2 && medidaBase(roscas[0].valor) !== medidaBase(roscas[1].valor);
  const forma = formaDoItem(item.nome, tipo, angulo, ladosDiferentes);
  const medidas = roscas.map(r => medidaBase(r.valor)).filter(Boolean);
  const rotulo = `${FORMAS[forma].curto} ${medidas.length ? [...new Set(medidas)].join('×') : (mang ? medidaBase(mang) : '')}`.trim();
  return {
    idItem: item.idItem, sku: item.sku, nome: item.nome, tipo, forma, roscas, dashMangueira: dashNominal(mang), mangueira: mang, rotulo,
    ...(tipo === 'TERMINAL' && !roscas.length ? { ordemSemRosca: ordemSemRosca(nomeSa, angulo) } : {}),
  };
};

/** Tubos da ponta de tubo DKO leve (L), pelo catálogo (HPL): os outros são da pesada (S). */
const TUBOS_DKO_LEVE = [6, 8, 10, 12, 15, 18, 22, 28, 35];

/** Ordem do terminal sem rosca dentro da torre: flange pelo ângulo (reto, 45°, 90°) e depois pelo tamanho do flange
 *  ("38.1 MM (3/4\")" → −12); salva-vida pelo tubo; o resto 0 (fica pela mangueira e pelo nome). */
export const ordemSemRosca = (nomeSemAcento: string, angulo: string | null): number => {
  if (/FLANGE/.test(nomeSemAcento)) {
    const a = semAcento(angulo || '') + ' ' + nomeSemAcento;
    const ang = /\b90/.test(a) ? 2 : /\b45/.test(a) ? 1 : 0;
    const fl = nomeSemAcento.match(/\((\d+(?:[.,]\d+\/\d+|\/\d+)?)\s*"\)/);
    return ang * 100 + (fl ? dashNominal(fl[1]) ?? 0 : 0);
  }
  const tubo = nomeSemAcento.match(/\bTUBO\s+(\d+)\s*MM/);
  return tubo ? Number(tubo[1]) : 0;
};

/** Terminal especial (sextavado duplo, 90° longa, inox): vai para um móvel de especiais ou para os bins, não para a
 *  prateleira comum. Devolve o motivo ou null. */
export const especialDoNome = (nome: string): string | null => {
  const n = semAcento(nome);
  if (/SEXTAVADO\s+DUPLO/.test(n)) return 'sextavado duplo';
  if (/\bLONG[AO]\b/.test(n)) return '90° longa';
  if (/\bINOX\b/.test(n)) return 'inox';
  return null;
};

// ---------- o móvel ----------
export interface RegraMovel {
  tipo: TipoMovel; rosca: string | null; conteudo: Conteudo; exclusivo: boolean; ordemFormas: string | null;
  /** nome do móvel: com "especiais" no nome, a prateleira guarda só os terminais especiais */
  nome?: string; porTorre?: number | null;
  /** prateleira: torres lado a lado por nível (5 por módulo de 92 cm); o que passar continua no nível de baixo */
  porLinha?: number | null;
  /** adaptadores: a ordem dos modelos definida pelo dono para as linhas do móvel (estoque_armazenagem_modelos) */
  ordemModelos?: string[] | null;
}
/** Torres de um nível só (pelo nome começando com "Torres", ex.: "Torres sobre os bins 1 · ..."): em cima das estantes
 *  de bins cabem 5 torres de 8 gavetas lado a lado (combinado com o dono em 2026-12-15). Em vez de um nível por bitola,
 *  cada forma tem a sua torre e as gavetas descem pela bitola (se assim não couber, as bitolas seguem uma depois da outra
 *  nas mesmas torres); o que não couber nas torres fica de fora, e as vagas do
 *  catálogo não entram (não há lugar para reservar: a peça nova ganha a gaveta livre). */
export const ehMovelDeNivelUnico = (m: RegraMovel) => /^\s*TORRES\b/.test(semAcento(m.nome || ''));

/** Prateleira dos terminais especiais (pelo nome do móvel: "JIC especiais"). */
export const ehMovelDeEspeciais = (m: RegraMovel) => /ESPECIA/.test(semAcento(m.nome || ''));

/** Linha (prateleira) do terminal: a rosca dele, quando é uma das roscas com prateleira; sem rosca ou de rosca sem
 *  prateleira (flange, emenda, salva-vida, UNF 45°…): DIVERSOS. */
export const linhaDoTerminal = (c: ItemClassificado): string => {
  const r = c.roscas[0]?.rosca;
  return r && (ROSCAS as readonly string[]).includes(r) ? r : 'DIVERSOS';
};

/** Mangueira em rolo e capa de prensagem também têm o atributo Mangueira, mas não são terminais: não vão para o móvel. */
export const ehMangueiraOuCapa = (nome: string) => /^\s*(MANGUEIRAS?|CAPAS?)\b/.test(semAcento(nome));

/** O item pode ficar neste móvel? Respeita a rosca (quando exclusivo) e o conteúdo (terminais / adaptadores). */
export const aceitaItem = (m: RegraMovel, c: ItemClassificado): { ok: boolean; motivo?: string } => {
  if (m.conteudo === 'ROLAMENTOS') return { ok: false, motivo: 'o móvel é de rolamentos' };
  if (c.tipo === 'TERMINAL' && ehMangueiraOuCapa(c.nome)) return { ok: false, motivo: 'mangueira e capa não são terminais' };
  if (m.conteudo === 'TERMINAIS' && c.tipo !== 'TERMINAL') return { ok: false, motivo: 'o móvel é só de terminais' };
  if (m.conteudo === 'ADAPTADORES' && c.tipo !== 'ADAPTADOR') return { ok: false, motivo: 'o móvel é só de adaptadores' };
  const doMovel = roscasDoMovel(m.rosca);
  if (doMovel.length && m.exclusivo) {
    const daPeca = c.tipo === 'TERMINAL' ? linhaDoTerminal(c) : roscaPrincipal(c.roscas);
    if (!daPeca || !doMovel.includes(daPeca)) {
      return { ok: false, motivo: c.tipo === 'ADAPTADOR' && daPeca && c.roscas.some(r => doMovel.includes(r.rosca))
        ? `adaptador com ${rotuloRosca(daPeca)}: fica na estante de ${rotuloRosca(daPeca)}` : `o móvel é exclusivo de ${rotuloRosca(m.rosca!)}` };
    }
  }
  return { ok: true };
};

/** Adaptador volumoso (combinado em 2026-12-09 para o NPT): cotovelo, tee ou peça acima de 1" (o dono mediu: na gaveta
 *  nº 3 o tee de 1" já ocupa a gaveta e o de 2.1/2" nem entra). Quando a estante de bins da rosca tem uma prateleira
 *  mista da mesma rosca como par, o volumoso vai para a prateleira e o resto fica nos bins. */
export const COTOVELO_PEQUENO = 6;   // até 3/8" o cotovelo cabe no bin nº 3 (2026-12-09)
export const ehVolumoso = (forma: Forma, lados: Array<{ dash: number | null }>) => {
  const pol = lados.map(l => l.dash).filter((d): d is number => d !== null && d < METRICA_BASE);
  const maior = pol.length ? Math.max(...pol) : null;
  if (forma === 'COTOVELO_90' || forma === 'COTOVELO_45') return maior === null || maior > COTOVELO_PEQUENO;
  // reto e redução (niple, macho × macho, NPT × JIC…) de qualquer medida ficam nos bins (2026-12-22, o dono: "pode
  // colocar os niples grandes na estante, apenas os tee maiores deixaremos em outro móvel"); antes, acima de 1" saíam
  if (forma === 'RETO' || forma === 'REDUCAO') return false;
  return forma === 'TEE' || (maior !== null && maior > 16);
};
/** Terminal que vai para os bins da estante dos terminais de linha pequena (sem rosca), mesmo com prateleira da linha:
 *  o banjo (olhal) é pequeno e linha nova (2026-12-09, para a prateleira BSP caber em 5 torres por nível). */
export const vaiParaOsBins = (c: { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma }) => c.tipo === 'TERMINAL' && c.forma === 'BANJO';
/** Com par (estante de bins + prateleira mista da rosca principal da peça), o adaptador fica num dos dois: o volumoso
 *  (cotovelo acima de 3/8", tee, outras formas acima de 1") na
 *  prateleira, o resto na estante. `roscasDoPar` = roscas cobertas pelos móveis par (na estante BSP/ORFS/ORB/métrica, só
 *  BSP e ORFS têm prateleira mista: o ORB e a métrica ficam inteiros na estante). Terminal: sem divisão. */
export const ficaNoMovelDoPar = (tipo: TipoMovel, roscasDoPar: string[],
  c: { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma; roscas: Array<{ rosca: string; dash: number | null }> }) => {
  if (c.tipo === 'TERMINAL' || !roscasDoPar.includes(roscaPrincipal(c.roscas) ?? '')) return true;
  return (tipo === 'PRATELEIRA') === ehVolumoso(c.forma, c.roscas);
};

/** Bitola grande (2026-12-09): de 1.1/4" (−20) para cima as peças vão para a prateleira de bitolas grandes (pelo nome do
 *  móvel, como a de especiais), que junta as linhas; as prateleiras de cada linha ficam até 1". */
export const BITOLA_GRANDE = 20;
export const ehMovelDeBitolasGrandes = (m: { nome?: string }) => /BITOLAS?\s+GRANDES?/.test(semAcento(m.nome || ''));
/** Móvel de bujões e tampões (pelo nome, 2026-12-09: estante de bins na frente da loja): fica com o bujão/tampão de
 *  todas as roscas e bitolas (2026-12-18: também os de 1.1/4" para cima, que antes iam para o bin nº 8 da prateleira). */
export const ehMovelDeTampoes = (m: { nome?: string }) => /BUJ(AO|OES)|TAMP(AO|OES)/.test(semAcento(m.nome || ''));
export const ehTampao = (c: { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma }) => c.tipo === 'ADAPTADOR' && c.forma === 'TAMPAO';
/** A peça fica neste móvel pela regra dos tampões? No móvel de tampões, só o tampão (de qualquer bitola); nos outros,
 *  o tampão sai quando existe o móvel de tampões. */
export const ficaPeloTampao = (ehDeTampoes: boolean, existeMovelDeTampoes: boolean,
  c: { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma }) => {
  const tampao = ehTampao(c);
  return ehDeTampoes ? tampao : !(existeMovelDeTampoes && tampao);
};
/** Linha da peça: terminal pela prateleira da rosca dele; adaptador pela rosca principal. */
export const linhaDaPeca = (c: { tipo: 'TERMINAL' | 'ADAPTADOR'; roscas: Array<{ rosca: string }> }) =>
  (c.tipo === 'TERMINAL' ? linhaDoTerminal(c as unknown as ItemClassificado) : roscaPrincipal(c.roscas)) ?? '';
/** Bitola da peça para a faixa: terminal pela mangueira; adaptador pelo maior dash do lado da rosca principal. */
export const bitolaDaPeca = (c: { tipo: 'TERMINAL' | 'ADAPTADOR'; roscas: Array<{ rosca: string; dash: number | null }>; dashMangueira?: number | null }) => {
  if (c.tipo === 'TERMINAL') return c.dashMangueira ?? null;
  const p = roscaPrincipal(c.roscas);
  const d = c.roscas.filter(l => l.rosca === p).map(l => l.dash).filter((x): x is number => x !== null);
  return d.length ? Math.max(...d) : null;
};
/** A peça fica neste móvel pela bitola? Na prateleira de bitolas grandes, só de 1.1/4" para cima; nos outros móveis de
 *  uma linha que tem prateleira de bitolas grandes (`linhasGrandes`), só até 1". */
export const ficaPelaBitola = (ehGrande: boolean, linhasGrandes: string[],
  c: { tipo: 'TERMINAL' | 'ADAPTADOR'; roscas: Array<{ rosca: string; dash: number | null }>; dashMangueira?: number | null }) => {
  const b = bitolaDaPeca(c);
  if (ehGrande) return b !== null && b >= BITOLA_GRANDE;
  return !(b !== null && b >= BITOLA_GRANDE && linhasGrandes.includes(linhaDaPeca(c)));
};
/** Móvel sem rosca (terminais ou adaptadores): fica com as peças das linhas que não têm móvel próprio ativo
 *  (`linhasComMovel`): a estante dos terminais de linha pequena (diversos, JIS, DKO pesada), mais o banjo de qualquer linha. */
export const ficaNoMovelSemLinha = (linhasComMovel: string[], c: { tipo: 'TERMINAL' | 'ADAPTADOR'; forma: Forma; roscas: Array<{ rosca: string }> }) =>
  vaiParaOsBins(c) || !linhasComMovel.includes(linhaDaPeca(c));

/** Linha do item no móvel: terminal pela mangueira; adaptador pelo maior dash do lado da rosca do móvel (redução: o
 *  lado maior). Sem dash: null. */
export const dashNoMovel = (m: RegraMovel, c: ItemClassificado): number | null => {
  if (c.tipo === 'TERMINAL') return c.dashMangueira;
  const doMovel = roscasDoMovel(m.rosca);
  const lados = c.roscas.filter(r => !doMovel.length || doMovel.includes(r.rosca)).map(r => r.dash).filter((d): d is number => d !== null);
  return lados.length ? Math.max(...lados) : null;
};

/** Medida da rosca para ordenar dentro da linha (e para a torre da prateleira): dash da rosca do móvel, senão a medida. */
export const medidaParaOrdem = (m: RegraMovel, c: ItemClassificado): number => {
  const doMovel = roscasDoMovel(m.rosca);
  const lado = c.roscas.find(r => !doMovel.length || doMovel.includes(r.rosca)) || c.roscas[0];
  if (!lado) return c.ordemSemRosca ?? 0;
  return lado.dash ?? (polegadas(lado.valor) ?? 0) * 16;
};

// ---------- montar pela regra ----------
export interface PosicaoExistente {
  linha: number; coluna: number; andar: number; situacao: SituacaoPosicao; idItem: number | null; idRecipiente: number | null;
}
export interface PosicaoPlano {
  linha: number; coluna: number; andar: number; situacao: SituacaoPosicao; idItem: number | null; idFamilia: number | null; dash: number | null;
  forma: Forma | null; idRecipiente: number | null;
  /** vaga reservada pela montagem (item do catálogo de referência que a loja ainda não tem) */
  vagaDescricao?: string | null;
}
export interface SobraPlano { idItem: number; nome: string; sku: string; motivo: string }
export interface LinhaPlano { linha: number; dash: number | null; rotulo: string; capacidade: number | null; usadas: number }
export interface Plano { posicoes: PosicaoPlano[]; sobras: SobraPlano[]; linhas: LinhaPlano[] }

const chaveLugar = (p: { linha: number; coluna: number; andar: number }) => `${p.linha}|${p.coluna}|${p.andar}`;

/** Vaga do catálogo de adaptadores, pronta para o móvel (referenciaAdaptadores.ts monta a partir do catálogo). */
export interface VagaAdaptador { codigo: string; descricao: string; familia: string; forma: Forma; lados: LadoRosca[] }

/** Roscas da peça na ordem de prioridade ("JIC × NPT"): junta na linha os adaptadores da mesma combinação. */
export const comboDasRoscas = (lados: Array<{ rosca: string }>) =>
  // o número de roscas na frente: a peça de uma rosca só (JIC × JIC) vem antes das mistas (JIC × NPT)
  new Set(lados.map(l => l.rosca)).size + ' ' + [...new Set(lados.map(l => l.rosca))].sort((a, b) => (PRIORIDADE_ROSCA.indexOf(a) + 1 || 99) - (PRIORIDADE_ROSCA.indexOf(b) + 1 || 99) || a.localeCompare(b)).join(' × ');
const dashDoMovel = (m: RegraMovel, lados: LadoRosca[]) => {
  const doMovel = roscasDoMovel(m.rosca);
  const d = lados.filter(r => !doMovel.length || doMovel.includes(r.rosca)).map(r => r.dash).filter((x): x is number => x !== null);
  return d.length ? Math.max(...d) : null;
};
/** Medida da outra ponta, para ordenar depois da linha: a ponta de outra rosca (NPT 3/8 × JIC 9/16 no móvel JIC → 3/8),
 *  senão a menor (redução JIC 9/16 × 7/16 → 7/16). */
const outraPonta = (m: RegraMovel, lados: LadoRosca[]) => {
  const doMovel = roscasDoMovel(m.rosca);
  const outras = lados.filter(l => doMovel.length && !doMovel.includes(l.rosca)).map(l => l.dash ?? 0);
  return outras.length ? Math.max(...outras) : Math.min(...lados.map(l => l.dash ?? 0));
};

/** O que vai para uma gaveta, já com a ordem: linha (dash), forma, combinação de roscas e família, a medida da outra ponta. */
interface Entrada { dash: number; forma: Forma; grupo: string; sec: number; idItem: number | null; nome: string; sku: string; vaga: string | null; modelo: string | null }
const ordemEntrada = (ordem: Forma[]) => (a: Entrada, b: Entrada) =>
  ordem.indexOf(a.forma) - ordem.indexOf(b.forma) || a.grupo.localeCompare(b.grupo, 'pt-BR') || a.sec - b.sec
  || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR');
/** Grupo dentro da torre ou da linha: adaptador pela combinação de roscas e família; terminal pela linha (no móvel de
 *  várias linhas, como o de flanges, o cód. 61 vem antes do 62). */
const grupoDoItem = (c: ItemClassificado) => (c.tipo === 'ADAPTADOR' ? `${comboDasRoscas(c.roscas)}|${c.familia ?? ''}` : linhaDoTerminal(c));
const secDoItem = (m: RegraMovel, c: ItemClassificado) => (c.tipo === 'ADAPTADOR' && c.roscas.length ? outraPonta(m, c.roscas) : medidaParaOrdem(m, c));

/** Itens e vagas do móvel, por linha (dash) em ordem crescente, cada linha ordenada pela forma, a combinação de roscas, a
 *  família e a medida (a vaga logo depois do item da mesma medida). Estante de adaptadores (2026-12-21): modelo primeiro,
 *  na ordem do dono, e dentro do modelo pela bitola (todos os niples, depois todos os retos macho × fêmea…). */
const agrupar = (m: RegraMovel, itens: ItemClassificado[], sobras: SobraPlano[], vagas: VagaAdaptador[] = []) => {
  const ordem = ordemDasFormas(m.ordemFormas, m.conteudo);
  const entradas: Entrada[] = [];
  let soAdaptadores = true;
  for (const c of itens) {
    const aceito = aceitaItem(m, c);
    if (!aceito.ok) { sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: aceito.motivo! }); continue; }
    const d = dashNoMovel(m, c);
    if (d === null) { sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo: 'sem medida (bitola ou rosca) para achar a linha' }); continue; }
    if (c.tipo !== 'ADAPTADOR') soAdaptadores = false;
    entradas.push({ dash: d, forma: c.forma, grupo: grupoDoItem(c), sec: secDoItem(m, c), idItem: c.idItem, nome: c.nome, sku: c.sku, vaga: null, modelo: modeloDoItem(c) });
  }
  for (const v of vagas) {
    const d = dashDoMovel(m, v.lados);
    if (d === null) continue;
    entradas.push({ dash: d, forma: v.forma, grupo: `${comboDasRoscas(v.lados)}|${v.familia}`, sec: outraPonta(m, v.lados), idItem: null, nome: v.codigo, sku: v.codigo, vaga: v.descricao, modelo: v.familia });
  }
  if (soAdaptadores && m.conteudo === 'ADAPTADORES') {
    const modelos = ordenarModelos(entradas.map(e => ({ modelo: e.modelo!, forma: e.forma, combo: e.grupo.split('|')[0] })), m.ordemModelos, ordem);
    const blocos = modelos.map(modelo => ({
      dash: null as number | null, rotulo: modelo,
      lista: entradas.filter(e => e.modelo === modelo).sort((a, b) => a.dash - b.dash || a.sec - b.sec
        || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR')),
    }));
    return { ordem, blocos };
  }
  const grupos = new Map<number, Entrada[]>();
  for (const e of entradas) {
    if (!grupos.has(e.dash)) grupos.set(e.dash, []);
    grupos.get(e.dash)!.push(e);
  }
  for (const lista of grupos.values()) lista.sort(ordemEntrada(ordem));
  return { ordem, blocos: [...grupos.entries()].sort((a, b) => a[0] - b[0]).map(([dash, lista]) => ({ dash: dash as number | null, rotulo: rotuloDash(dash), lista })) };
};

/** Nível da prateleira de uma mangueira: 3/16, 1/4 e 5/16 juntas (os terminais pequenos ocupam pouco); as outras, cada
 *  uma no seu. */
export const nivelDaMangueira = (dash: number) => (dash <= 5 ? 5 : dash);
/** Maior mangueira da prateleira: até 2" (#07 = 1.1/4", #08 = 1.1/2", #09 = 2"; combinado em 2026-12-08); acima, anexo. */
export const MAIOR_MANGUEIRA_PRATELEIRA = 32;

/** Descrição da vaga reservada do catálogo: "Hylik HFJ0805 · F reta JIC 3/4 × mang. 5/16 — a comprar". */
export const descricaoReferencia = (r: ReferenciaCatalogo) =>
  `${r.fornecedor} ${r.codigo} · ${FORMAS[r.forma].rotulo} ${rotuloRosca(r.rosca)} ${polDaRosca(r.rosca, r.dashRosca)} × mang. ${polDoDash(r.dashMangueira)} — a comprar`.slice(0, 120);

const chaveReferencia = (rosca: string, forma: Forma, dashRosca: number | null, dashMangueira: number | null) => `${rosca}|${forma}|${dashRosca}|${dashMangueira}`;

/** Bins nº 8 no pé de cada prateleira de aço (até conexões de 2"): dois, para as peças grandes da linha. */
export const BINS_8_POR_PRATELEIRA = 2;
/** Os bins nº 8 ficam um em cima do outro: 1 caixa ocupa 3 furos, 2 caixas ocupam 5 (o dono contou em 2026-12-15). */
export const furosDosBins8 = (caixas: number) => (caixas <= 0 ? 0 : caixas === 1 ? 3 : 5);
/** Quantas peças grandes cabem num bin nº 8 (suposição até o dono conferir): passou disso, usa a segunda caixa. */
export const PECAS_POR_BIN_8 = 6;
/** Terminal a partir de 2" (−32) não cabe na gavetinha: vai para o bin nº 8 do pé (2026-12-15). */
export const TERMINAL_SO_NO_BIN = 32;
/** Modelo de gaveta do bin nº 8 (pelo nome: "Bin nº 8"). */
export const ehBin8 = (nome: string | null | undefined) => /\bN\s*[ºO°.]?\s*8\b/.test(semAcento(nome || ''));
/** Terminais de 1.1/4" e 1.1/2" (−20, −24) ficam na gaveta bin nº 5 (o dono, 2026-12-15): a caixa ocupa 2 furos, cabem
 *  5 lado a lado na bandeja e várias peças em cada uma. Uma caixa por forma (macho, fêmea reta, 90°…); mais de 5 formas,
 *  as vizinhas dividem caixa. Cada bitola no seu nível (bandeja + 2 furos); as duas só juntam se faltar furo. */
export const DASHES_BIN_5 = [20, 24];
export const FUROS_BIN_5 = 2;
export const BINS_5_POR_NIVEL = 5;
/** Torre grande (o dono, 2026-12-15): a mesma largura da torre média (5 por bandeja), mas a gaveta é mais alta — 3 gavetas
 *  em 4 furos, 4 em 5 (cada gaveta 1,25 furo). Vai nos níveis de 3/4" e 1" (−12, −16), que ficam com mais folga. */
export const DASHES_TORRE_GRANDE = [12, 16];
export const furosDaTorreGrande = (gavetas: number) => Math.ceil(gavetas * 5 / 4);
/** Modelo de gaveta da torre grande (pelo nome: "Gaveta da torre grande"). */
export const ehGavetaGrande = (nome: string | null | undefined) => /\bGRANDE\b/.test(semAcento(nome || '').toUpperCase());
/** Modelo de gaveta do bin nº 5 (pelo nome: "Gaveta bin nº 5"). */
export const ehBin5 = (nome: string | null | undefined) => /\bN\s*[ºO°.]?\s*5\b/.test(semAcento(nome || ''));

/** Prateleira de gavetinhas empilháveis (combinado com o dono em 2026-12-08): um nível por bitola de mangueira (#01 = 3/16
 *  + 1/4 + 5/16, #02 = 3/8…), as formas na ordem do móvel e as gavetas de cima para baixo pela mangueira e depois
 *  pela rosca (HFJ0403, 0404, 0504, 0604, 0804, 0505, 0605, 0805). Cada forma começa uma torre, a não ser que caiba
 *  inteira no que sobra da torre anterior (até as gavetas por torre); a que passa da torre continua ao lado. Com o catálogo de referência, o que a loja não tem vira vaga reservada no lugar
 *  dele. Especiais (sextavado duplo, 90° longa, inox) só na prateleira de especiais; acima de 2", anexo. As
 *  gavetas reservadas e bloqueadas à mão ficam onde estão; o que cairia nelas desce uma gaveta. */
export const montarPrateleira = (
  m: RegraMovel, itens: ItemClassificado[], fixas: PosicaoExistente[], idRecipiente: number | null = null, referencias: ReferenciaCatalogo[] = [],
  vagasAdaptador: VagaAdaptador[] = [], idBins8: number | null = null, idBin5: number | null = null, idGrande: number | null = null,
): Plano => {
  const porForma = montarPrateleiraCom(false, m, itens, fixas, idRecipiente, referencias, vagasAdaptador, idBins8, idBin5, idGrande);
  // nível único que não coube com uma torre por forma: tenta pela bitola (as formas seguem uma depois da outra)
  const naoCoube = (p: Plano) => p.sobras.filter(s => s.motivo.startsWith('não coube')).length;
  if (!ehMovelDeNivelUnico(m) || !naoCoube(porForma)) return porForma;
  const porBitola = montarPrateleiraCom(true, m, itens, fixas, idRecipiente, referencias, vagasAdaptador, idBins8, idBin5, idGrande);
  return naoCoube(porBitola) < naoCoube(porForma) ? porBitola : porForma;
};

const montarPrateleiraCom = (
  porBitola: boolean, m: RegraMovel, itens: ItemClassificado[], fixas: PosicaoExistente[], idRecipiente: number | null, referencias: ReferenciaCatalogo[],
  vagasAdaptador: VagaAdaptador[], idBins8: number | null, idBin5: number | null, idGrande: number | null,
): Plano => {
  const sobras: SobraPlano[] = [];
  const ordem = ordemDasFormas(m.ordemFormas, m.conteudo);
  const deEspeciais = ehMovelDeEspeciais(m);
  // torre: a forma do terminal; o modelo do adaptador (2026-12-21: todos os niples, depois os retos macho × fêmea…)
  type Unidade = { forma: Forma; dashMangueira: number; grupo: string; dashRosca: number; nome: string; idItem: number | null; vaga: string | null; adaptador: boolean; torre: string };
  const unidades: Unidade[] = [];
  const temItem = new Set<string>();
  for (const c of itens) {
    const sobra = (motivo: string) => sobras.push({ idItem: c.idItem, nome: c.nome, sku: c.sku, motivo });
    const aceito = aceitaItem(m, c);
    if (!aceito.ok) { sobra(aceito.motivo!); continue; }
    const especial = c.tipo === 'TERMINAL' ? especialDoNome(c.nome) : null;
    if (especial && !deEspeciais) { sobra(`terminal especial (${especial}): vai para a prateleira de especiais ou para os bins`); continue; }
    if (!especial && deEspeciais) continue;   // comum: é da prateleira comum
    const d = dashNoMovel(m, c);
    if (d === null) { sobra('sem medida (bitola ou rosca) para achar o nível'); continue; }
    if (d > MAIOR_MANGUEIRA_PRATELEIRA && d < METRICA_BASE && !deEspeciais) { sobra(`mangueira de ${polDoDash(d)}": peça grande, vai para o anexo`); continue; }
    const dashRosca = medidaParaOrdem(m, c);
    unidades.push({ forma: c.forma, dashMangueira: d, grupo: grupoDoItem(c), dashRosca: secDoItem(m, c), nome: c.nome, idItem: c.idItem, vaga: null, adaptador: c.tipo === 'ADAPTADOR',
      torre: c.tipo === 'ADAPTADOR' ? `MOD:${modeloDoItem(c)}` : c.forma });
    if (c.tipo === 'TERMINAL') temItem.add(chaveReferencia(linhaDoTerminal(c), c.forma, dashRosca, d));
  }
  const nivelUnico = ehMovelDeNivelUnico(m);
  if (!deEspeciais && !nivelUnico) {
    for (const r of referencias) {
      if (r.dashMangueira > MAIOR_MANGUEIRA_PRATELEIRA || !ordem.includes(r.forma)) continue;
      if (temItem.has(chaveReferencia(r.rosca, r.forma, r.dashRosca, r.dashMangueira))) continue;
      unidades.push({ forma: r.forma, dashMangueira: r.dashMangueira, grupo: r.rosca, dashRosca: r.dashRosca, nome: r.codigo, idItem: null, vaga: descricaoReferencia(r), adaptador: false, torre: r.forma });
    }
    for (const v of vagasAdaptador) {
      const d = dashDoMovel(m, v.lados);
      // a rosca métrica (100 + mm) não tem o limite de 2" da mangueira
      if (d === null || (d > MAIOR_MANGUEIRA_PRATELEIRA && d < METRICA_BASE) || !ordem.includes(v.forma)) continue;
      unidades.push({ forma: v.forma, dashMangueira: d, grupo: `${comboDasRoscas(v.lados)}|${v.familia}`, dashRosca: outraPonta(m, v.lados), nome: v.codigo, idItem: null, vaga: v.descricao, adaptador: true, torre: `MOD:${v.familia}` });
    }
  }
  // ordem das torres: os terminais pela forma; depois os modelos de adaptador na ordem do dono
  const modelosOrdenados = ordenarModelos(unidades.filter(u => u.adaptador).map(u => ({ modelo: u.torre.slice(4), forma: u.forma, combo: u.grupo.split('|')[0] })), m.ordemModelos, ordem);
  const ordemT: string[] = [...ordem.filter(f => unidades.some(u => !u.adaptador && u.torre === f)), ...modelosOrdenados.map(x => `MOD:${x}`)];

  // bins nº 8 no pé da prateleira (2026-12-15): as conexões (adaptadores) grandes da linha (1.1/4" a 2") e o terminal de
  // 2", várias peças em cada bin; as vagas do catálogo das conexões não entram (a peça grande que chegar vai para o bin).
  // A vaga do terminal de 2" entra (o dono, 2026-12-18: "o do BSP tem, faz aparecer a vaga reservada"), mas é a primeira
  // a sair se a prateleira passar da altura. Terminal até 1.1/2" fica nas gavetinhas.
  const usaBins8 = idBins8 !== null && !nivelUnico && !deEspeciais;
  // (o dono, no mesmo dia: o terminal de 2" também não cabe na gavetinha de 1 furo, só no bin nº 8)
  const ehGrandeNoBin = (u: Unidade) => usaBins8 && u.dashMangueira <= MAIOR_MANGUEIRA_PRATELEIRA
    && u.dashMangueira >= (u.adaptador ? BITOLA_GRANDE : TERMINAL_SO_NO_BIN);
  let grandes = unidades.filter(u => ehGrandeNoBin(u) && (u.idItem || (!u.adaptador && u.dashMangueira >= TERMINAL_SO_NO_BIN)));
  // terminal de 1.1/2": gaveta bin nº 5 (2 furos cada), num nível só dele
  const usaBin5 = idBin5 !== null && !nivelUnico && !deEspeciais;
  const noBin5 = (u: Unidade) => usaBin5 && !u.adaptador && DASHES_BIN_5.includes(u.dashMangueira);
  // 3/4" e 1": gavetas da torre grande (mais altas), num nível sem as gavetinhas médias
  const usaGrande = idGrande !== null && !nivelUnico && !deEspeciais;
  const naGrande = (u: Unidade) => usaGrande && DASHES_TORRE_GRANDE.includes(u.dashMangueira);
  /** Que caixa o nível usa: não se junta nível de caixas diferentes (alturas diferentes). */
  // a torre grande fica uma bitola por nível (3/4" num, 1" no outro; o dono, 2026-12-15)
  const tipoDoNivel = (k: number) => (usaBin5 && DASHES_BIN_5.includes(k) ? 'BIN5' : usaGrande && DASHES_TORRE_GRANDE.includes(k) ? `GRANDE${k}` : 'MEDIA');
  const niveis = new Map<number, Unidade[]>();
  for (const u of unidades) {
    if (ehGrandeNoBin(u)) continue;
    // nível único: um grupo só, então a torre é a forma e as gavetas descem pela bitola
    const k = nivelUnico && !porBitola ? 0 : nivelDaMangueira(u.dashMangueira);
    if (!niveis.has(k)) niveis.set(k, []);
    niveis.get(k)!.push(u);
  }
  const ocupadas = new Set(fixas.map(chaveLugar));
  const porTorre = m.porTorre && m.porTorre > 0 ? m.porTorre : Infinity;
  const porNivel = m.porLinha && m.porLinha > 0 ? m.porLinha : Infinity;
  const skuDe = new Map(itens.map(c => [c.idItem, c.sku]));
  // uma forma por torre; juntar duas formas na mesma torre só quando o nível não cabe nas torres dele, e só quantas
  // torres faltarem (o dono não quer macho e fêmea misturados à toa; 2026-12-15)
  const torresSemJuntar = (lista: Unidade[]) => (Number.isFinite(porTorre)
    ? ordemT.reduce((t, k) => t + Math.ceil(lista.filter(u => u.torre === k).length / porTorre), 0) : 0);
  const sobrasAntes = sobras.length;
  /** Arruma os grupos de bitolas (cada grupo é um nível) nas torres. */
  const dispor = (grupos: Unidade[][], espalhar: ReadonlySet<number> = new Set()): Plano => {
  sobras.length = sobrasAntes;
  const posicoes: PosicaoPlano[] = [];
  const linhas: LinhaPlano[] = [];
  let linha = 0;
  // nível único: as torres continuam de uma bitola para a outra (coluna e andar não voltam ao começo)
  let coluna = 0, andar = 0;
  let excesso = nivelUnico ? grupos.reduce((t, l) => t + torresSemJuntar(l), 0) - porNivel : 0;
  grupos.forEach((lista, gi) => {
    if (!nivelUnico || !linha) { linha++; coluna = 0; andar = 0; }
    const primeira = linha;
    if (!nivelUnico && lista.some(noBin5)) {
      // gavetas bin nº 5 lado a lado: uma caixa por forma (as vizinhas dividem se passar de 5); as peças de cada caixa
      // ficam listadas uma por "andar"
      const formas = ordem.filter(f => lista.some(u => u.forma === f));
      const porCaixa = Math.ceil(formas.length / BINS_5_POR_NIVEL);
      const ordenadas = [...lista].sort((a, b) => ordem.indexOf(a.forma) - ordem.indexOf(b.forma) || a.grupo.localeCompare(b.grupo, 'pt-BR')
        || a.dashRosca - b.dashRosca || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR'));
      const andarDa = new Map<number, number>();
      for (const u of ordenadas) {
        const caixa = Math.floor(formas.indexOf(u.forma) / porCaixa) + 1;
        let a = andarDa.get(caixa) ?? 0;
        do a++; while (ocupadas.has(chaveLugar({ linha, coluna: caixa, andar: a })));
        andarDa.set(caixa, a);
        posicoes.push({ linha, coluna: caixa, andar: a, situacao: u.idItem ? 'ITEM' : 'RESERVADA', idItem: u.idItem, idFamilia: null,
          dash: u.dashMangueira, forma: u.forma, idRecipiente: noBin5(u) ? idBin5 : idRecipiente, vagaDescricao: u.vaga });
      }
      const dashes = [...new Set(lista.map(u => u.dashMangueira))].sort((a, b) => a - b);
      linhas.push({ linha, dash: dashes[dashes.length - 1], rotulo: dashes.map(rotuloDash).join(' + '), capacidade: null, usadas: posicoes.filter(p => p.linha === linha && p.idItem).length });
      return;
    }
    if (!nivelUnico) excesso = torresSemJuntar(lista) - porNivel;
    // torre com gavetas por torre definidas: a forma seguinte entra na mesma torre se couber inteira no que sobra, mas só
    // enquanto o nível passar das torres dele (pedido do dono em 2026-12-09; em 2026-12-15: sem misturar à toa). Passou das torres por nível
    // (largura do móvel): a bitola continua no nível de baixo; no nível único, fica de fora.
    // nível "espalhado" (só quando falta furo; o dono, 2026-12-15): as torres que sobram na bandeja vão para a forma mais
    // alta, que se divide em torres lado a lado (sem misturar formas), e o nível fica mais baixo
    const limiteDaForma = new Map<string, number>();
    const livres = porNivel - torresSemJuntar(lista);
    if (espalhar.has(gi) && !nivelUnico && Number.isFinite(porTorre) && Number.isFinite(livres) && livres > 0) {
      const qtd = new Map(ordemT.map(k => [k, lista.filter(u => u.torre === k).length] as [string, number]).filter(([, n]) => n > 0));
      const torresDa = new Map([...qtd].map(([k, n]) => [k, Math.ceil(n / porTorre)] as [string, number]));
      const altura = (f: string) => Math.ceil(qtd.get(f)! / torresDa.get(f)!);
      for (let k = 0; k < livres; k++) {
        const maior = [...qtd.keys()].sort((a, b) => altura(b) - altura(a))[0];
        if (!maior || altura(maior) <= 1) break;
        torresDa.set(maior, torresDa.get(maior)! + 1);
      }
      for (const f of qtd.keys()) limiteDaForma.set(f, altura(f));
    }
    // nível comum: as formas que sobem na torre da anterior, escolhidas antes (as mais parecidas juntas)
    const juntam = nivelUnico || !Number.isFinite(porTorre) || excesso <= 0 ? null : formasQueJuntam(
      ordemT.filter(k => lista.some(u => u.torre === k)).map(k => ({ forma: k, n: lista.filter(u => u.torre === k).length, adaptador: lista.some(u => u.torre === k && u.adaptador) })),
      porTorre, excesso);
    let cheio = false;
    const novaTorre = () => { coluna++; andar = 0; if (coluna > porNivel) { if (nivelUnico) cheio = true; else { linha++; coluna = 1; } } };
    for (const forma of ordemT) {
      const daTorre = lista.filter(u => u.torre === forma)
        .sort((a, b) => a.dashMangueira - b.dashMangueira || a.grupo.localeCompare(b.grupo, 'pt-BR') || a.dashRosca - b.dashRosca
          || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR'));
      if (!daTorre.length) continue;
      const cabe = juntam ? juntam.has(forma) && coluna > 0 && andar + daTorre.length <= porTorre
        : excesso > 0 && coluna > 0 && Number.isFinite(porTorre) && andar + daTorre.length <= porTorre;
      if (cabe) excesso--; else novaTorre();
      for (const u of daTorre) {
        do {
          andar++;
          if (andar > Math.min(porTorre, limiteDaForma.get(forma) ?? Infinity)) { novaTorre(); andar = 1; }
        } while (!cheio && ocupadas.has(chaveLugar({ linha, coluna, andar })));
        if (cheio) {
          if (u.idItem) sobras.push({ idItem: u.idItem, nome: u.nome, sku: skuDe.get(u.idItem) ?? '', motivo: `não coube nas ${porNivel} torres de ${porTorre} gavetas` });
          continue;
        }
        posicoes.push({
          linha, coluna, andar, situacao: u.idItem ? 'ITEM' : 'RESERVADA', idItem: u.idItem, idFamilia: null, dash: u.dashMangueira, forma: u.forma,
          idRecipiente: naGrande(u) ? idGrande : idRecipiente, vagaDescricao: u.vaga,
        });
      }
    }
    const dashes = [...new Set(lista.map(u => u.dashMangueira))].sort((a, b) => a - b);
    const rotulo = dashes.map(rotuloDash).join(' + ');
    if (nivelUnico) {
      // uma linha só, com todas as bitolas no rótulo
      const usadas = posicoes.filter(p => p.idItem).length, l0 = linhas[0];
      if (l0) Object.assign(l0, { dash: dashes[dashes.length - 1], rotulo: `${l0.rotulo} + ${rotulo}`, usadas });
      else linhas.push({ linha: 1, dash: dashes[dashes.length - 1], rotulo, capacidade: null, usadas });
      return;
    }
    for (let l = primeira; l <= linha; l++) {
      const usadas = posicoes.filter(p => p.linha === l && p.idItem).length;
      linhas.push({ linha: l, dash: dashes[dashes.length - 1], rotulo: l === primeira ? rotulo : `${rotulo} (cont.)`, capacidade: null, usadas });
    }
  });
  if (grandes.length) {
    // embaixo de tudo: os bins nº 8 (um ou dois, um em cima do outro); o primeiro com as bitolas menores, as peças listadas uma por "andar"
    const ordenadas = [...grandes].sort((a, b) => a.dashMangueira - b.dashMangueira || ordem.indexOf(a.forma) - ordem.indexOf(b.forma)
      || a.grupo.localeCompare(b.grupo, 'pt-BR') || a.dashRosca - b.dashRosca || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR'));
    // uma caixa enquanto couber; a segunda fica embaixo da primeira (coluna 1 = a de cima)
    const caixas = Math.min(BINS_8_POR_PRATELEIRA, Math.ceil(ordenadas.length / PECAS_POR_BIN_8));
    const metade = Math.ceil(ordenadas.length / caixas);
    const linhaBins = linha + 1;
    ordenadas.forEach((u, i) => posicoes.push({
      linha: linhaBins, coluna: Math.floor(i / metade) + 1, andar: (i % metade) + 1, situacao: u.idItem ? 'ITEM' : 'RESERVADA', idItem: u.idItem, idFamilia: null,
      dash: u.dashMangueira, forma: u.forma, idRecipiente: idBins8, vagaDescricao: u.vaga,
    }));
    const dashes = [...new Set(ordenadas.map(u => u.dashMangueira))];
    linhas.push({ linha: linhaBins, dash: dashes[dashes.length - 1], rotulo: `Bins nº 8 · ${dashes.map(rotuloDash).join(' + ')}`, capacidade: null, usadas: ordenadas.filter(u => u.idItem).length });
  }
  return { posicoes, sobras: [...sobras], linhas };
  };

  // altura da coluna (40 furos; 2026-12-15): se não cabe com um nível por bitola, primeiro usa as torres livres da bandeja
  // (a forma mais alta do nível se divide); se ainda não couber, junta bitolas vizinhas no mesmo nível
  // (como o #01 = 3/16 + 1/4 + 5/16), a cada passo a junção que mais economiza, até caber; se nem assim couber, tira as
  // vagas do catálogo das bitolas maiores; se nem assim, fica um nível por bitola e o mapa avisa
  const cabe = (p: Plano) => furosDoPlano(p, idBins8, idBin5, idGrande) <= FUROS_PRATELEIRA;
  // só a prateleira de aço de verdade (torres por nível e gavetas por torre definidas) tem a altura da coluna
  const limitaAltura = !nivelUnico && Number.isFinite(porTorre) && Number.isFinite(porNivel);
  const niveisSemBins = (p: Plano) => new Set(p.posicoes.filter(x => idBins8 === null || x.idRecipiente !== idBins8).map(x => x.linha)).size;
  const ajustar = (nv: Map<number, Unidade[]>) => {
    const chaves = [...nv.keys()].sort((a, b) => a - b);
    const montar = (gs: number[][], esp: ReadonlySet<number> = new Set()) => dispor(gs.map(g => g.flatMap(k => nv.get(k)!)), esp);
    let grupos = chaves.map(k => [k]);
    const inicial = montar(grupos);
    if (!limitaAltura || cabe(inicial)) return inicial;
    // 1º: usa as torres que sobram na bandeja (a forma mais alta se divide), o nível que mais economiza primeiro
    {
      const esp = new Set<number>();
      let p = inicial;
      while (!cabe(p)) {
        let escolha: { i: number; p: Plano } | null = null;
        for (let i = 0; i < grupos.length; i++) {
          if (esp.has(i)) continue;
          const q = montar(grupos, new Set([...esp, i]));
          if (!escolha || furosDoPlano(q, idBins8, idBin5, idGrande) < furosDoPlano(escolha.p, idBins8, idBin5, idGrande)) escolha = { i, p: q };
        }
        if (!escolha || furosDoPlano(escolha.p, idBins8, idBin5, idGrande) >= furosDoPlano(p, idBins8, idBin5, idGrande)) break;
        esp.add(escolha.i); p = escolha.p;
      }
      if (cabe(p)) return p;
    }
    // 2º: junta bitolas vizinhas
    let melhor = inicial;
    while (grupos.length > 1 && !cabe(melhor)) {
      let escolha: { gs: number[][]; p: Plano } | null = null;
      for (let i = 0; i < grupos.length - 1; i++) {
        const gs = [...grupos.slice(0, i), [...grupos[i], ...grupos[i + 1]], ...grupos.slice(i + 2)];
        const p = montar(gs);
        // a junção não pode transbordar para um nível de continuação (fica difícil de achar): cada grupo, um nível
        if (niveisSemBins(p) > gs.length) continue;
        // não junta nível de caixas de alturas diferentes (bins nº 5, torre grande, gavetinha média)
        if (gs.some(g => new Set(g.map(tipoDoNivel)).size > 1)) continue;
        if (!escolha || furosDoPlano(p, idBins8, idBin5, idGrande) < furosDoPlano(escolha.p, idBins8, idBin5, idGrande)) escolha = { gs, p };
      }
      if (!escolha || furosDoPlano(escolha.p, idBins8, idBin5, idGrande) >= furosDoPlano(melhor, idBins8, idBin5, idGrande)) break;
      grupos = escolha.gs; melhor = escolha.p;
    }
    return cabe(melhor) ? melhor : inicial;
  };
  let melhor = ajustar(niveis);
  // passou da altura: primeiro saem as vagas do terminal de 2" no bin nº 8 (antes das vagas dos níveis)
  if (limitaAltura && !cabe(melhor) && grandes.some(u => !u.idItem)) { grandes = grandes.filter(u => u.idItem); melhor = ajustar(niveis); }
  if (limitaAltura && !cabe(melhor)) {
    // nem juntando coube: tira as vagas do catálogo dos terminais a partir da bitola maior (a peça que a loja tem sempre
    // fica; a vaga de adaptador também: o dono, 2026-12-21, quer todas as variações, mesmo passando da altura)
    const cortes = [...new Set([...niveis.values()].flat().filter(u => !u.idItem && !u.adaptador).map(u => u.dashMangueira))].sort((a, b) => b - a);
    for (const corte of cortes) {
      const nv = new Map([...niveis.entries()].map(([k, l]) => [k, l.filter(u => u.idItem || u.adaptador || u.dashMangueira < corte)] as [number, Unidade[]]).filter(([, l]) => l.length));
      const p = ajustar(nv);
      if (cabe(p)) { melhor = p; break; }
    }
  }
  return melhor;
};

/** Altura da prateleira de aço em furos (o dono contou em 2026-12-15): a coluna tem 40, 38 úteis; uma bandeja fecha o topo e
 *  as torres do nível de cima ficam em cima dela, sem ocupar furo ("o céu é o limite"); cada bandeja ocupa 1 e cada
 *  gaveta da torre mais alta do nível ocupa 1; o nível dos bins nº 8 do pé ocupa 5. */
export const FUROS_COLUNA = 40;
/** Os 2 furos de baixo ficam livres para limpar embaixo da prateleira (o dono, 2026-12-15): sobram 38 para usar. */
export const FUROS_LIMPEZA = 2;
export const FUROS_PRATELEIRA = FUROS_COLUNA - FUROS_LIMPEZA;
export const FUROS_BINS_8 = 5;   // as duas caixas; uma só: 3 (furosDosBins8)
export const furosDoPlano = (p: Pick<Plano, 'posicoes'>, idBins8: number | null = null, idBin5: number | null = null, idGrande: number | null = null) => {
  const porLinha = new Map<number, PosicaoPlano[]>();
  for (const x of p.posicoes) porLinha.set(x.linha, [...(porLinha.get(x.linha) ?? []), x]);
  const ehBins = (xs: PosicaoPlano[]) => idBins8 !== null && xs.every(x => x.idRecipiente === idBins8);
  // nível das gavetas bin nº 5: uma fileira de caixas lado a lado (2 furos), com várias peças em cada
  const ehBin5s = (xs: PosicaoPlano[]) => idBin5 !== null && xs.every(x => x.idRecipiente === idBin5);
  // torre grande: 3 gavetas = 4 furos, 4 = 5
  const torre = (xs: PosicaoPlano[]) => { const h = Math.max(...xs.map(x => x.andar)); return idGrande !== null && xs.every(x => x.idRecipiente === idGrande) ? furosDaTorreGrande(h) : h; };
  // o nível de cima fica em cima da bandeja que fecha o topo: a torre dele não ocupa furo (o dono, 2026-12-15)
  const topo = Math.min(...[...porLinha.entries()].filter(([, xs]) => !ehBins(xs)).map(([l]) => l));
  return [...porLinha.entries()].reduce((t, [l, xs]) =>
    t + (ehBins(xs) ? furosDosBins8(new Set(xs.map(x => x.coluna)).size)
      : l === topo ? 1 : 1 + (ehBin5s(xs) ? FUROS_BIN_5 : torre(xs))), 0);
};

/** O que ocupa uma gaveta: um item (terminal, adaptador) ou uma família inteira (rolamento: caixa por código). */
export interface UnidadeGrade {
  idItem: number | null; idFamilia: number | null; forma: Forma | null; nome: string; sku: string; idSobra: number;
  /** vaga reservada do catálogo (descrição) */
  vaga?: string | null;
  /** bitola da peça (estante por modelo: o grupo é o modelo, cada peça tem a sua) */
  dash?: number | null;
}
export interface GrupoGrade { dash: number | null; rotulo: string; unidades: UnidadeGrade[]; /** continua na gaveta seguinte, sem pular para linha nova (estante por modelo) */ continua?: boolean }

/** Estante de bins (grade física): as bitolas ocupam as linhas de cima para baixo. Uma bitola começa numa linha nova; se
 *  sobrar espaço numa linha, a próxima bitola só divide a linha quando cabe inteira nela; bitola maior que a linha
 *  continua na linha seguinte. O que não couber vira sobra (vai para um anexo). Gavetas reservadas e bloqueadas ficam. */
export const montarEstante = (m: RegraMovel, itens: ItemClassificado[], grade: PosicaoExistente[], vagas: VagaAdaptador[] = []): Plano => {
  const sobras: SobraPlano[] = [];
  const { blocos } = agrupar(m, itens, sobras, vagas);
  // por modelo, um modelo continua logo depois do outro (sem buraco no fim da linha, que tiraria peças dos bins)
  const plano = encherGrade(blocos.map(({ dash, rotulo, lista }) => ({
    dash, rotulo, continua: dash === null,
    unidades: lista.map(e => ({ idItem: e.idItem, idFamilia: null, forma: e.forma, nome: e.vaga ?? e.nome, sku: e.sku, idSobra: e.idItem ?? 0, vaga: e.vaga, dash: e.dash })),
  })), grade);
  return { ...plano, sobras: [...sobras, ...plano.sobras] };
};

/** Estantes em sequência (mesma rosca e conteúdo, pela ordem do móvel): o que coube nas anteriores não entra na
 *  seguinte, que continua de onde a outra parou (a JIC não cabe numa EF82 só). Devolve o que sobra para esta. */
export const restoDaSequencia = (anteriores: Array<{ movel: RegraMovel; grade: PosicaoExistente[] }>, itens: ItemClassificado[], vagas: VagaAdaptador[] = []) => {
  let resto = itens, vagasResto = vagas;
  for (const a of anteriores) {
    const pos = montarEstante(a.movel, resto, a.grade, vagasResto).posicoes;
    const usados = new Set(pos.filter(p => p.idItem).map(p => p.idItem));
    const vagasUsadas = new Set(pos.filter(p => p.vagaDescricao).map(p => p.vagaDescricao));
    resto = resto.filter(c => !usados.has(c.idItem));
    vagasResto = vagasResto.filter(v => !vagasUsadas.has(v.descricao));
  }
  return { itens: resto, vagas: vagasResto };
};

/** Estante de bins com par (prateleira da mesma rosca): o que fica nos bins e o que vai para a prateleira. Desde
 *  2026-12-21 (o dono: "vaga do topo passa na frente"), pela ordem dos modelos: as peças da rosca do par, itens e vagas
 *  juntos, entram modelo por modelo (dentro do modelo, pela bitola; a vaga logo depois do item da mesma medida) até os
 *  bins acabarem; o fim da lista vai para a prateleira. `cortavel` = peça da rosca do par (as outras, como ORB, métrica e
 *  bujões, entram sempre e ocupam os bins primeiro). Antes era pela bitola, com a peça sempre antes da vaga. */
export const cortarPelaEstante = (m: RegraMovel, itens: ItemClassificado[], grade: PosicaoExistente[], vagas: VagaAdaptador[],
  cortavel: (lados: Array<{ rosca: string }>, forma: Forma) => boolean) => {
  const fixosI = itens.filter(c => !cortavel(c.roscas, c.forma)), cortI = itens.filter(c => cortavel(c.roscas, c.forma));
  const fixosV = vagas.filter(v => !cortavel(v.lados, v.forma)), cortV = vagas.filter(v => cortavel(v.lados, v.forma));
  const livres = grade.filter(p => p.situacao !== 'RESERVADA' && p.situacao !== 'BLOQUEADA').length;
  // (peça que a estante não aceita ou sem medida não ocupa bin)
  const ocupa = (c: ItemClassificado) => aceitaItem(m, c).ok && dashNoMovel(m, c) !== null;
  const espaco = livres - fixosI.filter(ocupa).length - fixosV.filter(v => dashDoMovel(m, v.lados) !== null).length;
  type Peca = { item?: ItemClassificado; vaga?: VagaAdaptador; modelo: string; forma: Forma; combo: string; dash: number; sec: number; nome: string };
  const pecas: Peca[] = [
    ...cortI.filter(ocupa).map(c => ({ item: c, modelo: modeloDoItem(c) ?? c.nome, forma: c.forma, combo: comboDasRoscas(c.roscas), dash: dashNoMovel(m, c) ?? 0, sec: secDoItem(m, c), nome: c.nome })),
    ...cortV.filter(v => dashDoMovel(m, v.lados) !== null).map(v => ({ vaga: v, modelo: v.familia, forma: v.forma, combo: comboDasRoscas(v.lados), dash: dashDoMovel(m, v.lados)!, sec: outraPonta(m, v.lados), nome: v.codigo })),
  ];
  const modelos = ordenarModelos(pecas, m.ordemModelos, ordemDasFormas(m.ordemFormas, m.conteudo));
  const posModelo = new Map(modelos.map((x, i) => [x, i]));
  pecas.sort((a, b) => posModelo.get(a.modelo)! - posModelo.get(b.modelo)! || a.dash - b.dash || a.sec - b.sec
    || Number(!!a.vaga) - Number(!!b.vaga) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const entram = pecas.slice(0, Math.max(0, espaco));
  return {
    itens: [...fixosI, ...entram.filter(p => p.item).map(p => p.item!)],
    vagas: [...fixosV, ...entram.filter(p => p.vaga).map(p => p.vaga!)],
  };
};

/** Enche a grade física com os grupos em ordem (a regra da estante, para qualquer conteúdo). */
export const encherGrade = (grupos: GrupoGrade[], grade: PosicaoExistente[]): Plano => {
  const sobras: SobraPlano[] = [];
  const porLinha = new Map<number, PosicaoExistente[]>();
  for (const p of grade) {
    if (!porLinha.has(p.linha)) porLinha.set(p.linha, []);
    porLinha.get(p.linha)!.push(p);
  }
  const numLinhas = [...porLinha.keys()].sort((a, b) => a - b);
  const livresDa = (l: number) => (porLinha.get(l) || []).filter(p => p.situacao !== 'RESERVADA' && p.situacao !== 'BLOQUEADA')
    .sort((a, b) => a.coluna - b.coluna || a.andar - b.andar);
  const filas = new Map(numLinhas.map(l => [l, livresDa(l)]));
  const usadas = new Map<number, number>();   // itens na linha (a vaga reservada não conta)
  const ocupa = new Map<number, number>();    // gavetas da linha já tomadas (itens e vagas)
  const rotulosDaLinha = new Map<number, string[]>();
  const dashDaLinha = new Map<number, number | null>();
  const posicoes: PosicaoPlano[] = [];
  let atual = 0;   // índice da linha em uso
  for (const { dash, rotulo, unidades, continua } of grupos) {
    const resto = [...unidades];
    // a bitola começa numa linha nova, a não ser que caiba inteira no que sobrou da linha em uso
    if (!continua && atual < numLinhas.length && (ocupa.get(numLinhas[atual]) || 0) > 0 && filas.get(numLinhas[atual])!.length < resto.length) atual++;
    while (resto.length && atual < numLinhas.length) {
      const l = numLinhas[atual], fila = filas.get(l)!;
      if (!fila.length) { atual++; continue; }
      while (resto.length && fila.length) {
        const lugar = fila.shift()!, c = resto.shift()!;
        posicoes.push({
          linha: l, coluna: lugar.coluna, andar: lugar.andar, situacao: c.vaga ? 'RESERVADA' : 'ITEM', idItem: c.idItem, idFamilia: c.idFamilia, dash: c.dash !== undefined ? c.dash : dash, forma: c.forma,
          idRecipiente: lugar.idRecipiente, ...(c.vaga ? { vagaDescricao: c.vaga } : {}),
        });
        if (!c.vaga) usadas.set(l, (usadas.get(l) || 0) + 1);
        ocupa.set(l, (ocupa.get(l) || 0) + 1);
        rotulosDaLinha.set(l, [...new Set([...(rotulosDaLinha.get(l) || []), rotulo])]);
        if (!dashDaLinha.has(l)) dashDaLinha.set(l, c.dash !== undefined ? c.dash : dash);
      }
      if (!fila.length) atual++;
    }
    for (const c of resto) sobras.push({ idItem: c.idSobra, nome: c.nome, sku: c.sku, motivo: `${c.vaga ? 'vaga do catálogo ' : ''}não coube na estante (${rotulo})` });
  }
  // as gavetas livres que sobraram continuam na grade como livres
  for (const l of numLinhas) {
    for (const p of filas.get(l)!) posicoes.push({ linha: l, coluna: p.coluna, andar: p.andar, situacao: 'LIVRE', idItem: null, idFamilia: null, dash: null, forma: null, idRecipiente: p.idRecipiente });
  }
  const linhas: LinhaPlano[] = numLinhas.map(l => {
    const rs = rotulosDaLinha.get(l) || [];
    return { linha: l, dash: dashDaLinha.get(l) ?? null, rotulo: rs.length ? rs.join(' + ') : 'livre', capacidade: livresDa(l).length, usadas: usadas.get(l) || 0 };
  });
  return { posicoes, sobras, linhas };
};

// ---------- rolamentos (caixa por código) ----------
// Rolamento = família do catálogo chamada "Rolamento <código>" (o módulo Rolamentos cadastra assim; aqui só se lê o
// catálogo, sem depender do módulo). Todas as versões do código (marca, vedação) ficam na mesma caixa.

export type Arranjo = 'SERIE' | 'FURO' | 'CODIGO';
export const ARRANJOS: Record<Arranjo, string> = {
  SERIE: 'Uma série por nível (miniaturas, 60, 62, 63…), do menor furo ao maior',
  FURO: 'Um furo por nível (todos os de 15 mm juntos: 6002, 6202, 6302…)',
  CODIGO: 'Código corrido (608, 6000, 6001… 6200…), quebrando o nível pela quantidade de caixas',
};
export const ORDEM_SERIES = ['MINI', '60', '62', '63', '68', '69', '160', '22', '12', '302', '320', '511', 'UC2', 'UC3', 'HK'];

export interface CodigoRolamento { codigo: string; serie: string; furo: number | null; letras: string; numero: number }

const furoDoCodigo = (dois: string) => ({ '00': 10, '01': 12, '02': 15, '03': 17 } as Record<string, number>)[dois] ?? Number(dois) * 5;

/** "Rolamento 6202" → série 62, furo 15; "608" → miniaturas, furo 8; "30205" → série 302, furo 25; "UC205-16" → UC2,
 *  furo 1" (25,4); "HK2020" → HK, furo 20; "16004" → série 160, furo 20. null quando não parece código de rolamento. */
export const lerCodigoRolamento = (texto: string | null | undefined): CodigoRolamento | null => {
  const codigo = String(texto || '').trim().replace(/^ROLAMENTO\s+/i, '').split(/[\s/]/)[0].toUpperCase();
  const m = codigo.match(/^([A-Z]*)(\d{3,6})(?:-(\d{1,2}))?/);
  if (!m) return null;
  const [, letras, d, pol] = m, numero = Number(d);
  if (!letras || letras === 'SS') {
    if (d.length === 3 && d[0] === '6') return { codigo, serie: 'MINI', furo: Number(d[2]), letras, numero };
    if (d.length === 4) return { codigo, serie: d.slice(0, 2), furo: furoDoCodigo(d.slice(2)), letras, numero };
    if (d.length === 5) return { codigo, serie: d.slice(0, 3), furo: furoDoCodigo(d.slice(3)), letras, numero };
    return { codigo, serie: d.slice(0, -2), furo: null, letras, numero };
  }
  if (/^UC/.test(letras) && d.length === 3) {
    const furo = pol ? Math.round(Number(pol) / 16 * 25.4 * 100) / 100 : furoDoCodigo(d.slice(1));
    return { codigo, serie: `${letras}${d[0]}`, furo, letras, numero };
  }
  if (/^(HK|BK|NK)$/.test(letras) && d.length >= 4) return { codigo, serie: letras, furo: Number(d.slice(0, 2)), letras, numero };
  return { codigo, serie: letras, furo: null, letras, numero };
};

export const rotuloSerie = (s: string) => (s === 'MINI' ? 'Miniaturas' : /^\d+$/.test(s) ? `Série ${s}` : s.replace(/^UC(\d)$/, 'UC $1xx'));
const rotuloFuro = (f: number) => `Furo ${String(f).replace('.', ',')} mm`;

/** "MINI, 60, 62, 68+69" → [[MINI], [60], [62], [68, 69]]: a vírgula separa os níveis, o + junta séries no mesmo. */
export const lerSeries = (texto: string | null | undefined): string[][] =>
  String(texto || '').split(',').map(g => g.split('+').map(s => s.trim().toUpperCase()).filter(Boolean)).filter(g => g.length);

export interface CaixaRolamento { idFamilia: number; familia: string; itens: Array<{ idItem: number; sku: string }>; leitura: CodigoRolamento | null }
export interface RegraRolamentos { arranjo: Arranjo | null; series: string | null; porLinha: number | null; porTorre: number | null }

const posicaoSerie = (s: string) => { const i = ORDEM_SERIES.indexOf(s); return i < 0 ? ORDEM_SERIES.length : i; };
/** Ordem do código corrido: os só números pelo número (608 < 6000 < 16004), os com letra depois, pela letra. */
const ordemCorrida = (a: CodigoRolamento, b: CodigoRolamento) =>
  Number(!!a.letras && a.letras !== 'SS') - Number(!!b.letras && b.letras !== 'SS') || a.letras.localeCompare(b.letras) || a.numero - b.numero
  || a.codigo.localeCompare(b.codigo);
const ordemDentro = (a: CodigoRolamento, b: CodigoRolamento) =>
  posicaoSerie(a.serie) - posicaoSerie(b.serie) || a.serie.localeCompare(b.serie) || (a.furo ?? 999) - (b.furo ?? 999) || ordemCorrida(a, b);

/** Os níveis do móvel de rolamentos (antes de quebrar pelo tamanho): cada um com o rótulo e as caixas em ordem. As
 *  séries do móvel filtram o que entra (vazio = todas); o resto vira sobra. */
export const niveisRolamentos = (m: RegraRolamentos, caixas: CaixaRolamento[]) => {
  const sobras: SobraPlano[] = [];
  const grupos = lerSeries(m.series);
  const aceitas = new Set(grupos.flat());
  const entram: Array<CaixaRolamento & { leitura: CodigoRolamento }> = [];
  for (const c of caixas) {
    const sobra = (motivo: string) => sobras.push({ idItem: c.itens[0]?.idItem ?? 0, nome: c.familia, sku: c.itens.map(i => i.sku).join(' · '), motivo });
    if (!c.leitura) { sobra('o nome da família não traz o código do rolamento'); continue; }
    if (aceitas.size && !aceitas.has(c.leitura.serie)) continue;   // de outra série: é de outro móvel
    entram.push(c as CaixaRolamento & { leitura: CodigoRolamento });
  }
  const arranjo = m.arranjo || 'SERIE';
  const niveis: Array<{ rotulo: string; caixas: typeof entram }> = [];
  if (arranjo === 'CODIGO') {
    niveis.push({ rotulo: '', caixas: [...entram].sort((a, b) => ordemCorrida(a.leitura, b.leitura)) });
  } else if (arranjo === 'FURO') {
    const porFuro = new Map<number, typeof entram>();
    for (const c of entram) {
      if (c.leitura.furo === null) { sobras.push({ idItem: c.itens[0]?.idItem ?? 0, nome: c.familia, sku: c.itens.map(i => i.sku).join(' · '), motivo: 'sem o furo pelo código' }); continue; }
      const k = c.leitura.furo < 10 ? 0 : c.leitura.furo;
      if (!porFuro.has(k)) porFuro.set(k, []);
      porFuro.get(k)!.push(c);
    }
    for (const [furo, lista] of [...porFuro.entries()].sort((a, b) => a[0] - b[0])) {
      niveis.push({ rotulo: furo ? rotuloFuro(furo) : 'Furo até 9 mm', caixas: lista.sort((a, b) => ordemDentro(a.leitura, b.leitura)) });
    }
  } else {
    const ordem = grupos.length ? grupos : [...new Set(entram.map(c => c.leitura.serie))].sort((a, b) => posicaoSerie(a) - posicaoSerie(b) || a.localeCompare(b)).map(s => [s]);
    for (const g of ordem) {
      const lista = entram.filter(c => g.includes(c.leitura.serie)).sort((a, b) => ordemDentro(a.leitura, b.leitura));
      if (lista.length) niveis.push({ rotulo: g.map(rotuloSerie).join(' + '), caixas: lista });
    }
  }
  return { niveis, sobras };
};

/** Quebra os níveis pelo tamanho (caixas por nível; código corrido sem limite usa 12) e rotula o corrido pelo intervalo. */
const quebrarNiveis = (m: RegraRolamentos, niveis: ReturnType<typeof niveisRolamentos>['niveis']) => {
  const limite = m.porLinha && m.porLinha > 0 ? m.porLinha : m.arranjo === 'CODIGO' ? 12 : null;
  const saida: Array<{ rotulo: string; caixas: CaixaRolamento[] }> = [];
  for (const n of niveis) {
    const pedacos = limite ? Array.from({ length: Math.ceil(n.caixas.length / limite) }, (_, i) => n.caixas.slice(i * limite, (i + 1) * limite)) : [n.caixas];
    for (const p of pedacos) {
      const rotulo = n.rotulo || (p.length > 1 ? `${p[0].leitura.codigo} a ${p[p.length - 1].leitura.codigo}` : p[0].leitura.codigo);
      saida.push({ rotulo, caixas: p });
    }
  }
  return saida;
};

const unidadeDaCaixa = (c: CaixaRolamento): UnidadeGrade => ({
  idItem: null, idFamilia: c.idFamilia, forma: null, nome: c.familia, sku: c.itens.map(i => i.sku).join(' · '), idSobra: c.itens[0]?.idItem ?? 0,
});

/** Monta o móvel de rolamentos. Prateleira/anexo: as caixas lado a lado no nível (ou empilhadas em torres de N
 *  gavetinhas), pulando as reservadas e bloqueadas. Estante: enche a grade física como a dos adaptadores. */
export const montarRolamentos = (m: RegraRolamentos & { tipo: TipoMovel }, caixas: CaixaRolamento[], existentes: PosicaoExistente[], idRecipiente: number | null = null): Plano => {
  const { niveis, sobras } = niveisRolamentos(m, caixas);
  const blocos = quebrarNiveis(m, niveis);
  if (m.tipo === 'ESTANTE') {
    const plano = encherGrade(blocos.map(b => ({ dash: null, rotulo: b.rotulo, unidades: b.caixas.map(unidadeDaCaixa) })), existentes);
    return { ...plano, sobras: [...sobras, ...plano.sobras] };
  }
  const torre = m.porTorre && m.porTorre > 1 ? m.porTorre : 1;
  const ocupadas = new Set(existentes.filter(p => p.situacao === 'RESERVADA' || p.situacao === 'BLOQUEADA').map(chaveLugar));
  const posicoes: PosicaoPlano[] = [];
  const linhas: LinhaPlano[] = [];
  blocos.forEach((b, i) => {
    const linha = i + 1;
    let coluna = 1, andar = 0;
    for (const c of b.caixas) {
      do {
        andar++;
        if (andar > torre) { coluna++; andar = 1; }
      } while (ocupadas.has(chaveLugar({ linha, coluna, andar })));
      posicoes.push({ linha, coluna, andar, situacao: 'ITEM', idItem: null, idFamilia: c.idFamilia, dash: null, forma: null, idRecipiente });
    }
    linhas.push({ linha, dash: null, rotulo: b.rotulo, capacidade: m.porLinha || null, usadas: b.caixas.length });
  });
  return { posicoes, sobras, linhas };
};

/** Rótulo de um nível já gravado, pelas caixas que estão nele (a tela mostra ao lado do nível). */
export const rotuloNivelRolamentos = (arranjo: Arranjo | null, leituras: CodigoRolamento[]) => {
  const l = leituras.filter(Boolean);
  if (!l.length) return 'livre';
  if (arranjo === 'CODIGO') {
    const o = [...l].sort(ordemCorrida);
    return o.length > 1 ? `${o[0].codigo} a ${o[o.length - 1].codigo}` : o[0].codigo;
  }
  if (arranjo === 'FURO') {
    const furos = [...new Set(l.map(x => (x.furo !== null && x.furo < 10 ? 0 : x.furo)))];
    return furos.map(f => (f === null ? 'sem furo' : f ? rotuloFuro(f) : 'Furo até 9 mm')).join(' + ');
  }
  return [...new Set(l.map(x => x.serie))].sort((a, b) => posicaoSerie(a) - posicaoSerie(b)).map(rotuloSerie).join(' + ');
};

// ---------- validações e endereço ----------
const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export interface MovelEntrada {
  nome: string; tipo: TipoMovel; situacao: SituacaoMovel; rosca: string | null; conteudo: Conteudo; exclusivo: boolean;
  ordemFormas: string | null; lugar: string | null; ordem: number; observacao: string | null;
  arranjo: Arranjo | null; series: string | null; porLinha: number | null; porTorre: number | null;
}
const inteiroOuNulo = (v: unknown, max: number, campo: string) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.trunc(Number(v));
  if (!(n >= 1 && n <= max)) throw new ErroArmazenagem(`${campo}: de 1 a ${max}.`);
  return n;
};
export const validarMovel = (b: any): MovelEntrada => {
  const nome = texto(b?.nome, 60);
  if (!nome) throw new ErroArmazenagem('Informe o nome do móvel (ex.: Prateleira JIC).');
  const tipo = String(b?.tipo || 'PRATELEIRA').toUpperCase() as TipoMovel;
  if (!TIPOS_MOVEL.includes(tipo)) throw new ErroArmazenagem('Tipo de móvel inválido.');
  const situacao = String(b?.situacao || 'PLANEJADO').toUpperCase() as SituacaoMovel;
  if (!SITUACOES_MOVEL.includes(situacao)) throw new ErroArmazenagem('Situação inválida.');
  const conteudo = String(b?.conteudo || 'TERMINAIS').toUpperCase() as Conteudo;
  if (!CONTEUDOS.includes(conteudo)) throw new ErroArmazenagem('Conteúdo inválido.');
  const lista = [...new Set(Array.isArray(b?.rosca) ? (b.rosca as unknown[]).map(r => String(r).trim().toUpperCase()) : roscasDoMovel(b?.rosca))];
  if (lista.some(r => !(ROSCAS as readonly string[]).includes(r))) throw new ErroArmazenagem('Rosca inválida.');
  const rosca = lista.join(',') || null;
  if (rosca && rosca.length > 20) throw new ErroArmazenagem('Roscas demais para um móvel (até 20 letras, ex.: BSP,ORFS,ORB,METRICA).');
  const formas = Array.isArray(b?.ordemFormas) ? b.ordemFormas : String(b?.ordemFormas || '').split(',');
  const validas = formas.map((f: unknown) => String(f).trim().toUpperCase()).filter((f: string) => f in FORMAS);
  return {
    nome, tipo, situacao, rosca, conteudo, exclusivo: b?.exclusivo === undefined ? true : !!b.exclusivo,
    ordemFormas: validas.length ? validas.join(',').slice(0, 255) : null,
    lugar: texto(b?.lugar, 60) || null, ordem: Number.isFinite(Number(b?.ordem)) ? Math.trunc(Number(b.ordem)) : 0,
    observacao: texto(b?.observacao, 255) || null,
    ...validarRolamentos(conteudo, b),
  };
};

/** Só o móvel de rolamentos guarda arranjo, séries e o tamanho dos níveis; as gavetas por torre servem também para a
 *  prateleira de terminais e adaptadores (torre cheia continua ao lado). */
const validarRolamentos = (conteudo: Conteudo, b: any) => {
  // prateleira de terminais e adaptadores: por_linha = torres por nível (5 por módulo de 92 cm; gavetinha de ~20 cm)
  if (conteudo !== 'ROLAMENTOS') return { arranjo: null, series: null, porLinha: String(b?.tipo || 'PRATELEIRA').toUpperCase() === 'PRATELEIRA' ? inteiroOuNulo(b?.porLinha, 99, 'Torres por nível') : null, porTorre: inteiroOuNulo(b?.porTorre, 20, 'Gavetas por torre') };
  const arranjo = b?.arranjo ? String(b.arranjo).toUpperCase() as Arranjo : 'SERIE';
  if (!(arranjo in ARRANJOS)) throw new ErroArmazenagem('Arranjo inválido.');
  const series = lerSeries(b?.series).map(g => g.join('+')).join(', ');
  if (series.length > 255) throw new ErroArmazenagem('Séries: no máximo 255 letras.');
  return { arranjo, series: series || null, porLinha: inteiroOuNulo(b?.porLinha, 99, 'Caixas por nível'), porTorre: inteiroOuNulo(b?.porTorre, 20, 'Gavetas por torre') };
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
