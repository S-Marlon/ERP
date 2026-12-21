// Armazenagem: API e tipos. Backend em Backend/src/areas/estoque/armazenagem (regras em armazenagem.ts).
import { API_URL } from '../../../shared/api/config';
import { operadorAtual } from '../../vendas/caixa/caixaApi';
import { pedir as pedirApi } from '../../../shared/api/cliente';

const API = `${API_URL}/api/estoque/armazenagem`;

export type TipoMovel = 'PRATELEIRA' | 'ESTANTE' | 'ANEXO';
export type SituacaoMovel = 'PLANEJADO' | 'MONTADO' | 'DESATIVADO';
export type Conteudo = 'TERMINAIS' | 'ADAPTADORES' | 'MISTO' | 'ROLAMENTOS';
export type Arranjo = 'SERIE' | 'FURO' | 'CODIGO';
export type SituacaoGaveta = 'LIVRE' | 'ITEM' | 'RESERVADA' | 'BLOQUEADA';
export type Forma = 'MACHO' | 'MACHO_90' | 'FEMEA_RETA' | 'FEMEA_45' | 'FEMEA_90' | 'FEMEA_90_COMPACTA'
  | 'FLANGE' | 'FLANGE_45' | 'FLANGE_90' | 'EMENDA' | 'SALVA_VIDA' | 'BANJO'
  | 'RETO' | 'REDUCAO' | 'COTOVELO_90' | 'COTOVELO_45' | 'TEE' | 'TAMPAO' | 'OUTRO';

export interface Movel {
  idMovel: number; nome: string; tipo: TipoMovel; situacao: SituacaoMovel; rosca: string | null; conteudo: Conteudo; exclusivo: boolean;
  ordemFormas: string | null; lugar: string | null; ordem: number; observacao: string | null;
  arranjo: Arranjo | null; series: string | null; porLinha: number | null; porTorre: number | null;   // arranjo e séries: só rolamentos; porLinha: caixas por nível (rolamentos) ou torres por nível (prateleira)
}
export interface MovelResumo extends Movel { gavetas: number; comItem: number; reservadas: number; livres: number; linhas: number }
export interface Recipiente {
  idRecipiente: number; nome: string; tipo: string; larguraMm: number | null; profundidadeMm: number | null; alturaMm: number | null; observacao: string | null; ativo: boolean;
}
export interface Vaga {
  idPosicao: number; idMovel: number; movel: string; linha: number; coluna: number; andar: number; endereco: string; dash: number | null; rotuloDash: string;
  forma: Forma | null; descricao: string; operador: string; desde: string;
}
export interface ItemGaveta {
  idItem: number; sku: string; nome: string; rotulo: string; forma: Forma; tipo: 'TERMINAL' | 'ADAPTADOR' | 'ROLAMENTO'; estoque: number;
  /** foto do item (ou a 1ª da família) para ver rápido no mapa */
  foto?: string | null;
  /** adaptador: macho ou fêmea de cada lado, pelo nome ("M×F", "M×M", "tubo×M") */
  lados?: string;
  idFamilia?: number; versoes?: Array<{ idItem: number; sku: string; estoque: number }>;   // rolamento: caixa por código
}
export interface Gaveta {
  idPosicao?: number; linha: number; coluna: number; andar: number; dash: number | null; forma: Forma | null; situacao: SituacaoGaveta;
  idRecipiente: number | null; recipiente?: string | null; vagaDescricao?: string | null; capacidade?: number | null; item: ItemGaveta | null;
}
export interface Candidato extends ItemGaveta { dash: number | null; outroLugar: string | null }
export interface DetalheMovel { movel: Movel & { formas: Forma[] }; posicoes: Gaveta[]; candidatos: Candidato[]; linhas?: LinhaPlano[] }
export interface LinhaPlano { linha: number; dash: number | null; rotulo: string; capacidade: number | null; usadas: number }
export interface Sobra { idItem: number; nome: string; sku: string; motivo: string }
export interface PlanoMontagem { aplicado: boolean; mudam: number; posicoes: Gaveta[]; fixas: Gaveta[]; linhas: LinhaPlano[]; sobras: Sobra[]; refeitas?: number[] }
export interface Painel { moveis: MovelResumo[]; recipientes: Recipiente[]; vagas: Vaga[] }
export interface LinhaGrade { quantidade: number; idRecipiente: number | null }
/** Modelo de adaptador de uma linha, na ordem que a montagem usa (a lista do dono primeiro). */
export interface ModeloAdaptador { modelo: string; naLista: boolean; itens: number; vagas: number }
export interface ListaModelos { rosca: string; definida: boolean; modelos: ModeloAdaptador[] }

const pedir = <T,>(url: string, init?: RequestInit, erro = 'Erro na armazenagem.') => pedirApi<T>(url, init, erro);
const corpo = (metodo: string, dados: unknown): RequestInit => ({
  method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(dados as object), operador: operadorAtual() }),
});

export const armazenagemApi = {
  painel: () => pedir<Painel>(API),
  modelos: (rosca: string) => pedir<ListaModelos>(`${API}/modelos?rosca=${encodeURIComponent(rosca)}`, undefined, 'Erro ao carregar os modelos.'),
  salvarModelos: (rosca: string, modelos: string[]) => pedir(`${API}/modelos`, corpo('PUT', { rosca, modelos }), 'Erro ao gravar a ordem dos modelos.'),
  movel: (id: number) => pedir<DetalheMovel>(`${API}/moveis/${id}`),
  criarMovel: (m: Partial<Movel> & { grade?: LinhaGrade[] }) => pedir<{ idMovel: number }>(`${API}/moveis`, corpo('POST', m), 'Erro ao criar o móvel.'),
  salvarMovel: (id: number, m: Partial<Movel> & { acrescentarLinhas?: LinhaGrade[] }) => pedir(`${API}/moveis/${id}`, corpo('PUT', m), 'Erro ao salvar o móvel.'),
  excluirMovel: (id: number) => pedir(`${API}/moveis/${id}`, { method: 'DELETE' }, 'Erro ao excluir o móvel.'),
  montar: (id: number, aplicar: boolean) => pedir<PlanoMontagem>(`${API}/moveis/${id}/montar`, corpo('POST', { aplicar }), 'Erro ao montar o móvel.'),
  salvarGaveta: (id: number, g: { linha: number; coluna: number; andar: number; situacao: SituacaoGaveta; idItem?: number | null; idFamilia?: number | null; vagaDescricao?: string; dash?: number | null; forma?: Forma | null; capacidade?: number | null; idRecipiente?: number | null }) =>
    pedir(`${API}/moveis/${id}/gaveta`, corpo('PUT', g), 'Erro ao salvar a gaveta.'),
  excluirGaveta: (idPosicao: number) => pedir(`${API}/gavetas/${idPosicao}`, { method: 'DELETE' }, 'Erro ao excluir a gaveta.'),
  salvarRecipiente: (r: Partial<Recipiente>) =>
    pedir<{ idRecipiente: number }>(r.idRecipiente ? `${API}/recipientes/${r.idRecipiente}` : `${API}/recipientes`, corpo(r.idRecipiente ? 'PUT' : 'POST', r), 'Erro ao salvar o modelo.'),
};
