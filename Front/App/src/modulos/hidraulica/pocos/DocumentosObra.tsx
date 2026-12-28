// Obra › Documentos e NFS-e: anexar a nota de serviço (PDF e XML; número, data, valor e tomador saem do XML), o
// contrato assinado, a autorização de serviço assinada (marca a etapa do processo), comprovantes, ART e outros. Avisa quando a nota é de outro CPF/CNPJ ou de outro valor que o da obra.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Input, Popconfirm, Row, Select, Space, Table, Tag, Typography, Upload, message } from 'antd';
import { DeleteOutlined, DownloadOutlined, FilePdfOutlined, FileTextOutlined, PaperClipOutlined, WarningOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { API_URL } from '../../../shared/api/config';
import { formatarDocumento } from '../../../shared/formularios/documentos';
import { ArquivoDocumento, dataBr, AnexoObra, documentosObraApi, TipoDocumentoObra, TIPOS_DOCUMENTO_OBRA } from './obrasApi';
import { brlOuTraco as brl } from '../../../shared/utils/formatar';

const { Text } = Typography;
const LIMITE = 10 * 1024 * 1024;
const link = (u: string | null) => (u ? (/^https?:/.test(u) ? u : `${API_URL}${u}`) : null);

/** Lê o arquivo escolhido como data URL; XML com tipo vazio ou genérico vai como application/xml. */
const lerArquivo = (f: File): Promise<ArquivoDocumento> => new Promise((ok, falha) => {
  if (f.size > LIMITE) { falha(new Error(`${f.name}: maior que 10 MB.`)); return; }
  const leitor = new FileReader();
  leitor.onload = () => {
    let conteudo = String(leitor.result || '');
    if (/\.xml$/i.test(f.name)) conteudo = conteudo.replace(/^data:[^;]*;base64,/, 'data:application/xml;base64,');
    ok({ nome: f.name, conteudo });
  };
  leitor.onerror = () => falha(new Error(`Não deu para ler ${f.name}.`));
  leitor.readAsDataURL(f);
});

const Escolher: React.FC<{ arquivo: File | null; accept: string; rotulo: string; icone: React.ReactNode; onEscolher: (f: File | null) => void }> = ({ arquivo, accept, rotulo, icone, onEscolher }) => (
  <Space size={4}>
    <Upload accept={accept} showUploadList={false} beforeUpload={f => { onEscolher(f); return false; }}>
      <Button icon={icone}>{arquivo ? 'Trocar' : rotulo}</Button>
    </Upload>
    {arquivo && <Tag closable onClose={() => onEscolher(null)} style={{ margin: 0, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>{arquivo.name}</Tag>}
  </Space>
);

export const DocumentosDaObra: React.FC<{ idObra: number }> = ({ idObra }) => {
  const [lista, setLista] = useState<AnexoObra[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [tipo, setTipo] = useState<TipoDocumentoObra>('NFSE');
  const [descricao, setDescricao] = useState('');
  const [pdf, setPdf] = useState<File | null>(null);
  const [xml, setXml] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setLista(await documentosObraApi.listar(idObra)); } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
  }, [idObra]);
  useEffect(() => { void carregar(); }, [carregar]);
  // sem nota anexada ainda, o tipo sugerido é a NFS-e
  useEffect(() => { if (!carregando) setTipo(lista.some(d => d.tipo === 'NFSE') ? 'OUTRO' : 'NFSE'); }, [carregando]); // eslint-disable-line react-hooks/exhaustive-deps

  const anexar = async () => {
    setEnviando(true);
    try {
      const d = await documentosObraApi.anexar(idObra, {
        tipo, descricao: descricao.trim() || null,
        arquivo: pdf ? await lerArquivo(pdf) : null, xml: tipo === 'NFSE' && xml ? await lerArquivo(xml) : null,
      });
      if (d.avisos.length) message.warning({ content: d.avisos.join(' '), duration: 10 });
      else message.success(d.nfse ? `NFS-e nº ${d.nfse.numero} anexada (${brl(d.nfse.valor)}).`
        : tipo === 'AUTORIZACAO' ? 'Via assinada anexada: a etapa "Autorização de serviço assinada" ficou marcada no processo.' : 'Documento anexado.');
      setPdf(null); setXml(null); setDescricao('');
      await carregar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao anexar.'); } finally { setEnviando(false); }
  };
  const apagar = async (id: number) => {
    try { await documentosObraApi.apagar(id); message.success('Documento apagado.'); await carregar(); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao apagar.'); }
  };

  const colunas: ColumnsType<AnexoObra> = [
    { title: 'Tipo', dataIndex: 'tipo', width: 110, render: (t: TipoDocumentoObra) => <Tag color={TIPOS_DOCUMENTO_OBRA[t].cor}>{TIPOS_DOCUMENTO_OBRA[t].texto}</Tag> },
    {
      title: 'Documento', key: 'doc',
      render: (_, d) => (
        <Space direction="vertical" size={0}>
          <Text strong>{d.descricao || TIPOS_DOCUMENTO_OBRA[d.tipo].texto}</Text>
          {d.nfse && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Nº {d.nfse.numero} · {dataBr(d.nfse.emitidaEm)} · <b>{brl(d.nfse.valor)}</b>
              {d.nfse.tomadorNome ? ` · ${d.nfse.tomadorNome}` : ''}{d.nfse.tomadorDocumento ? ` (${formatarDocumento(d.nfse.tomadorDocumento)})` : ''}
            </Text>
          )}
          {d.avisos.map(a => <Text key={a} type="warning" style={{ fontSize: 12 }}><WarningOutlined /> {a}</Text>)}
          <Text type="secondary" style={{ fontSize: 11 }}>Anexado em {dataBr(d.criadoEm)} {d.criadoEm.slice(11)} por {d.operador}</Text>
        </Space>
      ),
    },
    {
      title: 'Arquivos', key: 'arq', width: 230,
      render: (_, d) => (
        <Space wrap>
          {d.arquivo && <Button size="small" icon={/\.pdf$/i.test(d.arquivo) ? <FilePdfOutlined /> : <PaperClipOutlined />} href={link(d.arquivo)!} target="_blank">Abrir</Button>}
          {d.arquivoXml && <Button size="small" icon={<DownloadOutlined />} href={link(d.arquivoXml)!} download target="_blank">XML</Button>}
        </Space>
      ),
    },
    {
      title: '', key: 'x', width: 48,
      render: (_, d) => (
        <Popconfirm title="Apagar o documento?" description="Os arquivos são apagados também." okText="Apagar" okButtonProps={{ danger: true }} onConfirm={() => void apagar(d.idDocumento)}>
          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const nota = tipo === 'NFSE';
  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Card size="small" title="Anexar documento">
        <Row gutter={[12, 10]} align="bottom">
          <Col xs={24} md={5}>
            <Text>Tipo</Text>
            <Select value={tipo} style={{ width: '100%' }} onChange={v => { setTipo(v); if (v !== 'NFSE') setXml(null); }}
              options={(Object.keys(TIPOS_DOCUMENTO_OBRA) as TipoDocumentoObra[]).map(t => ({ value: t, label: TIPOS_DOCUMENTO_OBRA[t].texto }))} />
          </Col>
          <Col xs={24} md={7}>
            <Text>Descrição</Text>
            <Input value={descricao} maxLength={150} onChange={e => setDescricao(e.target.value)}
              placeholder={nota ? 'Vazio = "NFS-e nº ..." (do XML)' : 'Ex.: contrato assinado, comprovante do sinal'} />
          </Col>
          <Col xs={24} md={12}>
            <Space wrap>
              <Escolher arquivo={pdf} accept=".pdf,image/*" rotulo={nota ? 'PDF da nota' : 'PDF ou foto'} icone={<FilePdfOutlined />} onEscolher={setPdf} />
              {nota && <Escolher arquivo={xml} accept=".xml,text/xml,application/xml" rotulo="XML da nota" icone={<FileTextOutlined />} onEscolher={setXml} />}
              <Button type="primary" icon={<PaperClipOutlined />} loading={enviando} disabled={!pdf && !xml} onClick={() => void anexar()}>Anexar</Button>
            </Space>
          </Col>
        </Row>
        {nota && (
          <Alert style={{ marginTop: 10 }} type="info" showIcon
            message="Com o XML, o número, a data, o valor e o tomador da nota saem sozinhos (Padrão Nacional, ABRASF ou Prefeitura de SP); o sistema avisa se a nota for de outro CPF/CNPJ ou de outro valor que o da obra." />
        )}
      </Card>
      <Card size="small" title={`Documentos da obra (${lista.length})`}>
        <Table rowKey="idDocumento" size="small" loading={carregando} dataSource={lista} columns={colunas} pagination={false} scroll={{ x: 700 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum documento anexado" /> }} />
      </Card>
    </Space>
  );
};

export default DocumentosDaObra;
