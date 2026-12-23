// Troca do usuário e da empresa deste computador (sem senha): seletor no cabeçalho e, no balcão, a pergunta "quem está vendendo?"
// antes de vender. A lista vem da cópia guardada, então funciona sem internet. Usuário de outra empresa troca a empresa.
import React, { useEffect, useState } from 'react';
import { Button, Empty, Flex, Modal, Popover, Typography } from 'antd';
import { BankOutlined, CheckOutlined, UserOutlined } from '@ant-design/icons';
import { empresaAtual } from '../empresa/empresaAtual';
import { useEstacao } from '../estacao/estacaoStore';
import { precisaEscolher, UsuarioResumo, usuariosPorEmpresa } from './usuarios';
import { usuarioStore, useUsuarios } from './usuarioStore';

const { Text } = Typography;

const BotaoUsuario: React.FC<{ u: UsuarioResumo; atual: boolean; grande?: boolean; onEscolher: (u: UsuarioResumo) => void }> = ({ u, atual, grande, onEscolher }) => (
  <Button size={grande ? 'large' : 'middle'} type={atual ? 'primary' : 'text'} icon={atual ? <CheckOutlined /> : <UserOutlined />}
    style={{ justifyContent: 'flex-start' }} onClick={() => onEscolher(u)}>
    {u.nome} <Text type="secondary" style={{ fontSize: 11, color: atual ? 'inherit' : undefined }}>{u.cargo}</Text>
  </Button>
);

/** Usuários para escolher. Com mais de uma empresa, separados por empresa (escolher alguém de outra troca a empresa);
 *  `soDaEmpresa` mostra só os da empresa aberta (balcão). */
const ListaParaEscolher: React.FC<{ onEscolher: (u: UsuarioResumo) => void; grande?: boolean; soDaEmpresa?: boolean }> = ({ onEscolher, grande, soDaEmpresa }) => {
  const { atual, lista, empresas } = useUsuarios();
  const aberta = empresaAtual().id;
  const grupos = usuariosPorEmpresa(empresas, lista).filter(g => !soDaEmpresa || g.empresa.id === aberta);
  const varias = grupos.length > 1;
  if (!grupos.some(g => g.usuarios.length)) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum usuário cadastrado (Configurações › Usuários)." />;
  return (
    <Flex vertical gap={4} style={{ minWidth: 240, maxHeight: 420, overflowY: 'auto' }}>
      {grupos.map(g => (
        <React.Fragment key={g.empresa.id}>
          {varias && (
            <Text strong style={{ fontSize: 12, marginTop: 6 }}>
              <BankOutlined /> {g.empresa.nome}{g.empresa.id === aberta && <Text type="secondary" style={{ fontSize: 11 }}> · aberta</Text>}
            </Text>
          )}
          {g.usuarios.length
            ? g.usuarios.map(u => <BotaoUsuario key={u.id} u={u} grande={grande} atual={atual?.id === u.id} onEscolher={onEscolher} />)
            : <Text type="secondary" style={{ fontSize: 11, paddingLeft: 16 }}>Sem usuário cadastrado</Text>}
        </React.Fragment>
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
    <Modal open={precisaEscolher(config.perfil, atual, lista, empresaAtual().id)} title="Quem está vendendo?" footer={null} closable={false} maskClosable={false} keyboard={false} destroyOnHidden>
      <Text type="secondary">O nome escolhido fica no registro da venda. Para trocar depois, clique no nome do operador no topo.</Text>
      <div style={{ marginTop: 12 }}><ListaParaEscolher grande soDaEmpresa onEscolher={u => usuarioStore.escolher(u)} /></div>
    </Modal>
  );
};

/** Envolve o nome da empresa no cabeçalho: clicar abre a lista para trocar de empresa (recarrega a tela). */
export const SeletorEmpresa: React.FC<{ children: React.ReactNode; placement?: 'bottomRight' | 'bottomLeft' }> = ({ children, placement = 'bottomLeft' }) => {
  const [aberto, setAberto] = useState(false);
  const { empresas, lista } = useUsuarios();
  const aberta = empresaAtual().id;
  const ativas = empresas.filter(e => e.situacao !== 'INATIVA');
  return (
    <Popover open={aberto} onOpenChange={setAberto} trigger="click" placement={placement} title="Trocar de empresa"
      content={<Flex vertical gap={4} style={{ minWidth: 240 }}>
        {ativas.map(e => {
          const qtd = lista.filter(u => u.ativo && u.empresa === e.id).length;
          return (
            <Button key={e.id} type={e.id === aberta ? 'primary' : 'text'} icon={e.id === aberta ? <CheckOutlined /> : <BankOutlined />}
              style={{ justifyContent: 'flex-start' }} onClick={() => { setAberto(false); usuarioStore.entrarNaEmpresa(e); }}>
              {e.nome} <Text type="secondary" style={{ fontSize: 11, color: e.id === aberta ? 'inherit' : undefined }}>{qtd} usuário{qtd === 1 ? '' : 's'}</Text>
            </Button>
          );
        })}
        <Text type="secondary" style={{ fontSize: 11, maxWidth: 240 }}>A tela recarrega na empresa escolhida. Depois escolha o usuário em "Trocar", ao lado do nome.</Text>
      </Flex>}>
      <span style={{ cursor: 'pointer' }} title="Trocar de empresa">{children}</span>
    </Popover>
  );
};
