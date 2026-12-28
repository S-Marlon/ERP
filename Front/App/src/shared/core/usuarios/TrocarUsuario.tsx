// Troca do usuário e da empresa deste computador: seletor no cabeçalho e, no balcão, a pergunta "quem está vendendo?"
// antes de vender. A lista vem da cópia guardada, então funciona sem internet. Usuário de outra empresa troca a empresa.
// Usuário com senha (Configurações › Usuários) só é escolhido com ela, conferida no servidor; os outros, com um clique.
// Só o ADM troca de empresa (e vê os usuários das outras empresas na lista); os outros veem só os da empresa aberta.
import React, { useEffect, useState } from 'react';
import { Button, Empty, Flex, Input, Modal, Popover, Typography } from 'antd';
import { BankOutlined, CheckOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { empresaAtual } from '../empresa/empresaAtual';
import { useEstacao } from '../estacao/estacaoStore';
import { pedeSenha, podeTrocarPara, precisaEscolher, UsuarioResumo, usuariosPorEmpresa } from './usuarios';
import { useEhAdm, useParceiroDoUsuario, useSoPdv, usuarioStore, useUsuarios } from './usuarioStore';

const { Text } = Typography;

const BotaoUsuario: React.FC<{ u: UsuarioResumo; atual: boolean; grande?: boolean; onEscolher: (u: UsuarioResumo) => void }> = ({ u, atual, grande, onEscolher }) => (
  <Button size={grande ? 'large' : 'middle'} type={atual ? 'primary' : 'text'} icon={atual ? <CheckOutlined /> : <UserOutlined />}
    style={{ justifyContent: 'flex-start' }} onClick={() => onEscolher(u)}>
    {u.nome} <Text type="secondary" style={{ fontSize: 11, color: atual ? 'inherit' : undefined }}>{u.cargo}</Text>
    {u.temSenha && <LockOutlined style={{ fontSize: 11, opacity: 0.6 }} title="Pede senha" />}
  </Button>
);

/** Pede a senha do usuário escolhido e só confirma a troca quando o servidor conferir. */
const SenhaDoUsuario: React.FC<{ usuario: UsuarioResumo | null; onFechar: () => void; onConferida: (u: UsuarioResumo) => void }> = ({ usuario, onFechar, onConferida }) => {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [conferindo, setConferindo] = useState(false);
  useEffect(() => { setSenha(''); setErro(''); }, [usuario]);
  const conferir = async () => {
    if (!usuario || !senha) return;
    setConferindo(true);
    try {
      await usuarioStore.conferirSenha(usuario, senha);
      onConferida(usuario);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao conferir a senha.');
      setSenha('');
    } finally { setConferindo(false); }
  };
  return (
    <Modal open={!!usuario} title={<><LockOutlined /> Senha de {usuario?.nome}</>} okText="Entrar" cancelText="Cancelar" width={340}
      okButtonProps={{ disabled: !senha }} confirmLoading={conferindo} onOk={conferir} onCancel={onFechar} destroyOnHidden>
      <Input.Password autoFocus value={senha} onChange={e => { setSenha(e.target.value); setErro(''); }} onPressEnter={conferir}
        placeholder="Senha do usuário" autoComplete="current-password" status={erro ? 'error' : undefined} />
      {erro && <Text type="danger" style={{ fontSize: 12 }}>{erro}</Text>}
    </Modal>
  );
};

/** Escolher um usuário: com senha, abre a janela da senha antes; sem senha, escolhe na hora. */
const useEscolherUsuario = (aoEscolher: (u: UsuarioResumo) => void) => {
  const { atual } = useUsuarios();
  const [pedindo, setPedindo] = useState<UsuarioResumo | null>(null);
  const escolher = (u: UsuarioResumo) => (pedeSenha(u, atual) ? setPedindo(u) : aoEscolher(u));
  const janela = <SenhaDoUsuario usuario={pedindo} onFechar={() => setPedindo(null)} onConferida={u => { setPedindo(null); aoEscolher(u); }} />;
  return { escolher, janela };
};

/** Usuários para escolher. Com mais de uma empresa, separados por empresa (escolher alguém de outra troca a empresa);
 *  `soDaEmpresa` mostra só os da empresa aberta (balcão). */
const ListaParaEscolher: React.FC<{ onEscolher: (u: UsuarioResumo) => void; grande?: boolean; soDaEmpresa?: boolean }> = ({ onEscolher, grande, soDaEmpresa }) => {
  const { atual, lista, empresas } = useUsuarios();
  const parceiro = useParceiroDoUsuario();
  const soPdv = useSoPdv();
  const aberta = empresaAtual().id;
  const grupos = usuariosPorEmpresa(empresas, lista.filter(u => podeTrocarPara(u, parceiro, soPdv))).filter(g => !soDaEmpresa || g.empresa.id === aberta);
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
  const adm = useEhAdm();
  const parceiro = useParceiroDoUsuario();
  const soPdv = useSoPdv();
  const { escolher, janela } = useEscolherUsuario(u => usuarioStore.escolher(u));
  useEffect(() => { usuarioStore.garantirCarregado(); }, []);
  return (
    <>
      <Popover open={aberto} onOpenChange={setAberto} trigger="click" placement="bottomRight" title="Quem está usando?"
        content={<Flex vertical gap={6}>
          <ListaParaEscolher soDaEmpresa={!adm} onEscolher={u => { setAberto(false); escolher(u); }} />
          {atual && !parceiro && !soPdv && <Button size="small" type="link" onClick={() => { usuarioStore.sair(); setAberto(false); }}>Sair (fica o nome do perfil)</Button>}
        </Flex>}>
        <span style={{ cursor: 'pointer' }} title="Trocar o usuário">{children}</span>
      </Popover>
      {janela}
    </>
  );
};

/** No computador de balcão, sem ninguém escolhido: pergunta antes de vender. */
export const PerguntaQuemVende: React.FC = () => {
  const { config } = useEstacao();
  const { atual, lista } = useUsuarios();
  const { escolher, janela } = useEscolherUsuario(u => usuarioStore.escolher(u));
  useEffect(() => { usuarioStore.garantirCarregado(); }, []);
  return (
    <>
      <Modal open={precisaEscolher(config.perfil, atual, lista, empresaAtual().id)} title="Quem está vendendo?" footer={null} closable={false} maskClosable={false} keyboard={false} destroyOnHidden>
        <Text type="secondary">O nome escolhido fica no registro da venda. Para trocar depois, clique no nome do operador no topo.</Text>
        <div style={{ marginTop: 12 }}><ListaParaEscolher grande soDaEmpresa onEscolher={escolher} /></div>
      </Modal>
      {janela}
    </>
  );
};

/** Envolve o nome da empresa no cabeçalho: clicar abre a lista para trocar de empresa (recarrega a tela). */
export const SeletorEmpresa: React.FC<{ children: React.ReactNode; placement?: 'bottomRight' | 'bottomLeft' }> = ({ children, placement = 'bottomLeft' }) => {
  const [aberto, setAberto] = useState(false);
  const { empresas, lista } = useUsuarios();
  const adm = useEhAdm();
  const aberta = empresaAtual().id;
  const ativas = empresas.filter(e => e.situacao !== 'INATIVA');
  return (
    <Popover open={aberto} onOpenChange={setAberto} trigger="click" placement={placement} title="Trocar de empresa"
      content={!adm ? (
        <Text type="secondary" style={{ display: 'block', maxWidth: 240 }}>
          <LockOutlined /> Só o ADM troca de empresa. Escolha o ADM no topo (clique no nome do usuário) e volte aqui.
        </Text>
      ) : <Flex vertical gap={4} style={{ minWidth: 240 }}>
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
