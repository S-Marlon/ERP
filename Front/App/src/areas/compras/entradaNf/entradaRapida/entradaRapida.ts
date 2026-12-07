// Entrada rápida para Patrimônio e Almoxarifado: nesses dois casos SKU, família e preço não importam; os dados da nota
// bastam. As linhas sem vínculo viram itens novos (ativo ou consumo) com a descrição da nota e o SKU sequencial gerado
// na aprovação; o operador só confere o item e a quantidade. Linha já vinculada a item de patrimônio/consumo só confere;
// linha vinculada a produto de venda fica de fora (confere na lista normal).
import { foraDaVenda, linhaItemNovo, linhaSemVinculo } from '../edicaoLote';

export type DestinoRapido = 'PATRIMONIO' | 'ALMOXARIFADO';
export type SituacaoLinhaRapida = 'NOVO' | 'CADASTRADO' | 'PRODUTO_VENDA';

export interface EscolhaLinha { destino: DestinoRapido; recebida: number; conferido: boolean }

export const tipoDoDestinoRapido = (d: DestinoRapido) => (d === 'PATRIMONIO' ? 'ATIVO' : 'CONSUMO');
export const destinoDoTipo = (tipo: unknown): DestinoRapido | null => {
  const t = String(tipo || '').toUpperCase();
  return t === 'ATIVO' ? 'PATRIMONIO' : t === 'CONSUMO' || t === 'INSUMO' ? 'ALMOXARIFADO' : null;
};

/** NOVO = sem vínculo ou item novo da nota (dá para cadastrar/recadastrar); CADASTRADO = item do catálogo fora da venda. */
export const situacaoDaLinha = (item: any): SituacaoLinhaRapida => {
  if (linhaSemVinculo(item) || linhaItemNovo(item)) return 'NOVO';
  return foraDaVenda(item.tipoRecurso) ? 'CADASTRADO' : 'PRODUTO_VENDA';
};

/** Escolha inicial de cada linha que entra na entrada rápida. */
export const escolhasIniciais = (itens: any[], destinoPadrao: DestinoRapido): Record<string, EscolhaLinha> =>
  Object.fromEntries(itens.filter(i => situacaoDaLinha(i) !== 'PRODUTO_VENDA').map(i => [String(i.tempId), {
    destino: destinoDoTipo(i.tipoRecurso) || destinoPadrao,
    recebida: Number(i.receivedQuantity ?? i.quantidade) || 0,
    conferido: true,
  }]));

/** Cadastro da linha como item novo do tipo (injetado: cadastro rápido com os dados da nota). */
export type Cadastrar = (item: any, tipo: 'ATIVO' | 'CONSUMO') => Record<string, unknown>;

/** Precisa (re)cadastrar: sem vínculo, ou item novo com outro tipo. */
const precisaCadastrar = (item: any, tipo: string) =>
  linhaSemVinculo(item) || (linhaItemNovo(item) && String(item.mapeamento?.draftIdentity?.tipo_recurso || '').toUpperCase() !== tipo);

/**
 * Pré-definição da fila: as linhas sem vínculo já entram cadastradas como ativo/consumo (não confere nada:
 * o operador confere na entrada rápida). Linhas vinculadas não mudam.
 */
export const aplicarDestinoNasLinhas = (itens: any[], destino: DestinoRapido, cadastrar: Cadastrar) => {
  const tipo = tipoDoDestinoRapido(destino);
  let aplicadas = 0;
  const novos = itens.map(item => {
    if (!linhaSemVinculo(item)) return item;
    aplicadas++;
    const comTipo = { ...item, tipoRecurso: tipo, destinos: null };
    return { ...comTipo, ...cadastrar(comTipo, tipo) };
  });
  return { itens: novos, aplicadas };
};

/** Aplica a conferência rápida: tipo/cadastro, quantidade recebida e conferido, numa gravação só. */
export const aplicarEntradaRapida = (itens: any[], escolhas: Record<string, EscolhaLinha>, cadastrar: Cadastrar) => {
  const changed: any[] = [];
  const novos = itens.map(item => {
    const e = escolhas[String(item.tempId)];
    const situacao = situacaoDaLinha(item);
    if (!e || situacao === 'PRODUTO_VENDA') return item;
    const tipo = tipoDoDestinoRapido(e.destino);
    let next = { ...item };
    if (situacao === 'NOVO' && precisaCadastrar(item, tipo)) {
      next = { ...next, tipoRecurso: tipo, destinos: null };
      next = { ...next, ...cadastrar(next, tipo) };
    }
    const recebida = Math.max(0, Number(e.recebida) || 0);
    next = { ...next, receivedQuantity: recebida, difference: Number((recebida - (Number(item.quantidade) || 0)).toFixed(4)), isConfirmed: e.conferido };
    const mudou = ['tipoRecurso', 'mapeamento', 'receivedQuantity', 'isConfirmed'].some(k => next[k] !== item[k]);
    if (!mudou) return item;
    changed.push(next);
    return next;
  });
  return { itens: novos, changed };
};

/** Quantas linhas entram na entrada rápida e quantas ficam de fora (produto de venda). */
export const contarLinhas = (itens: any[]) => ({
  rapidas: itens.filter(i => situacaoDaLinha(i) !== 'PRODUTO_VENDA').length,
  produtoVenda: itens.filter(i => situacaoDaLinha(i) === 'PRODUTO_VENDA').length,
});
