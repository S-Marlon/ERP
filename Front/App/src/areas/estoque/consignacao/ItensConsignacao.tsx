// Lista de itens de um recebimento, retorno ou troca: busca o item (código, nome ou GTIN), mostra o físico, o nosso e o
// do parceiro, e deixa informar a quantidade (e o custo, no recebimento).
import React, { useRef, useState } from 'react';
import { AutoComplete, Button, Table, Tag, Typography } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { CampoDinheiro, CampoQuantidade } from '../../../shared/formularios/CamposNumero';
import { consignacaoApi, ItemConsignacao } from './consignacaoApi';

const { Text } = Typography;
export const qtdBr = (v: number) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export interface LinhaItem extends ItemConsignacao { quantidade: number | null; custoUnitario: number | null }

export const BuscaItem: React.FC<{ idParceiro: number; onEscolher: (i: ItemConsignacao) => void }> = ({ idParceiro, onEscolher }) => {
  const [texto, setTexto] = useState('');
  const [opcoes, setOpcoes] = useState<ItemConsignacao[]>([]);
  const ultima = useRef(0);
  const buscar = (v: string) => {
    setTexto(v);
    const n = ++ultima.current;
    if (v.trim().length < 2) { setOpcoes([]); return; }
    consignacaoApi.buscarItens(v.trim(), idParceiro).then(r => { if (n === ultima.current) setOpcoes(r); }).catch(() => undefined);
  };
  return (
    <AutoComplete style={{ width: '100%' }} value={texto} onSearch={buscar} onChange={setTexto} placeholder="Buscar item por código, nome ou código de barras"
      options={opcoes.map(i => ({
        value: String(i.idItem),
        label: <span>{i.sku} · {i.nome} <Text type="secondary" style={{ fontSize: 12 }}>(físico {qtdBr(i.total)} · nosso {qtdBr(i.nosso)} · parceiro {qtdBr(i.doParceiro)})</Text></span>,
      }))}
      onSelect={(v: string) => { const i = opcoes.find(x => String(x.idItem) === v); if (i) onEscolher(i); setTexto(''); setOpcoes([]); }} />
  );
};

export const TabelaItens: React.FC<{
  linhas: LinhaItem[]; onMudar: (l: LinhaItem[]) => void; comCusto?: boolean; limite?: (i: LinhaItem) => number | null; rotuloCusto?: string;
}> = ({ linhas, onMudar, comCusto, limite, rotuloCusto = 'Custo un.' }) => {
  const mudar = (idItem: number, x: Partial<LinhaItem>) => onMudar(linhas.map(l => (l.idItem === idItem ? { ...l, ...x } : l)));
  return (
    <Table<LinhaItem> size="small" rowKey="idItem" pagination={false} dataSource={linhas} scroll={{ y: 360 }}
      locale={{ emptyText: 'Nenhum item.' }}
      columns={[
        { title: 'Item', render: (_, l) => <span><Text strong style={{ fontSize: 12 }}>{l.sku}</Text> {l.nome}{l.inconsistente && <Tag color="red" style={{ marginLeft: 4 }}>parceiro acima do físico</Tag>}</span> },
        { title: 'Físico', width: 70, align: 'right', render: (_, l) => qtdBr(l.total) },
        { title: 'Nosso', width: 70, align: 'right', render: (_, l) => qtdBr(l.nosso) },
        { title: 'Parceiro', width: 75, align: 'right', render: (_, l) => qtdBr(l.doParceiro) },
        {
          title: 'Quantidade', width: 120, render: (_, l) => {
            const max = limite ? limite(l) : null;
            return <CampoQuantidade style={{ width: '100%' }} min={0} value={l.quantidade} status={max !== null && (l.quantidade || 0) > max + 0.0001 ? 'error' : undefined}
              onChange={v => mudar(l.idItem, { quantidade: v ?? null })} unidade={l.unidade} />;
          },
        },
        ...(comCusto ? [{
          title: rotuloCusto, width: 130, render: (_: unknown, l: LinhaItem) => (
            <CampoDinheiro style={{ width: '100%' }} min={0} value={l.custoUnitario} onChange={v => mudar(l.idItem, { custoUnitario: v ?? null })} />
          ),
        }] : []),
        { title: '', width: 40, render: (_, l) => <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => onMudar(linhas.filter(x => x.idItem !== l.idItem))} /> },
      ]} />
  );
};
