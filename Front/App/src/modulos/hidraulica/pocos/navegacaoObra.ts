// Obra aberta: as partes da obra agrupadas pela fase do trabalho (venda, execução, fechamento) e o estado de cada uma
// para a etapa atual — a da etapa agora, com pendência, feita/disponível ou para depois — e a separação das passagens
// de situação entre o avanço (botão principal) e o resto (voltar, cancelar). Regras puras, com teste.
import type { AcaoPendencia, Gravidade, SituacaoObra } from './obrasApi';
import type { ParteObra } from './navPocos';
import { parteDaSituacao } from './proximoPasso';
import { brl } from '../../../shared/utils/formatar';
import { lerGpsTexto } from './mapaRegional';

export type FaseObra = 'VENDA' | 'EXECUCAO' | 'FECHAMENTO';
export const FASES_OBRA: { fase: FaseObra; titulo: string }[] = [
  { fase: 'VENDA', titulo: 'Venda' }, { fase: 'EXECUCAO', titulo: 'Execução' }, { fase: 'FECHAMENTO', titulo: 'Fechamento' },
];

export const PARTES_OBRA: { parte: ParteObra; titulo: string; fase: FaseObra; dica: string }[] = [
  { parte: 'ORCAMENTO', titulo: 'Orçamento e contrato', fase: 'VENDA', dica: 'Itens, valores, PDF do orçamento e o contrato.' },
  { parte: 'COBRANCA', titulo: 'Sinal e cobrança', fase: 'VENDA', dica: 'Sinal, parcelas do saldo e recebimentos.' },
  { parte: 'RELATORIO', titulo: 'Relatório técnico', fase: 'EXECUCAO', dica: 'Perfuração, revestimento, bomba e teste de vazão (vira a ficha do poço ao concluir).' },
  { parte: 'MATERIAIS', titulo: 'Materiais', fase: 'EXECUCAO', dica: 'Previsto e usado na obra.' },
  { parte: 'PROCESSO', titulo: 'Processo e fotos', fase: 'EXECUCAO', dica: 'Checklist da obra e as fotos de antes, durante e depois.' },
  { parte: 'CUSTOS', titulo: 'Custos e resultado', fase: 'FECHAMENTO', dica: 'O que a obra custou e o lucro.' },
  { parte: 'DOCUMENTOS', titulo: 'Documentos e NFS-e', fase: 'FECHAMENTO', dica: 'Nota de serviço (PDF e XML), contrato assinado, comprovantes, ART.' },
];

/** Em que fase do trabalho está cada situação (cancelada: nenhuma). */
const FASE_DA_SITUACAO: Record<SituacaoObra, FaseObra | null> = {
  ORCAMENTO: 'VENDA', AGUARDANDO_SINAL: 'VENDA', EM_EXECUCAO: 'EXECUCAO', CONCLUIDA: 'FECHAMENTO', CANCELADA: null,
};
const ORDEM_FASE: FaseObra[] = ['VENDA', 'EXECUCAO', 'FECHAMENTO'];

/** Parte que resolve cada pendência da Central (as outras abrem dados, ficha do poço ou do cliente). */
const PARTE_DA_PENDENCIA: Partial<Record<AcaoPendencia, ParteObra>> = { PROCESSO: 'PROCESSO', COBRANCA: 'COBRANCA', MATERIAIS: 'MATERIAIS' };

export type EstadoParte = 'AGORA' | 'PENDENTE' | 'DEPOIS' | 'LIVRE';
export interface ParteNaObra { parte: ParteObra; titulo: string; fase: FaseObra; dica: string; estado: EstadoParte; pendencias: number; gravidade: Gravidade | null }

/**
 * Estado de cada parte para a situação: AGORA = onde está o trabalho da etapa; PENDENTE = tem pendência (com a
 * contagem e a mais grave); DEPOIS = de uma fase que ainda não chegou (dá para abrir e adiantar); LIVRE = o resto.
 */
export const partesDaObra = (situacao: SituacaoObra, pendencias: { gravidade: Gravidade; acao: AcaoPendencia }[]): ParteNaObra[] => {
  const atual = situacao === 'CANCELADA' ? null : parteDaSituacao(situacao);
  const fase = FASE_DA_SITUACAO[situacao];
  const indiceFase = fase ? ORDEM_FASE.indexOf(fase) : -1;
  const peso: Record<Gravidade, number> = { ALTA: 3, MEDIA: 2, BAIXA: 1 };
  return PARTES_OBRA.map(p => {
    const minhas = pendencias.filter(x => PARTE_DA_PENDENCIA[x.acao] === p.parte);
    const gravidade = minhas.length ? minhas.reduce((g, x) => (peso[x.gravidade] > peso[g] ? x.gravidade : g), minhas[0].gravidade) : null;
    const estado: EstadoParte = p.parte === atual ? 'AGORA'
      : minhas.length ? 'PENDENTE'
        : indiceFase >= 0 && ORDEM_FASE.indexOf(p.fase) > indiceFase ? 'DEPOIS' : 'LIVRE';
    return { ...p, estado, pendencias: minhas.length, gravidade };
  });
};

/** Pendências que não são de uma parte (dados da obra, ficha do poço, ficha do cliente): marcam os botões do topo. */
export const pendenciasFora = (pendencias: { acao: AcaoPendencia }[]) => ({
  dados: pendencias.filter(p => p.acao === 'DADOS_OBRA').length,
  poco: pendencias.filter(p => p.acao === 'POCO').length,
  cliente: pendencias.filter(p => p.acao === 'CLIENTE').length,
});

const ORDEM_SITUACAO: SituacaoObra[] = ['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA'];

/**
 * Passagens possíveis separadas: o avanço (a próxima etapa adiante, botão principal) e o resto (voltar uma etapa,
 * cancelar, reabrir), que fica no menu "Mais". Do orçamento, o avanço é aguardar o sinal (ou iniciar, se não houver).
 */
export const separarPassagens = (situacao: SituacaoObra, proximas: SituacaoObra[]) => {
  const daqui = ORDEM_SITUACAO.indexOf(situacao);
  // obra cancelada não "avança": reabrir fica no menu
  if (daqui < 0) return { avancar: null, outras: proximas.filter(s => s !== situacao) };
  const adiante = proximas.filter(s => s !== situacao && s !== 'CANCELADA' && ORDEM_SITUACAO.indexOf(s) > daqui)
    .sort((a, b) => ORDEM_SITUACAO.indexOf(a) - ORDEM_SITUACAO.indexOf(b));
  const avancar = adiante[0] ?? null;
  return { avancar, outras: proximas.filter(s => s !== situacao && s !== avancar) };
};

/** Onde é a obra, do jeito que o operador pensa: "Jardim Primavera · Mairiporã/SP" (o que houver). */
export const localDaObra = (o: { bairro?: string | null; cidade?: string | null; uf?: string | null }) => {
  const cidade = o.cidade ? `${o.cidade}${o.uf ? `/${o.uf}` : ''}` : null;
  return [o.bairro, cidade].filter(Boolean).join(' · ') || null;
};


/**
 * O "metro excedente" é o preço de 1 metro. Bem acima do preço por metro do contrato (3x ou mais) parece o total do
 * excedente digitado no lugar errado (ex.: R$ 16.800 = 60 m × R$ 280): avisa para corrigir.
 */
export const avisoMetroExcedente = (valorContratado: number | null, metrosPrevistos: number | null, valorMetro: number | null) => {
  if (!valorContratado || !metrosPrevistos || !valorMetro) return null;
  const porMetro = valorContratado / metrosPrevistos;
  if (valorMetro < porMetro * 3) return null;
  return `${brl(valorMetro)} por metro parece o total do excedente: o contrato sai a ${brl(Math.round(porMetro * 100) / 100)} por metro. Informe o preço de 1 metro adicional (ex.: R$ 280,00).`;
};

/** Metragem contratada x perfurada (relatório): quanto passou e se o excedente ainda não virou adicional cobrado. */
export const metragemDaObra = (previstos: number | null, perfurados: number | null, temAdicionalExcedente: boolean) => {
  const excedente = previstos && perfurados && perfurados > previstos ? Math.round((perfurados - previstos) * 100) / 100 : 0;
  return { previstos, perfurados, excedente, naoCobrado: excedente > 0 && !temAdicionalExcedente };
};

const vazioRel = (v: unknown) => v === null || v === undefined || String(v).trim() === '';
const numBr = (v: unknown) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export interface LocalEPoco {
  /** "Estrada Municipal, km 4 · Terra Preta" (rua e bairro) */
  endereco: string | null;
  /** "Mairiporã/SP" */
  cidadeUf: string | null;
  cep: string | null;
  gps: { latitude: number; longitude: number } | null;
  /** O que foi digitado no GPS e não deu para ler (avisar para corrigir) */
  gpsInvalido: string | null;
  /** Dados principais do poço que já foram preenchidos no relatório técnico */
  dados: { rotulo: string; valor: string }[];
}

/**
 * Onde é a obra e os dados principais do poço para a página da obra: o relatório técnico manda (é o que vai nos
 * documentos); o que faltar nele vem da obra (bairro, cidade e GPS do poço cadastrado).
 */
export const localEPoco = (
  rel: Record<string, any> | null | undefined,
  obra: { bairro?: string | null; cidade?: string | null; uf?: string | null; latitude?: number | null; longitude?: number | null },
): LocalEPoco => {
  const d = rel || {};
  const t = (v: unknown) => (vazioRel(v) ? null : String(v).trim());
  const bairro = t(d.bairro) ?? obra.bairro ?? null;
  const cidade = t(d.cidade) ?? obra.cidade ?? null;
  const uf = t(d.uf) ?? obra.uf ?? null;
  const gpsTexto = t(d.localizacao);
  const lido = lerGpsTexto(gpsTexto);
  const gps = lido ?? (obra.latitude != null && obra.longitude != null ? { latitude: obra.latitude, longitude: obra.longitude } : null);
  const dados: LocalEPoco['dados'] = [];
  const com = (rotulo: string, v: unknown, sufixo = '', prefixo = '') => { if (!vazioRel(v)) dados.push({ rotulo, valor: `${prefixo}${numBr(v)}${sufixo}` }); };
  com('Profundidade', d.profundidade, ' m');
  com('Diâmetro interno', d.diametroInterno, ` ${d.diamInternoUnidade || '"'}`.replace(' "', '"'));
  com('Vazão', d.vazaoAprox, ' L/h', d.vazaoAproxAproximada ? '~' : '');
  com('Nível estático', d.bombaNivelEstatico, ' m');
  com('Nível dinâmico', d.bombaNivelDinamico, ' m');
  if (t(d.tipoSolo)) dados.push({ rotulo: 'Formação / solo', valor: t(d.tipoSolo)! });
  const bomba = [t(d.bombaMarca), vazioRel(d.bombaProfundidade) ? null : `a ${numBr(d.bombaProfundidade)} m`].filter(Boolean).join(' ');
  if (bomba) dados.push({ rotulo: 'Bomba', valor: bomba });
  return {
    endereco: [t(d.endereco), bairro].filter(Boolean).join(' · ') || null,
    cidadeUf: cidade ? `${cidade}${uf ? `/${uf}` : ''}` : uf,
    cep: t(d.cep),
    gps,
    gpsInvalido: gpsTexto && !lido ? gpsTexto : null,
    dados,
  };
};
