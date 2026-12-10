// Linha do tempo de um orçamento: criado, alterações (o que mudou nos itens, antes → depois), pagamentos, suspensão e venda/pedido.
import React, { useEffect, useState } from 'react';
import { Alert, Drawer, Empty, Space, Spin, Table, Tag, Timeline, Typography } from 'antd';
import { pedidosAbertosApi, type EventoHistorico, type EventoPedido } from '../pdv/services/pedidosAbertosApi';
import { brl, dataBr } from '../../../shared/utils/formatar';

const { Text } = Typography;

export const EVENTO_HISTORICO: Record<EventoHistorico, { texto: string; cor: string }> = {
  CRIADO: { texto: 'Criado', cor: 'blue' },
  ALTERADO: { texto: 'Alterado', cor: 'orange' },
  RENEGOCIADO: { texto: 'Renegociado', cor: 'orange' },
  VALIDADE_RENOVADA: { texto: 'Validade renovada', cor: 'cyan' },
  PAGAMENTO_RECEBIDO: { texto: 'Pagamento recebido', cor: 'green' },
  PAGAMENTO_DEVOLVIDO: { texto: 'Pagamento devolvido', cor: 'red' },
  SUSPENSO: { texto: 'Suspenso no PDV', cor: 'gold' },
  VENDIDO: { texto: 'Virou venda', cor: 'green' },
  VIROU_PEDIDO: { texto: 'Virou pedido', cor: 'green' },
  DEVOLUCAO: { texto: 'Devolução', cor: 'red' },
};

const qtd = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

type LinhaMudanca = { chave: string; tipo: 'INCLUIDO' | 'REMOVIDO' | 'ALTERADO'; nome: string; unidade?: string | null; qtdAntes: number | null; qtdDepois: number | null; precoAntes: number | null; precoDepois: number | null; totalAntes: number | null; totalDepois: number | null };

const mudancas = (d: NonNullable<EventoPedido['detalhe']>): LinhaMudanca[] => [
  ...d.incluidos.map((l, i) => ({ chave: `i${i}`, tipo: 'INCLUIDO' as const, nome: l.nome, unidade: l.unidade, qtdAntes: null, qtdDepois: l.quantidade, precoAntes: null, precoDepois: l.preco, totalAntes: null, totalDepois: l.total })),
  ...d.removidos.map((l, i) => ({ chave: `r${i}`, tipo: 'REMOVIDO' as const, nome: l.nome, unidade: l.unidade, qtdAntes: l.quantidade, qtdDepois: null, precoAntes: l.preco, precoDepois: null, totalAntes: l.total, totalDepois: null })),
  ...d.alterados.map((l, i) => ({ chave: `a${i}`, tipo: 'ALTERADO' as const, nome: l.nome, unidade: l.unidade, qtdAntes: l.quantidadeAntes, qtdDepois: l.quantidadeDepois, precoAntes: l.precoAntes, precoDepois: l.precoDepois, totalAntes: l.totalAntes, totalDepois: l.totalDepois })),
];

const TIPO_MUDANCA = { INCLUIDO: { texto: 'incluído', cor: 'green' }, REMOVIDO: { texto: 'removido', cor: 'red' }, ALTERADO: { texto: 'alterado', cor: 'orange' } };

const antesDepois = (a: number | null, d: number | null, fmt: (v: number) => string) => {
  if (a === null) return <b>{fmt(d ?? 0)}</b>;
  if (d === null) return <Text delete type="secondary">{fmt(a)}</Text>;
  if (Math.abs(a - d) < 0.00005) return fmt(d);
  return <span><Text type="secondary">{fmt(a)}</Text> → <b>{fmt(d)}</b></span>;
};

const TabelaMudancas: React.FC<{ detalhe: NonNullable<EventoPedido['detalhe']> }> = ({ detalhe }) => (
  <Table<LinhaMudanca> size="small" rowKey="chave" pagination={false} dataSource={mudancas(detalhe)} style={{ marginTop: 6 }}
    columns={[
      { title: '', dataIndex: 'tipo', width: 80, render: (t: LinhaMudanca['tipo']) => <Tag color={TIPO_MUDANCA[t].cor} style={{ margin: 0 }}>{TIPO_MUDANCA[t].texto}</Tag> },
      { title: 'Item', dataIndex: 'nome', render: (n: string) => <Text style={{ fontSize: 12 }}>{n}</Text> },
      { title: 'Qtd', key: 'q', width: 110, align: 'right' as const, render: (_, l) => <span style={{ fontSize: 12 }}>{antesDepois(l.qtdAntes, l.qtdDepois, qtd)} {l.unidade || ''}</span> },
      { title: 'Unitário', key: 'p', width: 150, align: 'right' as const, render: (_, l) => <span style={{ fontSize: 12 }}>{antesDepois(l.precoAntes, l.precoDepois, brl)}</span> },
      { title: 'Total', key: 't', width: 150, align: 'right' as const, render: (_, l) => <span style={{ fontSize: 12 }}>{antesDepois(l.totalAntes, l.totalDepois, brl)}</span> },
    ]} />
);

export const HistoricoOrcamento: React.FC<{ id: number | null; onFechar: () => void }> = ({ id, onFechar }) => {
  const [eventos, setEventos] = useState<EventoPedido[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    setEventos(null); setErro(null);
    pedidosAbertosApi.historico(id).then(setEventos).catch(e => setErro(e instanceof Error ? e.message : 'Erro ao carregar o histórico.'));
  }, [id]);

  return (
    <Drawer open={id !== null} onClose={onFechar} width={760} title={id ? `Histórico do orçamento Nº ${id}` : ''} destroyOnHidden>
      {erro && <Alert type="error" showIcon title={erro} />}
      {!erro && eventos === null && <Spin />}
      {eventos && eventos.length === 0 && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sem histórico: o registro das alterações começou em 10/12/2026." />
      )}
      {eventos && eventos.length > 0 && (
        <>
          <Timeline items={eventos.map(e => ({
            color: EVENTO_HISTORICO[e.evento]?.cor || 'gray',
            content: (
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Space size={6} wrap>
                  <Tag color={EVENTO_HISTORICO[e.evento]?.cor} style={{ margin: 0 }}>{EVENTO_HISTORICO[e.evento]?.texto || e.evento}</Tag>
                  <Text type="secondary" style={{ fontSize: 12 }}>{dataBr(e.quando.slice(0, 10))} {e.quando.slice(11, 16)} · {e.operador}</Text>
                </Space>
                <Text>{e.descricao}</Text>
                {e.motivo && <Text style={{ fontSize: 12 }}><b>Motivo:</b> {e.motivo}</Text>}
                {e.detalhe && <TabelaMudancas detalhe={e.detalhe} />}
              </Space>
            ),
          }))} />
          <Text type="secondary" style={{ fontSize: 12 }}>O registro das alterações começou em 10/12/2026; o que aconteceu antes disso não aparece aqui.</Text>
        </>
      )}
    </Drawer>
  );
};
