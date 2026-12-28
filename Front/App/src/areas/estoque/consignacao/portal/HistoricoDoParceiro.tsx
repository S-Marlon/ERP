// Histórico do que o parceiro mudou pelo acesso dele (preço, custo, ajuste e contagem, de sistema_auditoria).
// Usado no acesso do parceiro (Meus produtos) e na tela de Consignação da loja, para o dono acompanhar.
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Empty, Table, Tag, Tooltip, Typography, message } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { usePaginacao, useTamanhoTabela } from '../../../../shared/core/tabelas/usePaginacao';
import { brl, brl4 } from '../../../../shared/utils/formatar';
import { dataHoraBr } from '../relatorioConta';
import { qtdBr } from '../ItensConsignacao';
import { LinhaAuditoria, ROTULO_ACAO } from './portalApi';

const { Text } = Typography;

/** `buscar` traz as linhas (do próprio parceiro ou de um parceiro escolhido pela loja); `chave` muda → carrega de novo. */
export const HistoricoDoParceiro: React.FC<{ buscar: () => Promise<LinhaAuditoria[]>; chave?: string | number }> = ({ buscar, chave }) => {
  const [linhas, setLinhas] = useState<LinhaAuditoria[]>([]);
  const [carregando, setCarregando] = useState(false);
  const tamanho = useTamanhoTabela();
  const paginacao = usePaginacao();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const carregar = useCallback(() => {
    setCarregando(true);
    buscar().then(setLinhas)
      .catch(e => message.error(e instanceof Error ? e.message : 'Erro ao carregar o histórico.'))
      .finally(() => setCarregando(false));
  }, [chave]);
  useEffect(() => { carregar(); }, [carregar]);
  const valor = (l: LinhaAuditoria, v: string | null) => (v === null ? '—' : l.acao === 'PRECO' ? brl(Number(v)) : l.acao === 'CUSTO' ? brl4(Number(v)) : qtdBr(Number(v)));
  return (
    <Card size="small" title={`Histórico · ${linhas.length} mudança(s)`} styles={{ body: { padding: 0 } }}
      extra={<Tooltip title="Recarregar"><Button size="small" icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>}>
      <Table<LinhaAuditoria> size={tamanho} rowKey="id" loading={carregando} dataSource={linhas} pagination={paginacao}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada mudado ainda" /> }}
        columns={[
          { title: 'Quando', width: 130, render: (_, l) => dataHoraBr(l.quando) },
          { title: 'O quê', width: 100, render: (_, l) => <Tag color={ROTULO_ACAO[l.acao].cor}>{ROTULO_ACAO[l.acao].rotulo}</Tag> },
          { title: 'Item', render: (_, l) => <span><Text strong style={{ fontSize: 12 }}>{l.sku}</Text> {l.nome}</span> },
          { title: 'Antes → depois', width: 170, render: (_, l) => <>{valor(l, l.antes)} → <b>{valor(l, l.depois)}</b></> },
          { title: 'Quem', dataIndex: 'operador', width: 120 },
          { title: 'Motivo', dataIndex: 'observacao', render: (v: string | null) => v || '' },
        ]} />
    </Card>
  );
};
