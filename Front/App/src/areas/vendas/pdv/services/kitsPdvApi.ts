// Opções do kit configurável para a tela de escolha do PDV (/api/catalogo/kits/:id/opcoes).
import { API_URL } from '../../../../shared/api/config';
import type { PosicaoKit } from '../utils/kitPdv';
import { pedir } from '../../../../shared/api/cliente';

export const opcoesDoKit = async (idKit: number): Promise<PosicaoKit[]> => {
  return pedir<PosicaoKit[]>(`${API_URL}/api/catalogo/kits/${idKit}/opcoes?tenant_id=1`, undefined, 'Erro ao carregar as opções do kit.');
};
