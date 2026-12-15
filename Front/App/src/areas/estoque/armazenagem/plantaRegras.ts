// Planta da armazenagem (vista de cima, 2D): cada móvel ocupa módulos de estante de aço de 92 × 30 cm (a altura, 200 cm,
// não entra). Regras puras: tamanho do bloco pela rotação, encaixe na grade, sobreposição, fora da sala e a arrumação
// inicial encostada nas paredes; objetos da sala (máquina, balcão, porta) e o corredor encostado numa parede. As posições ficam no navegador (localStorage) até o dono aprovar gravar no banco.

export const MODULO = { largura: 92, profundidade: 30 };
export const PASSO = 5;               // cm: o arrasto encaixa de 5 em 5
export const CORREDOR = 80;           // cm: corredor entre as fileiras na arrumação inicial

export type Rotacao = 0 | 90 | 180 | 270;
/** Parede: módulo de 30 cm, uma frente. Ilha: estante de 40 cm no meio da sala, usada pelos dois lados (o mesmo móvel).
 *  Meia ilha: um lado de uma ilha de 40 cm (20 cm); outro móvel encosta de costas do outro lado. */
export type TipoModulo = 'PAREDE' | 'ILHA' | 'MEIA_ILHA';
export const TIPOS_MODULO: Record<TipoModulo, { profundidade: number; rotulo: string }> = {
  PAREDE: { profundidade: 30, rotulo: 'Parede (30 cm, uma frente)' },
  ILHA: { profundidade: 40, rotulo: 'Ilha dupla face (40 cm, os dois lados)' },
  MEIA_ILHA: { profundidade: 20, rotulo: 'Meia ilha (20 cm, um lado da ilha de 40)' },
};
export interface Sala { largura: number; profundidade: number }
export interface BlocoPlanta { idMovel: number; x: number; y: number; modulos: number; rotacao: Rotacao; tipo?: TipoModulo }
export interface Retangulo { x: number; y: number; w: number; h: number }

export const SALA_PADRAO: Sala = { largura: 600, profundidade: 400 };

/** Tamanho do bloco na planta: módulos lado a lado (92 cada) × a profundidade do tipo (30, 40 ou 20); deitado (0/180)
 *  ou em pé (90/270). */
export const tamanhoDoBloco = (b: Pick<BlocoPlanta, 'modulos' | 'rotacao' | 'tipo'>) => {
  const comprimento = MODULO.largura * Math.max(1, b.modulos), prof = TIPOS_MODULO[b.tipo ?? 'PAREDE'].profundidade;
  return b.rotacao === 90 || b.rotacao === 270 ? { w: prof, h: comprimento } : { w: comprimento, h: prof };
};
export const retanguloDo = (b: BlocoPlanta): Retangulo => ({ x: b.x, y: b.y, ...tamanhoDoBloco(b) });

/** Lado da frente (onde o operador fica): 0 = embaixo, 90 = à esquerda, 180 = em cima, 270 = à direita. */
export const ladoDaFrente = (r: Rotacao): 'baixo' | 'esquerda' | 'cima' | 'direita' =>
  ({ 0: 'baixo', 90: 'esquerda', 180: 'cima', 270: 'direita' } as const)[r];

export const proximaRotacao = (r: Rotacao): Rotacao => (((r + 90) % 360) as Rotacao);

export const encaixar = (v: number, passo = PASSO) => Math.round(v / passo) * passo;

/** Os retângulos se cruzam (encostar não conta). */
export const sobrepoe = (a: Retangulo, b: Retangulo) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const foraDaSala = (r: Retangulo, s: Sala) => r.x < 0 || r.y < 0 || r.x + r.w > s.largura || r.y + r.h > s.profundidade;

/** Leva o bloco para dentro da sala (o arrasto não deixa sair). */
export const dentroDaSala = (b: BlocoPlanta, s: Sala): BlocoPlanta => {
  const { w, h } = tamanhoDoBloco(b);
  return { ...b, x: Math.min(Math.max(0, b.x), Math.max(0, s.largura - w)), y: Math.min(Math.max(0, b.y), Math.max(0, s.profundidade - h)) };
};

/** O que fica na sala e não é móvel do estoque (a máquina de prensar, o balcão, a porta): só ocupa lugar na planta. */
export type TipoObjeto = 'MAQUINA' | 'BALCAO' | 'PORTA' | 'OUTRO';
export const TIPOS_OBJETO: Record<TipoObjeto, { rotulo: string; w: number; h: number }> = {
  MAQUINA: { rotulo: 'Máquina', w: 80, h: 60 },
  BALCAO: { rotulo: 'Balcão', w: 150, h: 60 },
  PORTA: { rotulo: 'Porta', w: 90, h: 10 },
  OUTRO: { rotulo: 'Outro', w: 50, h: 50 },
};
export interface ObjetoPlanta extends Retangulo { id: number; tipo: TipoObjeto; nome: string }

/** Objeto novo no meio da sala, com o tamanho padrão do tipo e o próximo número. */
export const novoObjeto = (tipo: TipoObjeto, objetos: ObjetoPlanta[], s: Sala): ObjetoPlanta => {
  const { w, h, rotulo } = TIPOS_OBJETO[tipo];
  const id = Math.max(0, ...objetos.map(o => o.id)) + 1;
  return { id, tipo, nome: rotulo, w, h, x: encaixar(Math.max(0, (s.largura - w) / 2)), y: encaixar(Math.max(0, (s.profundidade - h) / 2)) };
};
export const objetoDentroDaSala = (o: ObjetoPlanta, s: Sala): ObjetoPlanta =>
  ({ ...o, x: Math.min(Math.max(0, o.x), Math.max(0, s.largura - o.w)), y: Math.min(Math.max(0, o.y), Math.max(0, s.profundidade - o.h)) });

/** Problemas de cada bloco: sobreposto a outro (com o nome), em cima de um objeto da sala ou fora da sala. */
export const problemasDaPlanta = (blocos: BlocoPlanta[], s: Sala, objetos: ObjetoPlanta[] = []): Map<number, string[]> => {
  const saida = new Map<number, string[]>();
  const add = (id: number, t: string) => saida.set(id, [...(saida.get(id) || []), t]);
  blocos.forEach((a, i) => {
    if (foraDaSala(retanguloDo(a), s)) add(a.idMovel, 'fora da sala');
    objetos.forEach(o => { if (sobrepoe(retanguloDo(a), o)) add(a.idMovel, `em cima de ${o.nome}`); });
    blocos.slice(i + 1).forEach(b => {
      if (sobrepoe(retanguloDo(a), retanguloDo(b))) { add(a.idMovel, `em cima de #${b.idMovel}`); add(b.idMovel, `em cima de #${a.idMovel}`); }
    });
  });
  return saida;
};

/** Ilha montada com duas meias ilhas (20 + 20 cm) encostadas de costas: mesma direção, encostadas pelo lado comprido,
 *  com o comprimento cruzando e cada frente para um lado (a de cima/esquerda para fora, a de baixo/direita para fora). */
export interface IlhaDeMeias { a: number; b: number; ret: Retangulo }
export const ilhasDeMeias = (blocos: BlocoPlanta[]): IlhaDeMeias[] => {
  const meias = blocos.filter(b => b.tipo === 'MEIA_ILHA');
  const saida: IlhaDeMeias[] = [];
  const usados = new Set<number>();
  for (const a of meias) for (const b of meias) {
    if (a.idMovel === b.idMovel || usados.has(a.idMovel) || usados.has(b.idMovel)) continue;
    const ra = retanguloDo(a), rb = retanguloDo(b);
    const deitadas = ladoDaFrente(a.rotacao) === 'cima' && ladoDaFrente(b.rotacao) === 'baixo'
      && ra.y + ra.h === rb.y && ra.x < rb.x + rb.w && rb.x < ra.x + ra.w;
    const emPe = ladoDaFrente(a.rotacao) === 'esquerda' && ladoDaFrente(b.rotacao) === 'direita'
      && ra.x + ra.w === rb.x && ra.y < rb.y + rb.h && rb.y < ra.y + ra.h;
    if (!deitadas && !emPe) continue;
    usados.add(a.idMovel); usados.add(b.idMovel);
    const x = Math.min(ra.x, rb.x), y = Math.min(ra.y, rb.y);
    saida.push({ a: a.idMovel, b: b.idMovel, ret: { x, y, w: Math.max(ra.x + ra.w, rb.x + rb.w) - x, h: Math.max(ra.y + ra.h, rb.y + rb.h) - y } });
  }
  return saida;
};

/** Arrumação inicial: fileiras de costas para a parede de cima, uma depois da outra da esquerda para a direita, com um
 *  corredor entre as fileiras; o que não couber na largura desce para a próxima fileira. */
export const arrumacaoInicial = (ids: number[], s: Sala, modulos: (id: number) => number = () => 1): BlocoPlanta[] => {
  const blocos: BlocoPlanta[] = [];
  let x = 0, y = 0;
  for (const id of ids) {
    const b: BlocoPlanta = { idMovel: id, x: 0, y: 0, modulos: modulos(id), rotacao: 0 };
    const { w, h } = tamanhoDoBloco(b);
    if (x > 0 && x + w > s.largura) { x = 0; y += h + CORREDOR; }
    blocos.push({ ...b, x, y });
    x += w;
  }
  return blocos;
};

export type Parede = 'cima' | 'baixo' | 'esquerda' | 'direita';
/** Rotação de quem fica de costas para a parede (a frente olha para dentro da sala). */
const ROTACAO_NA_PAREDE: Record<Parede, Rotacao> = { cima: 0, baixo: 180, esquerda: 270, direita: 90 };

/** Corredor: os móveis escolhidos, na ordem, um encostado no outro e de costas para a parede, começando a `inicio` cm
 *  do canto (da esquerda nas paredes de cima/baixo, de cima nas laterais). Os outros móveis não mudam. */
export const corredorNaParede = (blocos: BlocoPlanta[], ids: number[], s: Sala, parede: Parede, inicio = 0): BlocoPlanta[] => {
  const rotacao = ROTACAO_NA_PAREDE[parede], deitado = parede === 'cima' || parede === 'baixo';
  const novos = new Map<number, BlocoPlanta>();
  let pos = Math.max(0, inicio);
  for (const id of ids) {
    const b = blocos.find(x => x.idMovel === id);
    if (!b || novos.has(id)) continue;
    const { w, h } = tamanhoDoBloco({ ...b, rotacao, tipo: 'PAREDE' });
    const x = deitado ? pos : parede === 'esquerda' ? 0 : s.largura - w;
    const y = deitado ? (parede === 'cima' ? 0 : s.profundidade - h) : pos;
    novos.set(id, { ...b, rotacao, tipo: 'PAREDE', x, y });
    pos += deitado ? w : h;
  }
  return blocos.map(b => novos.get(b.idMovel) ?? b);
};

/** Põe os móveis escolhidos em fila ao lado do objeto (à direita; se não couber, à esquerda), alinhados pelo lado de
 *  cima dele, com a frente para baixo. Serve para "as estantes de bins perto da máquina". */
export const aoLadoDoObjeto = (blocos: BlocoPlanta[], ids: number[], o: Retangulo, s: Sala): BlocoPlanta[] => {
  const escolhidos = ids.map(id => blocos.find(b => b.idMovel === id)).filter((b): b is BlocoPlanta => !!b);
  const largura = escolhidos.reduce((t, b) => t + tamanhoDoBloco({ ...b, rotacao: 0 }).w, 0);
  let x = o.x + o.w + largura <= s.largura ? o.x + o.w : Math.max(0, o.x - largura);
  const novos = new Map<number, BlocoPlanta>();
  for (const b of escolhidos) {
    const { w } = tamanhoDoBloco({ ...b, rotacao: 0 });
    novos.set(b.idMovel, dentroDaSala({ ...b, rotacao: 0, x, y: o.y }, s));
    x += w;
  }
  return blocos.map(b => novos.get(b.idMovel) ?? b);
};

/** Torres de gavetinha (~20 cm) lado a lado num módulo de 92 cm. */
export const TORRES_POR_MODULO = 5;
/** Módulos que a prateleira precisa pelas torres por nível (10 torres = 2 módulos); sem limite: 1. */
export const modulosDasTorres = (torresPorNivel: number | null | undefined) => Math.max(1, Math.ceil((torresPorNivel || 0) / TORRES_POR_MODULO));

/** Junta o que estava salvo com os móveis de agora: o salvo fica onde estava, o móvel novo entra depois do último.
 *  `modulos`: o mínimo de módulos de cada móvel (a prateleira de 10 torres por nível tem 2); o salvo com menos cresce. */
export const juntarComMoveis = (salvos: BlocoPlanta[], ids: number[], s: Sala, modulos: (id: number) => number = () => 1): BlocoPlanta[] => {
  const ficam = salvos.filter(b => ids.includes(b.idMovel)).map(b => ({ ...b, modulos: Math.max(b.modulos, modulos(b.idMovel)) }));
  const novos = ids.filter(id => !ficam.some(b => b.idMovel === id));
  if (!novos.length) return ficam;
  const base = ficam.length ? Math.max(...ficam.map(b => retanguloDo(b).y + retanguloDo(b).h)) + CORREDOR : 0;
  return [...ficam, ...arrumacaoInicial(novos, s, modulos).map(b => ({ ...b, y: b.y + base }))];
};

/** Lê o que foi salvo (ignora o que não tiver a forma certa). */
export interface PlantaSalva { sala: Sala; blocos: BlocoPlanta[]; objetos?: ObjetoPlanta[] }
export const lerPlanta = (texto: string | null): Required<PlantaSalva> | null => {
  try {
    const j = JSON.parse(texto || 'null');
    if (!j || !Array.isArray(j.blocos)) return null;
    const n = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const sala = { largura: n(j.sala?.largura, SALA_PADRAO.largura), profundidade: n(j.sala?.profundidade, SALA_PADRAO.profundidade) };
    const blocos = (j.blocos as any[]).filter(b => Number(b?.idMovel) > 0).map(b => ({
      idMovel: Number(b.idMovel), x: n(b.x, 0), y: n(b.y, 0), modulos: Math.max(1, Math.trunc(n(b.modulos, 1))),
      rotacao: ([0, 90, 180, 270].includes(Number(b.rotacao)) ? Number(b.rotacao) : 0) as Rotacao,
      tipo: (b.tipo in TIPOS_MODULO ? b.tipo : 'PAREDE') as TipoModulo,
    }));
    const objetos = (Array.isArray(j.objetos) ? j.objetos as any[] : []).filter(o => Number(o?.id) > 0 && o.tipo in TIPOS_OBJETO).map(o => ({
      id: Number(o.id), tipo: o.tipo as TipoObjeto, nome: String(o.nome || TIPOS_OBJETO[o.tipo as TipoObjeto].rotulo).slice(0, 40),
      x: n(o.x, 0), y: n(o.y, 0), w: Math.max(5, n(o.w, TIPOS_OBJETO[o.tipo as TipoObjeto].w)), h: Math.max(5, n(o.h, TIPOS_OBJETO[o.tipo as TipoObjeto].h)),
    }));
    return { sala, blocos, objetos };
  } catch {
    return null;
  }
};

/** Onde a planta fica salva no navegador (a aba Planta grava; o mapa do móvel lê para dividir as faces). */
export const CHAVE_PLANTA = 'armazenagem.planta.v1';

/** Como o móvel está na planta, para o mapa dele: ilha (as duas faces no mesmo móvel), meia ilha (uma face da ilha,
 *  com o móvel de costas: a de cima/esquerda é a face A, a outra é a B) ou parede/fora da planta (null). */
export type FaceNaPlanta = { tipo: 'ILHA' } | { tipo: 'MEIA_ILHA'; face: 'A' | 'B' | null; par: number | null };
export const faceNaPlanta = (planta: { blocos: BlocoPlanta[] } | null, idMovel: number): FaceNaPlanta | null => {
  const b = planta?.blocos.find(x => x.idMovel === idMovel);
  if (!b || !b.tipo || b.tipo === 'PAREDE') return null;
  if (b.tipo === 'ILHA') return { tipo: 'ILHA' };
  const ilha = ilhasDeMeias(planta!.blocos).find(i => i.a === idMovel || i.b === idMovel);
  return { tipo: 'MEIA_ILHA', face: ilha ? (ilha.a === idMovel ? 'A' : 'B') : null, par: ilha ? (ilha.a === idMovel ? ilha.b : ilha.a) : null };
};

/** Divide as torres de um nível ao meio: a primeira metade é a face A, o resto a face B (ímpar: a sobra fica na A). */
export const dividirFaces = <T,>(colunas: T[]): [T[], T[]] => {
  const meio = Math.ceil(colunas.length / 2);
  return [colunas.slice(0, meio), colunas.slice(meio)];
};

/** Muda o tipo do móvel na planta (pelo cartão do móvel). Se ele ainda não está na planta, entra depois do último,
 *  como na aba Planta; os outros não mudam. */
export const mudarTipoNaPlanta = (planta: PlantaSalva | null, idMovel: number, tipo: TipoModulo, ids: number[], modulos: (id: number) => number = () => 1) => {
  const sala = planta?.sala ?? SALA_PADRAO;
  const blocos = juntarComMoveis(planta?.blocos ?? [], ids.includes(idMovel) ? ids : [...ids, idMovel], sala, modulos);
  return { sala, blocos: blocos.map(b => (b.idMovel === idMovel ? dentroDaSala({ ...b, tipo }, sala) : b)), objetos: planta?.objetos ?? [] };
};

/** Avisa a aba Planta (se já estiver aberta) que a planta salva mudou por fora dela. */
export const EVENTO_PLANTA = 'armazenagem-planta-mudou';
