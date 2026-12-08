// Dono da mercadoria da nota de entrada (nossa ou de um parceiro de consignação).
import { json, pedir } from '../../../../shared/api/cliente';

const API = '/api/compras/lotes';

export interface DonoNota {
  idParceiro: number | null; parceiro: string | null; editavel: boolean;
  parceiros: Array<{ id: number; nome: string; ativo: boolean }>;
  sugestao: { idParceiro: number; motivo: string } | null;
}

export const donoNotaApi = {
  carregar: (loteId: number) => pedir<DonoNota>(`${API}/${loteId}/dono`, undefined, 'Erro ao carregar o dono da nota.'),
  definir: (loteId: number, idParceiro: number | null) =>
    pedir<unknown>(`${API}/${loteId}/dono`, json('PUT', { idParceiro }), 'Erro ao definir o dono da nota.'),
};
