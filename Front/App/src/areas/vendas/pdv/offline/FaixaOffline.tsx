// PDV · modo offline: o aviso no topo quando o servidor (ou o banco) não responde, e a fila de vendas feitas sem
// conexão (quantas faltam subir, as que deram erro e as que já subiram, com o que conferir).
import React, { useState } from 'react';
import { Alert, Button, Drawer, Empty, Flex, List, Modal, Space, Tag, Typography } from 'antd';
import { CloudUploadOutlined } from '@ant-design/icons';
import { brl } from '../../../../shared/utils/formatar';
import { useConexao } from './conexaoStore';
import { filaStore, useFila } from './filaStore';
import { numeroOffline } from './filaVendas';

const { Text } = Typography;
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const FilaDrawer: React.FC<{ aberto: boolean; onFechar: () => void }> = ({ aberto, onFechar }) => {
  const f = useFila();
  const c = useConexao();
  const descartar = (codigo: string) => Modal.confirm({
    title: `Descartar a venda ${numeroOffline(codigo)}?`,
    content: 'Ela sai da fila e não vai para o sistema. Só faça isso se a venda não aconteceu ou se já foi lançada de outro jeito.',
    okText: 'Descartar', okButtonProps: { danger: true }, cancelText: 'Manter',
    onOk: () => filaStore.descartar(codigo),
  });
  return (
    <Drawer title="Vendas feitas sem conexão" open={aberto} onClose={onFechar} width={520} destroyOnHidden>
      <Flex vertical gap={12}>
        <Space>
          <Button type="primary" icon={<CloudUploadOutlined />} loading={f.enviando} disabled={!f.fila.length || c.online === false}
            onClick={() => filaStore.enviar(true)}>Enviar agora</Button>
          {c.online === false && <Text type="secondary">Sem conexão: sobem sozinhas quando ela voltar.</Text>}
        </Space>
        <Text strong>Na fila ({f.fila.length})</Text>
        {f.fila.length ? (
          <List size="small" bordered dataSource={f.fila} renderItem={e => (
            <List.Item actions={[<Button key="d" size="small" danger type="link" onClick={() => descartar(e.codigo)}>Descartar</Button>]}>
              <List.Item.Meta
                title={<Space>{numeroOffline(e.codigo)}<Text type="secondary">{quando(e.feitaEm)}</Text>{e.situacao === 'ERRO' ? <Tag color="red">recusada</Tag> : <Tag color="gold">esperando</Tag>}</Space>}
                description={<>
                  <div>{e.resumo.cliente} · {e.resumo.itens} {e.resumo.itens === 1 ? 'item' : 'itens'} · <b>{brl(e.resumo.total)}</b> · {e.resumo.formas.join(', ')} · {e.operador}</div>
                  {e.erro && <Text type="danger">{e.erro}</Text>}
                </>} />
            </List.Item>
          )} />
        ) : <Empty description="Nenhuma venda esperando." image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        {f.enviadas.length > 0 && <>
          <Text strong>Já subiram</Text>
          <List size="small" bordered dataSource={f.enviadas} renderItem={v => (
            <List.Item>
              <List.Item.Meta title={`${numeroOffline(v.codigo)} → venda ${v.idVenda}`}
                description={<>
                  <div>{v.cliente} · <b>{brl(v.total)}</b></div>
                  {v.conferir && <Text type="warning">Conferir: {v.conferir}</Text>}
                </>} />
            </List.Item>
          )} />
        </>}
      </Flex>
    </Drawer>
  );
};

export const FaixaOffline: React.FC = () => {
  const c = useConexao();
  const f = useFila();
  const [verFila, setVerFila] = useState(false);
  const comErro = f.fila.filter(e => e.situacao === 'ERRO').length;
  const botaoFila = (f.fila.length > 0 || f.enviadas.length > 0) && (
    <Button size="small" onClick={() => setVerFila(true)}>Ver fila{f.fila.length ? ` (${f.fila.length})` : ''}</Button>
  );
  let aviso: React.ReactNode = null;
  if (c.online === false) {
    aviso = c.copiaEm ? (
      <Alert type="warning" showIcon banner action={botaoFila}
        message={`Sem conexão com o servidor · modo offline: a busca usa a cópia de ${quando(c.copiaEm)} (${c.itensNaCopia.toLocaleString('pt-BR')} itens).`}
        description={`Dá para vender em dinheiro, Pix, cartão e fiado; a venda fica guardada neste computador e sobe sozinha quando a conexão voltar.${f.fila.length ? ` Esperando: ${f.fila.length}.` : ''}`} />
    ) : (
      <Alert type="error" showIcon banner action={botaoFila}
        message="Sem conexão com o servidor e sem cópia do catálogo neste computador."
        description="A cópia é baixada quando o PDV abre com conexão. Confira a internet e se o backend está ligado." />
    );
  } else if (comErro > 0) {
    aviso = <Alert type="error" showIcon banner action={botaoFila}
      message={`${comErro} ${comErro === 1 ? 'venda feita sem conexão foi recusada' : 'vendas feitas sem conexão foram recusadas'} pelo servidor: veja o motivo na fila.`} />;
  } else if (f.fila.length > 0 || f.enviando) {
    aviso = <Alert type="info" showIcon banner action={botaoFila}
      message={f.enviando ? `Enviando as vendas feitas sem conexão (${f.fila.length})...` : `${f.fila.length} ${f.fila.length === 1 ? 'venda feita sem conexão esperando' : 'vendas feitas sem conexão esperando'} para subir.`} />;
  } else if (f.enviadas.some(v => v.conferir)) {
    aviso = <Alert type="warning" showIcon banner closable action={botaoFila}
      message="As vendas feitas sem conexão subiram; algumas têm o que conferir (estoque negativo, fiado acima do limite ou desconto sem senha)." />;
  }
  return <>{aviso}<FilaDrawer aberto={verFila} onFechar={() => setVerFila(false)} /></>;
};
