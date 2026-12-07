// Pré-definições da fila de notas: destino dos itens (conferir normal, patrimônio, almoxarifado) e como cadastrar o
// fornecedor novo (perguntar, regular, ocasional, e-commerce). Valem para as notas abertas pela fila daqui em diante.
import React, { useEffect, useState } from 'react';
import { AutoComplete, Form, Modal, Radio, Space, Typography } from 'antd';
import { CANAIS_SUGERIDOS } from '../../../parceiros/fornecedores/classificacaoFornecedor';
import { DESTINOS_ITENS, DestinoItensFila, FORNECEDOR_NOVO, FornecedorNovoFila, PredefinicoesFila } from './predefinicoes';

const { Text } = Typography;

export const PredefinicoesFilaModal: React.FC<{
  open: boolean; valor: PredefinicoesFila; onCancel: () => void; onSalvar: (p: PredefinicoesFila) => void;
}> = ({ open, valor, onCancel, onSalvar }) => {
  const [p, setP] = useState(valor);
  useEffect(() => { if (open) setP(valor); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} title="Pré-definições da fila" okText="Salvar" cancelText="Cancelar" onCancel={onCancel} destroyOnHidden width={620}
      onOk={() => onSalvar({ ...p, canal: p.fornecedor === 'ECOMMERCE' ? (p.canal || '').trim() || null : null })}>
      <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
        Valem para as notas abertas pela fila daqui em diante (Abrir, Próxima nota e Registrar todas). Nota já aberta não muda.
      </Text>
      <Form layout="vertical">
        <Form.Item label="Itens das notas" extra={DESTINOS_ITENS[p.itens].explica}>
          <Radio.Group value={p.itens} onChange={e => setP({ ...p, itens: e.target.value as DestinoItensFila })} optionType="button" buttonStyle="solid"
            options={(Object.keys(DESTINOS_ITENS) as DestinoItensFila[]).map(k => ({ value: k, label: DESTINOS_ITENS[k].rotulo }))} />
        </Form.Item>
        <Form.Item label="Fornecedor ainda não cadastrado"
          extra={p.fornecedor === 'PERGUNTAR' ? 'Abre o cadastro do fornecedor, como sempre.' : 'O emitente é cadastrado sozinho ao abrir a nota, já com esta classificação.'}>
          <Space direction="vertical" size={6}>
            <Radio.Group value={p.fornecedor} onChange={e => setP({ ...p, fornecedor: e.target.value as FornecedorNovoFila, canal: e.target.value === 'ECOMMERCE' ? p.canal || CANAIS_SUGERIDOS[0] : null })}>
              <Space direction="vertical" size={4}>
                {(Object.keys(FORNECEDOR_NOVO) as FornecedorNovoFila[]).map(k => <Radio key={k} value={k}>{FORNECEDOR_NOVO[k]}</Radio>)}
              </Space>
            </Radio.Group>
            {p.fornecedor === 'ECOMMERCE' && (
              <AutoComplete style={{ width: 240 }} value={p.canal || ''} onChange={v => setP({ ...p, canal: String(v || '').slice(0, 60) || null })}
                options={CANAIS_SUGERIDOS.map(c => ({ value: c }))} placeholder="Canal (ex.: Mercado Livre)" />
            )}
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
};
