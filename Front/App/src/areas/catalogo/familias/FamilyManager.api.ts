// ==========================================
// FAMILY MANAGER - SERVIÇO DE API (REVISADO)
// ==========================================
import { API_URL } from '../../../shared/api/config';

import { 
  Grupo, 
  AtributoConfig, 
  CategoriaAPIResponse, 
  CreateFamiliaPayload, 
  UpdateFamiliaPayload, 
  GenericFamiliaAPIResponse,
  ItemAssociado 
} from './CatalogManager.types';

const API_BASE_URL = `${API_URL}/api/catalogo`;
const DEFAULT_HEADERS = { 'Content-Type': 'application/json' };

const handleResponse = async <T>(response: Response, defaultError: string): Promise<T> => {
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || errorData.message || defaultError);
  }
  return response.json();
};

export const getCategorias = async (tenantId: number = 1): Promise<CategoriaAPIResponse[]> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/categorias?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });

  const dados = await handleResponse<any[]>(response, 'Erro ao carregar as categorias.');

  return dados.map((cat: any): CategoriaAPIResponse => ({
    id: String(cat.id),
    nome: cat.nome || 'Categoria Sem Nome',
    paiId: (cat.categoria_pai_id || cat.categoriaPaiId) ? String(cat.categoria_pai_id || cat.categoriaPaiId) : null
  }));
};

/**
 * 🔄 GET Famílias de Produtos com Atributos (Integração Total com BD)
 */
export const getFamilies = async (tenantId: number = 1): Promise<Grupo[]> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });

  const familias = await handleResponse<any[]>(response, 'Erro ao carregar as famílias.');

  return familias.map((fam: any): Grupo => ({
    id: String(fam.id),
    nome: fam.nome || 'Família Sem Nome',
    categoriaPai: fam.categoriaPai ? String(fam.categoriaPai) : (fam.categoria_id ? String(fam.categoria_id) : ''),
    categoriaPaiNome: fam.categoriaPaiNome || fam.categoria_pai_nome || '', 
    descricao: fam.descricao || '',
    status: (['ATIVO', 'INATIVO', 'RASCUNHO', 'BLOQUEADO_INCONSISTENCIA'].includes(String(fam.status || '').toUpperCase())
      ? String(fam.status).toUpperCase()
      : 'RASCUNHO') as Grupo['status'],
    margemMinima: fam.margemMinima ?? null,
    margemMaxima: fam.margemMaxima ?? null,
    markupPadrao: fam.markupPadrao ?? null,
    estoqueMinimo: fam.estoqueMinimo ?? null,
    loteMinimo: fam.loteMinimo ?? null,
    curvaAbc: fam.curvaAbc ?? null,
    prioridadeExposicao: fam.prioridadeExposicao ?? null,
    totalItens: Number(fam.totalItens || 0),
    saude: fam.saude,

    unidadeMedidaBase: fam.unidadeMedidaBase || fam.unidade_base || 'PC',
    tipoItem: fam.tipoItem || fam.tipo_item || 'PA', 
    ncmPadrao: fam.ncmPadrao || fam.ncm_padrao || '',
    cestPadrao: fam.cestPadrao || fam.cest_padrao || '',
    siglaSku: fam.siglaSku || fam.sigla_sku || '',
    separadorSku: fam.separadorSku || fam.separador_sku || '-',
    templateSku: fam.templateSku || fam.template_sku || '{SIGLA}{S}{VARIACAO}',
    templateNomeComercial: fam.templateNomeComercial || fam.template_nome || '{FAMILIA}',
    descricaoComercialPadrao: fam.descricaoComercialPadrao || fam.descricao_comercial_padrao || '',
    observacoesPadrao: fam.observacoesPadrao || fam.observacoes_padrao || '',
    cor: fam.cor || '#0050b3',
    imagem: fam.imagem || '',
    
    // Suporte a marca e comportamento com fallbacks
    idMarca: fam.idMarca || fam.id_marca || '',
    nomeMarca: fam.nomeMarca || '',
    marcaComportamento: fam.marcaComportamento || fam.comportamento_marca || fam.comportamentoMarca || 'ficha',

    atributos: Array.isArray(fam.atributos) 
      ? fam.atributos.map((attr: any): AtributoConfig => ({
          id: String(attr.id),
          nome: attr.nome || '',
          codigo: attr.codigo || '',
          classificacao: attr.classificacao || 'ficha', 
          tipoDado: attr.tipoDado || attr.tipo_dado || 'texto',
          opcoesValidas: Array.isArray(attr.opcoes) ? attr.opcoes : (Array.isArray(attr.opcoesValidas) ? attr.opcoesValidas : []),
          separadorSufixo: attr.separadorSufixo || attr.separador_sufixo || 'nenhum',
          sufixo: attr.sufixo || '',
          obrigatorio: Boolean(attr.obrigatorio),
          geraVariacao: Boolean(attr.geraVariacao ?? attr.gera_variacao),
          compoeSku: Boolean(attr.compoeSku ?? attr.compoe_sku),
          ordemSku: Number(attr.ordemSku || attr.ordem_sku || 0),
          exemplos: attr.exemplos || '',
          valorHerdadoDaFamilia: Boolean(attr.valorHerdadoDaFamilia ?? attr.valorHerdadoDoGrupo ?? attr.valor_herdado),
          valorPadraoFamilia: attr.valorPadraoFamilia || attr.valorPadraoGrupo || attr.valor_padrao || '',
          pesquisavel: Boolean(attr.pesquisavel),
          bloqueado: Boolean(attr.bloqueado),
          retransmitir: Boolean(attr.retransmitir),
          estaSendoUtilizado: Boolean(attr.estaSendoUtilizado ?? attr.esta_sendo_utilizado),
          origem: attr.origem || 'locais'
        }))
      : []
  }));
};

export const getGroups = getFamilies;

// ==========================================
// FUNÇÕES DE ESCRITA (CREATE, UPDATE, DELETE)
// ==========================================

export const createFamilia = async (
  arg1: CreateFamiliaPayload | number, 
  arg2: number | CreateFamiliaPayload = 1
): Promise<GenericFamiliaAPIResponse> => {
  let data: CreateFamiliaPayload;
  let tenantId: number;

  if (typeof arg1 === 'number') {
    tenantId = arg1;
    data = arg2 as CreateFamiliaPayload;
  } else {
    data = arg1;
    tenantId = typeof arg2 === 'number' ? arg2 : 1;
  }

  const response = await fetch(`${API_BASE_URL}/cadastros/familias?tenant_id=${tenantId}`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(data),
  });
  return handleResponse<GenericFamiliaAPIResponse>(response, 'Erro ao criar família.');
};

export const updateFamilia = async (
  idFamilia: string, 
  data: UpdateFamiliaPayload, 
  tenantId: number = 1
): Promise<GenericFamiliaAPIResponse> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}?tenant_id=${tenantId}`, {
    method: 'PUT',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(data),
  });
  return handleResponse<GenericFamiliaAPIResponse>(response, 'Erro ao atualizar família.');
};

/** Envia a foto da família (arquivo) e devolve o link novo. */
export const enviarImagemFamilia = async (idFamilia: number, arquivo: File, tenantId: number = 1): Promise<{ imagem: string }> => {
  const conteudo = await new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}/imagem/arquivo?tenant_id=${tenantId}`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ nome: arquivo.name, conteudo }),
  });
  return handleResponse<{ imagem: string }>(response, 'Erro ao enviar a foto da família.');
};

/** Foto da família por link (vazio tira a foto). */
export const definirImagemFamilia = async (idFamilia: number, url: string | null, tenantId: number = 1): Promise<{ imagem: string | null }> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}/imagem?tenant_id=${tenantId}`, {
    method: 'PUT',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ url: url || '' }),
  });
  return handleResponse<{ imagem: string | null }>(response, 'Erro ao salvar a foto da família.');
};

// ---------------------------------------------------------------- galeria da família (a 1ª é a principal-modelo)
/** uso: PRINCIPAL (foto limpa, 1ª das variações sem foto limpa), COMUM (entra em todas), EDITOR (só base do editor). */
export type UsoFotoFamilia = 'PRINCIPAL' | 'COMUM' | 'EDITOR';
export interface FotoFamilia { idFoto: number; nome: string; url: string; ordem: number; uso: UsoFotoFamilia; temModelo: boolean }
const lerArquivo = (arquivo: File) => new Promise<string>((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result));
  leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
  leitor.readAsDataURL(arquivo);
});
const urlFotos = (idFamilia: number, resto = '', tenantId = 1) => `${API_BASE_URL}/cadastros/familias/${idFamilia}/fotos${resto}?tenant_id=${tenantId}`;

export const fotosFamiliaApi = {
  listar: async (idFamilia: number) => handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia)), 'Erro ao ler as fotos da família.'),
  enviar: async (idFamilia: number, arquivo: File, posicao?: number) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia, '/arquivo'), {
      method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify({ nome: arquivo.name, conteudo: await lerArquivo(arquivo), posicao }),
    }), 'Erro ao enviar a foto da família.'),
  link: async (idFamilia: number, url: string) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia), { method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify({ url }) }), 'Erro ao adicionar a foto da família.'),
  /** Leva uma foto do item para a família (mesmo arquivo); posicao 1 = principal-modelo. */
  doItem: async (idFamilia: number, idAnexo: number, posicao?: number) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia, '/do-item'), { method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify({ idAnexo, posicao }) }), 'Erro ao levar a foto para a família.'),
  remover: async (idFamilia: number, idFoto: number) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia, `/${idFoto}`), { method: 'DELETE', headers: DEFAULT_HEADERS }), 'Erro ao tirar a foto da família.'),
  ordenar: async (idFamilia: number, ids: number[]) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}/fotos-ordem?tenant_id=1`, { method: 'PUT', headers: DEFAULT_HEADERS, body: JSON.stringify({ ids }) }), 'Erro ao ordenar as fotos da família.'),
  /** Papel da foto: PRINCIPAL (uma só por família), COMUM ou EDITOR. */
  definirUso: async (idFamilia: number, idFoto: number, uso: UsoFotoFamilia) =>
    handleResponse<{ fotos: FotoFamilia[] }>(await fetch(urlFotos(idFamilia, `/${idFoto}/uso`), { method: 'PUT', headers: DEFAULT_HEADERS, body: JSON.stringify({ uso }) }), 'Erro ao mudar o papel da foto.'),
  /** Modelo do editor de imagem (JSON) guardado numa foto da família. */
  lerModelo: async (idFamilia: number, idFoto: number) =>
    handleResponse<{ modelo: string | null }>(await fetch(urlFotos(idFamilia, `/${idFoto}/modelo`)), 'Erro ao ler o modelo do editor.'),
  /** Itens ativos da família com as fotos limpas e os campos do cadastro (para o editor aplicar nas variações). */
  dadosEditor: async (idFamilia: number) =>
    handleResponse<{
      familia: { id: number; nome: string }; fotos: FotoFamilia[]; variam: string[]; modeloPadrao: string;
      itens: { idItem: number; sku: string; nome: string; foto: string | null; fotos: { url: string; nome: string }[]; campos: { chave: string; nome: string; valor: string }[] }[];
    }>(await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}/editor-imagem?tenant_id=1`), 'Erro ao ler os itens da família.'),
  salvarModelo: async (idFamilia: number, idFoto: number, modelo: string | null) =>
    handleResponse<{ success: boolean }>(await fetch(urlFotos(idFamilia, `/${idFoto}/modelo`), { method: 'PUT', headers: DEFAULT_HEADERS, body: JSON.stringify({ modelo }) }), 'Erro ao guardar o modelo do editor.'),
};

export const deleteFamilia = async (idFamilia: string, tenantId: number = 1): Promise<GenericFamiliaAPIResponse> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}?tenant_id=${tenantId}`, {
    method: 'DELETE',
    headers: DEFAULT_HEADERS,
  });
  return handleResponse<GenericFamiliaAPIResponse>(response, 'Erro ao excluir família.');
};

// Aliases globais em inglês e português para compatibilidade total
export const createFamily = createFamilia;
export const updateFamily = updateFamilia;
export const deleteFamily = deleteFamilia;

// Marcas do cadastro ("Sem Marca" fica de fora: vale como ausência de marca)
export const getMarcasCatalogo = async (tenantId: number = 1): Promise<Array<{ id: string; nome: string }>> => {
  const response = await fetch(`${API_BASE_URL}/marcas?tenant_id=${tenantId}`, { method: 'GET', headers: DEFAULT_HEADERS });
  const dados = await handleResponse<any>(response, 'Erro ao carregar as marcas.');
  const lista: any[] = Array.isArray(dados) ? dados : Array.isArray(dados?.data) ? dados.data : [];
  return lista
    .filter(m => String(m.nome || '').trim().toLowerCase() !== 'sem marca')
    .map(m => ({ id: String(m.id), nome: String(m.nome) }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
};

export const createGroup = createFamilia;
export const updateGroup = updateFamilia;
export const deleteGroup = deleteFamilia;

// ==========================================
// ATRIBUTOS E PRODUTOS
// ==========================================

export const getAtributosDaCategoria = async (idCategoria: string, tenantId: number = 1): Promise<any[]> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/categorias/${idCategoria}/atributos?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });
  return handleResponse<any[]>(response, 'Erro ao carregar atributos da categoria.');
};

export const getAtributosGlobais = async (tenantId: number = 1): Promise<AtributoConfig[]> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/atributos?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });

  const dados = await handleResponse<any[]>(response, 'Erro ao carregar pool de atributos.');

  return dados.map((attr: any): AtributoConfig => ({
    id: String(attr.id),
    nome: attr.nome || '',
    codigo: attr.codigo || '',
    classificacao: attr.classificacao || 'ficha',
    tipoDado: attr.tipoDado || attr.tipo_dado || attr.tipo || 'texto',
    opcoesValidas: Array.isArray(attr.opcoes) ? attr.opcoes : [],
    separadorSufixo: 'nenhum',
    sufixo: attr.sufixo || '',
    obrigatorio: Boolean(attr.obrigatorio),
    geraVariacao: false,
    compoeSku: false,
    ordemSku: 0,
    exemplos: '',
    valorHerdadoDaFamilia: false,
    valorPadraoFamilia: '',
    origem: 'global'
  }));
};

export const getItensDaFamilia = async (familiaId: string, tenantId: number = 1): Promise<ItemAssociado[]> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${familiaId}/produtos?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });

  const dados = await handleResponse<any[]>(response, 'Erro ao carregar itens associados.');

  return dados.map((item: any): ItemAssociado => {
    const idItem = String(item.id ?? item.idItem ?? item.id_item ?? '');
    const nomeProduto = item.nomeComercial || item.nome_comercial || item.nomeItem || item.nomeItemGlobal || item.nome || 'Produto Sem Nome';
    const skuProduto = item.skuCustomizado || item.sku_customizado || item.skuGlobal || item.sku || '';

    return {
      id: idItem,
      idItem: idItem,
      sku: skuProduto,
      nome: nomeProduto,
      nomeItem: nomeProduto,
      valoresAtributos: item.valoresAtributos || item.valores_atributos || {},
      tipoRecurso: item.tipoRecurso || item.tipo_recurso || 'PRODUTO',
      status: item.statusItem || item.status_item || 'ATIVO',
      precoVenda: Number(item.precoVenda || item.preco_venda || 0),
      custoGerencial: Number(item.custoGerencial || item.custo_gerencial || 0),
      margemLucro: Number(item.margemLucro || item.margem_lucro || 0),
      exibirNoPdv: Boolean(item.exibirNoPdv ?? item.exibir_no_pdv),
      podeVenderSemEstoque: Boolean(item.podeVenderSemEstoque ?? item.pode_vender_sem_estoque),
      descricaoComercial: item.descricaoComercial || item.descricao_comercial || ''
    };
  });
};

export const getItensDoGrupo = getItensDaFamilia;

export const getDiagnosticoFormalizacao = async (familiaId: string, tenantId: number = 1): Promise<any> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${familiaId}/formalizacao?tenant_id=${tenantId}`, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
  });
  return handleResponse<any>(response, 'Erro ao diagnosticar a formalização da família.');
};

export const formalizarItensDaFamilia = async (
  familiaId: string,
  itens: Array<{ idItem: string | number; atributos: Record<string, any> }>,
  tenantId: number = 1,
  /** Pendentes: grava os atributos preenchidos e mantém o nome/SKU atuais */
  parcial = false
): Promise<any> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${familiaId}/formalizacao?tenant_id=${tenantId}`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ itens, parcial }),
  });
  return handleResponse<any>(response, 'Erro ao formalizar os itens da família.');
};

/** Sigla da marca (usada por {MARCA:cod} no SKU). */
export const definirSiglaMarca = async (idMarca: number, codigo: string, tenantId = 1) => {
  const response = await fetch(`${API_BASE_URL}/marcas/${idMarca}/sigla?tenant_id=${tenantId}`, {
    method: 'PUT',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ codigo }),
  });
  return handleResponse<{ success: boolean; codigo: string }>(response, 'Erro ao salvar a sigla da marca.');
};

/** Acrescenta uma opção à lista do atributo (ex.: bitola que faltava). Devolve as opções ativas. */
export const adicionarOpcaoAtributo = async (idAtributo: string | number, valor: string, codigo?: string, tenantId = 1) => {
  const response = await fetch(`${API_BASE_URL}/atributos-globais/${idAtributo}/opcoes?tenant_id=${tenantId}`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ valor, codigo }),
  });
  return handleResponse<{ success: boolean; opcoes: Array<{ valor: string; codigo: string }> }>(response, 'Erro ao acrescentar a opção.');
};
// Incluir / tirar itens da família. Itens de outra família só mudam com mover = true.
export const vincularItensFamilia = async (
  idFamilia: string | number, ids: number[], acao: 'adicionar' | 'remover', mover = false, tenantId = 1
): Promise<{ alterados: number; emOutraFamilia: Array<{ idItem: number; sku: string; familia: string }> }> => {
  const response = await fetch(`${API_BASE_URL}/cadastros/familias/${idFamilia}/itens?tenant_id=${tenantId}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, acao, mover }),
  });
  const dados = await response.json().catch(() => ({}));
  if (response.status === 404 && !dados.error) throw new Error('Rota não encontrada: reinicie o backend.');
  if (!response.ok) throw new Error(dados.error || 'Erro ao alterar os itens da família.');
  return dados;
};
