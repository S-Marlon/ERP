// Tela da loja aberta numa empresa sem loja (pacote SERVICOS): avisa e leva para a tela inicial da empresa.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Result } from 'antd';
import { ShopOutlined } from '@ant-design/icons';
import { empresaAtual } from './empresaAtual';

export const TelaForaDoPacote: React.FC<{ inicial: string }> = ({ inicial }) => {
  const navigate = useNavigate();
  return (
    <Result icon={<ShopOutlined />} title="Esta tela é da loja"
      subTitle={`${empresaAtual().nome || 'Esta empresa'} não tem loja (vendas, catálogo, estoque e compras ficam de fora).`}
      extra={<Button type="primary" onClick={() => navigate(inicial)}>Ir para o início da empresa</Button>} />
  );
};
