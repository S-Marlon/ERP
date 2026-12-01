// Preço profissional no carrinho (mesma conta do backend: areas/vendas/gruposPreco/gruposPreco.ts): o cliente de um
// grupo de preço leva os itens das regras com desconto sobre o preço de tabela, nunca abaixo do piso de margem.

export interface GrupoPrecoLinha {
  nome: string;              // nome do grupo (ex.: Bicicletaria)
  desconto: number;          // 0,30 = 30%
  aplicaAtacado: boolean;
  pisoBase: number | null;   // menor preço por unidade base (custo x markup mínimo x taxa)
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Preço da linha para o grupo; null quando o grupo não muda o preço. `fator` = unidade da linha -> base. */
export const precoComGrupo = (precoTabela: number, atacado: boolean, grupo: GrupoPrecoLinha | null | undefined, fator = 1): number | null => {
  if (!grupo || !(precoTabela > 0) || !(grupo.desconto > 0)) return null;
  if (atacado && !grupo.aplicaAtacado) return null;
  let preco = r2(precoTabela * (1 - grupo.desconto));
  const piso = grupo.pisoBase && grupo.pisoBase > 0 ? r2(grupo.pisoBase * (fator || 1)) : null;
  if (piso !== null && preco < piso) preco = piso;
  return preco >= precoTabela - 0.005 ? null : preco;
};
