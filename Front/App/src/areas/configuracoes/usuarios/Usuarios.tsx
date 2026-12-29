// Configurações › Usuários: quem vende/opera, com o cargo. O nome escolhido no computador vai para o registro da venda.
// A troca é livre, menos para quem tem senha (a troca pede a senha); o último ADM ativo não pode ser desativado nem rebaixado.
// Só o ADM escolhido cadastra, edita e põe senha (o backend confere de novo). Cargo marcado "só PDV e caixa" deixa os
// usuários dele só com o PDV, em qualquer computador (o servidor também fecha o resto).
// Com `empresa`, a mesma tela serve ao master na tela Empresas, para os usuários de qualquer empresa.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Form, Input, Modal, Select, Space, Switch, Table, Tag, Typography, message } from 'antd';
import { EditOutlined, LockOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons';
import { CargoCadastro, RespostaUsuarios, useEhAdm, useEhMaster, UsuarioCadastro, usuarioStore, useUsuarios } from '../../../shared/core/usuarios/usuarioStore';
import { empresaAtual } from '../../../shared/core/empresa/empresaAtual';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { usuariosApiDe } from './usuariosApi';
import { consignacaoApi, Parceiro } from '../../estoque/consignacao/consignacaoApi';

const { Text, Title } = Typography;
const dataHora = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : '—');

interface Formulario { nome: string; idCargo: number; idParceiro: number | null; ativo: boolean }
interface FormSenha { senhaAtual?: string; senha?: string; confirmar?: string }

/** empresa: mexe nos usuários dessa empresa pela tela Empresas (só o master); sem ela, os da empresa aberta. */
const Usuarios: React.FC<{ empresa?: { id: number; nome: string } }> = ({ empresa }) => {
  const usuariosApi = useMemo(() => usuariosApiDe(empresa ? empresa.id : null), [empresa?.id]);
  const outra = !!empresa && empresa.id !== empresaAtual().id;
  const master = useEhMaster();
  const [dados, setDados] = useState<RespostaUsuarios | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [editando, setEditando] = useState<UsuarioCadastro | 'novo' | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form] = Form.useForm<Formulario>();
  const [senhaDe, setSenhaDe] = useState<UsuarioCadastro | null>(null);
  const [formSenha] = Form.useForm<FormSenha>();
  const { atual } = useUsuarios();
  const admDaEmpresa = useEhAdm();
  const adm = empresa ? master : admDaEmpresa;
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();

  const carregar = async () => {
    setCarregando(true);
    try { setDados(outra ? await usuariosApi.listar() : await usuarioStore.recarregar()); } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao carregar os usuários.'); } finally { setCarregando(false); }
  };
  useEffect(() => { carregar(); }, [empresa?.id]);
  // Parceiros de consignação da empresa (para o usuário do parceiro); sem parceiro, o campo não aparece
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  useEffect(() => {
    if (outra) { setParceiros([]); return; } // parceiros são da empresa aberta
    consignacaoApi.parceiros().then(setParceiros).catch(() => setParceiros([]));
  }, [outra]);
  const nomeDoParceiro = (id: number | null | undefined) => (id ? parceiros.find(p => p.id === id)?.nome || `Parceiro ${id}` : null);

  const abrir = (u: UsuarioCadastro | 'novo') => {
    setEditando(u);
    const vendedor = dados?.cargos.find(c => c.nome === 'Vendedor');
    form.setFieldsValue(u === 'novo' ? { nome: '', idCargo: vendedor?.id, idParceiro: null, ativo: true }
      : { nome: u.nome, idCargo: u.idCargo, idParceiro: u.idParceiro ?? null, ativo: u.ativo });
  };

  const salvar = async () => {
    const v = await form.validateFields();
    setSalvando(true);
    try {
      const r = editando === 'novo' ? await usuariosApi.criar({ nome: v.nome, idCargo: v.idCargo, idParceiro: v.idParceiro ?? null })
        // sem o campo de parceiro na tela (outra empresa), mantém o parceiro que o usuário já tem
        : await usuariosApi.salvar((editando as UsuarioCadastro).id, { nome: v.nome, idCargo: v.idCargo, ativo: v.ativo,
          idParceiro: parceiros.length ? v.idParceiro ?? null : (editando as UsuarioCadastro).idParceiro ?? null });
      message.success(editando === 'novo' ? 'Usuário cadastrado.' : 'Usuário salvo.');
      setEditando(null);
      setDados(r);
      usuarioStore.recarregar().catch(() => undefined);  // atualiza a cópia deste computador
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar o usuário.'); } finally { setSalvando(false); }
  };

  const abrirSenha = (u: UsuarioCadastro) => { formSenha.resetFields(); setSenhaDe(u); };
  /** tirar = salva sem senha (só pede a atual) */
  const salvarSenha = async (tirar: boolean) => {
    if (!senhaDe) return;
    const v = await formSenha.validateFields(tirar ? ['senhaAtual'] : undefined);
    setSalvando(true);
    try {
      setDados(await usuariosApi.senha(senhaDe.id, tirar ? '' : v.senha || '', v.senhaAtual || ''));
      message.success(tirar ? 'Senha tirada: a troca para este usuário fica livre.' : 'Senha salva: a troca para este usuário pede a senha.');
      setSenhaDe(null);
      usuarioStore.recarregar().catch(() => undefined);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar a senha do usuário.'); } finally { setSalvando(false); }
  };

  /** Liga ou desliga o "só PDV e caixa" de um cargo */
  const [mudandoCargo, setMudandoCargo] = useState<number | null>(null);
  const mudarAcesso = async (c: CargoCadastro, soPdv: boolean) => {
    setMudandoCargo(c.id);
    try {
      setDados(await usuariosApi.acessoCargo(c.id, soPdv ? 'PDV' : 'COMPLETO'));
      message.success(soPdv ? `${c.nome}: só PDV e caixa.` : `${c.nome}: acesso completo.`);
      usuarioStore.recarregar().catch(() => undefined);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar o acesso do cargo.'); } finally { setMudandoCargo(null); }
  };

  const cargos: CargoCadastro[] = dados?.cargos.filter(c => c.ativo) || [];
  return (
    <div style={empresa ? undefined : { padding: 16, maxWidth: 1000 }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
        {empresa ? <Text type="secondary">Usuários de {empresa.nome}: as mesmas regras de Configurações › Usuários dentro dela.</Text> : (
          <div>
            <Title level={3} style={{ margin: 0 }}><Space><TeamOutlined />Usuários</Space></Title>
            <Text type="secondary">Quem vende e opera o sistema. Em cada computador, clique no nome no topo para trocar; o nome fica no registro da venda.</Text>
          </div>
        )}
        <Button type="primary" icon={<PlusOutlined />} disabled={!dados || !adm} onClick={() => abrir('novo')}>Novo usuário</Button>
      </Space>
      {!adm && dados && (
        <Alert style={{ marginTop: 12 }} type="info" showIcon message={empresa ? 'Só o master mexe nos usuários das empresas' : 'Só o ADM cadastra e muda usuários'}
          description={empresa ? 'Entre na empresa principal e escolha o ADM dela no topo (clique no nome do usuário).'
            : 'Para cadastrar, editar ou pôr senha, escolha o ADM no topo (clique no nome do usuário).'} />
      )}

      <Table style={{ marginTop: 12 }} rowKey="id" size={tamanho} loading={carregando} dataSource={dados?.usuarios || []} pagination={paginacao}
        rowClassName={u => (u.ativo ? '' : 'linha-inativa')}
        columns={[
          { title: 'Nome', dataIndex: 'nome', render: (v: string, u) => <Space>{v}{atual?.id === u.id && <Tag color="blue">neste computador</Tag>}</Space> },
          { title: 'Cargo', dataIndex: 'cargo', width: 200, render: (v: string, u) => <>{v}{u.idParceiro ? <Tag color="purple" style={{ marginLeft: 6 }}>acesso de {nomeDoParceiro(u.idParceiro)}</Tag>
            : u.acesso === 'PDV' && <Tag color="cyan" style={{ marginLeft: 6 }}>só PDV</Tag>}</> },
          { title: 'Senha', dataIndex: 'temSenha', width: 110, render: (v: boolean) => (v ? <Tag icon={<LockOutlined />} color="gold">pede senha</Tag> : <Text type="secondary">livre</Text>) },
          { title: 'Situação', dataIndex: 'ativo', width: 110, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Ativo' : 'Inativo'}</Tag> },
          { title: 'Último uso', dataIndex: 'ultimoUso', width: 150, render: (v: string | null) => dataHora(v) },
          {
            title: '', key: 'a', width: 180, render: (_, u) => (
              <Space size={4}>
                <Button size="small" icon={<EditOutlined />} disabled={!adm} onClick={() => abrir(u)}>Editar</Button>
                <Button size="small" icon={<LockOutlined />} disabled={!adm} onClick={() => abrirSenha(u)}>Senha</Button>
              </Space>
            ),
          },
        ]} />
      <style>{'.linha-inativa td { opacity: .5; }'}</style>

      <Title level={5} style={{ marginTop: 24 }}>Cargos</Title>
      <Text type="secondary">Cargo só PDV e caixa: quem tem esse cargo vê só o PDV (com abrir, sangria, suprimento e fechar o caixa, e
        receber o fiado), em qualquer computador. Não abre financeiro, compras, catálogo, configurações nem o histórico de caixas.</Text>
      <Table style={{ marginTop: 8, maxWidth: 560 }} rowKey="id" size="small" pagination={false} dataSource={cargos}
        columns={[
          { title: 'Cargo', dataIndex: 'nome' },
          { title: 'Usuários', key: 'u', width: 90, align: 'right', render: (_, c) => (dados?.usuarios || []).filter(u => u.ativo && u.idCargo === c.id).length },
          {
            title: 'Só PDV e caixa', dataIndex: 'acesso', width: 140, render: (v: string, c) => (
              <Switch size="small" checked={v === 'PDV'} loading={mudandoCargo === c.id} disabled={!adm || c.nivel >= 100}
                title={c.nivel >= 100 ? 'O ADM tem sempre o acesso completo.' : undefined} onChange={on => mudarAcesso(c, on)} />
            ),
          },
        ]} />

      <Modal open={!!editando} title={editando === 'novo' ? 'Novo usuário' : 'Editar usuário'} okText="Salvar" cancelText="Cancelar"
        confirmLoading={salvando} onOk={salvar} onCancel={() => setEditando(null)} forceRender>
        <Form form={form} layout="vertical">
          <Form.Item name="nome" label="Nome (como aparece na venda)" rules={[{ required: true, whitespace: true, message: 'Informe o nome.' }, { min: 2, message: 'Nome muito curto.' }]}>
            <Input maxLength={60} autoFocus />
          </Form.Item>
          <Form.Item name="idCargo" label="Cargo" rules={[{ required: true, message: 'Escolha o cargo.' }]}>
            <Select options={cargos.map(c => ({ value: c.id, label: c.acesso === 'PDV' ? `${c.nome} (só PDV e caixa)` : c.nome }))} />
          </Form.Item>
          {parceiros.length > 0 && (
            <Form.Item name="idParceiro" label="Parceiro de consignação"
              extra="Usuário de um parceiro só vê os produtos dele (Meus produtos): preço, custo, ajuste e contagem, com histórico. O resto da loja fica fechado.">
              <Select allowClear placeholder="Nenhum (usuário da loja)" options={parceiros.map(p => ({ value: p.id, label: p.nome }))} />
            </Form.Item>
          )}
          {editando !== 'novo' && (
            <Form.Item name="ativo" label="Ativo" valuePropName="checked" extra="Inativo some da lista de troca, mas continua nas vendas antigas.">
              <Switch />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal open={!!senhaDe} title={`Senha de ${senhaDe?.nome ?? ''}`} onCancel={() => setSenhaDe(null)} destroyOnHidden width={400}
        footer={<Space>
          {senhaDe?.temSenha && <Button danger loading={salvando} onClick={() => salvarSenha(true)}>Tirar a senha</Button>}
          <Button onClick={() => setSenhaDe(null)}>Cancelar</Button>
          <Button type="primary" loading={salvando} onClick={() => salvarSenha(false)}>Salvar senha</Button>
        </Space>}>
        <Text type="secondary">Com senha, escolher este usuário no topo pede a senha. Sem senha, qualquer um troca com um clique.
          {senhaDe?.temSenha && senhaDe.id !== atual?.id && ' Como ADM, você troca a senha dele sem a atual.'}</Text>
        <Form form={formSenha} layout="vertical" style={{ marginTop: 12 }} onFinish={() => salvarSenha(false)}>
          {senhaDe?.temSenha && senhaDe.id === atual?.id && (
            <Form.Item name="senhaAtual" label="Senha atual" rules={[{ required: true, message: 'Informe a senha atual.' }]}>
              <Input.Password autoFocus autoComplete="current-password" />
            </Form.Item>
          )}
          <Form.Item name="senha" label={senhaDe?.temSenha ? 'Senha nova' : 'Senha'} rules={[{ required: true, message: 'Informe a senha.' }, { min: 4, message: 'Pelo menos 4 caracteres.' }]}>
            <Input.Password autoFocus={!senhaDe?.temSenha} maxLength={60} autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="confirmar" label="Repita a senha" dependencies={['senha']}
            rules={[{ required: true, message: 'Repita a senha.' }, ({ getFieldValue }) => ({
              validator: (_, v) => (!v || v === getFieldValue('senha') ? Promise.resolve() : Promise.reject(new Error('As senhas não são iguais.'))),
            })]}>
            <Input.Password maxLength={60} autoComplete="new-password" onPressEnter={() => formSenha.submit()} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Usuarios;
