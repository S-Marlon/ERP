// Códigos das opções de um atributo (os que {Atributo:cod} põe no SKU), editados direto do editor de nomes e SKUs.
// O código é da opção, então vale para todas as famílias que usam {Atributo:cod}: a tela mostra quais antes de gravar.
import React, { useEffect, useState } from 'react';
import { Alert, Button, Flex, Input, Modal, Spin, Table, Tag, Tooltip, Typography, message } from 'antd';
import { ThunderboltOutlined } from '@ant-design/icons';
import { atributoEdicaoApi, DetalheAtributo } from '../../atributos/GlobalAttributeManager.api';
import { comConfirmacao } from '../../atributos/EditorAtributoDrawer';
import { codigoEncanamento, codigosAlterados, codigosRepetidos } from '../codigosOpcoes';

const { Text } = Typography;

interface Props {
  atributo: { id: string; nome: string } | null;
  onFechar: () => void;
  /** Lista inteira com os códigos novos (vale na hora na tela) */
  onSalvo: (opcoes: Array<{ valor: string; codigo: string }>) => void;
}

export const CodigosAtributoModal: React.FC<Props> = ({ atributo, onFechar, onSalvo }) => {
  const [d, setD] = useState<DetalheAtributo | null>(null);
  const [codigos, setCodigos] = useState<Record<number, string>>({});
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setD(null); setCodigos({});
    if (!atributo) return;
    atributoEdicaoApi.detalhe(atributo.id).then(setD).catch(e => { message.error(e instanceof Error ? e.message : 'Erro ao carregar.'); onFechar(); });
  }, [atributo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const opcoes = d?.opcoes || [];
  const alteradas = codigosAlterados(opcoes, codigos);
  const repetidos = codigosRepetidos(opcoes, codigos);
  const familiasNoSku = (d?.uso.familiasTemplate || []).filter(f => f.noSku.codigo || f.noNome.codigo);
  const sugeriveis = opcoes.filter(o => codigoEncanamento(o.valor));

  const salvar = async () => {
    if (!d || !alteradas.length) return;
    if (repetidos.size) { message.warning(`Código repetido: ${[...repetidos].join(', ')}. Cada opção precisa do seu.`); return; }
    setSalvando(true);
    try {
      const r = await comConfirmacao(confirmar => atributoEdicaoApi.editarOpcoesLote(d.atributo.id, alteradas, confirmar));
      if (!r) return;
      message.success(`${alteradas.length} código(s) de ${d.atributo.nome} gravado(s). Grave as variações para o SKU mudar.`);
      onSalvo(opcoes.map(o => ({ valor: o.valor, codigo: (codigos[o.id] ?? o.codigo ?? '').trim() })));
      onFechar();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao salvar os códigos.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal open={!!atributo} onCancel={onFechar} destroyOnHidden width={620}
      title={`Códigos de ${atributo?.nome || ''}`}
      okText={`Gravar ${alteradas.length || ''} código(s)`} okButtonProps={{ disabled: !alteradas.length }} confirmLoading={salvando} onOk={salvar}>
      {!d ? <Flex justify="center" style={{ padding: 32 }}><Spin /></Flex> : (
        <Flex vertical gap={10}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            O código entra no SKU quando o modelo tem <Text code>{`{${d.atributo.nome}:cod}`}</Text>. Vazio: o sistema gera um.
          </Text>
          {familiasNoSku.length > 0 && (
            <Alert type="warning" showIcon
              title={`Vale para ${familiasNoSku.length} família(s) que usam o código de ${d.atributo.nome}`}
              description={(
                <div style={{ fontSize: 12, maxHeight: 90, overflowY: 'auto' }}>
                  {familiasNoSku.map(f => <Tag key={f.id} style={{ marginBottom: 2 }}>{f.nome}</Tag>)}
                  <div>O SKU delas só muda quando as variações forem gravadas de novo.</div>
                </div>
              )} />
          )}
          {sugeriveis.length > 0 && (
            <Tooltip title={'Bitola em polegada vira a medida do tubo em mm: 1/2" = 20, 3/4" = 25, 1" = 32, 1.1/4" = 40, 1.1/2" = 50, 2" = 60...'}>
              <Button size="small" icon={<ThunderboltOutlined />} style={{ alignSelf: 'flex-start' }}
                onClick={() => setCodigos(c => ({ ...c, ...Object.fromEntries(sugeriveis.map(o => [o.id, codigoEncanamento(o.valor)])) }))}>
                Preencher pela linha de encanamento (mm)
              </Button>
            </Tooltip>
          )}
          <Table size="small" rowKey="id" pagination={false} dataSource={opcoes} scroll={{ y: 380 }}
            columns={[
              { title: 'Opção', dataIndex: 'valor' },
              {
                title: 'Código no SKU', key: 'codigo', width: 170,
                render: (_, o) => {
                  const atual = codigos[o.id] ?? o.codigo ?? '';
                  const mudou = codigos[o.id] !== undefined && codigos[o.id].trim() !== String(o.codigo || '').trim();
                  return (
                    <Flex gap={4} align="center">
                      <Input size="small" value={atual} maxLength={20} status={repetidos.has(atual.trim().toUpperCase()) ? 'error' : undefined}
                        style={{ fontFamily: 'monospace', background: mudou ? '#fffbe6' : undefined }}
                        onChange={e => setCodigos(c => ({ ...c, [o.id]: e.target.value.replace(/[^A-Za-z0-9._-]/g, '') }))} />
                      {mudou && <Tooltip title={`Era ${o.codigo || '(vazio)'}`}><Text type="secondary" style={{ fontSize: 11 }}>era {o.codigo || '—'}</Text></Tooltip>}
                    </Flex>
                  );
                },
              },
              { title: 'Itens', dataIndex: 'itens', width: 60, align: 'right' as const },
            ]} />
        </Flex>
      )}
    </Modal>
  );
};

export default CodigosAtributoModal;
