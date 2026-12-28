// Kit de tela do núcleo: regras puras (sem React). Ver Tela.tsx e a regra KIT_DE_TELA em docs/conformidade/regras.md.
import type { ItemMenu } from '../../../app/layout/menuRotas';

export type EstadoNumero = '' | 'ok' | 'ruim' | 'alerta';

export interface NumeroTela {
  chave: string;
  rotulo: string;
  valor: string;
  /** Linha pequena embaixo do valor (ex.: "a receber no total: R$ 1.200"). */
  det?: string;
  /** Cor do detalhe: ok = verde, ruim = vermelho, alerta = laranja. */
  estado?: EstadoNumero;
  /** Número que filtra a tela: fica marcado quando é o filtro escolhido. */
  ativo?: boolean;
  dica?: string;
  onClick?: () => void;
}

/** Colunas dos números na faixa: um por coluna até 5 (com 6 ou mais, quebram em linhas de 4 ou 3). */
export const colunasDosNumeros = (qtd: number) => {
  if (qtd <= 0) return 1;
  if (qtd <= 5) return qtd;
  return qtd % 4 === 0 || qtd % 3 !== 0 ? 4 : 3;
};

/** Estado do detalhe pelo sinal do valor: negativo = ruim, positivo = ok, zero = neutro. */
export const estadoPeloSinal = (v: number, positivoEhBom = true): EstadoNumero => {
  if (Math.round(v * 100) === 0) return '';
  return (v > 0) === positivoEhBom ? 'ok' : 'ruim';
};

/** O grupo da tela no menu (aparece pequeno em cima do título e leva à tela principal do grupo). */
export const grupoDaTela = (achado: { item: ItemMenu; pai?: ItemMenu } | null): { titulo: string; rota: string | null } | null =>
  achado?.pai ? { titulo: achado.pai.label, rota: achado.pai.rota || null } : null;
