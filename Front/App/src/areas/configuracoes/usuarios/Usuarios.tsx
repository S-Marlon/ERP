// Configurações › Usuários: quem vende/opera, com o cargo. O nome escolhido no computador vai para o registro da venda.
// Sem senha por enquanto (a troca é livre); o último ADM ativo não pode ser desativado nem rebaixado.
import React, { useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Select, Space, Switch, Table, Tag, Typography, message } from 'antd';
import { EditOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons';
import { CargoCadastro, RespostaUsuarios, UsuarioCadastro, usuarioStore, useUsuarios } from '../../../shared/core/usuarios/usuarioStore';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { usuariosApi } from './usuariosApi';

const { Text, Title } = Typography;
const dataHora = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : '—');

interface Formulario { nome: string; idCargo: number; ativo: boolean }

const Usuarios: React.FC = () => {
  const [dados, setDados] = useState<RespostaUsuarios | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [editando, setEditando] = useState<UsuarioCadastro | 'novo' | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form] = Form.useForm<Formulario>();
  const { atual } = useUsuarios();
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();

  const carregar = async () => {
    setCarregando(true);
    try { setDados(await usuarioStore.recarregar()); } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao carregar os usuários.'); } finally { setCarregando(false); }
  };
  useEffect(() => { carregar(); }, []);

  const abrir = (u: UsuarioCadastro | 'novo') => {
    setEditando(u);
    const vendedor = dados?.cargos.find(c => c.nome === 'Vendedor');
    form.setFieldsValue(u === 'novo' ? { nome: '', idCargo: vendedor?.id, ativo: true } : { nome: u.nome, idCargo: u.idCargo, ativo: u.ativo });
  };

  const salvar = async () => {
    const v = await form.validateFields();
    setSalvando(true);
    try {
      const r = editando === 'novo' ? await usuariosApi.criar({ nome: v.nome, idCargo: v.idCargo })
        : await usuariosApi.salvar((editando as UsuarioCadastro).id, { nome: v.nome, idCargo: v.idCargo, ativo: v.ativo });
      message.success(editando === 'novo' ? 'Usuário cadastrado.' : 'Usuário salvo.');
      setEditando(null);
      setDados(r);
      usuarioStore.recarregar().catch(() => undefined);  // atualiza a cópia deste computador
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar o usuário.'); } finally { setSalvando(false); }
  };

  const cargos: CargoCadastro[] = dados?.cargos.filter(c => c.ativo) || [];
  return (
    <div style={{ padding: 16, maxWidth: 1000 }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
        <div>
          <Title level={3} style={{ margin: 0 }}><Space><TeamOutlined />Usuários</Space></Title>
          <Text type="secondary">Quem vende e opera o sistema. Em cada computador, clique no nome no topo para trocar; o nome fica no registro da venda.</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} disabled={!dados} onClick={() => abrir('novo')}>Novo usuário</Button>
      </Space>

      <Table style={{ marginTop: 12 }} rowKey="id" size={tamanho} loading={carregando} dataSource={dados?.usuarios || []} pagination={paginacao}
        rowClassName={u => (u.ativo ? '' : 'linha-inativa')}
        columns={[
          { title: 'Nome', dataIndex: 'nome', render: (v: string, u) => <Space>{v}{atual?.id === u.id && <Tag color="blue">neste computador</Tag>}</Space> },
          { title: 'Cargo', dataIndex: 'cargo', width: 160 },
          { title: 'Situação', dataIndex: 'ativo', width: 110, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Ativo' : 'Inativo'}</Tag> },
          { title: 'Último uso', dataIndex: 'ultimoUso', width: 150, render: (v: string | null) => dataHora(v) },
          { title: '', key: 'a', width: 90, render: (_, u) => <Button size="small" icon={<EditOutlined />} onClick={() => abrir(u)}>Editar</Button> },
        ]} />
      <style>{'.linha-inativa td { opacity: .5; }'}</style>

      <Modal open={!!editando} title={editando === 'novo' ? 'Novo usuário' : 'Editar usuário'} okText="Salvar" cancelText="Cancelar"
        confirmLoading={salvando} onOk={salvar} onCancel={() => setEditando(null)} forceRender>
        <Form form={form} layout="vertical">
          <Form.Item name="nome" label="Nome (como aparece na venda)" rules={[{ required: true, whitespace: true, message: 'Informe o nome.' }, { min: 2, message: 'Nome muito curto.' }]}>
            <Input maxLength={60} autoFocus />
          </Form.Item>
          <Form.Item name="idCargo" label="Cargo" rules={[{ required: true, message: 'Escolha o cargo.' }]}>
            <Select options={cargos.map(c => ({ value: c.id, label: c.nome }))} />
          </Form.Item>
          {editando !== 'novo' && (
            <Form.Item name="ativo" label="Ativo" valuePropName="checked" extra="Inativo some da lista de troca, mas continua nas vendas antigas.">
              <Switch />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default Usuarios;
