// Amostras de tema para escolher (campo de formulário: value = id do tema, '' = padrão da empresa).
import React from 'react';
import { Flex, Typography } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { empresaAtual } from '../empresa/empresaAtual';
import { TEMAS, temaDaEmpresa } from './temas';

const { Text } = Typography;

export const EscolherTema: React.FC<{ value?: string; onChange?: (v: string) => void }> = ({ value, onChange }) => {
  const atual = temaDaEmpresa(value, empresaAtual().id).id;
  return (
    <Flex gap={10} wrap>
      {TEMAS.map(t => {
        const sel = t.id === atual;
        return (
          <button key={t.id} type="button" onClick={() => onChange?.(t.id)} title={`Tema ${t.nome}`}
            style={{ border: sel ? `2px solid ${t.primaria}` : '2px solid transparent', borderRadius: 8, padding: 3, background: 'transparent', cursor: 'pointer' }}>
            <Flex vertical align="center" gap={4} style={{ width: 76 }}>
              <div style={{ width: 76, height: 44, borderRadius: 6, background: t.menu, position: 'relative' }}>
                <div style={{ position: 'absolute', right: 6, bottom: 6, width: 24, height: 10, borderRadius: 3, background: t.primaria }} />
                {sel && <CheckOutlined style={{ position: 'absolute', left: 6, top: 6, color: '#fff' }} />}
              </div>
              <Text style={{ fontSize: 12 }}>{t.nome}</Text>
            </Flex>
          </button>
        );
      })}
    </Flex>
  );
};
