// Meus produtos / Produtos consignados: o parceiro cadastra item novo (vai para o catálogo da loja com o SKU na sequência
// dos dele, já marcado como dele e no PDV) e muda o nome, a categoria e a foto dos itens dele. Tudo fica no histórico.
import React, { useEffect, useState } from 'react';
import { Alert, Col, Flex, Form, Image, Input, Modal, Row, Select, Typography, Upload, message } from 'antd';
import { CameraOutlined, PictureOutlined } from '@ant-design/icons';
import { CampoDinheiro, CampoQuantidade } from '../../../../shared/formularios/CamposNumero';
import { brl, pct } from '../../../../shared/utils/formatar';
import { recebePorUnidade } from './regrasMeusProdutos';
import { CadastroDoParceiro, portalApi, ProdutoDoParceiro } from './portalApi';

const { Text } = Typography;
const erroDe = (e: unknown, padrao: string) => message.error(e instanceof Error ? e.message : padrao);

/** Unidades, categorias e o próximo SKU (carrega quando abre). */
const useCadastro = (aberto: boolean) => {
  const [cadastro, setCadastro] = useState<CadastroDoParceiro | null>(null);
  useEffect(() => {
    if (!aberto) return;
    portalApi.cadastro().then(setCadastro).catch(e => erroDe(e, 'Erro ao carregar as categorias.'));
  }, [aberto]);
  return cadastro;
};

const opcoesCategoria = (c: CadastroDoParceiro | null) => (c?.categorias || []).map(x => ({ value: x.id, label: x.nome }));

interface FormNovo { nome: string; idCategoria: number | null; idUnidade: number; preco: number | null; custoCompra: number | null; quantidade: number | null }

export const NovoProduto: React.FC<{ aberto: boolean; comissaoPct: number; onFechar: () => void; onCriado: (itens: ProdutoDoParceiro[], sku: string) => void }> = ({ aberto, comissaoPct, onFechar, onCriado }) => {
  const cadastro = useCadastro(aberto);
  const [form] = Form.useForm<FormNovo>();
  const [salvando, setSalvando] = useState(false);
  const preco = Form.useWatch('preco', form);
  useEffect(() => {
    if (!aberto || !cadastro) return;
    form.setFieldsValue({ idUnidade: cadastro.unidades.find(u => u.sigla === 'UN')?.id, idCategoria: cadastro.categoriaPadrao });
  }, [aberto, cadastro, form]);

  const salvar = async () => {
    const v = await form.validateFields();
    setSalvando(true);
    try {
      const r = await portalApi.criarItem({ nome: v.nome, idCategoria: v.idCategoria ?? null, idUnidade: v.idUnidade,
        preco: v.preco ?? null, custoCompra: v.custoCompra ?? null, quantidade: v.quantidade ?? 0 });
      message.success(`Produto ${r.sku} cadastrado (fica no histórico).`);
      form.resetFields();
      onCriado(r.itens, r.sku);
    } catch (e) { erroDe(e, 'Erro ao cadastrar o produto.'); } finally { setSalvando(false); }
  };

  return (
    <Modal open={aberto} title={`Novo produto${cadastro ? ` · ${cadastro.proximoSku}` : ''}`} okText="Cadastrar" cancelText="Cancelar"
      onOk={salvar} confirmLoading={salvando} onCancel={onFechar} destroyOnHidden width={560}>
      <Form form={form} layout="vertical" requiredMark={false} preserve={false}>
        <Form.Item name="nome" label="Nome (como aparece no PDV)" rules={[{ required: true, whitespace: true, min: 3, message: 'Informe o nome (pelo menos 3 letras).' }]}>
          <Input autoFocus maxLength={255} placeholder="Ex.: Bomba submersa 1cv 220V" />
        </Form.Item>
        <Row gutter={12}>
          <Col span={16}>
            <Form.Item name="idCategoria" label="Categoria" extra="Onde o produto aparece na loja.">
              <Select showSearch allowClear optionFilterProp="label" options={opcoesCategoria(cadastro)} loading={!cadastro} placeholder="Escolha" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="idUnidade" label="Unidade" rules={[{ required: true, message: 'Escolha a unidade.' }]}>
              <Select showSearch optionFilterProp="label" loading={!cadastro}
                options={(cadastro?.unidades || []).map(u => ({ value: u.id, label: `${u.sigla} · ${u.descricao}` }))} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="preco" label="Preço de venda" extra="Vazio: sem preço (não vende no PDV).">
              <CampoDinheiro style={{ width: '100%' }} min={0.01} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="custoCompra" label="Seu custo de compra">
              <CampoDinheiro style={{ width: '100%' }} min={0} precision={4} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="quantidade" label="Quantidade que trouxe" extra="Entra na sua parte da prateleira.">
              <CampoQuantidade style={{ width: '100%' }} min={0} />
            </Form.Item>
          </Col>
        </Row>
        {!!preco && <Text type="secondary">Você recebe {brl(recebePorUnidade(preco, comissaoPct))} por unidade vendida (comissão da loja: {pct(comissaoPct)}).</Text>}
      </Form>
      <Alert style={{ marginTop: 12 }} type="info" showIcon message="Depois de cadastrar, use o botão de foto na linha do produto para pôr a foto." />
    </Modal>
  );
};

/** Nome, categoria e foto de um item dele. */
export const DadosProduto: React.FC<{ item: ProdutoDoParceiro | null; onFechar: () => void; onSalvo: (itens: ProdutoDoParceiro[]) => void; onFoto: () => void }> = ({ item, onFechar, onSalvo, onFoto }) => {
  const cadastro = useCadastro(!!item);
  const [form] = Form.useForm<{ nome: string; idCategoria: number | null }>();
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  useEffect(() => {
    if (item) { form.setFieldsValue({ nome: item.nome, idCategoria: item.idCategoria }); setFoto(item.foto); }
  }, [item, form]);

  const salvar = async () => {
    if (!item) return;
    const v = await form.validateFields();
    setSalvando(true);
    try {
      const r = await portalApi.salvarDados(item.idItem, { nome: v.nome, idCategoria: v.idCategoria ?? null });
      message.success('Salvo (fica no histórico).');
      onSalvo(r.itens);
    } catch (e) { erroDe(e, 'Erro ao salvar o produto.'); } finally { setSalvando(false); }
  };

  const enviarFoto = async (arquivo: File) => {
    if (!item) return;
    if (!arquivo.type.startsWith('image/')) { message.error('Escolha uma imagem (JPG, PNG ou WEBP).'); return; }
    setEnviando(true);
    try {
      await portalApi.enviarFoto(item.idItem, arquivo);
      setFoto(URL.createObjectURL(arquivo));
      message.success('Foto enviada: já aparece na loja e no PDV.');
      onFoto();
    } catch (e) { erroDe(e, 'Erro ao enviar a foto.'); } finally { setEnviando(false); }
  };

  return (
    <Modal open={!!item} title={item ? `${item.sku} · dados e foto` : ''} okText="Salvar" cancelText="Fechar"
      onOk={salvar} confirmLoading={salvando} onCancel={onFechar} destroyOnHidden width={520}>
      <Flex gap={16} align="flex-start">
        <Flex vertical gap={8} align="center" style={{ width: 130 }}>
          {foto
            ? <Image src={foto} width={110} height={110} style={{ objectFit: 'cover', borderRadius: 8 }} />
            : <div style={{ width: 110, height: 110, borderRadius: 8, background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bfbfbf', fontSize: 28 }}><PictureOutlined /></div>}
          {/* clique ou arraste a foto aqui */}
          <Upload.Dragger accept="image/*" showUploadList={false} disabled={enviando} style={{ width: 130 }}
            beforeUpload={f => { enviarFoto(f); return false; }}>
            <Text style={{ fontSize: 12 }}><CameraOutlined /> {enviando ? 'Enviando…' : foto ? 'Trocar foto' : 'Pôr foto'}</Text>
            <div><Text type="secondary" style={{ fontSize: 11 }}>clique ou arraste</Text></div>
          </Upload.Dragger>
        </Flex>
        <Form form={form} layout="vertical" requiredMark={false} style={{ flex: 1 }}>
          <Form.Item name="nome" label="Nome (como aparece no PDV)" rules={[{ required: true, whitespace: true, min: 3, message: 'Informe o nome (pelo menos 3 letras).' }]}>
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item name="idCategoria" label="Categoria" extra="Item de uma família segue a categoria da família.">
            <Select showSearch allowClear optionFilterProp="label" options={opcoesCategoria(cadastro)} loading={!cadastro} />
          </Form.Item>
        </Form>
      </Flex>
    </Modal>
  );
};
