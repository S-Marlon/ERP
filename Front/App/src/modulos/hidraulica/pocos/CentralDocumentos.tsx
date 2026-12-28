// Documentos: um lugar só para gerar e imprimir o que é institucional. Duas abas: o kit de visita (modelos em branco ou
// preenchidos) e os documentos de obra (orçamento, contrato, aditivos, laudo e adesivo, com a mesma pré-visualização A4);
// a primeira opção da obra é "Sem obra", que abre o relatório técnico avulso (sem obra cadastrada).
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Flex, Row, Select, Space, Typography, message } from 'antd';
import { FileTextOutlined, FolderOpenOutlined, PrinterOutlined } from '@ant-design/icons';
import KitVisita from './KitVisita';
import RelatorioPocoPage from './RelatorioPocoPage';
import { Aditivo, cobrancaApi, CobrancaObra, DocumentoObra, Obra, obrasApi, orcamentoApi, processoApi, SITUACOES_OBRA, urlArquivo } from './obrasApi';
import { htmlAditivo, htmlAdesivo, htmlContrato, htmlContratoInterno, htmlLaudo, htmlOrcamento } from './documentosPocos';
import { htmlEmBranco, semImpressao, valoresAutorizacaoDaObra } from './documentosEmBranco';
import { abrirObra, navPocos, useNavPocos } from './navPocos';
import { ListaEtapas } from './uiPocos';
import { AbasNaFaixa, SobeAteAFaixa, useFaixaEstreita } from './faixaPocos';
import { hojeIso } from '../../../shared/utils/formatar';

const { Text } = Typography;
type Aba = 'KIT' | 'OBRA';
/** "Sem obra" na escolha da obra: o relatório técnico avulso */
const AVULSO = -1;

const imprimir = (html: string) => {
  const w = window.open('', '_blank');
  if (!w) { message.warning('O navegador bloqueou a janela: libere os pop-ups para este endereço.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
};

type ItemDoc = { chave: string; titulo: string; descricao: string; aviso?: string; html: () => string };

/** Os documentos que a obra já pode gerar, com o aviso quando ainda é cedo (ex.: laudo de obra não concluída). */
const documentosDaObra = (d: DocumentoObra, aditivos: Aditivo[], cob: CobrancaObra | null): ItemDoc[] => {
  const logo = urlArquivo(d.empresa.logo), hoje = hojeIso(), o = d.obra;
  const concluida = o.situacao === 'CONCLUIDA';
  return [
    { chave: 'ORCAMENTO', titulo: 'Orçamento', descricao: 'Itens, valores, pagamento, prazo, garantia e condições gerais.', html: () => htmlOrcamento(d, logo, hoje) },
    { chave: 'SERVICO', titulo: 'Autorização de serviço', descricao: 'Uma folha para o cliente assinar (duas vias): dados dele, serviço, valor e pagamento; o que faltar sai em linha para preencher.',
      aviso: d.cliente?.documento ? undefined : 'cliente sem CPF/CNPJ no cadastro (sai em linha para preencher)',
      html: () => htmlEmBranco('SERVICO', d.empresa, logo, valoresAutorizacaoDaObra(d, hoje)) },
    { chave: 'INTERNO', titulo: 'Contrato interno', descricao: 'Controle da empresa: dados fiscais do cliente, valores combinados e pagamentos (escrito ou informal).',
      aviso: o.situacao === 'ORCAMENTO' ? 'ainda é orçamento' : !o.formaContrato ? 'forma do contrato não registrada' : undefined,
      html: () => htmlContratoInterno(d, cob, logo, hoje) },
    { chave: 'CONTRATO', titulo: 'Contrato', descricao: 'O contrato da configuração preenchido com os dados da obra e do cliente.',
      aviso: o.contratoAssinadoEm ? undefined : 'contrato ainda não marcado como assinado', html: () => htmlContrato(d, logo, hoje) },
    ...aditivos.map(a => ({
      chave: `ADITIVO_${a.idAditivo}`, titulo: `Termo aditivo nº ${a.numero}`, descricao: a.adicionais.map(x => x.descricao).join(' · ') || 'Adicionais aprovados.',
      aviso: a.assinadoEm ? undefined : 'ainda não assinado', html: () => htmlAditivo(d, a, aditivos, logo, hoje),
    })),
    { chave: 'LAUDO', titulo: 'Laudo de entrega', descricao: 'Profundidade, vazão, níveis, bomba, garantia e recomendações.',
      aviso: concluida ? undefined : 'a obra ainda não foi concluída', html: () => htmlLaudo(d, logo, hoje) },
    { chave: 'ADESIVO', titulo: 'Adesivo do quadro', descricao: 'Quatro adesivos de 10 × 6 cm por folha, com o telefone da assistência.', html: () => htmlAdesivo(d, logo) },
  ];
};

/** pedida: obra que chegou escolhida (ficha do poço, busca); pedido muda a cada atalho para reagir mesmo se repetir. */
const DocumentosDaObra: React.FC<{ pedida?: number; pedido?: number }> = ({ pedida, pedido }) => {
  const [obras, setObras] = useState<Obra[]>([]);
  const [idObra, setIdObra] = useState<number | null>(pedida ?? null);
  useEffect(() => { if (pedida) setIdObra(pedida); }, [pedida, pedido]);
  // título e abas à esquerda da faixa e a pré-visualização subindo pela direita; o relatório avulso usa a largura toda
  useFaixaEstreita(idObra === AVULSO ? null : 10 / 24);
  const [doc, setDoc] = useState<DocumentoObra | null>(null);
  const [aditivos, setAditivos] = useState<Aditivo[]>([]);
  const [cob, setCob] = useState<CobrancaObra | null>(null);
  const [vendo, setVendo] = useState('ORCAMENTO');
  const [carregando, setCarregando] = useState(false);
  useEffect(() => { obrasApi.obras().then(setObras).catch(e => message.error(e.message)); }, []);
  useEffect(() => {
    setDoc(null); setAditivos([]);
    if (!idObra || idObra === AVULSO) return;
    setCarregando(true);
    Promise.all([processoApi.documento(idObra), orcamentoApi.aditivos(idObra).catch(() => ({ aditivos: [] as Aditivo[] })), cobrancaApi.daObra(idObra).catch(() => null)])
      .then(([d, a, c]) => { setDoc(d); setAditivos(a.aditivos); setCob(c); setVendo('ORCAMENTO'); })
      .catch(e => message.error(e.message)).finally(() => setCarregando(false));
  }, [idObra]);

  const itens = useMemo(() => (doc ? documentosDaObra(doc, aditivos, cob) : []), [doc, aditivos, cob]);
  const atual = itens.find(i => i.chave === vendo) || itens[0];
  const previa = useMemo(() => (atual ? semImpressao(atual.html()) : ''), [atual]);

  const escolha = (
    <Select showSearch allowClear placeholder="Obra (nº, cliente ou título) ou sem obra" style={{ width: '100%' }} value={idObra ?? undefined} onChange={v => setIdObra(v ?? null)}
      optionFilterProp="label" loading={!obras.length && carregando}
      options={[
        { value: AVULSO, label: 'Sem obra · relatório técnico avulso (rascunho neste computador)' },
        ...obras.map(o => ({ value: o.idObra, label: `${o.idObra} · ${o.cliente}${o.titulo ? ` · ${o.titulo}` : ''} (${SITUACOES_OBRA[o.situacao].texto.toLowerCase()})` })),
      ]} />
  );
  if (idObra === AVULSO) return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      <Flex gap={10} align="center" wrap>
        <div style={{ width: 520, maxWidth: '100%' }}>{escolha}</div>
        <Text type="secondary">Relatório técnico sem obra cadastrada: fica como rascunho neste computador.</Text>
      </Flex>
      <RelatorioPocoPage />
    </Space>
  );

  return (
    <Row gutter={[12, 12]} align="top">
      <Col xs={24} lg={10}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Text type="secondary">Escolha a obra para ver e imprimir os documentos dela (ou "Sem obra" para o relatório técnico avulso).</Text>
          {escolha}
          {doc && (
            <Card size="small" title="Documentos da obra">
              <ListaEtapas atual={atual?.chave || ''} onEscolher={setVendo}
                grupos={[{ itens: itens.map(i => ({
                  chave: i.chave, titulo: i.titulo, resumo: i.descricao,
                  contagem: i.aviso ? { n: 1, cor: 'orange', dica: i.aviso } : undefined,
                  estado: i.aviso ? 'normal' as const : 'concluido' as const,
                })) }]} />
              {atual?.aviso && <Text type="warning" style={{ fontSize: 12 }}>{atual.titulo}: {atual.aviso}.</Text>}
            </Card>
          )}
          {doc && (
            <Button block icon={<FolderOpenOutlined />} onClick={() => abrirObra(doc.obra.idObra, 'ORCAMENTO')}>Abrir a obra (editar itens, contrato, aditivos)</Button>
          )}
          {!doc && !carregando && obras.length === 0 && <Alert type="info" showIcon message="Nenhuma obra cadastrada ainda." />}
        </Space>
      </Col>
      <Col xs={24} lg={14}>
        {/* a pré-visualização sobe até o topo da faixa escura, no espaço vazio da direita */}
        <SobeAteAFaixa>
        <Card size="small" loading={carregando} title={atual ? `Pré-visualização (A4) · ${atual.titulo}` : 'Pré-visualização (A4)'}
          extra={atual && <Button type="primary" icon={<PrinterOutlined />} onClick={() => imprimir(atual.html())}>Imprimir</Button>}
          styles={{ body: { padding: 8, background: '#e5e7eb' } }}>
          {previa
            ? <iframe title="Pré-visualização do documento" srcDoc={previa}
              style={{ width: '100%', maxWidth: 900, height: 'calc(var(--p-livre, 75vh) - 66px)', minHeight: 360, display: 'block', margin: '0 auto', border: 'none', background: '#e5e7eb' }} />
            : <Empty style={{ padding: 60, background: '#fff' }} description="Escolha uma obra" />}
        </Card>
        </SobeAteAFaixa>
      </Col>
    </Row>
  );
};

const CentralDocumentos: React.FC = () => {
  const nav = useNavPocos();
  // atalhos de outras telas (ex.: "Kit de visita" na Central); o endereço antigo do Relatório avulso abre a obra "Sem obra"
  const abaDe = (sub?: string): Aba | null => (sub === 'KIT' ? 'KIT' : sub === 'OBRA' || sub === 'RELATORIO' ? 'OBRA' : null);
  const [aba, setAba] = useState<Aba>(abaDe(navPocos.get().subvista) || 'KIT');
  useEffect(() => { const a = nav.aba === 'documentos' ? abaDe(nav.subvista) : null; if (a) setAba(a); }, [nav.pedido]);   // eslint-disable-line react-hooks/exhaustive-deps
  const obraPedida = nav.aba !== 'documentos' ? undefined : nav.subvista === 'RELATORIO' ? AVULSO : nav.subvista === 'OBRA' ? nav.abrirObra : undefined;
  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <AbasNaFaixa<Aba> valor={aba} onChange={setAba} opcoes={[
        { valor: 'KIT', rotulo: <><FileTextOutlined /> Kit de visita</>, dica: 'Modelos para levar ao cliente, em branco ou preenchidos.' },
        { valor: 'OBRA', rotulo: <><FolderOpenOutlined /> Documentos de obra</>, dica: 'Os documentos preenchidos com os dados de uma obra, ou o relatório técnico avulso (sem obra).' },
      ]} />
      {aba === 'KIT' && <KitVisita />}
      {aba === 'OBRA' && <DocumentosDaObra pedida={obraPedida} pedido={nav.pedido} />}
    </Space>
  );
};

export default CentralDocumentos;
