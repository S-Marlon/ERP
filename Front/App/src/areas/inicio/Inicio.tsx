// Tela Início (/) de todas as empresas: cartões do núcleo e dos módulos ligados, que cada usuário escolhe, ordena e
// destaca (Personalizar). O ADM grava o padrão da empresa; quem não personalizou vê esse padrão. A central do dia da
// loja virou o cartão "Tarefas do dia" (tela completa em /inicio/tarefas). Regras puras em layoutInicio.ts.
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Button, Card, Col, Divider, Drawer, Empty, Flex, Popconfirm, Row, Segmented, Select, Skeleton, Space, Switch, Tooltip, Typography, message,
} from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, EditOutlined, RightOutlined } from '@ant-design/icons';
import { Tela } from '../../shared/components/tela/Tela';
import { useModulos } from '../../modulos/modulosStore';
import { usePacote, useConsignadoDaEmpresa, useEhAdm, useUsuarios } from '../../shared/core/usuarios/usuarioStore';
import { cartoesInicioDosModulos, menuComModulos } from '../../modulos/registroModulos';
import { MENU_CONFIGURACOES, MENU_PRINCIPAL, ItemMenu } from '../../app/layout/menuRotas';
import { filtrarMenuDoPacote } from '../../shared/core/empresa/pacotes';
import { empresaAtual } from '../../shared/core/empresa/empresaAtual';
import { hojeIso } from '../../shared/utils/formatar';
import { dataPorExtenso, layoutInicioApi, saudacao } from './inicioApi';
import { atalhosPadrao, CARTOES_NUCLEO } from './cartoesNucleo';
import type { CartaoInicio } from './kitCartaoInicio';
import {
  cartoesDoPacote, colunasDoTamanho, LayoutInicio, lerLayoutSalvo, mesmoLayout, montarLayout, moverCartao, mudarCartao,
  OrigemLayout, Tamanho, TAMANHOS,
} from './layoutInicio';

const { Text } = Typography;

const ORIGEM: Record<OrigemLayout, string> = { USUARIO: 'o seu Início', EMPRESA: 'o Início padrão da empresa', PADRAO: 'o Início padrão do sistema' };

/** Telas que podem virar atalho (as do menu desta empresa, menos o próprio Início). */
const telasDoMenu = (menu: ItemMenu[]) => menu.flatMap(g => (g.children
  ? g.children.map(c => ({ value: c.key, label: `${g.label} › ${c.label}` }))
  : g.key.startsWith('grp:') || g.key === '/' ? [] : [{ value: g.key, label: g.label }]));

const Moldura: React.FC<{ cartao: CartaoInicio; tamanho: Tamanho; atalhos: string[] }> = ({ cartao, tamanho, atalhos }) => {
  const navigate = useNavigate();
  const { Componente } = cartao;
  return (
    <Card size="small" style={{ height: '100%' }}
      title={<Space size={6}><span style={{ color: 'var(--erp-cor, inherit)' }}>{cartao.icone}</span>{cartao.titulo}</Space>}
      extra={cartao.rota && <Button size="small" type="link" onClick={() => navigate(cartao.rota!)}>{cartao.id === 'TAREFAS' ? 'Ver tudo' : 'Abrir'} <RightOutlined /></Button>}>
      <Suspense fallback={<Skeleton active paragraph={{ rows: 2 }} title={false} />}>
        <Componente tamanho={tamanho} atalhos={atalhos} />
      </Suspense>
    </Card>
  );
};

export default function Inicio() {
  const pacote = usePacote();
  const ehAdm = useEhAdm();
  const consignado = !!useConsignadoDaEmpresa();
  const { atual } = useUsuarios();
  const { ativos } = useModulos();

  // Cartões que existem nesta empresa (pacote, módulos ligados e condição de cada um)
  const disponiveis = useMemo(() => cartoesDoPacote([...CARTOES_NUCLEO, ...cartoesInicioDosModulos(ativos)], pacote)
    .filter(c => !c.condicao || c.condicao({ consignado })), [ativos, pacote, consignado]);
  const porId = useMemo(() => new Map(disponiveis.map(c => [c.id, c])), [disponiveis]);
  const telas = useMemo(() => telasDoMenu([...filtrarMenuDoPacote(menuComModulos(MENU_PRINCIPAL, ativos), pacote), MENU_CONFIGURACOES]), [ativos, pacote]);
  const rotasValidas = useMemo(() => new Set(telas.map(t => t.value)), [telas]);

  const [salvos, setSalvos] = useState<{ usuario: LayoutInicio | null; empresa: LayoutInicio | null; salvaNoBanco: boolean } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = async () => {
    try {
      const r = await layoutInicioApi.carregar();
      setSalvos({ usuario: lerLayoutSalvo(r.usuario), empresa: lerLayoutSalvo(r.empresa), salvaNoBanco: r.salvaNoBanco });
      setErro(null);
    } catch (e) {
      setSalvos({ usuario: null, empresa: null, salvaNoBanco: false });
      setErro(e instanceof Error ? e.message : 'Erro ao carregar o Início.');
    }
  };
  useEffect(() => { carregar(); }, [atual?.id]);

  const montado = useMemo(
    () => montarLayout(disponiveis, atalhosPadrao(pacote), salvos?.usuario ?? null, salvos?.empresa ?? null, rotasValidas),
    [disponiveis, pacote, salvos, rotasValidas]);

  // Personalizar: edita uma cópia; a tela mostra a cópia enquanto edita
  const [editando, setEditando] = useState<LayoutInicio | null>(null);
  const [gravando, setGravando] = useState(false);
  const layout = editando ?? montado.layout;

  const gravar = async (acao: () => Promise<unknown>, ok: string) => {
    if (!salvos?.salvaNoBanco) { message.warning('O banco ainda não tem a tabela do Início (falta rodar o script): não deu para guardar.'); return; }
    setGravando(true);
    try { await acao(); message.success(ok); setEditando(null); await carregar(); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Não foi possível guardar.'); }
    finally { setGravando(false); }
  };

  const visiveis = layout.cartoes.filter(c => c.visivel && porId.has(c.id));
  const nome = atual?.nome && atual.nome !== 'ADM' ? atual.nome.split(' ')[0] : '';

  return (
    <Tela semGrupo
      titulo={`${saudacao()}${nome ? `, ${nome}` : ''}`}
      subtitulo={`${dataPorExtenso(hojeIso())} · ${empresaAtual().nome}`}
      acoes={<Button icon={<EditOutlined />} onClick={() => setEditando(montado.layout)} disabled={!!editando}>Personalizar</Button>}>
      {erro && <Alert type="warning" showIcon message={`${erro} Mostrando o Início padrão.`} style={{ marginBottom: 12 }} />}
      {!salvos ? <Skeleton active paragraph={{ rows: 6 }} /> : visiveis.length === 0 ? (
        <Card><Empty description="Nenhum cartão visível."><Button type="primary" onClick={() => setEditando(montado.layout)}>Personalizar</Button></Empty></Card>
      ) : (
        <Row gutter={[12, 12]}>
          {visiveis.map(c => (
            <Col key={c.id} {...colunasDoTamanho(c.tamanho)}>
              <Moldura cartao={porId.get(c.id)!} tamanho={c.tamanho} atalhos={layout.atalhos} />
            </Col>
          ))}
        </Row>
      )}

      <Drawer open={!!editando} onClose={() => setEditando(null)} width={440} destroyOnHidden mask={false} title="Personalizar o Início"
        footer={editando && (
          <Flex vertical gap={8}>
            <Flex gap={8} justify="flex-end">
              <Button onClick={() => setEditando(null)}>Cancelar</Button>
              <Button type="primary" loading={gravando} disabled={mesmoLayout(editando, montado.layout) && montado.origem === 'USUARIO'}
                onClick={() => gravar(() => layoutInicioApi.salvar(editando), 'Início guardado para você.')}>Guardar para mim</Button>
            </Flex>
            <Flex gap={8} justify="space-between" wrap>
              <Popconfirm title="Voltar ao Início padrão da empresa?" description="O que você personalizou é apagado." okText="Voltar" cancelText="Não"
                disabled={montado.origem !== 'USUARIO'}
                onConfirm={() => gravar(() => layoutInicioApi.voltarAoPadrao(), 'Você voltou ao Início padrão.')}>
                <Button size="small" disabled={montado.origem !== 'USUARIO'}>Voltar ao padrão</Button>
              </Popconfirm>
              {ehAdm && (
                <Popconfirm title="Guardar como o Início padrão da empresa?" description="Quem não personalizou o seu passa a ver este." okText="Guardar" cancelText="Não"
                  onConfirm={() => gravar(() => layoutInicioApi.salvarDaEmpresa(editando), 'Início padrão da empresa guardado.')}>
                  <Button size="small">Guardar como padrão da empresa</Button>
                </Popconfirm>
              )}
            </Flex>
          </Flex>
        )}>
        {editando && (
          <Flex vertical gap={8}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Agora você vê {ORIGEM[montado.origem]}. Ligue, desligue, mude o tamanho e a ordem; a tela mostra como vai ficar.
            </Text>
            {!salvos?.salvaNoBanco && <Alert type="warning" showIcon message="Falta rodar o script do banco do Início: dá para experimentar, mas não guarda." />}
            {editando.cartoes.filter(c => porId.has(c.id)).map((c, i, lista) => {
              const def = porId.get(c.id)!;
              return (
                <Card key={c.id} size="small" styles={{ body: { padding: 10 } }} style={{ opacity: c.visivel ? 1 : 0.6 }}>
                  <Flex justify="space-between" align="center" gap={8}>
                    <Space size={6}>{def.icone}<Text strong>{def.titulo}</Text></Space>
                    <Space size={2}>
                      <Tooltip title="Subir"><Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => setEditando(moverCartao(editando, c.id, -1))} /></Tooltip>
                      <Tooltip title="Descer"><Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={i === lista.length - 1} onClick={() => setEditando(moverCartao(editando, c.id, 1))} /></Tooltip>
                      <Switch size="small" checked={c.visivel} onChange={v => setEditando(mudarCartao(editando, c.id, { visivel: v }))} />
                    </Space>
                  </Flex>
                  <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '4px 0 6px' }}>{def.descricao}</Text>
                  <Segmented size="small" block disabled={!c.visivel} value={c.tamanho}
                    options={TAMANHOS.map(t => ({ value: t.valor, label: t.rotulo }))}
                    onChange={v => setEditando(mudarCartao(editando, c.id, { tamanho: v as Tamanho }))} />
                </Card>
              );
            })}
            <Divider style={{ margin: '8px 0' }}>Atalhos</Divider>
            <Select mode="multiple" allowClear placeholder="Escolha as telas" value={editando.atalhos} options={telas} optionFilterProp="label"
              onChange={(v: string[]) => setEditando({ ...editando, atalhos: v })} />
            <Text type="secondary" style={{ fontSize: 12 }}>Aparecem no cartão Atalhos, na ordem escolhida.</Text>
          </Flex>
        )}
      </Drawer>
    </Tela>
  );
}
