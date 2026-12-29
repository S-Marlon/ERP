// Acesso do parceiro (Meus produtos): chamadas ao backend e tipos. O servidor só deixa o usuário do parceiro passar
// aqui e confere que cada item é dele.
import { json, pedir } from '../../../../shared/api/cliente';
import type { PrestacaoContas } from '../consignacaoApi';

const API = '/api/estoque/consignacao/portal';

export interface ParceiroDoPortal { id: number; nome: string; comissaoPct: number }
/** preco: preço de venda (varejo); repasse: o que ele recebe por unidade (preço − comissão); custoCompra: o que ele pagou. */
export interface ProdutoDoParceiro {
  idItem: number; sku: string; nome: string; unidade: string; categoria: string | null; idCategoria: number | null;
  preco: number | null; repasse: number | null; custoCompra: number | null; quantidade: number; naPrateleira: number;
  /** Foto do item (ou da família), como no PDV da loja. */
  foto: string | null;
}
export interface RespostaPortal { parceiro: ParceiroDoPortal; operador: string; itens: ProdutoDoParceiro[] }
export type AcaoAuditoria = 'PRECO' | 'CUSTO' | 'AJUSTE' | 'CONTAGEM' | 'CADASTRO' | 'DADOS' | 'FOTO';
export interface LinhaAuditoria {
  id: number; acao: AcaoAuditoria; idItem: number; sku: string | null; nome: string | null;
  antes: string | null; depois: string | null; observacao: string | null; operador: string; quando: string;
}
/** O que o cadastro de item novo oferece: unidades e categorias da loja, a categoria da linha dele e o próximo SKU. */
export interface CadastroDoParceiro {
  unidades: Array<{ id: number; sigla: string; descricao: string }>;
  categorias: Array<{ id: number; nome: string }>;
  categoriaPadrao: number | null; proximoSku: string;
}
export interface ItemNovoParceiro { nome: string; idCategoria: number | null; idUnidade: number; preco: number | null; custoCompra: number | null; quantidade: number }

const lerComoDataUrl = (arquivo: File) => new Promise<string>((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result));
  leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
  leitor.readAsDataURL(arquivo);
});

export interface AjusteParceiro { idItem: number; tipo?: 'ENTRADA' | 'SAIDA'; quantidade: number }

export const portalApi = {
  carregar: () => pedir<RespostaPortal>(API, undefined, 'Erro ao carregar os seus produtos.'),
  salvarPrecos: (itens: Array<{ idItem: number; preco?: number | null; custoCompra?: number | null }>) =>
    pedir<{ alterados: number; itens: ProdutoDoParceiro[] }>(`${API}/precos`, json('POST', { itens }), 'Erro ao salvar o preço.'),
  ajustar: (motivo: string, contagem: boolean, itens: AjusteParceiro[]) =>
    pedir<{ lancados: number; semDiferenca: number; produtos: ProdutoDoParceiro[] }>(`${API}/ajustes`, json('POST', { motivo, contagem, itens }), 'Erro ao lançar o ajuste.'),
  auditoria: () => pedir<LinhaAuditoria[]>(`${API}/auditoria`, undefined, 'Erro ao carregar o histórico.'),
  cadastro: () => pedir<CadastroDoParceiro>(`${API}/cadastro`, undefined, 'Erro ao carregar o cadastro.'),
  criarItem: (d: ItemNovoParceiro) => pedir<{ idItem: number; sku: string; itens: ProdutoDoParceiro[] }>(`${API}/itens`, json('POST', d), 'Erro ao cadastrar o produto.'),
  salvarDados: (idItem: number, d: { nome: string; idCategoria: number | null }) =>
    pedir<{ itens: ProdutoDoParceiro[] }>(`${API}/itens/${idItem}`, json('PUT', d), 'Erro ao salvar o produto.'),
  /** Foto principal do item (a anterior vai para a galeria). */
  enviarFoto: async (idItem: number, arquivo: File) =>
    pedir<{ success: boolean }>(`${API}/itens/${idItem}/foto`, json('POST', { nome: arquivo.name, conteudo: await lerComoDataUrl(arquivo) }), 'Erro ao enviar a foto.'),
  prestacao: (inicio: string, fim: string) => pedir<PrestacaoContas>(`${API}/prestacao?inicio=${inicio}&fim=${fim}`, undefined, 'Erro ao carregar a prestação de contas.'),
};

export const ROTULO_ACAO: Record<AcaoAuditoria, { rotulo: string; cor: string }> = {
  PRECO: { rotulo: 'Preço', cor: 'blue' }, CUSTO: { rotulo: 'Custo', cor: 'purple' },
  AJUSTE: { rotulo: 'Ajuste', cor: 'orange' }, CONTAGEM: { rotulo: 'Contagem', cor: 'green' },
  CADASTRO: { rotulo: 'Cadastro', cor: 'cyan' }, DADOS: { rotulo: 'Dados', cor: 'geekblue' }, FOTO: { rotulo: 'Foto', cor: 'magenta' },
};
