// Módulos plugáveis do front: telas, itens de menu e pontos de extensão (ex.: botão no PDV).
// Cada módulo vive em src/modulos/<area>/<assunto>. O restante do sistema só conhece este registro.
// Para remover um módulo: tirar a pasta e a entrada dele em MODULOS_FRONT.
import React, { lazy } from 'react';
import type { ItemMenu } from '../app/layout/menuRotas';
import type { MappingPayload } from '../areas/compras/entradaNf/itens/ProductMappingModal';
import { itensMenuPocos } from './hidraulica/pocos/secoesPocos';
import { AimOutlined, CarOutlined, ShopOutlined, ToolOutlined } from '@ant-design/icons';
import type { CartaoInicio } from '../areas/inicio/kitCartaoInicio';

const MontagensPagina = lazy(() => import('./hidraulica/montagens/MontagensPagina'));
const MontagemPdv = lazy(() => import('./hidraulica/montagens/MontagemPdv'));
const RolamentosConfig = lazy(() => import('./transmissao/rolamentos/RolamentosConfig'));
const RolamentosEntrada = lazy(() => import('./transmissao/rolamentos/RolamentosEntrada'));
const RolamentoPorMedida = lazy(() => import('./transmissao/rolamentos/RolamentoPorMedida'));
const RolamentosPrecos = lazy(() => import('./transmissao/rolamentos/RolamentosPrecos'));
const RelatorioPocoPage = lazy(() => import('./hidraulica/pocos/RelatorioPocoPage'));
const ObrasPocosPagina = lazy(() => import('./hidraulica/pocos/ObrasPocosPagina'));
const FinanceiroPocos = lazy(() => import('./hidraulica/pocos/FinanceiroPocos'));
const MercadoLivrePage = lazy(() => import('./ecommerce/mercadolivre/MercadoLivrePage'));
const FrotaPagina = lazy(() => import('./logistica/frota/FrotaPagina'));
// Cartões da tela Início (carregam só quando o Início mostra)
const CartaoInicioPocos = lazy(() => import('./hidraulica/pocos/CartaoInicioPocos'));
const CartaoInicioFrota = lazy(() => import('./logistica/frota/CartaoInicioFrota'));
const CartaoInicioMontagens = lazy(() => import('./hidraulica/montagens/CartaoInicioMontagens'));
const CartaoInicioMercadoLivre = lazy(() => import('./ecommerce/mercadolivre/CartaoInicioMercadoLivre'));

/** O que o PDV entrega a um botão de módulo (o módulo não acessa o carrinho de outro jeito). */
export interface PdvExtensaoProps {
  // Acrescenta (ou substitui) linhas no carrinho; precoFixo congela o preço da linha (ex.: preço combinado na OS)
  adicionarItens: (
    linhas: Array<{ idItem: number; nome: string; quantidade: number; idUnidade: number | null; unidadeBase?: boolean; precoFixo?: number }>,
    opcoes?: { substituir?: boolean }
  ) => Promise<string[]>;
  clienteId: number | null;
  cliente: string;
  // Cliente do cadastro (ou só o nome, sem cadastro)
  definirCliente: (c: { id: number; nome: string } | null, nomeLivre?: string) => void;
  // Liga a venda a algo do módulo: os sinais dessa origem aparecem no pagamento e uma faixa avisa no PDV
  vincularOrigem: (o: { origem: string; idOrigem: number; rotulo: string } | null) => void;
}

/** O que a entrada de NF entrega a um botão de módulo: as linhas da nota e como vincular/cadastrar nelas. */
export interface LinhaEntradaNf {
  tempId: string | number;
  nItem?: number;
  descricao: string;
  sku?: string;                 // código do produto no fornecedor (cProd)
  ean?: string;
  unidade?: string;
  quantidade?: number;
  valorUnitario?: number;       // custo final por unidade da nota
  tipoRecurso?: string;
  mapeamento?: MappingPayload | null;
  produtoIdSistema?: number | null;
}
export interface EntradaNfExtensaoProps {
  linhas: LinhaEntradaNf[];
  // Aplica o mapeamento (vínculo a item existente ou item novo) nas linhas; elas voltam para conferência
  aplicarMapeamentos: (lista: Array<{ tempId: string | number; mapping: MappingPayload }>) => void;
  readOnly?: boolean;
}

/** Produto como a lista do PDV mostra (o que o módulo olha para realçar). */
export interface ProdutoRealce { id: number; name: string; sku?: string; brand?: string; categoryId?: number | null }
export interface EtiquetaRealce { texto: string; cor: string; dica?: string }
/**
 * Realce de produtos na lista do PDV: o módulo reordena a página (ex.: 1ª linha antes da 2ª no mesmo código) e põe
 * uma etiqueta. Carregado uma vez quando o PDV abre; módulo desligado não realça nada.
 */
export interface RealcePdv {
  ordenar: <T extends ProdutoRealce>(lista: T[]) => T[];
  etiqueta: (p: ProdutoRealce) => EtiquetaRealce | null;
}

export interface ModuloFront {
  codigo: string;                                         // igual a sistema_modulos.codigo
  menu: Array<{ grupo: string; itens: ItemMenu[] }>;      // grupo do menu principal (ex.: grp:vendas)
  rotas: Array<{ path: string; element: React.ReactNode }>;
  pdv?: Array<React.ComponentType<PdvExtensaoProps>>;       // botões no cabeçalho do PDV
  entradaNf?: Array<React.ComponentType<EntradaNfExtensaoProps>>; // botões na conferência da nota de entrada
  pdvRealce?: () => Promise<RealcePdv>;                    // ordem e etiqueta dos produtos na lista do PDV
  relatorios?: Array<{ categoria: string; titulo: string; descricao: string; path: string }>; // atalhos na Central de Relatórios
  inicio?: CartaoInicio[];                                 // cartões na tela Início (o usuário escolhe, ordena e destaca)
}

export const MODULOS_FRONT: ModuloFront[] = [
  {
    codigo: 'HIDRAULICA_MONTAGENS',
    menu: [{ grupo: 'grp:vendas', itens: [{ key: '/modulos/hidraulica/montagens', label: 'Montagens (OS)' }] }],
    rotas: [{ path: '/modulos/hidraulica/montagens', element: <MontagensPagina /> }],
    pdv: [MontagemPdv],
    inicio: [{ id: 'MONTAGENS', titulo: 'Montagens (OS)', descricao: 'OS em andamento, prontas para entregar e com a previsão vencida.',
      icone: <ToolOutlined />, rota: '/modulos/hidraulica/montagens', ordem: 40, tamanho: 'NORMAL', Componente: CartaoInicioMontagens }],
  },
  {
    codigo: 'TRANSMISSAO_ROLAMENTOS',
    menu: [{ grupo: 'grp:compras', itens: [
      { key: '/modulos/transmissao/rolamentos', label: 'Rolamentos' },
      { key: '/modulos/transmissao/rolamentos/precos', label: 'Rolamentos: 1ª x 2ª linha' },
    ] }],
    rotas: [
      { path: '/modulos/transmissao/rolamentos', element: <RolamentosConfig /> },
      { path: '/modulos/transmissao/rolamentos/precos', element: <RolamentosPrecos /> },
    ],
    entradaNf: [RolamentosEntrada],
    pdv: [RolamentoPorMedida],
    // 1ª linha primeiro em cada código, com "ofereça primeiro"; a 2ª linha como alternativa
    pdvRealce: () => import('./transmissao/rolamentos/realcePdvRolamentos').then(m => m.carregarRealceRolamentos()),
  },
  {
    codigo: 'HIDRAULICA_POCOS',
    // grupo próprio na barra lateral, com um item por grupo de telas (cada tela tem endereço /modulos/hidraulica/pocos/<secao>)
    // + aba Poços no Financeiro: a receber, recebimentos e resultado das obras (a cobrança continua no módulo)
    menu: [{ grupo: 'grp:pocos', itens: itensMenuPocos() }, { grupo: 'grp:financeiro', itens: [{ key: '/financeiro/pocos', label: 'Poços (obras)' }] }],
    // /relatorios/poco: endereço antigo da tela, mantido para quem tem o link salvo
    rotas: [
      { path: '/modulos/hidraulica/pocos', element: <ObrasPocosPagina /> },
      { path: '/modulos/hidraulica/pocos/:secao', element: <ObrasPocosPagina /> },
      { path: '/relatorios/poco', element: <RelatorioPocoPage /> },
      { path: '/financeiro/pocos', element: <FinanceiroPocos /> },
    ],
    relatorios: [{
      categoria: 'Serviços técnicos e obras', titulo: 'Poços artesianos',
      descricao: 'Relatório técnico completo, cobrança da obra, teste de vazão, garantia e formulário de campo.', path: '/modulos/hidraulica/pocos',
    }],
    // nas empresas de poços abre em destaque, no topo do Início
    inicio: [{ id: 'POCOS', titulo: 'Poços artesianos', descricao: 'O que resolver hoje nas obras, agenda do dia, contatos e cobrança.',
      icone: <AimOutlined />, rota: '/modulos/hidraulica/pocos', ordem: 5, tamanho: 'DESTAQUE', Componente: CartaoInicioPocos }],
  },  {
    codigo: 'ECOMMERCE_MERCADOLIVRE',
    menu: [{ grupo: 'grp:ecommerce', itens: [{ key: '/ecommerce', label: 'Mercado Livre' }] }],
    rotas: [{ path: '/ecommerce', element: <MercadoLivrePage /> }],
    inicio: [{ id: 'MERCADO_LIVRE', titulo: 'Mercado Livre', descricao: 'Pedidos que pedem atenção e o resultado dos últimos 7 dias.',
      icone: <ShopOutlined />, rota: '/ecommerce', ordem: 45, tamanho: 'NORMAL', Componente: CartaoInicioMercadoLivre }],
  },
  {
    codigo: 'LOGISTICA_FROTA',
    menu: [{ grupo: 'grp:frota', itens: [{ key: '/modulos/logistica/frota', label: 'Gestor de frotas' }] }],
    rotas: [{ path: '/modulos/logistica/frota', element: <FrotaPagina /> }],
    inicio: [{ id: 'FROTA', titulo: 'Frota', descricao: 'Veículos em uso, em manutenção e parados.',
      icone: <CarOutlined />, rota: '/modulos/logistica/frota', ordem: 40, tamanho: 'NORMAL', Componente: CartaoInicioFrota }],
  },
];

/** Menu com os itens dos módulos ativos (ou de todos, para títulos e busca). */
export const menuComModulos = (menu: ItemMenu[], ativos: Set<string> | 'todos'): ItemMenu[] => {
  const modulos = MODULOS_FRONT.filter(m => ativos === 'todos' || ativos.has(m.codigo));
  return menu.flatMap(g => {
    const extras = modulos.flatMap(m => m.menu.filter(x => x.grupo === g.key).flatMap(x => x.itens));
    if (extras.length) return [{ ...g, children: [...(g.children || []), ...extras] }];
    // grupo que só existe para módulos (children vazio) some quando nenhum módulo ligado o usa
    return g.children && g.children.length === 0 ? [] : [g];
  });
};

export const rotasDosModulos = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => m.rotas);

export const extensoesPdv = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => m.pdv || []);

export const realcesPdv = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => (m.pdvRealce ? [m.pdvRealce] : []));

export const extensoesEntradaNf = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => m.entradaNf || []);

export const relatoriosDosModulos = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => m.relatorios || []);

export const cartoesInicioDosModulos = (ativos: Set<string>) => MODULOS_FRONT.filter(m => ativos.has(m.codigo)).flatMap(m => m.inicio || []);
