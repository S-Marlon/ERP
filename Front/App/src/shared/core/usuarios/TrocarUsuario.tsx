// Troca do usuário deste computador (sem PIN): seletor no cabeçalho e, no balcão, a pergunta "quem está vendendo?"
// antes de vender. A lista vem da cópia guardada, então funciona sem internet.
import React, { useEffect, useState } from 'react';
import { Button, Empty, Flex, Modal, Popover, Typography } from 'antd';
import { CheckOutlined, UserOutlined } from '@ant-design/icons';
import { useEstacao } from '../estacao/estacaoStore';
import { precisaEscolher, UsuarioResumo } from './usuarios';
import { usuarioStore, useUsuarios } from './usuarioStore';

const { Text } = Typography;

const ListaParaEscolher: React.FC<{ onEscolher: (u: UsuarioResumo) => void; grande?: boolean }> = ({ onEscolher, grande }) => {
  const { atual, lista } = useUsuarios();
  const ativos = lista.filter(u => u.ativo);
  if (!ativos.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum usuário cadastrado (Configurações › Usuários)." />;
  return (
    <Flex vertical gap={4} style={{ minWidth: 220, maxHeight: 360, overflowY: 'auto' }}>
      {ativos.map(u => (
        <Button key={u.id} size={grande ? 'large' : 'middle'} type={atual?.id === u.id ? 'primary' : 'text'} icon={atual?.id === u.id ? <CheckOutlined /> : <UserOutlined />}
          style={{ justifyContent: 'flex-start' }} onClick={() => onEscolher(u)}>
          {u.nome} <Text type="secondary" style={{ fontSize: 11, color: atual?.id === u.id ? 'inherit' : undefined }}>{u.cargo}</Text>
        </Button>
      ))}
    </Flex>
  );
};

/** Envolve o nome do operador no cabeçalho: clicar abre a lista para trocar. */
export const SeletorUsuario: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [aberto, setAberto] = useState(false);
  const { atual } = useUsuarios();
  useEffect(() => { usuarioStore.garantirCarregado(); }, []);
  return (
    <Popover open={aberto} onOpenChange={setAberto} trigger="click" placement="bottomRight" title="Quem está usando?"
      content={<Flex vertical gap={6}>
        <ListaParaEscolher onEscolher={u => { usuarioStore.escolher(u); setAberto(false); }} />
        {atual && <Button size="small" type="link" onClick={() => { usuarioStore.sair(); setAberto(false); }}>Sair (fica o nome do perfil)</Button>}
      </Flex>}>
      <span style={{ cursor: 'pointer' }} title="Trocar o usuário">{children}</span>
    </Popover>
  );
};

/** No computador de balcão, sem ninguém escolhido: pergunta antes de vender. */
export const PerguntaQuemVende: React.FC = () => {
  const { config } = useEstacao();
  const { atual, lista } = useUsuarios();
  useEffect(() => { usuarioStore.garantirCarregado(); }, []);
  return (
    <Modal open={precisaEscolher(config.perfil, atual, lista)} title="Quem está vendendo?" footer={null} closable={false} maskClosable={false} keyboard={false} destroyOnHidden>
      <Text type="secondary">O nome escolhido fica no registro da venda. Para trocar depois, clique no nome do operador no topo.</Text>
      <div style={{ marginTop: 12 }}><ListaParaEscolher grande onEscolher={u => usuarioStore.escolher(u)} /></div>
    </Modal>
  );
};
