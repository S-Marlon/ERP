// Backup do banco: chamadas ao backend (o backup roda no computador onde o backend está ligado).
import { json, pedir } from '../../../shared/api/cliente';
import { operadorAtual } from '../../vendas/caixa/caixaApi';

const API = '/api/sistema/backup';

export interface UltimoBackup { quando: string; dias: number; computador: string; operador: string; tamanho: string }
export interface SituacaoBackup {
  pasta: string; computador: string; emAndamento: boolean; registroNoBanco: boolean; diasAviso: number; diasGuardados: number;
  ultimo: UltimoBackup | null;
  arquivos: Array<{ nome: string; quando: string; tamanho: string }>;
}
export interface ResultadoBackup {
  arquivo: string; pasta: string; tamanho: string; tabelas: number; linhas: number; views: number; triggers: number; rotinas: number;
  avisos: string[]; fotosCopiadas: number; apagados: number; segundos: number;
}

export const backupApi = {
  situacao: () => pedir<SituacaoBackup>(API, undefined, 'Erro ao consultar o backup.'),
  fazer: () => pedir<ResultadoBackup>(API, json('POST', { operador: operadorAtual() }), 'Erro ao fazer o backup.'),
  abrirPasta: () => pedir(`${API}/abrir-pasta`, json('POST'), 'Erro ao abrir a pasta.'),
};
