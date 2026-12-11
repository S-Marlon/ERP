// Mapa dos poços › ficha completa de um poço de referência, lida da página do SIAGAS pelo servidor (guardada depois da
// primeira vez). Mostra o que ajuda a orçar: onde começa a rocha, as camadas do terreno, o revestimento e o teste de
// bombeamento (níveis e vazão). Se a página não puder ser lida, fica o link para abrir no SIAGAS.
import React, { useEffect, useState } from 'react';
import { Alert, Button, Col, Descriptions, Empty, Modal, Row, Space, Spin, Table, Tag, Typography } from 'antd';
import { ExportOutlined, ReloadOutlined } from '@ant-design/icons';
import { FichaSiagas, obrasApi } from './obrasApi';
import { textoVazao } from './mapaRegional';
import { dataBr } from '../../../shared/utils/formatar';

const { Text } = Typography;
const m = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR')} m`);
const trecho = (de: number | null, ate: number | null) => `${de ?? '?'} a ${ate ?? '?'} m`;
const urlSiagas = (ponto: string) => `https://siagasweb.sgb.gov.br/layout/detalhe.php?ponto=${encodeURIComponent(ponto)}`;

const FichaSiagasModal: React.FC<{ ponto: string | null; onFechar: () => void }> = ({ ponto, onFechar }) => {
  const [ficha, setFicha] = useState<FichaSiagas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const carregar = async (atualizar = false) => {
    if (!ponto) return;
    setCarregando(true); setErro(null);
    try { setFicha(await obrasApi.siagasFicha(ponto, atualizar)); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao ler a ficha do SIAGAS.'); }
    finally { setCarregando(false); }
  };
  useEffect(() => { setFicha(null); if (ponto) carregar(); }, [ponto]);   // eslint-disable-line react-hooks/exhaustive-deps

  const f = ficha;
  const t = f?.teste;
  return (
    <Modal open={!!ponto} onCancel={onFechar} width={860} destroyOnHidden
      title={<Space>Poço {ponto} no SIAGAS{f?.situacao && <Tag color={/seco/i.test(f.situacao) ? 'red' : /bombeando/i.test(f.situacao) ? 'green' : 'default'}>{f.situacao}</Tag>}</Space>}
      footer={<Space>
        {f && <Text type="secondary" style={{ fontSize: 12 }}>Lida em {dataBr(f.buscadaEm)}</Text>}
        <Button icon={<ReloadOutlined />} loading={carregando} onClick={() => carregar(true)} disabled={!ponto}>Ler de novo</Button>
        {ponto && <Button href={urlSiagas(ponto)} target="_blank" rel="noreferrer" icon={<ExportOutlined />}>Abrir no SIAGAS</Button>}
        <Button type="primary" onClick={onFechar}>Fechar</Button>
      </Space>}>
      {carregando && !f ? <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
        : erro && !f ? <Alert type="warning" showIcon message={erro} description="Dá para ver a ficha direto no site do SIAGAS pelo botão Abrir no SIAGAS." />
        : f && t && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {f.aviso && <Alert type="warning" showIcon message={f.aviso} />}
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Descriptions size="small" column={1} title="Poço" items={[
                  { key: 'l', label: 'Local', children: [f.municipio && `${f.municipio}${f.uf ? `/${f.uf}` : ''}`, f.localidade].filter(Boolean).join(' · ') || '—' },
                  { key: 'p', label: 'Profundidade', children: m(f.perfuracao.profundidadeM ?? f.profundidadeUtilM) },
                  { key: 'r', label: 'Rocha a partir de', children: f.inicioRochaM === null ? <Text type="secondary">sem as camadas do terreno</Text> : <Text strong>{m(f.inicioRochaM)}</Text> },
                  { key: 'a', label: 'Aquífero', children: [f.aquifero.tipo, f.aquifero.condicao?.toLowerCase()].filter(Boolean).join(', ') || '—' },
                  { key: 'f', label: 'Formação', children: f.formacao || '—' },
                  { key: 'd', label: 'Perfuração', children: [f.perfuracao.data, f.perfuracao.metodo, f.perfuracao.perfurador].filter(Boolean).join(' · ') || '—' },
                  { key: 'u', label: 'Uso da água', children: [f.natureza, f.usoAgua].filter(Boolean).join(' · ') || '—' },
                ]} />
              </Col>
              <Col xs={24} md={12}>
                <Descriptions size="small" column={1} title="Teste de bombeamento" items={[
                  { key: 'e', label: 'Nível estático', children: m(t.nivelEstaticoM) },
                  { key: 'd', label: 'Nível dinâmico', children: m(t.nivelDinamicoM) },
                  { key: 'v', label: 'Vazão', children: textoVazao(t.vazaoM3h) },
                  { key: 's', label: 'Vazão específica', children: t.vazaoEspecifica === null ? '—' : `${t.vazaoEspecifica.toLocaleString('pt-BR')} m³/h por metro` },
                  { key: 't', label: 'Teste', children: [t.tipo, t.duracao && `${t.duracao} h`, t.data].filter(Boolean).join(' · ') || '—' },
                ]} />
              </Col>
            </Row>
            <div>
              <Text strong>Camadas do terreno</Text>
              {f.camadas.length
                ? <Table size="small" pagination={false} rowKey={(c, i) => `${c.deM}-${i}`} dataSource={f.camadas} columns={[
                    { title: 'Trecho', width: 110, render: (_: unknown, c) => trecho(c.deM, c.ateM) },
                    { title: 'Camada', dataIndex: 'litologia', width: 200 },
                    { title: 'Descrição', dataIndex: 'descricao', render: (v: string | null) => <Text type="secondary" style={{ fontSize: 12 }}>{v || '—'}</Text> },
                  ]} />
                : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="O SIAGAS não tem as camadas deste poço" />}
            </div>
            {(f.diametros.length > 0 || f.revestimentos.length > 0 || f.filtros.length > 0) && (
              <Descriptions size="small" column={1} title="Construção" items={[
                { key: 'd', label: 'Diâmetros', children: f.diametros.map(d => `${trecho(d.deM, d.ateM)}: ${d.polegadas ?? '?'}"`).join(' · ') || '—' },
                { key: 'r', label: 'Revestimento', children: f.revestimentos.map(d => `${trecho(d.deM, d.ateM)}: ${d.polegadas ?? '?'}"${d.material ? ` (${d.material})` : ''}`).join(' · ') || '—' },
                { key: 'f', label: 'Filtros', children: f.filtros.map(d => `${trecho(d.deM, d.ateM)}: ${d.polegadas ?? '?'}"${d.material ? ` (${d.material})` : ''}`).join(' · ') || '—' },
              ]} />
            )}
            <Text type="secondary" style={{ fontSize: 12 }}>Fonte: SIAGAS / Serviço Geológico do Brasil. O cadastro é do SIAGAS e pode estar incompleto ou desatualizado.</Text>
          </Space>
        )}
    </Modal>
  );
};

export default FichaSiagasModal;
