// Entrada rápida (Patrimônio / Almoxarifado): uma tabela só com o item da nota, a quantidade e o destino. Itens novos são
// cadastrados com os dados da nota (sem SKU, família ou preço); o operador confere e confirma tudo de uma vez.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Checkbox, Modal, Segmented, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { CampoQuantidade } from '../../../../shared/formularios/CamposNumero';
import { DestinoRapido, EscolhaLinha, escolhasIniciais, situacaoDaLinha } from './entradaRapida';
import { ordenarNumero, ordenarTexto } from '../../../../shared/core/tabelas/tabelas';

const { Text } = Typography;
const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const DESTINOS: Array<{ value: DestinoRapido; label: string }> = [
  { value: 'PATRIMONIO', label: 'Patrimônio' },
  { value: 'ALMOXARIFADO', label: 'Almoxarifado' },
];

export const EntradaRapidaModal: React.FC<{
  open: boolean; itens: any[]; destinoPadrao: DestinoRapido; salvando?: boolean;
  onCancel: () => void; onAplicar: (escolhas: Record<string, EscolhaLinha>) => void;
}> = ({ open, itens, destinoPadrao, salvando, onCancel, onAplicar }) => {
  const [escolhas, setEscolhas] = useState<Record<string, EscolhaLinha>>({});
  useEffect(() => { if (open) setEscolhas(escolhasIniciais(itens, destinoPadrao)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = useMemo(() => itens.filter(i => escolhas[String(i.tempId)]), [itens, escolhas]);
  const deVenda = useMemo(() => itens.filter(i => situacaoDaLinha(i) === 'PRODUTO_VENDA'), [itens]);
  const conferidas = linhas.filter(i => escolhas[String(i.tempId)]?.conferido).length;
  const divergentes = linhas.filter(i => Math.abs((escolhas[String(i.tempId)]?.recebida || 0) - (Number(i.quantidade) || 0)) > 0.0001).length;

  const mudar = (id: string, parte: Partial<EscolhaLinha>) => setEscolhas(e => ({ ...e, [id]: { ...e[id], ...parte } }));
  const todos = (parte: Partial<EscolhaLinha>) => setEscolhas(e => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, { ...v, ...parte }])));

  return (
    <Modal
      open={open} onCancel={onCancel} destroyOnHidden width={1000}
      title="Entrada rápida · Patrimônio e Almoxarifado"
      footer={[
        <Button key="c" onClick={onCancel}>Cancelar</Button>,
        <Button key="ok" type="primary" loading={salvando} disabled={!linhas.length} onClick={() => onAplicar(escolhas)}>
          Confirmar {conferidas} de {linhas.length} item(ns)
        </Button>,
      ]}
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 10 }}>
        Confira o item e a quantidade que chegou. Os itens novos são cadastrados com a descrição da nota; o código (SKU) é gerado na aprovação.
        Depois de confirmar, é só aprovar a entrada.
      </Text>
      <Space wrap style={{ marginBottom: 10 }}>
        <Text>Mandar todos para:</Text>
        {DESTINOS.map(d => <Button key={d.value} size="small" onClick={() => todos({ destino: d.value })}>{d.label}</Button>)}
        <Button size="small" onClick={() => todos({ conferido: true })}>Marcar todos conferidos</Button>
        {divergentes > 0 && <Tag color="orange">{divergentes} com quantidade diferente da nota</Tag>}
      </Space>
      <Table
        size="small" rowKey="tempId" dataSource={linhas} pagination={false} scroll={{ y: 420 }}
        locale={{ emptyText: 'Nenhum item para a entrada rápida: as linhas desta nota são produtos de venda já cadastrados.' }}
        columns={[
          {
            title: <Tooltip title="Conferido: o item chegou e a quantidade está certa">Ok</Tooltip>, width: 50, align: 'center' as const,
            render: (_: unknown, i: any) => <Checkbox checked={escolhas[String(i.tempId)]?.conferido} onChange={e => mudar(String(i.tempId), { conferido: e.target.checked })} />,
          },
          {
            title: 'Item da nota', ellipsis: true, sorter: ordenarTexto<any>(i => i.descricao), render: (_: unknown, i: any) => (
              <div style={{ minWidth: 0 }}>
                <Text strong ellipsis style={{ display: 'block' }} title={i.descricao}>{i.descricao}</Text>
                <Space size={6}>
                  <Text type="secondary" style={{ fontSize: 11 }}>Cód. {i.sku || '—'}{i.ncm ? ` · NCM ${i.ncm}` : ''}</Text>
                  {situacaoDaLinha(i) === 'CADASTRADO'
                    ? <Tag color="green" style={{ fontSize: 10, margin: 0 }}>já cadastrado{i.skuSistema ? `: ${i.skuSistema}` : ''}</Tag>
                    : <Tag style={{ fontSize: 10, margin: 0 }}>novo</Tag>}
                </Space>
              </div>
            ),
          },
          { title: 'Nota', width: 95, align: 'right' as const, sorter: ordenarNumero<any>(i => i.quantidade), render: (_: unknown, i: any) => `${Number(i.quantidade).toLocaleString('pt-BR')} ${i.unidade || ''}` },
          {
            title: 'Chegou', width: 135, sorter: ordenarNumero<any>(i => escolhas[String(i.tempId)]?.recebida), render: (_: unknown, i: any) => {
              const e = escolhas[String(i.tempId)];
              return <CampoQuantidade size="small" min={0} value={e?.recebida} onChange={v => mudar(String(i.tempId), { recebida: Number(v) || 0 })}
                status={Math.abs((e?.recebida || 0) - (Number(i.quantidade) || 0)) > 0.0001 ? 'warning' : undefined} style={{ width: '100%' }} />;
            },
          },
          {
            title: 'Destino', width: 225, sorter: ordenarTexto<any>(i => escolhas[String(i.tempId)]?.destino), render: (_: unknown, i: any) => (
              <Segmented<DestinoRapido> size="small" value={escolhas[String(i.tempId)]?.destino} options={DESTINOS}
                disabled={situacaoDaLinha(i) === 'CADASTRADO'} onChange={v => mudar(String(i.tempId), { destino: v })} />
            ),
          },
          { title: 'Valor un.', width: 110, align: 'right' as const, sorter: ordenarNumero<any>(i => i.valorUnitario), render: (_: unknown, i: any) => brl(i.valorUnitario) },
        ]}
      />
      {deVenda.length > 0 && (
        <Alert type="info" showIcon style={{ marginTop: 10 }}
          message={`${deVenda.length} linha(s) ficaram de fora: estão vinculadas a produtos de venda do catálogo. Confira na lista normal (ou troque o vínculo).`} />
      )}
    </Modal>
  );
};
