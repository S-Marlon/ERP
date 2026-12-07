// Padrão das tabelas do sistema: paginação pela preferência (Configurações › Preferências do Sistema › Tabelas) e
// ordenação das colunas (texto em ordem alfabética do português, número, data; vazio sempre no fim).
// Checklist: docs/conformidade/regras.md (TABELA_PAGINACAO_DO_SISTEMA, TABELA_ORDENAVEL).
import type { PosicaoPaginacao, PreferenciasTabelas } from '../configuracoes/configuracoes';

export const OPCOES_ITENS_POR_PAGINA = [10, 20, 50, 100, 200];

export const POSICOES_PAGINACAO: Record<PosicaoPaginacao, string> = {
  INFERIOR: 'Só embaixo',
  AMBAS: 'Em cima e embaixo',
  SUPERIOR: 'Só em cima',
};

type Posicao = 'topRight' | 'bottomRight';
const POSICAO_ANTD: Record<PosicaoPaginacao, Posicao[]> = {
  INFERIOR: ['bottomRight'],
  AMBAS: ['topRight', 'bottomRight'],
  SUPERIOR: ['topRight'],
};

export interface PaginacaoTabela {
  position: Posicao[];
  defaultPageSize: number;
  showSizeChanger: boolean;
  pageSizeOptions: number[];
  hideOnSinglePage: boolean;
  showTotal?: (total: number, faixa: [number, number]) => string;
}

/** Texto do total: "1–50 de 312". */
export const textoTotal = (total: number, [de, ate]: [number, number]) =>
  `${de.toLocaleString('pt-BR')}–${ate.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`;

/**
 * Paginação da tabela pela preferência do sistema. itensPorPagina: o padrão do sistema; a tela pode pedir outro
 * (ex.: lista curta num modal), e ele entra nas opções de tamanho.
 */
export const paginacaoDaTabela = (pref: PreferenciasTabelas, itensPorPagina: number, opcoes: { itensPorPagina?: number } = {}): PaginacaoTabela => {
  const tamanho = Number(opcoes.itensPorPagina) > 0 ? Number(opcoes.itensPorPagina) : Number(itensPorPagina) > 0 ? Number(itensPorPagina) : 50;
  return {
    position: POSICAO_ANTD[pref.posicaoPaginacao] || POSICAO_ANTD.INFERIOR,
    defaultPageSize: tamanho,
    showSizeChanger: pref.trocarItensPorPagina,
    pageSizeOptions: [...new Set([...OPCOES_ITENS_POR_PAGINA, tamanho])].sort((a, b) => a - b),
    hideOnSinglePage: pref.esconderComUmaPagina,
    ...(pref.mostrarTotal ? { showTotal: textoTotal } : {}),
  };
};

// ---------------------------------------------------------------- ordenação das colunas

const vazio = (v: unknown) => v === null || v === undefined || v === '';
/** Vazio vai para o fim nas duas direções da ordenação do antd (que só inverte o sinal). */
const comVazioNoFim = (a: unknown, b: unknown, comparar: () => number, ordem?: 'ascend' | 'descend' | null) => {
  if (vazio(a) && vazio(b)) return 0;
  const fim = ordem === 'descend' ? -1 : 1;
  if (vazio(a)) return fim;
  if (vazio(b)) return -fim;
  return comparar();
};

const colator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** Ordena por texto (acentos e maiúsculas não importam; "Item 2" antes de "Item 10"). */
export const ordenarTexto = <T,>(valor: (linha: T) => unknown) =>
  (a: T, b: T, ordem?: 'ascend' | 'descend' | null) =>
    comVazioNoFim(valor(a), valor(b), () => colator.compare(String(valor(a)), String(valor(b))), ordem);

/** Ordena por número (texto numérico também serve). */
export const ordenarNumero = <T,>(valor: (linha: T) => unknown) =>
  (a: T, b: T, ordem?: 'ascend' | 'descend' | null) =>
    comVazioNoFim(valor(a), valor(b), () => Number(valor(a)) - Number(valor(b)), ordem);

/** Ordena por data (AAAA-MM-DD, ISO ou Date). */
export const ordenarData = <T,>(valor: (linha: T) => unknown) => {
  const t = (v: unknown) => (v instanceof Date ? v.getTime() : new Date(String(v).length === 10 ? `${v}T12:00:00` : String(v)).getTime());
  return (a: T, b: T, ordem?: 'ascend' | 'descend' | null) => comVazioNoFim(valor(a), valor(b), () => t(valor(a)) - t(valor(b)), ordem);
};
