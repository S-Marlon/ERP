// Etiqueta e escolha da classificação do fornecedor (regular, ocasional, e-commerce). Usados na lista de Fornecedores e
// no cadastro do fornecedor pela Entrada de NF.
import React from 'react';
import { AutoComplete, Radio, Space, Tag, Tooltip, Typography } from 'antd';
import { CANAIS_SUGERIDOS, CLASSIFICACOES, ClassificacaoFornecedor, rotuloClassificacao } from './classificacaoFornecedor';

const { Text } = Typography;

export const TagClassificacao: React.FC<{ classificacao?: ClassificacaoFornecedor; canal?: string | null; mostrarRegular?: boolean; pequena?: boolean }> =
  ({ classificacao = 'REGULAR', canal = null, mostrarRegular = false, pequena = false }) => {
    if (classificacao === 'REGULAR' && !mostrarRegular) return null;
    return (
      <Tooltip title={CLASSIFICACOES[classificacao]?.explica}>
        <Tag color={CLASSIFICACOES[classificacao]?.cor} style={{ margin: 0, ...(pequena ? { fontSize: 10 } : {}) }}>
          {rotuloClassificacao({ classificacao, canal })}
        </Tag>
      </Tooltip>
    );
  };

export interface EscolhaClassificacao { classificacao: ClassificacaoFornecedor; canal: string | null }

export const CampoClassificacao: React.FC<{ value: EscolhaClassificacao; onChange: (v: EscolhaClassificacao) => void; disabled?: boolean }> =
  ({ value, onChange, disabled }) => (
    <Space direction="vertical" size={6} style={{ width: '100%' }}>
      <Radio.Group
        disabled={disabled}
        value={value.classificacao}
        onChange={e => onChange({ classificacao: e.target.value, canal: e.target.value === 'ECOMMERCE' ? value.canal || CANAIS_SUGERIDOS[0] : null })}
        optionType="button"
        buttonStyle="solid"
        options={(Object.keys(CLASSIFICACOES) as ClassificacaoFornecedor[]).map(c => ({ value: c, label: CLASSIFICACOES[c].rotulo }))}
      />
      <Text type="secondary" style={{ fontSize: 12 }}>{CLASSIFICACOES[value.classificacao].explica}</Text>
      {value.classificacao === 'ECOMMERCE' && (
        <AutoComplete
          disabled={disabled}
          style={{ width: 240 }}
          value={value.canal || ''}
          onChange={canal => onChange({ ...value, canal: String(canal || '').slice(0, 60) || null })}
          options={CANAIS_SUGERIDOS.map(c => ({ value: c }))}
          placeholder="Onde comprou (ex.: Mercado Livre)"
        />
      )}
    </Space>
  );
