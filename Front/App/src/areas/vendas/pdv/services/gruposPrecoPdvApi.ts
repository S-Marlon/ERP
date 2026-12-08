// Preço profissional no PDV: grupo de preço do cliente e a regra de cada item do carrinho.
import { API_URL } from '../../../../shared/api/config';
import type { GrupoPrecoLinha } from '../utils/grupoPrecoPdv';
import { pedir } from '../../../../shared/api/cliente';

export interface GrupoDoClientePdv {
  grupo: { idGrupo: number; nome: string } | null;
  itens: Record<number, Omit<GrupoPrecoLinha, 'nome'>>;
}

export const buscarGrupoDoCliente = async (idCliente: number, ids: number[]): Promise<GrupoDoClientePdv> => {
  return pedir<GrupoDoClientePdv>(`${API_URL}/api/vendas/grupos-preco/cliente/${idCliente}?tenant_id=1&ids=${ids.join(',')}`, undefined,
    'Erro ao carregar o preço profissional do cliente.');
};
