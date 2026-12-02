// Conferência do poço: cruza a metragem de cada fonte — o contrato da obra, o relatório técnico (o que a obra mediu),
// a ficha do poço, as etapas de perfuração e o perfil geológico da estrutura — e aponta cada divergência com a correção
// sugerida (atualizar a ficha, acrescentar a etapa que falta, cobrar o excedente, abrir a estrutura). Regras puras.

export interface EtapaPerfuracao { de: number; ate: number; diam: number | null; unidade: string }

export interface FontesPoco {
  /** Metros contratados na obra (null fora de uma obra) */
  contratadoM: number | null;
  /** Profundidade do relatório técnico da obra */
  relatorioM: number | null;
  /** Profundidade da ficha do poço */
  pocoM: number | null;
  /** Etapas de perfuração da estrutura do poço */
  perfuracoes: EtapaPerfuracao[];
  /** Até onde vai o perfil geológico (null = sem perfil) */
  perfilAteM: number | null;
  /** Já existe adicional de metro excedente lançado (pendente ou aprovado) */
  excedenteCobrado: boolean;
}

export type Correcao =
  | { tipo: 'ATUALIZAR_POCO'; profundidade: number }
  | { tipo: 'ADICIONAR_PERFURACAO'; de: number; ate: number; diam: number | null; unidade: string }
  | { tipo: 'COBRAR_EXCEDENTE' }
  | { tipo: 'ABRIR_ESTRUTURA' };

export interface Divergencia { codigo: string; gravidade: 'ALTA' | 'MEDIA' | 'BAIXA'; texto: string; correcao: Correcao; botao: string }

const m = (v: number) => `${String(Math.round(v * 100) / 100).replace('.', ',')} m`;
const igual = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** Etapas da estrutura do poço (o formato gravado: perfDe, perfAte, perfDiam, perfDiamUnidade), em ordem. */
export const etapasDaEstrutura = (estrutura: Record<string, any> | null | undefined): EtapaPerfuracao[] =>
  (Array.isArray(estrutura?.perfuracoes) ? estrutura!.perfuracoes : [])
    .map((p: any) => ({ de: Number(p?.perfDe), ate: Number(p?.perfAte), diam: p?.perfDiam === null || p?.perfDiam === undefined || p?.perfDiam === '' ? null : Number(p.perfDiam), unidade: String(p?.perfDiamUnidade ?? '"') }))
    .filter((p: EtapaPerfuracao) => Number.isFinite(p.de) && Number.isFinite(p.ate) && p.ate > p.de)
    .sort((a: EtapaPerfuracao, b: EtapaPerfuracao) => a.de - b.de);

/** Até onde vai o perfil geológico da estrutura. */
export const perfilAte = (estrutura: Record<string, any> | null | undefined) => {
  const fins = (Array.isArray(estrutura?.perfilGeologico) ? estrutura!.perfilGeologico : []).map((g: any) => Number(g?.geoAte)).filter((n: number) => Number.isFinite(n) && n > 0);
  return fins.length ? Math.max(...fins) : null;
};

/**
 * Divergências, da mais grave para a mais leve. A profundidade final é a do relatório (o que a obra mediu); sem
 * relatório, a da ficha do poço.
 */
export const conferirPoco = (f: FontesPoco): Divergencia[] => {
  const lista: Divergencia[] = [];
  const final = f.relatorioM || f.pocoM || null;

  // relatório x ficha do poço: a ficha fica com o que a obra mediu
  if (f.relatorioM && f.pocoM && !igual(f.relatorioM, f.pocoM)) {
    lista.push({ codigo: 'FICHA_DIFERENTE', gravidade: 'MEDIA', texto: `O relatório da obra diz ${m(f.relatorioM)} e a ficha do poço diz ${m(f.pocoM)}.`,
      correcao: { tipo: 'ATUALIZAR_POCO', profundidade: f.relatorioM }, botao: `Atualizar a ficha para ${m(f.relatorioM)}` });
  } else if (f.relatorioM && !f.pocoM) {
    lista.push({ codigo: 'FICHA_SEM_PROFUNDIDADE', gravidade: 'BAIXA', texto: `A ficha do poço está sem profundidade; o relatório diz ${m(f.relatorioM)}.`,
      correcao: { tipo: 'ATUALIZAR_POCO', profundidade: f.relatorioM }, botao: `Gravar ${m(f.relatorioM)} na ficha` });
  }

  // perfurado além do contratado e ainda não cobrado
  if (final && f.contratadoM && final > f.contratadoM + 0.009 && !f.excedenteCobrado) {
    lista.push({ codigo: 'EXCEDENTE_NAO_COBRADO', gravidade: 'ALTA',
      texto: `Perfurado ${m(final)} e o contrato é de ${m(f.contratadoM)}: ${m(final - f.contratadoM)} a mais sem adicional lançado.`,
      correcao: { tipo: 'COBRAR_EXCEDENTE' }, botao: 'Lançar o adicional' });
  }

  // etapas de perfuração x profundidade final
  if (final) {
    const etapas = f.perfuracoes;
    const ultima = etapas[etapas.length - 1];
    const fundo = etapas.length ? Math.max(...etapas.map(e => e.ate)) : 0;
    if (!etapas.length) {
      lista.push({ codigo: 'SEM_ETAPAS', gravidade: 'BAIXA', texto: `A estrutura do poço não tem as etapas de perfuração (o poço tem ${m(final)}).`,
        correcao: { tipo: 'ADICIONAR_PERFURACAO', de: 0, ate: final, diam: null, unidade: '"' }, botao: `Acrescentar etapa de 0 a ${m(final)}` });
    } else if (fundo < final - 0.009) {
      lista.push({ codigo: 'ETAPAS_CURTAS', gravidade: 'MEDIA', texto: `As etapas de perfuração vão até ${m(fundo)}, mas o poço tem ${m(final)}: falta de ${m(fundo)} a ${m(final)}.`,
        correcao: { tipo: 'ADICIONAR_PERFURACAO', de: fundo, ate: final, diam: ultima.diam, unidade: ultima.unidade }, botao: `Acrescentar etapa de ${m(fundo)} a ${m(final)}` });
    } else if (fundo > final + 0.009) {
      lista.push({ codigo: 'ETAPAS_LONGAS', gravidade: 'MEDIA', texto: `As etapas de perfuração chegam a ${m(fundo)}, mais que os ${m(final)} do poço.`,
        correcao: { tipo: 'ATUALIZAR_POCO', profundidade: fundo }, botao: `Usar ${m(fundo)} como profundidade` });
    }
    // buracos e sobreposições entre as etapas
    for (let i = 1; i < etapas.length; i++) {
      const antes = etapas[i - 1], depois = etapas[i];
      if (depois.de > antes.ate + 0.009) {
        lista.push({ codigo: 'ETAPAS_COM_BURACO', gravidade: 'BAIXA', texto: `Entre ${m(antes.ate)} e ${m(depois.de)} não há etapa de perfuração.`, correcao: { tipo: 'ABRIR_ESTRUTURA' }, botao: 'Abrir a estrutura' });
      } else if (depois.de < antes.ate - 0.009) {
        lista.push({ codigo: 'ETAPAS_SOBREPOSTAS', gravidade: 'BAIXA', texto: `As etapas de ${m(antes.de)}–${m(antes.ate)} e ${m(depois.de)}–${m(depois.ate)} se sobrepõem.`, correcao: { tipo: 'ABRIR_ESTRUTURA' }, botao: 'Abrir a estrutura' });
      }
    }
    // perfil geológico curto (não impede nada, só fica incompleto)
    if (f.perfilAteM !== null && f.perfilAteM < final - 0.009) {
      lista.push({ codigo: 'PERFIL_CURTO', gravidade: 'BAIXA', texto: `O perfil geológico vai até ${m(f.perfilAteM)}; o poço tem ${m(final)}.`, correcao: { tipo: 'ABRIR_ESTRUTURA' }, botao: 'Abrir a estrutura' });
    }
  }
  const peso = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
  return lista.sort((a, b) => peso[a.gravidade] - peso[b.gravidade]);
};

/** Estrutura com a etapa nova no fim (o formato gravado do poço). */
export const comEtapaNova = (estrutura: Record<string, any> | null | undefined, c: Extract<Correcao, { tipo: 'ADICIONAR_PERFURACAO' }>): Record<string, any> => {
  const base = { ...(estrutura || {}) };
  const perfuracoes = Array.isArray(base.perfuracoes) ? [...base.perfuracoes] : [];
  perfuracoes.push({ perfDe: c.de, perfAte: c.ate, perfDiam: c.diam, perfDiamUnidade: c.unidade });
  return { ...base, perfuracoes };
};
