import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { Layout } from "antd";

// Componentes de Layout
import AppSidebar from './layout/AppSidebar/AppSidebar'
import AppHeader from './layout/AppHeader/AppHeader';
import PDVHeader from './layout/AppHeader/PDVHeader';
import Panel from './layout/AppContent/panel';

// Tela inicial (carrega junto, sem espera)
import CentralDoDia from "../areas/inicio/CentralDoDia";

// Caixa, taxa e módulos (usados pelo próprio layout)
import { CaixaPaineis } from '../areas/vendas/caixa/CaixaPainel';
import { carregarTaxaPreco } from '../shared/core/precos/taxaPreco';
import { rotasDosModulos } from '../modulos/registroModulos';
import { useModulos } from '../modulos/modulosStore';

// Perfil deste computador (balcão mostra só algumas telas)
import { itemDaRota } from './layout/menuRotas';
import { telaInicialDoBalcao, telaLiberada } from '../shared/core/estacao/estacao';
import { useTelasVisiveis } from '../shared/core/estacao/telasVisiveis';
import { TelaEscondida } from '../shared/core/estacao/LiberarEstacao';
import { useTema } from '../shared/core/tema/TemaDaEmpresa';
import { telaInicialDoPacote, telaNoPacote } from '../shared/core/empresa/pacotes';
import { TelaForaDoPacote } from '../shared/core/empresa/TelaForaDoPacote';
import { usePacote, useParceiroDoUsuario, useSoPdv } from '../shared/core/usuarios/usuarioStore';
import { ROTA_DO_PARCEIRO } from '../shared/core/usuarios/usuarios';

// Cada tela é um pedaço separado do pacote, baixado só quando o operador abre a tela (a primeira abertura fica
// rápida). Tela nova do núcleo entra aqui; os módulos plugáveis já fazem o mesmo em registroModulos.tsx.
function tela<M extends Record<string, any>>(carregar: () => Promise<M>, nome: keyof M = 'default') {
  return lazy(async () => ({ default: (await carregar())[nome] as ComponentType }));
}
const Estoque = tela(() => import('../areas/estoque/Estoque'));
const AjudaSuporte = tela(() => import('../areas/configuracoes/Configuracoes'), 'AjudaSuporte');
const CentralNotificacoes = tela(() => import('../areas/configuracoes/Configuracoes'), 'CentralNotificacoes');
const DadosDaEmpresa = tela(() => import('../areas/configuracoes/Configuracoes'), 'DadosDaEmpresa');
const MeuPerfil = tela(() => import('../areas/configuracoes/Configuracoes'), 'MeuPerfil');
const PreferenciasSistema = tela(() => import('../areas/configuracoes/Configuracoes'), 'PreferenciasSistema');
const CertificadoDigital = tela(() => import('../areas/configuracoes/CertificadoDigital'));
const EsteComputador = tela(() => import('../areas/configuracoes/EsteComputador'));
const BackupBanco = tela(() => import('../areas/configuracoes/backup/BackupBanco'));
const Empresas = tela(() => import('../areas/configuracoes/empresas/Empresas'));
const Usuarios = tela(() => import('../areas/configuracoes/usuarios/Usuarios'));
const MeusProdutos = tela(() => import('../areas/estoque/consignacao/portal/MeusProdutos'));
const SaldoEstoque = tela(() => import('../areas/estoque/saldo/SaldoEstoque'));
const Movimentacoes = tela(() => import('../areas/estoque/movimentacoes/Movimentacoes'));
const Etiquetagem = tela(() => import('../areas/estoque/etiquetagem/Etiquetagem'));
const InventarioRotativo = tela(() => import('../areas/estoque/inventario/InventarioRotativo'));
const ArmazenagemPagina = tela(() => import('../areas/estoque/armazenagem/ArmazenagemPagina'));
const PatrimonioPagina = tela(() => import('../areas/patrimonio/PatrimonioPagina'));
const Consignacao = tela(() => import('../areas/estoque/consignacao/Consignacao'));
const CurvaAbc = tela(() => import('../areas/estoque/curvaAbc/CurvaAbcPagina'));
const OndeFocar = tela(() => import('../areas/estoque/curvaAbc/OndeFocarPagina'));
const Equivalencias = tela(() => import('../areas/estoque/curvaAbc/EquivalenciasPagina'));
const FundosReposicao = tela(() => import('../areas/financeiro/reservas/FundosReposicao'));
const PDVContent = tela(() => import('../areas/vendas/pdv/PDV'));
const CentralVendas = tela(() => import('../areas/vendas/painel/CentralVendas'));
const VendasDoDia = tela(() => import('../areas/vendas/vendasDoDia/VendasDoDia'));
const CaixasHistorico = tela(() => import('../areas/vendas/caixa/historico/CaixasHistorico'));
const RegrasVenda = tela(() => import('../areas/vendas/regras/RegrasVenda'));
const GruposPreco = tela(() => import('../areas/vendas/gruposPreco/GruposPreco'));
const TaxasPagamento = tela(() => import('../areas/vendas/taxas/taxasPagamento/TaxasPagamento'));
const Orcamentos = tela(() => import('../areas/vendas/orcamentos/Orcamentos'));
const PedidosFaturados = tela(() => import('../areas/vendas/pedidos/PedidosFaturados'));
const NotasFiscais = tela(() => import('../areas/fiscal/notasSaida/NotasFiscais'));
const ModulosSistema = tela(() => import('../modulos/ModulosSistema'));
const NotasEntrada = tela(() => import('../areas/compras/notasEntrada/NotasEntrada'));
const ComprasDashboard = tela(() => import('../areas/compras/ComprasDashboard'));
const CompraInteligente = tela(() => import('../areas/compras/inteligente/CompraInteligente'));
const StockEntryForm = tela(() => import('../areas/compras/entradaNf/StockEntryForm'));
const CatalogManager = tela(() => import('../areas/catalogo/CatalogManager'), 'CatalogManager');
const CategoryManager = tela(() => import('../areas/catalogo/categorias/CategoryManager'), 'CategoryManager');
const GlobalAttributeManager = tela(() => import('../areas/catalogo/atributos/GlobalAttributeManager'), 'GlobalAttributeManager');
const FamilyManager = tela(() => import('../areas/catalogo/familias/FamilyManager'), 'FamilyManager');
const CatalogSku = tela(() => import('../areas/catalogo/skus/CatalogSku'));
const FornecedoresList = tela(() => import('../areas/parceiros/fornecedores/FornecedoresList'));
const RelatoriosPage = tela(() => import('../areas/estoque/relatorios/Relatorios'));
const ParceirosDashboard = tela(() => import('../areas/parceiros/ParceirosDashboard'), 'ParceirosDashboard');
const FuncionariosPage = tela(() => import('../areas/parceiros/FuncionariosPage'));
const MarcasPage = tela(() => import('../areas/catalogo/marcas/MarcasPage'), 'MarcasPage');
const TagsCatalogo = tela(() => import('../areas/catalogo/tags/TagsCatalogo'));
const LogisticaLote = tela(() => import('../areas/catalogo/logistica/LogisticaLote'));
const PendenciasPim = tela(() => import('../areas/catalogo/pendencias/PendenciasPim'));
const ItensDuplicados = tela(() => import('../areas/catalogo/duplicados/ItensDuplicados'));
const UnidadesPage = tela(() => import('../areas/catalogo/unidades/UnidadesPage'));
const KitsPage = tela(() => import('../areas/catalogo/kits/KitsPage'));
const Pedidos = tela(() => import('../areas/clientes/Pedidos'));
const ListaComprasExport = tela(() => import('../areas/compras/ListaComprasExport'));
const LeitorXML = tela(() => import('../areas/compras/entradaNf/xml/LeitorXML'), 'LeitorXML');
const EmissaoFaturado = tela(() => import('../areas/compras/EmissaoFaturado'));
const FinanceiroContasReceber = tela(() => import('../areas/financeiro/FinanceiroContasReceber'), 'FinanceiroContasReceber');
const FinanceiroContasPagar = tela(() => import('../areas/financeiro/pagar/FinanceiroContasPagar'));
const VendasFaturamento = tela(() => import('../areas/financeiro/VendasFaturamento'), 'VendasFaturamento');
const PainelFinanceiro = tela(() => import('../areas/financeiro/painel/PainelFinanceiro'));
const ContasFixas = tela(() => import('../areas/financeiro/pagar/ContasFixas'));
const ResultadoMes = tela(() => import('../areas/financeiro/resultado/ResultadoMes'));
const Clientes = tela(() => import('../areas/parceiros/Clientes'));
const FamilyManagementPanel = tela(() => import('../areas/catalogo/familias/FamilyManagementPanel'));
const ProductPricingModule = tela(() => import('../areas/catalogo/precos/ProductPricingModule'));
const VarejoAtacadoLote = tela(() => import('../areas/catalogo/precos/VarejoAtacadoLote'));
const StockEntryStagingView = tela(() => import('../areas/catalogo/staging/StockEntryStagingView'), 'StockEntryStagingView');

const { Sider, Header } = Layout;

export default function AppLayout() {
  const tema = useTema();
  const location = useLocation();
  // Taxa da maquininha embutida no preço: usada pelas contas de preço do catálogo e da entrada de NF
  useEffect(() => { carregarTaxaPreco(); }, []);
  // Módulos plugáveis ligados nesta loja (rotas e menu)
  const { ativos: modulosAtivos, carregado: modulosCarregados } = useModulos();
  const isPDV = location.pathname.startsWith("/vendas/pdv");
  // Computador de balcão: tela fora das marcadas não abre (o Início leva à primeira tela liberada, de preferência o PDV).
  // Cargo só PDV: em qualquer computador, só o PDV (com o painel do caixa); o servidor também fecha o resto.
  const telas = useTelasVisiveis();
  const soPdv = useSoPdv();
  const escondida = telas !== null && !telaLiberada(itemDaRota(location.pathname)?.item.key ?? null, telas);
  // Empresa sem loja (pacote SERVICOS): telas da loja não abrem e o Início leva à central dela
  const pacote = usePacote();
  const foraDoPacote = !telaNoPacote(location.pathname, pacote);
  const inicialDoPacote = telaInicialDoPacote(pacote, [...modulosAtivos]);
  // Usuário de parceiro de consignação: só o acesso dele (Meus produtos); o servidor também fecha o resto
  const idParceiro = useParceiroDoUsuario();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };
    
  const [isDarkMode, setIsDarkMode] = useState(false);
  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  const headerHeight = 50;

  return (
    <Layout style={{ minHeight: '100vh', width: '100vw' }}>
      {/* Sidebar estruturada com o Ant Design Sider */}
     <Sider 
        collapsible 
        collapsed={!isSidebarOpen} 
        trigger={null}
        width={200}
        collapsedWidth={80}
        style={{ 
          background: tema.menu,
          borderRight: 'none' // Remove qualquer borda lateral padrão do Sider
        }}
      >
        <AppSidebar
          isOpen={isSidebarOpen} 
          toggleSidebar={toggleSidebar} 
        /> 
      </Sider>
      
      {/* Layout direito contendo Header dinâmico e Conteúdo */}
      <Layout>
        <Header style={{ 
          height: headerHeight, 
          padding: '0px 0px', 
          lineHeight: `${headerHeight}px`, 
          background: isDarkMode ? '#1f1f1f' : '#fff',
          borderBottom: isDarkMode ? '1px solid #303030' : '1px solid #f0f0f0' // Borda limpa e sutil opcional no header
        }}>
          {isPDV ? (
            <PDVHeader
              isDarkMode={isDarkMode}
              onThemeToggle={toggleTheme}
            />
          ) : (
            <AppHeader
              title="Sistema ERP"
              headerHeight={headerHeight}
              onThemeToggle={toggleTheme}
              isDarkMode={isDarkMode}
            />
          )}
        </Header>
        {/* Painéis do caixa fora do PDV (no PDV ficam no cabeçalho) */}
        {!isPDV && pacote === 'LOJA' && !idParceiro && <CaixaPaineis />}
        
        <Panel isDarkMode={isDarkMode}  
          >
          <Suspense fallback={<div style={{ padding: 24, color: '#999' }}>Carregando…</div>}>
          {idParceiro ? (
            <Routes>
              <Route path={ROTA_DO_PARCEIRO} element={<MeusProdutos />} />
              <Route path="*" element={<Navigate to={ROTA_DO_PARCEIRO} replace />} />
            </Routes>
          ) : foraDoPacote ? (
            location.pathname === '/'
              ? (modulosCarregados ? <Navigate to={inicialDoPacote} replace /> : <div style={{ padding: 24, color: '#999' }}>Carregando…</div>)
              : <TelaForaDoPacote inicial={inicialDoPacote} />
          ) : escondida ? (
            location.pathname === '/' || soPdv ? <Navigate to={telaInicialDoBalcao(telas!)} replace /> : <TelaEscondida />
          ) : (
          <Routes>
            <Route path="/" element={<CentralDoDia />} />
            {/* empresa parceira de consignação (ex.: JS Poços): os itens dela na loja; o servidor recusa quem não é */}
            <Route path={ROTA_DO_PARCEIRO} element={<MeusProdutos />} />
            <Route path="/pedidos" element={<Pedidos />} />

            <Route path="/financeiro" element={<FinanceiroContasReceber />} />
            <Route path="/financeiro/pagar" element={<FinanceiroContasPagar />} />
            <Route path="/financeiro/fundos" element={<FundosReposicao />} />
            <Route path="/financeiro/painel" element={<PainelFinanceiro />} />
            <Route path="/financeiro/contas-fixas" element={<ContasFixas />} />
            <Route path="/financeiro/patrimonio" element={<PatrimonioPagina />} />
            <Route path="/financeiro/resultado" element={<ResultadoMes />} />
            <Route path="/financeiro/faturamento" element={<VendasFaturamento />} />

            <Route path="/parceiros" element={<ParceirosDashboard />} />

            <Route path="/parceiros/fornecedores" element={<FornecedoresList />} />
            <Route path="/parceiros/clientes" element={<Clientes />} />
            <Route path="/parceiros/funcionarios" element={<FuncionariosPage />} />

            <Route path="/vendas" element={<CentralVendas />} />
            <Route path="/vendas/pdv" element={<PDVContent />} />
            <Route path="/vendas/do-dia" element={<VendasDoDia />} />
            <Route path="/vendas/caixas" element={<CaixasHistorico />} />
            <Route path="/vendas/regras" element={<RegrasVenda />} />
            <Route path="/vendas/precos-profissionais" element={<GruposPreco />} />
            <Route path="/vendas/taxas" element={<TaxasPagamento />} />
            <Route path="/vendas/orcamentos" element={<Orcamentos />} />
            <Route path="/vendas/pedidos-faturados" element={<PedidosFaturados />} />
            <Route path="/vendas/notas-fiscais" element={<NotasFiscais />} />
            <Route path="/estoque" element={<Estoque />} />
            <Route path="/estoque/consulta" element={<SaldoEstoque />} />
            <Route path="/estoque/inventario" element={<InventarioRotativo />} />
            <Route path="/estoque/armazenagem" element={<ArmazenagemPagina />} />
            <Route path="/estoque/consignacao" element={<Consignacao />} />
            <Route path="/estoque/curva-abc" element={<CurvaAbc />} />
            <Route path="/estoque/onde-focar" element={<OndeFocar />} />
            <Route path="/estoque/equivalentes" element={<Equivalencias />} />
            <Route path="/estoque/gerenciamento" element={<StockEntryForm />} />
            {/* Notas de entrada agora ficam em Compras (endereço antigo redireciona) */}
            <Route path="/estoque/notas" element={<Navigate to="/compras/notas" replace />} />
            <Route path="/compras/notas" element={<NotasEntrada />} />
            <Route path="/estoque/operacoes" element={<Movimentacoes />} />
            <Route path="/estoque/etiquetagem" element={<Etiquetagem />} />
            <Route path="/catalogo" element={<CatalogManager />} />
            <Route path="/configuracoes/perfil" element={<MeuPerfil />} />
            <Route path="/configuracoes/empresa" element={<DadosDaEmpresa />} />
            <Route path="/configuracoes/preferencias" element={<PreferenciasSistema />} />
            <Route path="/configuracoes/notificacoes" element={<CentralNotificacoes />} />
            <Route path="/configuracoes/modulos" element={<ModulosSistema />} />
            <Route path="/configuracoes/certificado" element={<CertificadoDigital />} />
            <Route path="/configuracoes/computador" element={<EsteComputador />} />
            <Route path="/configuracoes/backup" element={<BackupBanco />} />
            <Route path="/configuracoes/empresas" element={<Empresas />} />
            <Route path="/configuracoes/usuarios" element={<Usuarios />} />
            {rotasDosModulos(modulosAtivos).map(r => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
            <Route path="/ajuda" element={<AjudaSuporte />} />
            <Route path="/catalogo/familias" element={<FamilyManager />} />
            <Route path="/catalogo/familias/test" element={<FamilyManagementPanel />} />
            <Route path="/catalogo/categorias" element={<CategoryManager />} />
            <Route path="/catalogo/atributos" element={<GlobalAttributeManager />} />
            <Route path="/catalogo/gerenciador" element={<CatalogSku />} />
            <Route path="/catalogo/marcas" element={<MarcasPage />} />
            <Route path="/catalogo/tags" element={<TagsCatalogo />} />
            <Route path="/catalogo/logistica" element={<LogisticaLote />} />
            <Route path="/catalogo/unidades" element={<UnidadesPage />} />
            <Route path="/catalogo/kits" element={<KitsPage />} />
            <Route path="/catalogo/pendencias" element={<PendenciasPim />} />
            <Route path="/catalogo/duplicados" element={<ItensDuplicados />} />
            <Route path="/catalogo/preco" element={<ProductPricingModule/>} />
            <Route path="/catalogo/preco/atacado" element={<VarejoAtacadoLote />} />
            <Route path="/compras" element={<ComprasDashboard />} />
            <Route path="/compras/inteligente" element={<CompraInteligente />} />
            <Route path="/compras/ListaCompras" element={<ListaComprasExport />} />
            <Route path="/compras/entrada-nfe" element={<StockEntryForm />} />
            <Route path="/compras/fornecedores" element={<FornecedoresList />} />
            <Route path="/compras/Faturamento" element={<EmissaoFaturado/>} />
            <Route path="/relatorios" element={<RelatoriosPage />} />

            <Route path="/stagings" element={<StockEntryStagingView/>} />

            

            <Route path="*" element={<h2>404 | Página Não Encontrada</h2>} />

            <Route path="/compras/xml" element={< LeitorXML/>} />

          </Routes>
          )}
          </Suspense>
        </Panel>
      </Layout>
    </Layout>
  );
}