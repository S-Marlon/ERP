// Configurações › Este computador: perfil da estação (Completo ou Balcão) e quais telas o balcão mostra.
// Fica guardado neste navegador. Num balcão, mudar exige liberar antes com a senha de autorização.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Flex, Input, Radio, Row, Space, Tag, Tree, Typography, message } from 'antd';
import { DesktopOutlined, LockOutlined, SaveOutlined, UndoOutlined, UnlockOutlined } from '@ant-design/icons';
import { ItemMenu, MENU_PRINCIPAL } from '../../app/layout/menuRotas';
import { menuComModulos } from '../../modulos/registroModulos';
import { useModulos } from '../../modulos/modulosStore';
import { ConfigEstacao, PerfilEstacao, TELAS_BALCAO_PADRAO, filtrarMenu } from '../../shared/core/estacao/estacao';
import { estacaoStore, useEstacao } from '../../shared/core/estacao/estacaoStore';
import { JanelaLiberar } from '../../shared/core/estacao/LiberarEstacao';

const { Text, Title } = Typography;

type No = { key: string; title: string; children?: No[] };
const paraArvore = (itens: ItemMenu[]): No[] =>
  itens.map(i => ({ key: i.key, title: i.label, children: i.children ? paraArvore(i.children) : undefined }));
const horaCurta = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const EsteComputador: React.FC = () => {
  const { config, liberadoAte } = useEstacao();
  const { ativos } = useModulos();
  const menu = useMemo(() => menuComModulos(MENU_PRINCIPAL, ativos), [ativos]);
  const arvore = useMemo(() => paraArvore(menu), [menu]);
  const [rascunho, setRascunho] = useState<ConfigEstacao>(config);
  const [liberar, setLiberar] = useState(false);
  useEffect(() => { setRascunho(config); }, [config]);

  // Balcão sem liberar: só olha (senão qualquer um voltava o computador para completo)
  const travado = config.perfil === 'BALCAO' && !liberadoAte;
  const salvar = () => {
    const telas = rascunho.telas.filter(t => !t.startsWith('grp:'));
    if (rascunho.perfil === 'BALCAO' && !telas.length) { message.error('Marque pelo menos uma tela para o balcão.'); return; }
    estacaoStore.salvar({ ...rascunho, nome: rascunho.nome.trim(), telas });
    if (rascunho.perfil === 'BALCAO' && liberadoAte) estacaoStore.bloquear();
    message.success(rascunho.perfil === 'BALCAO' ? 'Salvo. Este computador agora é de balcão.' : 'Salvo. Este computador mostra todas as telas.');
  };
  const doBalcao = filtrarMenu(menu, config.telas);

  return (
    <div style={{ padding: 16, maxWidth: 1000 }}>
      <Title level={3} style={{ margin: 0 }}><Space><DesktopOutlined />Este computador</Space></Title>
      <Text type="secondary">O que aparece neste computador, para qualquer pessoa que use ele. Fica guardado só neste navegador.</Text>

      {travado ? (
        <Card style={{ marginTop: 12 }}>
          <Flex vertical gap={12}>
            <Space><LockOutlined /><Text strong>{config.nome || 'Este computador'} está como balcão.</Text></Space>
            <Text>Telas que ele mostra:</Text>
            <Flex wrap gap={6}>
              {doBalcao.flatMap(g => g.children ? g.children.map(c => `${g.label} › ${c.label}`) : [g.label]).map(t => <Tag key={t}>{t}</Tag>)}
            </Flex>
            <div>
              <Button type="primary" icon={<UnlockOutlined />} onClick={() => setLiberar(true)}>Liberar com a senha para mudar</Button>
            </div>
          </Flex>
        </Card>
      ) : (
        <>
          {config.perfil === 'BALCAO' && liberadoAte > 0 && (
            <Alert type="warning" showIcon style={{ marginTop: 12 }}
              message={`Telas liberadas pela senha até ${horaCurta(liberadoAte)}.`}
              action={<Button size="small" onClick={() => estacaoStore.bloquear()}>Esconder agora</Button>} />
          )}
          <Card style={{ marginTop: 12 }}>
            <Row gutter={24}>
              <Col xs={24} md={10}>
                <Flex vertical gap={16}>
                  <div>
                    <Text strong>Nome do computador</Text>
                    <Input value={rascunho.nome} maxLength={40} placeholder="Ex.: Balcão 1, Escritório"
                      onChange={e => setRascunho(r => ({ ...r, nome: e.target.value }))} style={{ marginTop: 4 }} />
                  </div>
                  <div>
                    <Text strong>Perfil</Text>
                    <Radio.Group value={rascunho.perfil} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}
                      onChange={e => setRascunho(r => ({ ...r, perfil: e.target.value as PerfilEstacao }))}>
                      <Radio value="COMPLETO">Completo <Text type="secondary">— todas as telas (escritório, ADM)</Text></Radio>
                      <Radio value="BALCAO">Balcão <Text type="secondary">— só as telas marcadas ao lado</Text></Radio>
                    </Radio.Group>
                  </div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    No balcão, as outras telas somem do menu e da busca. Quem tem a senha de autorização (Vendas › Regras de venda)
                    libera tudo por um tempo. Meu Perfil, Ajuda e esta tela aparecem sempre.
                  </Text>
                  <Space>
                    <Button type="primary" icon={<SaveOutlined />} onClick={salvar}>Salvar</Button>
                  </Space>
                </Flex>
              </Col>
              <Col xs={24} md={14}>
                <Flex justify="space-between" align="center">
                  <Text strong>Telas do balcão</Text>
                  <Button size="small" type="link" icon={<UndoOutlined />}
                    onClick={() => setRascunho(r => ({ ...r, telas: TELAS_BALCAO_PADRAO }))}>Voltar ao padrão</Button>
                </Flex>
                <Tree checkable selectable={false} treeData={arvore} disabled={rascunho.perfil !== 'BALCAO'}
                  checkedKeys={rascunho.telas} defaultExpandedKeys={['grp:vendas']} style={{ marginTop: 4 }}
                  onCheck={chaves => setRascunho(r => ({ ...r, telas: (Array.isArray(chaves) ? chaves : chaves.checked).map(String) }))} />
              </Col>
            </Row>
          </Card>
        </>
      )}
      <JanelaLiberar aberta={liberar} onFechar={() => setLiberar(false)} />
    </div>
  );
};

export default EsteComputador;
