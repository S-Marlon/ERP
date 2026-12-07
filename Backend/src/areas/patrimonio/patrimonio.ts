// Patrimônio (Financeiro › Patrimônio): os bens da empresa, um por linha (ou lote igual), com dono, estado, local e as
// avaliações de valor. Feito para a junção das empresas: cada bem guarda de quem veio (proprietario) e quanto valia na
// data, para separar no futuro. Regras puras: validação, número do bem e a sugestão de valor.

export class ErroPatrimonio extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const CATEGORIAS = {
  FERRAMENTA_MAQUINA: { rotulo: 'Máquinas e ferramentas', vidaUtilAnos: 10 },
  MOVEL_EXPOSITOR: { rotulo: 'Móveis e expositores', vidaUtilAnos: 10 },
  INFORMATICA: { rotulo: 'Informática', vidaUtilAnos: 5 },
  INSTALACAO: { rotulo: 'Instalações', vidaUtilAnos: 10 },
  OUTROS: { rotulo: 'Outros', vidaUtilAnos: 10 },
} as const;
export type Categoria = keyof typeof CATEGORIAS;

/** Quanto do valor de um novo o estado mantém. */
export const ESTADOS = {
  NOVO: { rotulo: 'Novo', fator: 1 },
  BOM: { rotulo: 'Bom', fator: 0.8 },
  REGULAR: { rotulo: 'Regular', fator: 0.6 },
  RUIM: { rotulo: 'Ruim', fator: 0.35 },
} as const;
export type Estado = keyof typeof ESTADOS;

export const SITUACOES = ['A_CONFERIR', 'EM_USO', 'PARADO', 'MANUTENCAO', 'BAIXADO'] as const;
export type Situacao = typeof SITUACOES[number];
export const ORIGENS = ['NF', 'LEVANTAMENTO', 'APORTE', 'DOACAO'] as const;
export const CRITERIOS = ['NOVO_DEPRECIADO', 'MERCADO_USADO', 'NF', 'INFORMADO'] as const;

/** Valor residual mínimo: bem velho que ainda funciona não vale zero. */
export const RESIDUAL_MINIMO = 0.2;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Anos completos e fração entre a aquisição e a data da avaliação (AAAA-MM-DD). */
export const anosEntre = (de: string, ate: string): number => {
  const a = new Date(`${de}T12:00:00`), b = new Date(`${ate}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, (b.getTime() - a.getTime()) / (365.25 * 24 * 3600 * 1000));
};

/** Fator da idade: depreciação em linha reta pela vida útil da categoria, sem cair abaixo do residual mínimo.
 *  Sem data de aquisição: 1 (a avaliação fica só pelo estado). */
export const fatorIdade = (categoria: Categoria, dataAquisicao: string | null, dataAvaliacao: string): number => {
  if (!dataAquisicao) return 1;
  const vida = CATEGORIAS[categoria]?.vidaUtilAnos ?? 10;
  return r4(Math.max(RESIDUAL_MINIMO, 1 - anosEntre(dataAquisicao, dataAvaliacao) / vida));
};

/** Sugestão de valor do lote: preço de um novo hoje × quantidade × fator do estado × fator da idade. */
export const sugerirValor = (p: { valorNovo: number; quantidade: number; estado: Estado; categoria: Categoria; dataAquisicao: string | null; dataAvaliacao: string }) => {
  const fEstado = ESTADOS[p.estado]?.fator ?? 1;
  const fIdade = fatorIdade(p.categoria, p.dataAquisicao, p.dataAvaliacao);
  return { fatorEstado: fEstado, fatorIdade: fIdade, valor: r2(p.valorNovo * Math.max(1, p.quantidade) * fEstado * fIdade) };
};

/** Próximo número do bem: PAT-0001, PAT-0002... (pelo maior que já existe). */
export const proximoNumero = (existentes: string[]): string => {
  const maior = existentes.reduce((m, n) => Math.max(m, Number(String(n).match(/(\d+)\s*$/)?.[1] || 0)), 0);
  return `PAT-${String(maior + 1).padStart(4, '0')}`;
};

const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
const data = (v: unknown, campo: string): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(`${s}T12:00:00`).getTime())) throw new ErroPatrimonio(`${campo}: data inválida.`);
  return s;
};
const dinheiro = (v: unknown, campo: string): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new ErroPatrimonio(`${campo}: informe um valor de zero para cima.`);
  if (n > 1e12) throw new ErroPatrimonio(`${campo}: valor alto demais.`);
  return r2(n);
};

export interface AtivoEntrada {
  descricao: string; categoria: Categoria; marcaModelo: string | null; numeroSerie: string | null; quantidade: number; local: string | null;
  estado: Estado; situacao: Situacao; proprietario: string | null; origem: string; dataAquisicao: string | null; dataAquisicaoEstimada: boolean;
  valorAquisicao: number | null; observacao: string | null; baixaEm: string | null; baixaMotivo: string | null;
}
export const validarAtivo = (b: any): AtivoEntrada => {
  const descricao = texto(b?.descricao, 150);
  if (!descricao) throw new ErroPatrimonio('Diga o que é o bem (ex.: Prensa de mangueira 2").');
  const categoria = String(b?.categoria || 'OUTROS').toUpperCase() as Categoria;
  if (!(categoria in CATEGORIAS)) throw new ErroPatrimonio('Categoria inválida.');
  const estado = String(b?.estado || 'BOM').toUpperCase() as Estado;
  if (!(estado in ESTADOS)) throw new ErroPatrimonio('Estado inválido.');
  const situacao = String(b?.situacao || 'A_CONFERIR').toUpperCase() as Situacao;
  if (!SITUACOES.includes(situacao)) throw new ErroPatrimonio('Situação inválida.');
  const origem = String(b?.origem || 'LEVANTAMENTO').toUpperCase();
  if (!(ORIGENS as readonly string[]).includes(origem)) throw new ErroPatrimonio('Origem inválida.');
  const quantidade = Math.trunc(Number(b?.quantidade ?? 1));
  if (!(quantidade >= 1 && quantidade <= 100000)) throw new ErroPatrimonio('Quantidade: de 1 para cima.');
  const baixaEm = data(b?.baixaEm, 'Data da baixa');
  const baixaMotivo = texto(b?.baixaMotivo, 120);
  if (situacao === 'BAIXADO' && (!baixaEm || !baixaMotivo)) throw new ErroPatrimonio('Para dar baixa, informe a data e o motivo (vendido, descartado, devolvido ao sócio...).');
  return {
    descricao, categoria, estado, situacao, origem, quantidade,
    marcaModelo: texto(b?.marcaModelo, 100), numeroSerie: texto(b?.numeroSerie, 60), local: texto(b?.local, 60), proprietario: texto(b?.proprietario, 80),
    dataAquisicao: data(b?.dataAquisicao, 'Data de aquisição'), dataAquisicaoEstimada: !!b?.dataAquisicaoEstimada,
    valorAquisicao: dinheiro(b?.valorAquisicao, 'Valor pago'), observacao: texto(b?.observacao, 255),
    baixaEm: situacao === 'BAIXADO' ? baixaEm : null, baixaMotivo: situacao === 'BAIXADO' ? baixaMotivo : null,
  };
};

export interface AvaliacaoEntrada {
  dataAvaliacao: string; criterio: string; valorNovo: number | null; fatorEstado: number | null; fatorIdade: number | null; valorSugerido: number | null;
  valor: number; fonte: string | null; motivo: string | null;
}
export const validarAvaliacao = (b: any, hoje: string): AvaliacaoEntrada => {
  const valor = dinheiro(b?.valor, 'Valor');
  if (valor === null) throw new ErroPatrimonio('Informe o valor da avaliação.');
  const criterio = String(b?.criterio || 'INFORMADO').toUpperCase();
  if (!(CRITERIOS as readonly string[]).includes(criterio)) throw new ErroPatrimonio('Critério inválido.');
  const fator = (v: unknown) => (v === null || v === undefined || v === '' ? null : r4(Math.min(1, Math.max(0, Number(v) || 0))));
  return {
    dataAvaliacao: data(b?.dataAvaliacao, 'Data da avaliação') || hoje, criterio, valor,
    valorNovo: dinheiro(b?.valorNovo, 'Valor de um novo'), fatorEstado: fator(b?.fatorEstado), fatorIdade: fator(b?.fatorIdade),
    valorSugerido: dinheiro(b?.valorSugerido, 'Valor sugerido'), fonte: texto(b?.fonte, 255), motivo: texto(b?.motivo, 60),
  };
};

export interface AtivoResumo { proprietario: string | null; categoria: Categoria; situacao: Situacao; valorAtual: number | null; quantidade: number }
/** Totais por proprietário e por categoria (os baixados não contam); bens ainda sem avaliação são contados à parte. */
export const totais = (ativos: AtivoResumo[]) => {
  const porDono = new Map<string, { bens: number; valor: number; semValor: number }>();
  const porCategoria = new Map<Categoria, { bens: number; valor: number }>();
  let valor = 0, semValor = 0, bens = 0;
  for (const a of ativos) {
    if (a.situacao === 'BAIXADO') continue;
    const dono = a.proprietario?.trim() || 'Sem proprietário';
    const d = porDono.get(dono) || { bens: 0, valor: 0, semValor: 0 };
    const c = porCategoria.get(a.categoria) || { bens: 0, valor: 0 };
    d.bens += a.quantidade; c.bens += a.quantidade; bens += a.quantidade;
    if (a.valorAtual === null) { d.semValor++; semValor++; } else { d.valor = r2(d.valor + a.valorAtual); c.valor = r2(c.valor + a.valorAtual); valor = r2(valor + a.valorAtual); }
    porDono.set(dono, d); porCategoria.set(a.categoria, c);
  }
  return {
    bens, valor, semValor,
    porProprietario: [...porDono.entries()].map(([proprietario, x]) => ({ proprietario, ...x })).sort((a, b) => b.valor - a.valor),
    porCategoria: [...porCategoria.entries()].map(([categoria, x]) => ({ categoria, rotulo: CATEGORIAS[categoria]?.rotulo || categoria, ...x })).sort((a, b) => b.valor - a.valor),
  };
};

/** Categoria sugerida pelo NCM do item da nota (o operador confirma na importação):
 *  8471/8473 e 8443 informática · 9401/9403 móveis · 7308/7326 estruturas e prateleiras metálicas são móveis ·
 *  8415/8418/9405/8504/8536/8537/8544 instalações (ar, refrigeração, iluminação, quadro elétrico) ·
 *  82, 84, 85 e 9031 máquinas e ferramentas · o resto, outros. */
export const categoriaPorNcm = (ncm: string | null | undefined): Categoria => {
  const n = String(ncm || '').replace(/\D/g, '');
  if (n.length < 4) return 'OUTROS';
  const p4 = n.slice(0, 4), p2 = n.slice(0, 2);
  if (['8471', '8473', '8443', '8528', '8517'].includes(p4)) return 'INFORMATICA';
  if (['9401', '9403', '7308', '7326', '9404'].includes(p4)) return 'MOVEL_EXPOSITOR';
  if (['8415', '8418', '9405', '8504', '8536', '8537', '8544', '7610'].includes(p4)) return 'INSTALACAO';
  if (['82', '84', '85'].includes(p2) || p4 === '9031') return 'FERRAMENTA_MAQUINA';
  return 'OUTROS';
};

/** Observação da ficha que veio de nota: número, fornecedor e chave de acesso (cabe nos 255 da coluna). */
export const observacaoDaNota = (nf: { numero: string | null; fornecedor: string | null; chave: string | null }, extra?: string | null): string | null => {
  const partes = [
    nf.numero ? `NF ${nf.numero}` : null,
    nf.fornecedor ? String(nf.fornecedor).trim().slice(0, 90) : null,
    nf.chave ? `chave ${nf.chave}` : null,
  ].filter(Boolean) as string[];
  const texto = [partes.join(' · '), extra?.trim() || null].filter(Boolean).join(' · ');
  return texto ? texto.slice(0, 255) : null;
};
