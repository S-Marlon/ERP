// Realce do módulo Rolamentos na lista do PDV: 1ª linha primeiro em cada código, com etiqueta (ver ordemLinhasPdv.ts).
// Carrega uma vez a linha das marcas e as subcategorias de rolamento do módulo.
import type { RealcePdv } from '../../registroModulos';
import { rolamentosApi } from './rolamentosApi';
import { ETIQUETAS_LINHA, linhaDoProduto, ordenarPorLinha, ProdutoLinha } from './ordemLinhasPdv';

export const carregarRealceRolamentos = async (): Promise<RealcePdv> => {
  const r = await rolamentosApi.config();
  const subcategorias = new Set(Object.values(r.configuracao.subcategorias || {}).filter(Boolean).map(Number));
  const linhaPorMarca = new Map<string, 1 | 2>(
    r.marcas.filter(m => m.linha).map(m => [String(m.nome).trim().toUpperCase(), m.linha as 1 | 2]));
  const linhaDe = (p: ProdutoLinha) => linhaDoProduto(p, subcategorias, linhaPorMarca);
  return {
    ordenar: lista => ordenarPorLinha(lista, linhaDe),
    etiqueta: p => {
      const l = linhaDe(p);
      return l ? { ...ETIQUETAS_LINHA[l] } : null;
    },
  };
};
