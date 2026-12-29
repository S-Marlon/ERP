// Configurações › Empresas (cadastro do master): as empresas que usam o sistema no mesmo banco, com o pacote (Loja ou
// Serviços), a situação, os módulos ligados e os usuários de cada uma. Empresa nova já nasce com os cargos e um ADM.
// Gravar é só do master (o ADM da empresa 1, estando nela; o servidor confere). "Usuários" abre os usuários e cargos de
// qualquer empresa, com as regras de Configurações › Usuários (docs/plano-empresas.md).
import React, { useEffect, useState } from 'react';
import { Alert, Button, Drawer, Form, Input, Modal, Radio, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { BankOutlined, EditOutlined, PlusOutlined, SwapOutlined, TeamOutlined, UserAddOutlined } from '@ant-design/icons';
import { CampoCpfCnpj } from '../../../shared/formularios/Campos';
import { formatarDocumento, regraCnpj } from '../../../shared/formularios/documentos';
import { PACOTES } from '../../../shared/core/empresa/pacotes';
import { empresaAtual } from '../../../shared/core/empresa/empresaAtual';
import { useEhMaster, usuarioStore } from '../../../shared/core/usuarios/usuarioStore';
import Usuarios from '../usuarios/Usuarios';
import { useModulos } from '../../../modulos/modulosStore';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { EmpresaCadastro, empresasApi, RespostaEmpresas } from './empresasApi';

const { Text, Title } = Typography;

interface Formulario { nome: string; razaoSocial: string; cnpj: string; pacote: 'LOJA' | 'SERVICOS'; situacao: 'ATIVA' | 'INATIVA'; nomeAdm: string }

const erro = (e: unknown, padrao: string) => message.error(e instanceof Error ? e.message : padrao);

const Empresas: React.FC = () => {
  const adm = useEhMaster();
  const [usuariosDe, setUsuariosDe] = useState<EmpresaCadastro | null>(null);
  const [dados, setDados] = useState<RespostaEmpresas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [editando, setEditando] = useState<EmpresaCadastro | 'nova' | null>(null);
  const [admDe, setAdmDe] = useState<EmpresaCadastro | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form] = Form.useForm<Formulario>();
  const [formAdm] = Form.useForm<{ nomeAdm: string }>();
  const { lista: modulos } = useModulos();
  const nomeModulo = (codigo: string) => modulos.find(m => m.codigo === codigo)?.nome || codigo;
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();
  const aberta = empresaAtual().id;

  const atualizar = (r: RespostaEmpresas) => {
    setDados(r);
    usuarioStore.recarregar().catch(() => undefined); // lista da troca (topo e menu lateral) deste computador
  };
  const carregar = async () => {
    setCarregando(true);
    try { setDados(await empresasApi.listar()); } catch (e) { erro(e, 'Erro ao carregar as empresas.'); } finally { setCarregando(false); }
  };
  useEffect(() => { carregar(); }, []);

  const abrir = (e: EmpresaCadastro | 'nova') => {
    setEditando(e);
    form.setFieldsValue(e === 'nova'
      ? { nome: '', razaoSocial: '', cnpj: '', pacote: 'SERVICOS', situacao: 'ATIVA', nomeAdm: '' }
      : { nome: e.nome, razaoSocial: e.razaoSocial || '', cnpj: e.cnpj || '', pacote: e.pacote, situacao: e.situacao, nomeAdm: '' });
  };

  const salvar = async () => {
    const v = await form.validateFields();
    setSalvando(true);
    try {
      if (editando === 'nova') {
        const r = await empresasApi.criar({ nome: v.nome, razaoSocial: v.razaoSocial, cnpj: v.cnpj, pacote: v.pacote, nomeAdm: v.nomeAdm });
        message.success(`Empresa cadastrada, com o usuário ADM. Para entrar nela, clique no nome da empresa no menu lateral.`);
        atualizar(r);
      } else {
        const r = await empresasApi.salvar((editando as EmpresaCadastro).id, { nome: v.nome, razaoSocial: v.razaoSocial, cnpj: v.cnpj, pacote: v.pacote, situacao: v.situacao });
        message.success('Empresa salva.');
        atualizar(r);
      }
      setEditando(null);
    } catch (e) { erro(e, 'Erro ao salvar a empresa.'); } finally { setSalvando(false); }
  };

  const salvarAdm = async () => {
    const v = await formAdm.validateFields();
    setSalvando(true);
    try {
      atualizar(await empresasApi.criarAdm(admDe!.id, v.nomeAdm));
      message.success('Usuário ADM criado.');
      setAdmDe(null);
    } catch (e) { erro(e, 'Erro ao criar o ADM.'); } finally { setSalvando(false); }
  };

  return (
    <div style={{ padding: 16, maxWidth: 1200 }}>
      {!adm && (
        <Alert style={{ marginBottom: 12 }} type="info" showIcon message="Só o master cadastra e muda empresas e os usuários delas"
          description="O master é o ADM da empresa principal: entre nela e escolha o ADM no topo (clique no nome do usuário)." />
      )}
      <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
        <div>
          <Title level={3} style={{ margin: 0 }}><Space><BankOutlined />Empresas</Space></Title>
          <Text type="secondary">Empresas que usam o sistema no mesmo banco, cada uma com os seus dados. Para entrar numa delas, clique no nome da empresa no menu lateral.</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} disabled={!dados?.tabela || !adm} onClick={() => abrir('nova')}>Nova empresa</Button>
      </Space>

      {dados && !dados.tabela && (
        <Alert style={{ marginTop: 12 }} type="warning" showIcon message="O banco ainda não tem a tabela de empresas (sistema_empresas): rode o script dela para cadastrar." />
      )}

      <Table style={{ marginTop: 12 }} rowKey="id" size={tamanho} loading={carregando} dataSource={dados?.empresas || []} pagination={paginacao}
        rowClassName={e => (e.situacao === 'ATIVA' ? '' : 'linha-inativa')}
        columns={[
          { title: 'Empresa', dataIndex: 'nome', render: (v: string, e) => (
            <Space direction="vertical" size={0}>
              <Space>{v}{e.id === aberta && <Tag color="blue">aberta</Tag>}</Space>
              {(e.razaoSocial || e.cnpj) && <Text type="secondary" style={{ fontSize: 12 }}>{[e.razaoSocial, e.cnpj && formatarDocumento(e.cnpj)].filter(Boolean).join(' · ')}</Text>}
            </Space>
          ) },
          { title: 'Pacote', dataIndex: 'pacote', width: 110, render: (v: EmpresaCadastro['pacote']) => <Tag color={v === 'LOJA' ? 'gold' : 'cyan'}>{PACOTES[v].nome}</Tag> },
          { title: 'Módulos ligados', dataIndex: 'modulos', render: (v: string[]) => (v.length ? v.map(c => <Tag key={c}>{nomeModulo(c)}</Tag>) : <Text type="secondary">nenhum</Text>) },
          { title: 'Usuários', dataIndex: 'usuarios', render: (v: EmpresaCadastro['usuarios']) => {
            const ativos = v.filter(u => u.ativo);
            return ativos.length ? <Text>{ativos.map(u => u.nome).join(', ')}</Text> : <Text type="warning">nenhum (crie o ADM)</Text>;
          } },
          { title: 'Situação', dataIndex: 'situacao', width: 100, render: (v: string) => <Tag color={v === 'ATIVA' ? 'green' : 'default'}>{v === 'ATIVA' ? 'Ativa' : 'Inativa'}</Tag> },
          { title: '', key: 'a', width: 300, render: (_, e) => (
            <Space>
              <Button size="small" icon={<TeamOutlined />} onClick={() => setUsuariosDe(e)}>Usuários</Button>
              <Button size="small" icon={<EditOutlined />} disabled={!adm} onClick={() => abrir(e)}>Editar</Button>
              <Button size="small" icon={<UserAddOutlined />} disabled={!adm} onClick={() => { setAdmDe(e); formAdm.setFieldsValue({ nomeAdm: '' }); }}>ADM</Button>
            </Space>
          ) },
        ]} />
      <style>{'.linha-inativa td { opacity: .5; }'}</style>

      <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
        <SwapOutlined /> Módulos de cada empresa: entre nela e use Configurações › Módulos. Usuários, senhas e cargos de qualquer empresa: botão Usuários na linha dela.
      </Text>

      <Modal open={!!editando} title={editando === 'nova' ? 'Nova empresa' : 'Editar empresa'} okText="Salvar" cancelText="Cancelar"
        confirmLoading={salvando} onOk={salvar} onCancel={() => setEditando(null)} forceRender destroyOnHidden={false}>
        <Form form={form} layout="vertical">
          <Form.Item name="nome" label="Nome (como aparece no menu)" rules={[{ required: true, whitespace: true, message: 'Informe o nome.' }, { min: 2, message: 'Nome muito curto.' }]}>
            <Input maxLength={60} autoFocus />
          </Form.Item>
          <Form.Item name="razaoSocial" label="Razão social">
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="cnpj" label="CNPJ" rules={[regraCnpj()]}>
            <CampoCpfCnpj tipo="CNPJ" />
          </Form.Item>
          <Form.Item name="pacote" label="Pacote" rules={[{ required: true, message: 'Escolha o pacote.' }]}>
            <Radio.Group options={(['LOJA', 'SERVICOS'] as const).map(p => ({
              value: p, label: <Tooltip title={PACOTES[p].descricao}>{PACOTES[p].nome}</Tooltip>,
            }))} />
          </Form.Item>
          {editando === 'nova' ? (
            <Form.Item name="nomeAdm" label="Nome do usuário ADM" extra="Vazio: ADM + o nome da empresa. Os cargos vêm iguais aos da Atimang.">
              <Input maxLength={60} placeholder="ADM ..." />
            </Form.Item>
          ) : (
            <Form.Item name="situacao" label="Situação" extra="Inativa some da troca de empresa; os dados ficam guardados. A empresa aberta não pode ser inativada.">
              <Radio.Group options={[{ value: 'ATIVA', label: 'Ativa' }, { value: 'INATIVA', label: 'Inativa', disabled: editando?.id === aberta }]} />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Drawer open={!!usuariosDe} onClose={() => { setUsuariosDe(null); carregar(); }} width={980} destroyOnHidden
        title={<Space><TeamOutlined />Usuários de {usuariosDe?.nome}</Space>}>
        {usuariosDe && <Usuarios empresa={{ id: usuariosDe.id, nome: usuariosDe.nome }} />}
      </Drawer>

      <Modal open={!!admDe} title={`Novo ADM em ${admDe?.nome ?? ''}`} okText="Criar" cancelText="Cancelar"
        confirmLoading={salvando} onOk={salvarAdm} onCancel={() => setAdmDe(null)} forceRender>
        <Form form={formAdm} layout="vertical">
          <Form.Item name="nomeAdm" label="Nome do usuário" extra="Vazio: ADM + o nome da empresa. Se a empresa ainda não tem cargos, eles vêm iguais aos da Atimang.">
            <Input maxLength={60} autoFocus />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Empresas;
