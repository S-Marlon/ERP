// Configurações › Certificado digital: se o sistema tem o certificado A1 da empresa, o que funciona sem ele, o que ele
// libera e o plano de cada função (cards) para desenvolvermos quando o certificado existir. Plano e regra de
// bloqueio em shared/core/certificado/recursosCertificado.ts; os botões usam <ExigeCertificado>.
import React, { useState } from 'react';
import { Alert, Button, Card, Col, Collapse, Row, Segmented, Space, Tag, Typography } from 'antd';
import {
  CheckCircleOutlined, CloseCircleOutlined, LockOutlined, ReloadOutlined, SafetyCertificateOutlined, UnlockOutlined,
} from '@ant-design/icons';
import { recarregarCertificado, useCertificado } from '../../shared/core/certificado/certificadoStore';
import {
  AREAS_RECURSO, AreaRecurso, PRIORIDADES, RECURSOS_CERTIFICADO, RecursoCertificado, SEM_CERTIFICADO_FUNCIONA,
} from '../../shared/core/certificado/recursosCertificado';

const { Title, Text, Paragraph } = Typography;

const SituacaoTag: React.FC<{ r: RecursoCertificado; configurado: boolean }> = ({ r, configurado }) => {
  if (r.situacao === 'PRONTO' && configurado) return <Tag color="green" icon={<UnlockOutlined />}>Liberado</Tag>;
  if (r.situacao === 'PRONTO') return <Tag color="orange" icon={<LockOutlined />}>Pronto · falta o certificado</Tag>;
  return <Tag color="blue">Planejado</Tag>;
};

const CardRecurso: React.FC<{ r: RecursoCertificado; configurado: boolean }> = ({ r, configurado }) => (
  <Card size="small" style={{ height: '100%' }}
    title={<Text strong style={{ whiteSpace: 'normal' }}>{r.titulo}</Text>}
    extra={<Space size={4}><Tag color={PRIORIDADES[r.prioridade].cor}>{PRIORIDADES[r.prioridade].rotulo}</Tag><SituacaoTag r={r} configurado={configurado} /></Space>}>
    <Paragraph style={{ marginBottom: 6 }}>{r.resumo}</Paragraph>
    <Paragraph type="secondary" style={{ marginBottom: 6, fontSize: 13 }}><b>Por que vale:</b> {r.ganho}</Paragraph>
    <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>
      <div><b>Onde vai ficar:</b> {r.onde}</div>
      <div><b>Serviço da SEFAZ:</b> {r.servico}</div>
    </div>
    <Collapse size="small" ghost items={[{
      key: 'dev', label: <Text style={{ fontSize: 12 }}>Para desenvolver ({r.desenvolver.length})</Text>,
      children: <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>{r.desenvolver.map(d => <li key={d}>{d}</li>)}</ul>,
    }]} />
    {r.observacao && <Text type="warning" style={{ fontSize: 12 }}>{r.observacao}</Text>}
  </Card>
);

export const CertificadoDigital: React.FC = () => {
  const cert = useCertificado();
  const [area, setArea] = useState<AreaRecurso | 'TODAS'>('TODAS');
  const recursos = RECURSOS_CERTIFICADO as readonly RecursoCertificado[];
  const areas = (Object.keys(AREAS_RECURSO) as AreaRecurso[]).filter(a => area === 'TODAS' || a === area);
  const bloqueados = recursos.filter(r => r.area !== 'BASE').length;

  return (
    <div style={{ padding: 16, maxWidth: 1200 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <Title level={3} style={{ margin: 0 }}><Space><SafetyCertificateOutlined />Certificado digital A1</Space></Title>
          <Text type="secondary">O e-CNPJ A1 da empresa (arquivo .pfx) libera as funções que conversam com a SEFAZ. Aqui fica o plano do que fazer quando ele existir.</Text>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => recarregarCertificado()}>Conferir de novo</Button>
      </div>

      {cert.configurado
        ? <Alert type="success" showIcon icon={<UnlockOutlined />} style={{ marginBottom: 12 }}
            message="Sistema com certificado" description={`${cert.mensagem} As funções abaixo vão sendo liberadas conforme forem desenvolvidas.`} />
        : <Alert type="warning" showIcon icon={<LockOutlined />} style={{ marginBottom: 12 }}
            message={`Sistema sem certificado: ${bloqueados} funções bloqueadas`}
            description={<>{cert.carregado ? cert.mensagem : 'Consultando o backend...'} Os botões dessas funções aparecem nas telas com cadeado e o aviso "Certificado digital A1 necessário".</>} />}

      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={24} md={12}>
          <Card size="small" title={<Space><CloseCircleOutlined style={{ color: '#d97706' }} />Sem certificado (como está hoje)</Space>} style={{ height: '100%' }}>
            <Text strong style={{ fontSize: 13 }}>Funciona normalmente</Text>
            <ul style={{ margin: '4px 0 8px', paddingLeft: 18 }}>{SEM_CERTIFICADO_FUNCIONA.map(t => <li key={t}>{t}</li>)}</ul>
            <Text strong style={{ fontSize: 13 }}>Não dá para fazer</Text>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li>Pegar o XML só com a DANFE: depende do fornecedor mandar</li>
              <li>Saber das notas emitidas contra o CNPJ antes de chegarem</li>
              <li>Emitir nota de venda com valor fiscal pelo sistema</li>
            </ul>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card size="small" title={<Space><CheckCircleOutlined style={{ color: '#16a34a' }} />Com certificado</Space>} style={{ height: '100%' }}>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {recursos.filter(r => r.area !== 'BASE').map(r => <li key={r.codigo}>{r.titulo}</li>)}
            </ul>
          </Card>
        </Col>
      </Row>

      <Collapse style={{ marginBottom: 12 }} items={[{
        key: 'como', label: <Text strong>Como ter e configurar o certificado</Text>,
        children: (
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>Comprar um <b>e-CNPJ A1</b> numa certificadora (vale 1 ano; o A3, de cartão/token, não serve para o servidor).</li>
            <li>Guardar o arquivo <b>.pfx</b> na pasta <code>Backend/certificado/</code> (o Git ignora arquivos .pfx; nunca vai para o banco).</li>
            <li>No <code>Backend/.env</code>: <code>FISCAL_CERTIFICADO_ARQUIVO=certificado/empresa.pfx</code> e <code>FISCAL_CERTIFICADO_SENHA=...</code></li>
            <li>Reiniciar o backend (<code>rs</code>) e clicar em <b>Conferir de novo</b> aqui.</li>
            <li>Desenvolver primeiro a <b>Base</b> (ler o certificado e conversar com a SEFAZ) e a validade; depois as funções na ordem da prioridade.</li>
          </ol>
        ),
      }]} />

      <Space style={{ marginBottom: 8 }} wrap>
        <Text strong>Plano por área:</Text>
        <Segmented value={area} onChange={v => setArea(v as AreaRecurso | 'TODAS')}
          options={[{ value: 'TODAS', label: 'Todas' }, ...(Object.keys(AREAS_RECURSO) as AreaRecurso[]).map(a => ({ value: a, label: AREAS_RECURSO[a].rotulo }))]} />
      </Space>

      {areas.map(a => (
        <div key={a} style={{ marginBottom: 14 }}>
          <Title level={5} style={{ margin: '6px 0 2px' }}>{AREAS_RECURSO[a].rotulo}</Title>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>{AREAS_RECURSO[a].descricao}</Text>
          <Row gutter={[12, 12]}>
            {recursos.filter(r => r.area === a).sort((x, y) => x.prioridade - y.prioridade).map(r => (
              <Col key={r.codigo} xs={24} md={12} xl={8}><CardRecurso r={r} configurado={cert.configurado} /></Col>
            ))}
          </Row>
        </div>
      ))}
    </div>
  );
};

export default CertificadoDigital;
