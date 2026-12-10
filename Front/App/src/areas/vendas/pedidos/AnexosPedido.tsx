// Documentos do pedido: NF-e (PDF e XML), pedido de compra do cliente, comprovante, canhoto. O XML da NF-e é lido no servidor:
// número, série, chave e emissão podem ir direto para o faturamento, e o valor/destinatário são conferidos com o pedido.
import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Empty, Flex, Input, List, Popconfirm, Select, Space, Tag, Tooltip, Typography, Upload, message } from 'antd';
import { DeleteOutlined, FileTextOutlined, PaperClipOutlined, UploadOutlined } from '@ant-design/icons';
import { API_URL } from '../../../shared/api/config';
import { brl } from '../../../shared/utils/formatar';
import { pedidosFaturadosApi, TIPOS_ANEXO, type AnexoPedido, type NfeDoXml, type TipoAnexo } from './pedidosFaturadosApi';

const { Text } = Typography;
const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const dataBr = (s: string) => `${s.slice(0, 10).split('-').reverse().join('/')} ${s.slice(11, 16)}`;
const tamanho = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const lerArquivo = (arquivo: File) => new Promise<string>((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result));
  leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
  leitor.readAsDataURL(arquivo);
});

/** Tipo sugerido pelo nome do arquivo (o operador pode trocar antes de enviar). */
const tipoPeloNome = (nome: string): TipoAnexo => {
  if (/\.xml$/i.test(nome)) return 'NFE_XML';
  if (/danfe|nf-?e|nota/i.test(nome)) return 'NFE_PDF';
  if (/canhoto|entrega/i.test(nome)) return 'CANHOTO';
  if (/comprovante|pix|recibo/i.test(nome)) return 'COMPROVANTE';
  return 'OUTRO';
};

export const AnexosPedido: React.FC<{
  idPedido: number;
  /** Só enquanto o pedido não foi faturado: leva número/série/chave/emissão do XML para o faturamento. */
  onUsarNfe?: (nfe: NfeDoXml) => void;
}> = ({ idPedido, onUsarNfe }) => {
  const [anexos, setAnexos] = useState<AnexoPedido[] | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [tipo, setTipo] = useState<TipoAnexo>('OUTRO');
  const [observacao, setObservacao] = useState('');
  const [enviando, setEnviando] = useState(false);

  const carregar = () => pedidosFaturadosApi.anexos(idPedido).then(setAnexos)
    .catch(e => { setAnexos([]); message.error(e instanceof Error ? e.message : 'Erro ao listar os documentos.'); });
  useEffect(() => { setAnexos(null); setArquivo(null); carregar(); }, [idPedido]); // eslint-disable-line react-hooks/exhaustive-deps

  const enviar = async () => {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const novo = await pedidosFaturadosApi.anexar(idPedido, { tipo, arquivo: { nome: arquivo.name, conteudo: await lerArquivo(arquivo) }, observacao: observacao.trim() || undefined });
      message.success('Documento anexado.');
      if (novo.avisos.length) message.warning(novo.avisos.join(' '), 8);
      if (novo.nfe && onUsarNfe) { onUsarNfe(novo.nfe); message.info(`NF-e ${novo.nfe.numero} levada para o faturamento: confira e fature.`); }
      setArquivo(null); setObservacao('');
      carregar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao anexar o documento.'); } finally { setEnviando(false); }
  };

  const apagar = async (a: AnexoPedido) => {
    try { await pedidosFaturadosApi.apagarAnexo(idPedido, a.idAnexo); message.success('Documento apagado.'); carregar(); } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao apagar o documento.');
    }
  };

  return (
    <Card size="small" title={<Space><PaperClipOutlined />Documentos{anexos?.length ? ` (${anexos.length})` : ''}</Space>}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Upload.Dragger accept=".pdf,.xml,.jpg,.jpeg,.png,.webp" showUploadList={false} maxCount={1} style={{ padding: 4 }}
          beforeUpload={f => {
            if (f.size > TAMANHO_MAXIMO) { message.warning('Arquivo maior que 10 MB.'); return Upload.LIST_IGNORE; }
            setArquivo(f); setTipo(tipoPeloNome(f.name)); return false;
          }}>
          <Space><UploadOutlined />{arquivo
            ? <Text>{arquivo.name} · {tamanho(arquivo.size)} <Text type="secondary">(clique ou solte outro para trocar)</Text></Text>
            : <Text type="secondary">Solte aqui a NF-e (PDF ou XML), o pedido do cliente, comprovante ou canhoto · ou clique para escolher</Text>}</Space>
        </Upload.Dragger>
        {arquivo && (
          <Flex gap={8} wrap>
            <Select style={{ width: 230 }} value={tipo} onChange={setTipo} popupMatchSelectWidth={false}
              options={(Object.keys(TIPOS_ANEXO) as TipoAnexo[]).map(t => ({ value: t, label: TIPOS_ANEXO[t] }))} />
            <Input style={{ flex: '1 1 200px' }} placeholder="Observação (opcional)" maxLength={255} value={observacao} onChange={e => setObservacao(e.target.value)} />
            <Button type="primary" loading={enviando} onClick={enviar}>Anexar</Button>
          </Flex>
        )}
        {anexos === null ? null : anexos.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum documento anexado." /> : (
          <List size="small" dataSource={anexos} renderItem={a => (
            <List.Item actions={[
              <Popconfirm key="x" title="Apagar este documento?" description="O arquivo é apagado do servidor." okText="Apagar" cancelText="Voltar" onConfirm={() => apagar(a)}>
                <Tooltip title="Apagar"><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Tooltip>
              </Popconfirm>,
            ]}>
              <Space direction="vertical" size={0} style={{ width: '100%' }}>
                <Space size={6} wrap>
                  <Tag style={{ margin: 0 }}>{TIPOS_ANEXO[a.tipo] || a.tipo}</Tag>
                  <a href={`${API_URL}${a.url}`} target="_blank" rel="noreferrer"><FileTextOutlined /> {a.nome}</a>
                  <Text type="secondary" style={{ fontSize: 12 }}>{tamanho(a.bytes)} · {dataBr(a.quando)} · {a.operador}</Text>
                </Space>
                {a.observacao && <Text style={{ fontSize: 12 }}>{a.observacao}</Text>}
                {a.nfe && (
                  <Space size={6} wrap>
                    <Text style={{ fontSize: 12 }}>NF-e {a.nfe.numero} série {a.nfe.serie}{a.nfe.emitidaEm ? ` · ${a.nfe.emitidaEm.split('-').reverse().join('/')}` : ''}{a.nfe.valor !== null ? ` · ${brl(a.nfe.valor)}` : ''}{a.nfe.destinatarioNome ? ` · ${a.nfe.destinatarioNome}` : ''}</Text>
                    {onUsarNfe && <Button size="small" type="link" style={{ padding: 0 }} onClick={() => onUsarNfe(a.nfe!)}>Usar no faturamento</Button>}
                  </Space>
                )}
                {a.avisos.map(v => <Alert key={v} type="warning" showIcon title={v} style={{ padding: '2px 8px', fontSize: 12 }} />)}
              </Space>
            </List.Item>
          )} />
        )}
      </Space>
    </Card>
  );
};
