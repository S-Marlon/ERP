// Obras de poços › ficha completa do poço (abre por cima de qualquer tela: busca, mapa, ficha do cliente): dados e
// localização, proprietário, os contratos/obras do poço (formal ou informal, relatório, documentos, garantia) e o
// histórico com a manutenção. Também o "hospedeiro" das fichas globais (poço e cliente), montado uma vez na página.
import React, { useEffect, useState } from 'react';
import { Button, Col, Drawer, Dropdown, Empty, Flex, Row, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import {
  CopyOutlined, EditOutlined, EnvironmentOutlined, FileTextOutlined, FolderOpenOutlined, GlobalOutlined, MoreOutlined, PlusOutlined, PrinterOutlined, ToolOutlined, UserOutlined, WarningOutlined, WhatsAppOutlined,
} from '@ant-design/icons';
import { dataBr, foneBr, obrasApi, PocoCompleto, SERVICOS, SITUACOES_OBRA, TIPOS_CONTRATO } from './obrasApi';
import { abrirFichaCliente, abrirObra, abrirPoco, documentosDaObra, fichasPocos, navPocos, novaObraPara, useFichaPocos, verNoMapa } from './navPocos';
import { HistoricoDoPoco } from './ManutencaoPocos';
import { ClienteFicha } from './ClientesPoco';
import { ConjuntoPoco } from './ConjuntoPoco';
import { GRUPOS_OCORRENCIA } from './ocorrencias';
import { resumoEstrutura, svgPerfil, temEstrutura } from './estruturaPoco';
import { EstruturaEditor } from './EstruturaEditor';
import { RelatorioClienteModal } from './RelatorioClienteModal';
import { FichaCampoPocoModal } from './FichaCampoPocoModal';
import { ConferenciaPoco } from './ConferenciaPoco';
import { CaixaAvisos, ItemLista, ListaEtapas, ListaETrabalho, QuadroValores, TituloSecao } from './uiPocos';

const { Text } = Typography;
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const SITUACAO_POCO: Record<string, { texto: string; cor: string }> = { ATIVO: { texto: 'Ativo', cor: 'green' }, SECO: { texto: 'Seco', cor: 'default' }, DESATIVADO: { texto: 'Desativado', cor: 'default' } };

type SecaoPoco = 'CONTRATOS' | 'DADOS' | 'ESTRUTURA' | 'BOMBA' | 'HISTORICO';
/** Partes da ficha na lista da esquerda: nome e para que servem (padrão das telas do módulo). */
const INFO_SECAO_POCO: Record<SecaoPoco, { titulo: string; ajuda: string }> = {
  CONTRATOS: { titulo: 'Contratos e obras', ajuda: 'Os orçamentos e as obras deste poço: situação, contrato, valor e garantia. Os ícones abrem a obra, o relatório técnico e os documentos.' },
  DADOS: { titulo: 'Dados e localização', ajuda: 'Proprietário, endereço, GPS e as medidas do poço. Para mudar, use "Editar dados".' },
  ESTRUTURA: { titulo: 'Estrutura', ajuda: 'Como o poço é por dentro: perfuração, revestimento e perfil geológico.' },
  BOMBA: { titulo: 'Bomba e instalação', ajuda: 'A bomba instalada hoje, o que já foi trocado e o dimensionamento.' },
  HISTORICO: { titulo: 'Histórico e manutenção', ajuda: 'Tudo o que aconteceu no poço: obras, visitas e manutenções.' },
};

export const FichaPoco: React.FC<{ idPoco: number | null; aba?: string; onFechar: () => void }> = ({ idPoco, aba: abaPedida, onFechar }) => {
  const [d, setD] = useState<PocoCompleto | null>(null);
  const [secao, setSecao] = useState<SecaoPoco>('DADOS');
  const [editandoEstrutura, setEditandoEstrutura] = useState(false);
  const [relatorioCliente, setRelatorioCliente] = useState(false);
  const [fichaCampo, setFichaCampo] = useState(false);
  useEffect(() => {
    setD(null);
    if (!idPoco) return;
    obrasApi.pocoCompleto(idPoco)
      .then(r => { setD(r); setSecao((abaPedida as SecaoPoco) || (r.contratos.length ? 'CONTRATOS' : 'DADOS')); })
      .catch(e => message.error(e.message));
  }, [idPoco]);
  // pedido de outra parte com a ficha já aberta (ex.: a conferência manda abrir a estrutura)
  useEffect(() => { if (abaPedida) setSecao(abaPedida as SecaoPoco); }, [abaPedida]);
  // Recarrega a ficha mantendo a parte aberta (depois de editar a estrutura)
  const recarregar = () => { if (idPoco) obrasApi.pocoCompleto(idPoco).then(setD).catch(e => message.error(e.message)); };
  const ir = (fn: () => void) => { onFechar(); fn(); };
  const p = d?.poco, dono = d?.proprietario;
  const gps = p && p.latitude !== null && p.longitude !== null ? `${p.latitude}, ${p.longitude}` : null;
  const fone = String(dono?.telefone || '').replace(/\D/g, '');
  const local = p ? [p.endereco, p.bairro, p.cidade && `${p.cidade}${p.uf ? `/${p.uf}` : ''}`].filter(Boolean).join(' · ') : '';

  const conteudo = (): React.ReactNode => {
    if (!d || !p) return null;
    if (secao === 'CONTRATOS') return (
      <Table size="small" rowKey="idObra" pagination={false} dataSource={d.contratos}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma obra ligada a este poço" /> }}
        columns={[
          { title: 'Nº', dataIndex: 'idObra', width: 55 },
          {
            title: 'Obra', render: (_, o) => (
              <div style={{ lineHeight: 1.35 }}>
                <Text strong>{o.titulo}</Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>
                  {o.servicos.map(s => SERVICOS[s]).join(' + ')}
                  {o.cliente && o.idCliente !== dono?.idCliente ? ` · cliente: ${o.cliente}` : ''}
                  {' · '}{o.dataTermino ? `concluída ${dataBr(o.dataTermino)}` : o.dataInicio ? `iniciada ${dataBr(o.dataInicio)}` : `criada ${dataBr(o.criadaEm)}`}
                </Text></div>
              </div>
            ),
          },
          {
            title: 'Contrato', width: 170, render: (_, o) => (
              <Space size={2} wrap>
                <Tag color={SITUACOES_OBRA[o.situacao].cor}>{SITUACOES_OBRA[o.situacao].texto}</Tag>
                <Tooltip title={TIPOS_CONTRATO[o.tipoContrato].dica}><Tag color={TIPOS_CONTRATO[o.tipoContrato].cor}>{TIPOS_CONTRATO[o.tipoContrato].texto}</Tag></Tooltip>
                {o.aditivos > 0 && <Tag>{o.aditivos} aditivo(s)</Tag>}
              </Space>
            ),
          },
          {
            title: 'Valor', width: 115, align: 'right', render: (_, o) => (
              <>{brl(o.total)}{o.aReceber > 0 && <div><Text type="warning" style={{ fontSize: 12 }}>falta {brl(o.aReceber)}</Text></div>}</>
            ),
          },
          { title: 'Garantia até', width: 95, render: (_, o) => dataBr(o.garantiaAte) },
          {
            title: '', width: 100, render: (_, o) => (
              <Space size={0}>
                <Tooltip title="Abrir a obra"><Button size="small" type="text" icon={<FolderOpenOutlined />} onClick={() => ir(() => abrirObra(o.idObra, 'ORCAMENTO'))} /></Tooltip>
                <Tooltip title={o.temRelatorio ? 'Relatório técnico da obra' : 'Relatório técnico (ainda sem dados de campo)'}>
                  <Button size="small" type="text" icon={<ToolOutlined style={{ color: o.temRelatorio ? '#1677ff' : undefined }} />} onClick={() => ir(() => abrirObra(o.idObra, 'RELATORIO'))} />
                </Tooltip>
                <Tooltip title="Documentos: orçamento, contrato, aditivos, laudo e adesivo para ver e imprimir">
                  <Button size="small" type="text" icon={<FileTextOutlined />} onClick={() => ir(() => documentosDaObra(o.idObra))} />
                </Tooltip>
              </Space>
            ),
          },
        ]} />
    );
    if (secao === 'DADOS') return (
      <QuadroValores semCartao itens={[
        {
          chave: 'dono', rotulo: 'Proprietário', valor: dono
            ? <a onClick={() => abrirFichaCliente(dono.idCliente)}><UserOutlined /> {dono.nome}</a>
            : <Text type="secondary">sem proprietário cadastrado</Text>,
        },
        { chave: 'fone', rotulo: 'Telefone', valor: dono?.telefone ? foneBr(dono.telefone) : '—' },
        { chave: 'local', rotulo: 'Endereço', valor: local || '—' },
        {
          chave: 'gps', rotulo: 'GPS', valor: gps ? (
            <Space wrap size={6}>
              <Text copyable={{ text: gps, icon: <CopyOutlined /> }}>{gps}</Text>
              <Button size="small" icon={<EnvironmentOutlined />} onClick={() => ir(() => verNoMapa(p.latitude!, p.longitude!, p.idPoco))}>Ver no mapa</Button>
              <Button size="small" icon={<GlobalOutlined />} href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank">Rota no Google Maps</Button>
            </Space>
          ) : <Text type="secondary">sem GPS</Text>,
        },
        { chave: 'prof', rotulo: 'Profundidade', valor: p.profundidadeM ? `${p.profundidadeM} m` : '—' },
        { chave: 'diam', rotulo: 'Diâmetro', valor: p.diametro || '—' },
        { chave: 'vaz', rotulo: 'Vazão', valor: p.vazaoLh ? `${p.vazaoLh.toLocaleString('pt-BR')} L/h` : '—' },
        { chave: 'niv', rotulo: 'NE / ND', valor: p.nivelEstaticoM !== null || p.nivelDinamicoM !== null ? `${p.nivelEstaticoM ?? '—'} / ${p.nivelDinamicoM ?? '—'} m` : '—' },
        { chave: 'solo', rotulo: 'Solo', valor: p.tipoSolo || '—' },
        { chave: 'perf', rotulo: 'Perfurado', valor: <>{p.perfuradoPor === 'NOS' ? 'por nós' : p.perfuradoPor === 'TERCEIRO' ? `por ${p.perfuradoPorNome || 'terceiro'}` : 'não se sabe por quem'}{p.dataPerfuracao ? ` em ${dataBr(p.dataPerfuracao)}` : ''}</> },
        { chave: 'obs', rotulo: 'Observação', valor: p.observacao || '—' },
      ]} />
    );
    if (secao === 'ESTRUTURA') return d.estrutura && temEstrutura(d.estrutura) ? (
      <Row gutter={16}>
        <Col xs={24} lg={12}><div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgPerfil(d.estrutura) }} /></Col>
        <Col xs={24} lg={12}>
          <ul style={{ paddingLeft: 18, marginTop: 0 }}>{resumoEstrutura(d.estrutura).map(l => <li key={l} style={{ marginBottom: 4 }}>{l}</li>)}</ul>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {d.estrutura.soCadastro
              ? 'Desenho básico pelo cadastro do poço (profundidade e diâmetro). O detalhe (revestimento, perfil geológico) vem do relatório técnico da obra.'
              : 'Montado com os relatórios técnicos das obras deste poço (perfuração, complementos, troca de bomba) e, no que faltar, o cadastro. Para corrigir, edite o relatório da obra.'}
          </Text>
        </Col>
      </Row>
    ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Ainda sem estrutura: use Informar a estrutura, ou preencha a perfuração e o revestimento no relatório técnico da obra do poço." />;
    if (secao === 'BOMBA') return (
      <ConjuntoPoco idPoco={p.idPoco} onAbrirObra={id => ir(() => abrirObra(id))}
        poco={{ profundidadeM: p.profundidadeM ?? d.estrutura?.profundidade ?? null, nivelEstaticoM: p.nivelEstaticoM ?? d.estrutura?.bombaNivelEstatico ?? null, nivelDinamicoM: p.nivelDinamicoM ?? d.estrutura?.bombaNivelDinamico ?? null }} />
    );
    return <HistoricoDoPoco idPoco={p.idPoco} onAbrirObra={onFechar} />;
  };

  // o que a parte oferece, à direita do título
  const extraSecao = (): React.ReactNode => {
    if (!d || !p) return null;
    if (secao === 'CONTRATOS') return (
      <Tooltip title={dono ? undefined : 'O poço não tem dono cadastrado: escolha o cliente na obra nova'}>
        <Button size="small" icon={<PlusOutlined />}
          onClick={() => ir(() => (dono ? novaObraPara({ idCliente: dono.idCliente, cliente: dono.nome, idPoco: p.idPoco }) : navPocos.ir({ aba: 'obras', vista: 'OBRAS' })))}>
          Novo orçamento
        </Button>
      </Tooltip>
    );
    if (secao === 'ESTRUTURA') return (
      <Tooltip title="Perfuração, revestimentos e perfil geológico informados direto no poço (para o poço sem obra no sistema). O que as obras registrarem entra por cima.">
        <Button size="small" icon={<EditOutlined />} onClick={() => setEditandoEstrutura(true)}>{d.estruturaPropria ? 'Editar estrutura' : 'Informar a estrutura'}</Button>
      </Tooltip>
    );
    return null;
  };

  const itens: ItemLista[] = d && p ? [
    { chave: 'CONTRATOS', titulo: INFO_SECAO_POCO.CONTRATOS.titulo, resumo: d.contratos.length ? `${d.contratos.length} obra(s)` : 'nenhuma obra ainda' },
    {
      chave: 'DADOS', titulo: INFO_SECAO_POCO.DADOS.titulo, resumo: [local || 'sem endereço', !gps && 'sem GPS'].filter(Boolean).join(' · '),
      contagem: gps ? undefined : { n: 1, cor: 'orange', dica: 'Sem GPS' },
    },
    {
      chave: 'ESTRUTURA', titulo: INFO_SECAO_POCO.ESTRUTURA.titulo,
      resumo: d.estrutura && temEstrutura(d.estrutura) ? (d.estrutura.soCadastro ? 'só profundidade e diâmetro' : 'pelos relatórios das obras') : 'ainda não informada',
    },
    { chave: 'BOMBA', titulo: INFO_SECAO_POCO.BOMBA.titulo, resumo: d.conjunto?.resumo || 'bomba não registrada' },
    { chave: 'HISTORICO', titulo: INFO_SECAO_POCO.HISTORICO.titulo, resumo: d.ocorrencias?.length ? `${d.ocorrencias.length} ocorrência(s) nos relatórios` : undefined },
  ] : [];

  const menuMais = p && (
    <Dropdown trigger={['click']} menu={{
      items: [
        { key: 'campo', icon: <PrinterOutlined />, label: 'Ficha de campo (A4, para anotar na obra)', onClick: () => setFichaCampo(true) },
        ...(gps ? [
          { key: 'mapa', icon: <EnvironmentOutlined />, label: 'Ver no mapa', onClick: () => ir(() => verNoMapa(p.latitude!, p.longitude!, p.idPoco)) },
          { key: 'rota', icon: <GlobalOutlined />, label: 'Rota no Google Maps', onClick: () => window.open(`https://www.google.com/maps?q=${p.latitude},${p.longitude}`, '_blank') },
        ] : []),
      ],
    }}>
      <Button icon={<MoreOutlined />}>Mais</Button>
    </Dropdown>
  );

  return (
    <Drawer open={!!idPoco} onClose={onFechar} width={1100} destroyOnHidden loading={!!idPoco && !d}
      title={p ? <Space wrap size={6}><EnvironmentOutlined />{p.identificacao}<Tag color={SITUACAO_POCO[p.situacao]?.cor} style={{ margin: 0 }}>{SITUACAO_POCO[p.situacao]?.texto || p.situacao}</Tag>
        {d?.resumo.sensores && <Tag color="purple" style={{ margin: 0 }}>sensores</Tag>}</Space> : 'Poço'}
      extra={p && <Space wrap size={6}>
        {dono && <Button icon={<UserOutlined />} onClick={() => abrirFichaCliente(dono.idCliente)}>Cliente</Button>}
        {fone.length >= 10 && <Button icon={<WhatsAppOutlined />} onClick={() => window.open(`https://wa.me/55${fone}`, '_blank')}>WhatsApp</Button>}
        <Button icon={<EditOutlined />} onClick={() => ir(() => abrirPoco(p.idPoco))}>Editar dados</Button>
        {menuMais}
        <Tooltip title="Relatório com os dados do poço, a estrutura, a bomba, a garantia e as fotos, para mandar ao cliente (confere antes o que falta)">
          <Button type="primary" icon={<FileTextOutlined />} disabled={!d} onClick={() => setRelatorioCliente(true)}>Relatório para o cliente</Button>
        </Tooltip>
      </Space>}>
      {d && p && (
        <>
          {/* cabeçalho: o cliente em destaque e o lugar logo abaixo; a bomba e o que já deu problema */}
          <Flex vertical gap={4} style={{ marginBottom: 12 }}>
            <Text strong style={{ fontSize: 16 }}>
              {dono ? <a onClick={() => abrirFichaCliente(dono.idCliente)}>{dono.nome}</a> : <Text type="secondary">sem proprietário</Text>}
              {dono?.telefone && <Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}> · {foneBr(dono.telefone)}</Text>}
            </Text>
            <Text type="secondary"><EnvironmentOutlined /> {local || 'sem endereço'}</Text>
            <Text type="secondary"><ToolOutlined /> <a onClick={() => setSecao('BOMBA')}>{d.conjunto
              ? `${d.conjunto.resumo}${d.conjunto.anosDeUso !== null ? ` · ${d.conjunto.anosDeUso < 1 ? 'menos de 1 ano' : `${d.conjunto.anosDeUso} ano(s)`} de uso` : ''}`
              : 'bomba não registrada'}</a></Text>
            {/* ocorrências do checklist dos relatórios: o que já deu problema neste poço (o que se repete fica em vermelho) */}
            {!!d.ocorrencias?.length && (
              <Flex wrap gap={4} align="center">
                <Text type="secondary" style={{ fontSize: 12 }}><WarningOutlined /> Já registrado:</Text>
                {d.ocorrencias.map(o => (
                  <Tooltip key={o.codigo} title={`${GRUPOS_OCORRENCIA[o.grupo]?.titulo || ''} · ${o.vezes > 1 ? `${o.vezes} vezes, a última` : 'marcada'} em ${o.ultimaVez ? dataBr(o.ultimaVez) : 'data não informada'} (${o.origem})`}>
                    <Tag color={o.vezes > 1 ? 'red' : GRUPOS_OCORRENCIA[o.grupo]?.cor} style={{ margin: 0 }}>{o.rotulo}{o.vezes > 1 ? ` ×${o.vezes}` : ''}</Tag>
                  </Tooltip>
                ))}
              </Flex>
            )}
          </Flex>
          {/* avisos que pedem ação: metragem divergente e poço sem GPS */}
          <Flex vertical gap={8} style={{ marginBottom: 12 }}>
            <ConferenciaPoco idPoco={p.idPoco} mostrarOk={false} onCorrigido={recarregar} />
            {!gps && (
              <CaixaAvisos titulo="Poço sem GPS" itens={[{
                chave: 'gps', gravidade: 'MEDIA', texto: 'Sem a localização ele não aparece no mapa. Cole o GPS (do WhatsApp ou do Google Maps) nos dados do poço.',
                acao: { rotulo: 'Editar dados', onClick: () => ir(() => abrirPoco(p.idPoco)) },
              }]} />
            )}
          </Flex>
          <ListaETrabalho tituloLista="Ficha do poço"
            lista={<ListaEtapas grupos={[{ itens }]} atual={secao} onEscolher={k => setSecao(k as SecaoPoco)} />}
            abaixo={<QuadroValores titulo="O poço em números" itens={[
              { chave: 'prof', rotulo: 'Profundidade', valor: p.profundidadeM ? `${p.profundidadeM} m` : '—' },
              { chave: 'vaz', rotulo: 'Vazão', valor: p.vazaoLh ? `${p.vazaoLh.toLocaleString('pt-BR')} L/h` : '—' },
              { chave: 'ne', rotulo: 'Nível estático', valor: p.nivelEstaticoM !== null ? `${p.nivelEstaticoM} m` : '—' },
              { chave: 'ct', rotulo: 'Contratos', valor: d.resumo.contratos },
              {
                chave: 'g', rotulo: 'Garantia', valor: d.resumo.garantiaAte
                  ? <Text style={{ color: d.resumo.emGarantia ? '#389e0d' : '#8c8c8c' }}>até {dataBr(d.resumo.garantiaAte)}</Text> : '—',
              },
            ]} />}>
            <TituloSecao titulo={INFO_SECAO_POCO[secao].titulo} ajuda={INFO_SECAO_POCO[secao].ajuda} extra={extraSecao()} />
            {conteudo()}
          </ListaETrabalho>
          <RelatorioClienteModal aberto={relatorioCliente} ficha={d} onFechar={() => setRelatorioCliente(false)} />
          <FichaCampoPocoModal aberto={fichaCampo} ficha={d} onFechar={() => setFichaCampo(false)} />
          <EstruturaEditor idPoco={editandoEstrutura ? p.idPoco : null}
            inicial={d.estruturaPropria || (d.estrutura?.soCadastro ? { perfuracoes: d.estrutura.perfuracoes } : null)}
            extras={{ bombaNivelEstatico: d.estrutura?.bombaNivelEstatico ?? p.nivelEstaticoM, bombaProfundidade: d.estrutura?.bombaProfundidade ?? null }}
            onFechar={() => setEditandoEstrutura(false)} onSalvo={() => { setEditandoEstrutura(false); recarregar(); }} />
        </>
      )}
    </Drawer>
  );
};

/** As fichas globais do módulo (montado uma vez na página): abrem pela busca, pelo mapa ou de uma ficha para outra. */
export const FichasPocos: React.FC = () => {
  const f = useFichaPocos();
  const fechar = () => fichasPocos.abrir(null);
  return (
    <>
      <FichaPoco idPoco={f?.tipo === 'POCO' ? f.id : null} aba={f?.aba} onFechar={fechar} />
      <ClienteFicha idCliente={f?.tipo === 'CLIENTE' ? f.id : null} onFechar={fechar} onSalvo={() => undefined} />
    </>
  );
};
