// Preço profissional no PDV: grupo de preço do cliente e a regra de cada item do carrinho.
import { API_URL } from '../../../../shared/api/config';
import type { GrupoPrecoLinha } from '../utils/grupoPrecoPdv';

export interface GrupoDoClientePdv {
  grupo: { idGrupo: number; nome: string } | null;
  itens: Record<number, Omit<GrupoPrecoLinha, 'nome'>>;
}

export const buscarGrupoDoCliente = async (idCliente: number, ids: number[]): Promise<GrupoDoClientePdv> => {
  const r = await fetch(`${API_URL}/api/vendas/grupos-preco/cliente/${idCliente}?tenant_id=1&ids=${ids.join(',')}`);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Erro ao carregar o preço profissional do cliente.');
  return d as GrupoDoClientePdv;
};
