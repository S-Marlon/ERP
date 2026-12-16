// Computador de balcão: janela que pede a senha de autorização para mostrar todas as telas por um tempo,
// e a tela que aparece no lugar de uma tela escondida.
import React, { useState } from 'react';
import { Button, Form, Input, Modal, Result, Typography, message } from 'antd';
import { LockOutlined, UnlockOutlined } from '@ant-design/icons';
import { estacaoStore, useEstacao } from './estacaoStore';
import { MINUTOS_LIBERADO } from './estacao';

const { Text } = Typography;

export const JanelaLiberar: React.FC<{ aberta: boolean; onFechar: () => void; onLiberado?: () => void }> = ({ aberta, onFechar, onLiberado }) => {
  const [form] = Form.useForm<{ senha: string }>();
  const [conferindo, setConferindo] = useState(false);
  const confirmar = async () => {
    const { senha } = await form.validateFields();
    setConferindo(true);
    try {
      await estacaoStore.liberar(senha);
      message.success(`Telas liberadas por ${MINUTOS_LIBERADO} minutos.`);
      form.resetFields();
      onFechar();
      onLiberado?.();
    } catch (e: any) {
      form.setFields([{ name: 'senha', errors: [e?.message || 'Erro ao conferir a senha.'] }]);
    } finally {
      setConferindo(false);
    }
  };
  return (
    <Modal title={<><UnlockOutlined /> Liberar todas as telas</>} open={aberta} onCancel={onFechar} onOk={confirmar}
      okText="Liberar" cancelText="Cancelar" confirmLoading={conferindo} destroyOnHidden>
      <Text type="secondary">
        Este computador é de balcão e mostra só algumas telas. Com a senha de autorização (a de Vendas › Regras de venda),
        todas aparecem por {MINUTOS_LIBERADO} minutos e depois somem sozinhas.
      </Text>
      <Form form={form} layout="vertical" style={{ marginTop: 12 }} onFinish={confirmar}>
        <Form.Item name="senha" label="Senha de autorização" rules={[{ required: true, message: 'Informe a senha.' }]}>
          <Input.Password autoFocus autoComplete="off" />
        </Form.Item>
      </Form>
    </Modal>
  );
};

/** Aparece no lugar de uma tela que este computador (balcão) não mostra. */
export const TelaEscondida: React.FC = () => {
  const { config } = useEstacao();
  const [liberar, setLiberar] = useState(false);
  return (
    <>
      <Result icon={<LockOutlined />} title="Tela não liberada neste computador"
        subTitle={`${config.nome || 'Este computador'} está como balcão e mostra só as telas de venda. Para abrir esta, peça a senha de autorização.`}
        extra={<Button type="primary" icon={<UnlockOutlined />} onClick={() => setLiberar(true)}>Liberar com a senha</Button>} />
      <JanelaLiberar aberta={liberar} onFechar={() => setLiberar(false)} />
    </>
  );
};
