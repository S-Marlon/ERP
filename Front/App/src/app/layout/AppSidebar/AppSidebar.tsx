import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Menu, Button, Popover, Flex, Typography, Tooltip, Badge } from "antd";
import type { MenuProps } from "antd";
import {
  LeftOutlined,
  RightOutlined,
  SettingOutlined,
  UserOutlined,
  ShopOutlined,
  SlidersOutlined,
  LogoutOutlined,
  BellOutlined,
  QuestionCircleOutlined,
  SafetyCertificateOutlined,
  DesktopOutlined,
  TeamOutlined,
  LockOutlined,
  UnlockOutlined,
  BankOutlined,
} from "@ant-design/icons";
import { ItemMenu, MENU_PRINCIPAL, itemDaRota } from "../menuRotas";
import { menuComModulos } from "../../../modulos/registroModulos";
import { useModulos } from "../../../modulos/modulosStore";
import { useNotificacoes } from "../../../shared/core/notificacoes/NotificacoesContext";
import { filtrarMenu, telaLiberada } from "../../../shared/core/estacao/estacao";
import { estacaoStore, useEstacao } from "../../../shared/core/estacao/estacaoStore";
import { JanelaLiberar } from "../../../shared/core/estacao/LiberarEstacao";
import { MarcaDaEmpresa } from "./MarcaDaEmpresa";
import { useTema } from "../../../shared/core/tema/TemaDaEmpresa";
import { filtrarMenuDoPacote } from "../../../shared/core/empresa/pacotes";
import { useConsignadoDaEmpresa, usePacote, useParceiroDoUsuario, useSoPdv } from "../../../shared/core/usuarios/usuarioStore";
import { useTelasVisiveis } from "../../../shared/core/estacao/telasVisiveis";
import { ROTA_DO_PARCEIRO } from "../../../shared/core/usuarios/usuarios";
import { ShoppingOutlined } from "@ant-design/icons";

const { Text } = Typography;

interface SidebarProps {
  isOpen: boolean;
  toggleSidebar: () => void;
}

// Ctrl/Cmd/Shift + clique: o navegador abre o link em outra aba/janela (como na web)
const cliqueComModificador = (e: React.MouseEvent) => e.ctrlKey || e.metaKey || e.shiftKey;

// Itens viram links de verdade (<a href>), para Ctrl+clique e clique do meio abrirem em nova aba.
// Grupo com tela principal: clicar no nome abre a tela do módulo; a setinha à direita abre/fecha o grupo.
const paraItensAntd = (itens: ItemMenu[], abrirTela: (rota: string) => void): MenuProps['items'] =>
  itens.map(i => {
    const ehGrupo = !!i.children;
    let label: React.ReactNode = i.label;
    if (ehGrupo && i.rota) {
      label = (
        <a href={i.rota} style={{ color: 'inherit', display: 'inline-block', width: '100%' }}
          onClick={e => {
            e.stopPropagation(); // não abre/fecha o grupo
            if (cliqueComModificador(e)) return;
            e.preventDefault();
            abrirTela(i.rota!);
          }}>
          {i.label}
        </a>
      );
    } else if (!ehGrupo) {
      label = (
        <a href={i.key} style={{ color: 'inherit' }}
          onClick={e => {
            // Clique normal segue para o menu (que navega); com modificador fica com o navegador
            if (cliqueComModificador(e)) e.stopPropagation();
            else e.preventDefault();
          }}>
          {i.label}
        </a>
      );
    }
    return { key: i.key, icon: i.icon, label, children: i.children ? paraItensAntd(i.children, abrirTela) : undefined };
  });

export default function AppSidebar({ isOpen, toggleSidebar }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const tema = useTema();

  // Menu com os módulos plugáveis ligados nesta loja; num computador de balcão, só as telas marcadas
  const { ativos } = useModulos();
  const estacao = useEstacao();
  // Telas do computador e, por cima, o cargo só PDV do usuário (aí a senha do balcão não libera mais nada)
  const telas = useTelasVisiveis();
  const soPdv = useSoPdv();
  // Empresa sem loja (pacote SERVICOS): sem vendas, catálogo, estoque e compras
  const pacote = usePacote();
  // Usuário de parceiro de consignação: o menu é só o acesso dele
  const idParceiro = useParceiroDoUsuario();
  // Empresa parceira de consignação numa loja (ex.: JS Poços na Atimang): ganha "Produtos consignados" (os itens dela lá)
  const consignado = useConsignadoDaEmpresa();
  const menu = useMemo(() => {
    if (idParceiro) return [{ key: ROTA_DO_PARCEIRO, label: 'Meus produtos', icon: <ShoppingOutlined /> }] as ItemMenu[];
    const base = filtrarMenu(filtrarMenuDoPacote(menuComModulos(MENU_PRINCIPAL, ativos), pacote), telas);
    return consignado && !soPdv && telas === null
      ? [...base, { key: ROTA_DO_PARCEIRO, label: 'Produtos consignados', icon: <ShoppingOutlined /> } as ItemMenu] : base;
  }, [ativos, telas, pacote, idParceiro, consignado, soPdv]);
  const [liberar, setLiberar] = useState(false);
  const ehBalcao = estacao.config.perfil === 'BALCAO' && !soPdv;
  const ate = estacao.liberadoAte ? new Date(estacao.liberadoAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';

  // Item e grupo da rota atual (sub-rotas também marcam o item certo)
  const atual = useMemo(() => itemDaRota(location.pathname), [location.pathname]);
  const grupoAtual = useMemo(
    () => menu.find(g => g.children?.some(c => c.key === atual?.item.key))?.key,
    [atual, menu]
  );

  // Um grupo aberto por vez: abrir outro fecha o anterior; a navegação abre o grupo da tela atual
  const [abertos, setAbertos] = useState<string[]>(grupoAtual ? [grupoAtual] : []);
  useEffect(() => {
    if (grupoAtual) setAbertos([grupoAtual]);
  }, [grupoAtual]);
  const aoAbrirGrupo = (keys: string[]) => {
    const novo = keys.find(k => !abertos.includes(k));
    setAbertos(novo ? [novo] : keys);
  };

  const items = useMemo(() => paraItensAntd(menu, rota => navigate(rota)), [navigate, menu]);
  const { novas } = useNotificacoes();
  const [configAberto, setConfigAberto] = useState(false);
  const irPara = (rota: string) => { setConfigAberto(false); navigate(rota); };

  const handleMenuClick: MenuProps['onClick'] = (e) => {
    if (e.key.startsWith('grp:')) return;
    // Ctrl+clique fora do texto do item (ex.: no ícone) também abre em nova aba
    const ev = e.domEvent as React.MouseEvent;
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) window.open(e.key, '_blank');
    else navigate(e.key);
  };

  // Configurações (no balcão, só o que ele mostra)
  const ve = (rota: string) => !idParceiro && telaLiberada(rota, telas);
  const configContent = (
    <Flex vertical gap={4} style={{ width: 230, padding: 4 }}>
      <Button type="text" icon={<UserOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/perfil')}>Meu Perfil</Button>
      {ve('/configuracoes/empresa') && <Button type="text" icon={<ShopOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/empresa')}>Dados da Empresa</Button>}
      {ve('/configuracoes/preferencias') && <Button type="text" icon={<SlidersOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/preferencias')}>Preferências do Sistema</Button>}
      {ve('/configuracoes/notificacoes') && <Button type="text" icon={<BellOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/notificacoes')}>
        Notificações {novas.length > 0 && <Badge count={novas.length} size="small" style={{ marginLeft: 6 }} />}
      </Button>}
      {ve('/configuracoes/certificado') && <Button type="text" icon={<SafetyCertificateOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/certificado')}>Certificado digital</Button>}
      {ve('/configuracoes/usuarios') && <Button type="text" icon={<TeamOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/usuarios')}>Usuários</Button>}
      {ve('/configuracoes/empresas') && <Button type="text" icon={<BankOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/empresas')}>Empresas</Button>}
      <Button type="text" icon={<DesktopOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/configuracoes/computador')}>Este computador</Button>
      <Button type="text" icon={<QuestionCircleOutlined />} style={{ justifyContent: 'flex-start' }} onClick={() => irPara('/ajuda')}>Ajuda e Suporte</Button>
      <div style={{ height: 1, background: 'rgba(0, 0, 0, 0.06)', margin: '6px 0' }} />
      <Tooltip title="O sistema ainda não tem login" placement="right">
        <Button type="text" danger disabled icon={<LogoutOutlined />} style={{ justifyContent: 'flex-start' }}>Encerrar Sessão</Button>
      </Tooltip>
    </Flex>
  );

  return (
    <Flex
      vertical
      justify="space-between"
      style={{
        height: '100%',
        color: '#fff',
        overflow: 'hidden',
        background: tema.menu
      }}
    >
      {/* LOGO & TOGGLE */}
      <Flex
        align="center"
        justify={isOpen ? "space-between" : "center"}
        style={{ padding: '12px 16px', minHeight: 50, borderBottom: '1px solid rgba(255, 255, 255, 0.1)' }}
      >
        {isOpen && <MarcaDaEmpresa />}
        <Button type="text" style={{ color: '#fff' }} icon={isOpen ? <LeftOutlined /> : <RightOutlined />} onClick={toggleSidebar} />
      </Flex>

      {/* MENU */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        {isOpen && (
          <div style={{ padding: '12px 16px 4px 16px' }}>
            <Text style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.5px', color: 'rgba(255, 255, 255, 0.6)' }}>
              MENU PRINCIPAL
            </Text>
          </div>
        )}
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={atual ? [atual.item.key] : []}
          openKeys={isOpen ? abertos : undefined}
          onOpenChange={keys => aoAbrirGrupo(keys as string[])}
          items={items}
          onClick={handleMenuClick}
          style={{ borderRight: 0, background: 'transparent' }}
          inlineCollapsed={!isOpen}
        />
      </div>

      {/* CONFIGURAÇÕES */}
      <div style={{ padding: '12px', borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
        {/* Computador de balcão: liberar todas as telas com a senha, ou esconder de novo antes do tempo */}
        {ehBalcao && (
          <Tooltip placement="right" title={estacao.liberadoAte
            ? `Telas liberadas até ${ate}. Clique para esconder agora.`
            : 'Computador de balcão: mostra só as telas de venda. Clique para liberar com a senha de autorização.'}>
            <Button type="text" icon={estacao.liberadoAte ? <UnlockOutlined /> : <LockOutlined />}
              onClick={() => (estacao.liberadoAte ? estacaoStore.bloquear() : setLiberar(true))}
              style={{ width: '100%', color: estacao.liberadoAte ? '#ffd666' : 'rgba(255,255,255,0.75)', justifyContent: isOpen ? 'flex-start' : 'center' }}>
              {isOpen && <span style={{ marginLeft: 8 }}>{estacao.liberadoAte ? `Liberado até ${ate}` : (estacao.config.nome || 'Balcão')}</span>}
            </Button>
          </Tooltip>
        )}
        <JanelaLiberar aberta={liberar} onFechar={() => setLiberar(false)} />
        <Popover content={configContent} trigger="click" placement="rightBottom" open={configAberto} onOpenChange={setConfigAberto}>
          <Button
            type="text"
            icon={<SettingOutlined />}
            style={{ width: '100%', color: '#fff', justifyContent: isOpen ? 'flex-start' : 'center' }}
          >
            {isOpen && <span style={{ marginLeft: 8 }}>Configurações</span>}
          </Button>
        </Popover>
      </div>
    </Flex>
  );
}

