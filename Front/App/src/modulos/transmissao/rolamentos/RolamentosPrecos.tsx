// Compras › Rolamentos: 1ª x 2ª linha (módulo TRANSMISSAO_ROLAMENTOS). A 2ª linha barata demais ao lado da 1ª deixa
// o cliente desconfiado; a regra é oferecer a 1ª linha e, se ele achar caro, a 2ª por volta de 70% do preço dela.
// Aqui se ajusta a regra, vê-se cada código (o que falta de 1ª/2ª linha) e aplica-se o preço sugerido da 2ª linha.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Popconfirm, Row, Segmented, Select, Space, Spin, Statistic, Table, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import { CheckOutlined, ReloadOutlined, StopOutlined, UndoOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { CampoDinheiro, CampoNumero, CampoPercentual } from '../../../shared/formularios/CamposNumero';
import { salvarPrecosLote } from '../../../areas/catalogo/precos/precificacaoLote.api';
import AbaAtacado from './AbaAtacado';
import { AnaliseSegunda, GrupoCodigo, ItemPrecoLinha, RegraPrecoLinhas, rolamentosApi } from './rolamentosApi';
import { conferirPreco, contarSituacoes, FiltroSegunda, leituraDoCodigo, LeituraCodigo, linhasSegunda, OBSERVACAO, pct, real, SITUACOES, vezes } from './precosLinhasTela';

const { Title, Text, Paragraph } = Typography;

const marcaTag = (i: Pick<ItemPrecoLinha, 'marca' | 'linha'>) => <Tag color={i.linha === 1 ? 'blue' : 'default'} style={{ marginInlineEnd: 0 }}>{i.marca || 'sem marca'}</Tag>;

const RolamentosPrecos: React.FC = () => {
  const [carregando, setCarregando] = useState(true);
  const [regra, setRegra] = useState<RegraPrecoLinhas | null>(null);
  const [rascunho, setRascunho] = useState<RegraPrecoLinhas | null>(null);
  const [grupos, setGrupos] = useState<GrupoCodigo[]>([]);
  const [semLinha, setSemLinha] = useState<Array<{ idItem: number; sku: string; marca: string | null }>>([]);
  const [markupTipico, setMarkupTipico] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<FiltroSegunda>('AJUSTAR');
  const [filtroCodigo, setFiltroCodigo] = useState<LeituraCodigo | 'TODOS'>('TODOS');
  const [novos, setNovos] = useState<Record<number, number | null>>({});
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [salvando, setSalvando] = useState(false);
  // muda quando o varejo é gravado aqui: a aba de atacado recarrega a prévia
  const [versao, setVersao] = useState(0);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await rolamentosApi.precosLinhas();
      setRegra(r.regra); setRascunho(r.regra); setGrupos(r.grupos); setSemLinha(r.semLinha); setMarkupTipico(r.markupTipico);
      setNovos({}); setSelecionados([]);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const salvarRegra = async (nova: RegraPrecoLinhas, aviso = 'Regra salva.') => {
    setSalvando(true);
    try {
      await rolamentosApi.salvarConfig({ precoLinhas: nova });
      message.success(aviso);
      await carregar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };
  const alternarIgnorado = (idItem: number) => {
    if (!regra) return;
    const ignorar = !regra.ignorados.includes(idItem);
    void salvarRegra({ ...regra, ignorados: ignorar ? [...regra.ignorados, idItem] : regra.ignorados.filter(i => i !== idItem) },
      ignorar ? 'Item com preço próprio: fica fora da regra.' : 'Item voltou para a regra.');
  };

  const linhas = useMemo(() => linhasSegunda(grupos, filtro), [grupos, filtro]);
  const contagem = useMemo(() => contarSituacoes(grupos), [grupos]);
  const precoNovo = (s: AnaliseSegunda) => (s.idItem in novos ? novos[s.idItem] : s.sugerido);
  const podeAplicar = (s: AnaliseSegunda) => Boolean(s.sugestaoPor && precoNovo(s)) && s.situacao !== 'IGNORADO';

  const aplicar = async () => {
    const itens = linhas.filter(s => selecionados.includes(s.idItem) && podeAplicar(s)).map(s => ({ idItem: s.idItem, custo: null, preco: precoNovo(s)! }));
    if (!itens.length) return;
    setSalvando(true);
    try {
      const r = await salvarPrecosLote(itens);
      const falhas = r.resultados.filter(x => !x.ok);
      // atacado segue o varejo novo (degraus de desconto da regra)
      const gravados = r.resultados.filter(x => x.ok).map(x => x.idItem);
      if (gravados.length) await rolamentosApi.aplicarAtacado(gravados).catch(e => message.warning(`Varejo gravado, mas o atacado não: ${e instanceof Error ? e.message : e}`));
      setVersao(v => v + 1);
      if (falhas.length) {
        const sku = (id: number) => linhas.find(s => s.idItem === id)?.sku || id;
        message.warning(`${r.atualizados} preço(s) gravado(s); ${falhas.length} com problema: ${falhas.map(f => `${sku(f.idItem)} (${f.erro})`).join('; ')}`, 8);
      } else message.success(`${r.atualizados} preço(s) gravado(s).`);
      await carregar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };

  const colunasSegunda: ColumnsType<AnaliseSegunda> = [
    { title: 'Código', dataIndex: 'codigo', width: 90, render: v => <Text strong>{v}</Text> },
    {
      title: '2ª linha', key: 'item', width: 230,
      render: (_, s) => <Space direction="vertical" size={0}><Text>{s.sku}</Text><Space size={4}>{marcaTag(s)}<Text type="secondary" style={{ fontSize: 12 }}>estoque {s.estoque}</Text></Space></Space>,
    },
    {
      title: '1ª linha de referência', key: 'ref', width: 220,
      render: (_, s) => s.referencia ? (
        <Space direction="vertical" size={0}>
          <Space size={4}><Text>{s.referencia.sku}</Text></Space>
          <Space size={4}>
            <Text strong>{real(s.referencia.preco)}</Text>
            {!s.referencia.mesmaVedacao && <Tooltip title="Não há 1ª linha com a mesma vedação; comparando com a mais barata do código."><Tag color="gold">outra vedação</Tag></Tooltip>}
          </Space>
        </Space>
      ) : s.sugestaoPor === 'MARKUP_TIPICO' ? (
        <Tooltip title="O código não tem 1ª linha: a sugestão é o custo vezes o markup típico da 2ª linha (os itens que estão na faixa em relação à 1ª).">
          <Space direction="vertical" size={0}><Text type="secondary">sem 1ª linha</Text><Text type="secondary" style={{ fontSize: 12 }}>pelo markup típico ({vezes(s.markupSugerido)})</Text></Space>
        </Tooltip>
      ) : <Text type="secondary">—</Text>,
    },
    {
      title: 'Preço atual', key: 'atual', width: 140, align: 'right',
      render: (_, s) => (
        <Space direction="vertical" size={0} style={{ alignItems: 'flex-end' }}>
          <Text>{real(s.preco)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{pct(s.proporcao)} da 1ª · {vezes(s.markupAtual)} o custo</Text>
        </Space>
      ),
    },
    {
      title: 'Situação', dataIndex: 'situacao', width: 120,
      render: (v: AnaliseSegunda['situacao']) => <Tooltip title={SITUACOES[v].dica}><Tag color={SITUACOES[v].cor}>{SITUACOES[v].rotulo}</Tag></Tooltip>,
    },
    {
      title: 'Preço novo', key: 'novo', width: 200,
      render: (_, s) => {
        if (!s.sugestaoPor || s.situacao === 'IGNORADO') return <Text type="secondary">—</Text>;
        const valor = precoNovo(s);
        const conf = conferirPreco(valor, s);
        return (
          <Space direction="vertical" size={2}>
            <CampoDinheiro size="small" value={valor ?? undefined} min={0} style={{ width: 120 }}
              onChange={v => setNovos(n => ({ ...n, [s.idItem]: v === null || v === undefined ? null : Number(v) }))} />
            <Space size={4} wrap>
              <Text type="secondary" style={{ fontSize: 12 }}>{pct(conf.proporcao)} da 1ª · {vezes(conf.markup)} o custo</Text>
              {s.limitadoPor && !(s.idItem in novos) && (
                <Tooltip title={s.limitadoPor === 'MARKUP_MAXIMO' ? 'Sugestão limitada pelo markup máximo da regra.' : 'Sugestão subiu até o markup mínimo da regra.'}>
                  <Tag color="cyan" style={{ fontSize: 11 }}>{s.limitadoPor === 'MARKUP_MAXIMO' ? 'teto de markup' : 'markup mínimo'}</Tag>
                </Tooltip>
              )}
            </Space>
          </Space>
        );
      },
    },
    {
      title: '', key: 'acoes', width: 50,
      render: (_, s) => (
        <Tooltip title={s.situacao === 'IGNORADO' ? 'Voltar para a regra' : 'Preço próprio: tirar da regra (ex.: 608 ABEC de skate)'}>
          <Button size="small" type="text" icon={s.situacao === 'IGNORADO' ? <UndoOutlined /> : <StopOutlined />} onClick={() => alternarIgnorado(s.idItem)} />
        </Tooltip>
      ),
    },
  ];

  const codigosFiltrados = useMemo(
    () => grupos.filter(g => filtroCodigo === 'TODOS' || leituraDoCodigo(g) === filtroCodigo),
    [grupos, filtroCodigo]);
  const precosDaLinha = (lista: ItemPrecoLinha[]) => lista.length
    ? <Space size={[4, 4]} wrap>{lista.map(i => <Tooltip key={i.idItem} title={`${i.sku} · estoque ${i.estoque} · custo ${real(i.custo)}`}><Tag style={{ marginInlineEnd: 0 }}>{i.marca || '?'} {i.vedacao !== 'ABERTO' ? i.vedacao : ''} <b>{real(i.preco)}</b></Tag></Tooltip>)}</Space>
    : <Text type="secondary">—</Text>;
  const colunasCodigo: ColumnsType<GrupoCodigo> = [
    { title: 'Código', dataIndex: 'codigo', width: 100, render: v => <Text strong>{v}</Text> },
    { title: '1ª linha', key: 'p', render: (_, g) => precosDaLinha(g.primeira) },
    { title: '2ª linha', key: 's', render: (_, g) => precosDaLinha(g.segunda) },
    {
      title: '2ª / 1ª', key: 'prop', width: 140, align: 'right',
      render: (_, g) => g.menorPrimeira && g.menorSegunda
        ? <Tooltip title="Menor preço da 2ª linha sobre o menor da 1ª"><Text type={g.menorSegunda / g.menorPrimeira < (regra?.fatorMinimo ?? 0.6) ? 'danger' : undefined}>{pct(g.menorSegunda / g.menorPrimeira)} ({real(g.menorPrimeira - g.menorSegunda)} a menos)</Text></Tooltip>
        : <Text type="secondary">—</Text>,
    },
    { title: 'Observação', key: 'obs', width: 260, render: (_, g) => <Text type="secondary" style={{ fontSize: 12 }}>{OBSERVACAO[leituraDoCodigo(g)]}</Text> },
  ];

  const mudouRegra = rascunho && regra && JSON.stringify(rascunho) !== JSON.stringify(regra);
  const setR = (p: Partial<RegraPrecoLinhas>) => setRascunho(r => (r ? { ...r, ...p } : r));
  const contaCodigo = (l: LeituraCodigo) => grupos.filter(g => leituraDoCodigo(g) === l).length;

  return (
    <div style={{ padding: 16 }}>
      <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }} wrap>
        <Title level={3} style={{ margin: 0 }}>Rolamentos: 1ª x 2ª linha</Title>
        <Button icon={<ReloadOutlined />} onClick={() => void carregar()} loading={carregando}>Atualizar</Button>
      </Space>
      <Paragraph type="secondary" style={{ maxWidth: 900 }}>
        Ofereça primeiro a 1ª linha. Se o cliente achar caro, a 2ª linha entra como alternativa por volta de {pct(regra?.fatorAlvo ?? 0.7)} do preço da 1ª do mesmo código.
        Muito mais barata que isso, ela deixa o cliente desconfiado e atrapalha a venda das duas.
      </Paragraph>

      <Spin spinning={carregando}>
        {rascunho && (
          <Card size="small" title="Regra" style={{ marginBottom: 14 }}
            extra={<Button type="primary" size="small" icon={<CheckOutlined />} disabled={!mudouRegra} loading={salvando} onClick={() => rascunho && void salvarRegra(rascunho)}>Salvar e recalcular</Button>}>
            <Row gutter={[16, 8]}>
              <Col xs={12} md={4}><Text type="secondary">Preço da 2ª (% da 1ª)</Text><CampoPercentual value={rascunho.fatorAlvo * 100} min={1} max={100} style={{ width: '100%' }} onChange={v => setR({ fatorAlvo: Number(v || 0) / 100 })} /></Col>
              <Col xs={12} md={4}><Tooltip title="Abaixo disso a 2ª linha está barata demais"><Text type="secondary">Aceitável a partir de</Text></Tooltip><CampoPercentual value={rascunho.fatorMinimo * 100} min={1} max={100} style={{ width: '100%' }} onChange={v => setR({ fatorMinimo: Number(v || 0) / 100 })} /></Col>
              <Col xs={12} md={4}><Tooltip title="Acima disso a 2ª linha está perto demais da 1ª"><Text type="secondary">Aceitável até</Text></Tooltip><CampoPercentual value={rascunho.fatorMaximo * 100} min={1} max={100} style={{ width: '100%' }} onChange={v => setR({ fatorMaximo: Number(v || 0) / 100 })} /></Col>
              <Col xs={12} md={4}><Tooltip title="A sugestão nunca fica abaixo do custo vezes este número"><Text type="secondary">Markup mínimo (x custo)</Text></Tooltip><CampoNumero value={rascunho.markupMinimo} min={1} style={{ width: '100%' }} onChange={v => setR({ markupMinimo: Number(v || 0) })} /></Col>
              <Col xs={12} md={4}><Tooltip title="A sugestão nunca passa do custo vezes este número (vazio = sem limite)"><Text type="secondary">Markup máximo (x custo)</Text></Tooltip><CampoNumero value={rascunho.markupMaximo ?? undefined} min={0} style={{ width: '100%' }} onChange={v => setR({ markupMaximo: v ? Number(v) : null })} /></Col>
              <Col xs={12} md={4}>
                <Tooltip title={`Código sem 1ª linha: a sugestão da 2ª é o custo vezes este número. Vazio = o markup típico da 2ª linha${markupTipico ? ` (hoje ${vezes(markupTipico)})` : ''}.`}>
                  <Text type="secondary">Sem 1ª linha (x custo)</Text>
                </Tooltip>
                <CampoNumero value={rascunho.markupSemReferencia ?? undefined} min={0} style={{ width: '100%' }}
                  placeholder={markupTipico ? `típico ${vezes(markupTipico)}` : 'típico'} onChange={v => setR({ markupSemReferencia: v ? Number(v) : null })} />
              </Col>
              <Col xs={12} md={4}><Text type="secondary">Arredondar para</Text>
                <Select value={rascunho.arredondamento} style={{ width: '100%' }} onChange={v => setR({ arredondamento: v })}
                  options={[0.01, 0.1, 0.5, 1].map(v => ({ value: v, label: real(v) }))} />
              </Col>
            </Row>
          </Card>
        )}

        <Row gutter={12} style={{ marginBottom: 14 }}>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Barata demais" value={contagem.MUITO_BARATA || 0} valueStyle={{ color: '#cf1322' }} /></Card></Col>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Perto/acima da 1ª" value={(contagem.PERTO_DEMAIS || 0) + (contagem.ACIMA_DA_PRIMEIRA || 0)} valueStyle={{ color: '#d46b08' }} /></Card></Col>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Na faixa" value={contagem.OK || 0} valueStyle={{ color: '#389e0d' }} /></Card></Col>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Códigos com as duas linhas" value={contaCodigo('AS_DUAS')} /></Card></Col>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Só 2ª linha" value={contaCodigo('SO_SEGUNDA')} /></Card></Col>
          <Col xs={12} md={4}><Card size="small"><Statistic title="Só 1ª linha" value={contaCodigo('SO_PRIMEIRA')} /></Card></Col>
        </Row>

        {semLinha.length > 0 && (
          <Alert type="warning" showIcon style={{ marginBottom: 14 }}
            message={`${semLinha.length} rolamento(s) com marca sem linha definida ficaram fora da comparação`}
            description={`Defina 1ª ou 2ª linha da marca em Compras › Rolamentos: ${semLinha.slice(0, 8).map(s => `${s.sku}${s.marca ? ` (${s.marca})` : ''}`).join(', ')}${semLinha.length > 8 ? '…' : ''}`} />
        )}

        <Tabs items={[
          {
            key: 'segunda', label: 'Ajustar a 2ª linha',
            children: (
              <>
                <Space style={{ marginBottom: 10, width: '100%', justifyContent: 'space-between' }} wrap>
                  <Segmented value={filtro} onChange={v => { setFiltro(v as FiltroSegunda); setSelecionados([]); }} options={[
                    { value: 'AJUSTAR', label: `Precisa ajuste (${linhasSegunda(grupos, 'AJUSTAR').length})` },
                    { value: 'TODOS', label: 'Todos' },
                    { value: 'SEM_REFERENCIA', label: `Sem 1ª linha (${contagem.SEM_REFERENCIA || 0})` },
                    { value: 'IGNORADO', label: `Preço próprio (${contagem.IGNORADO || 0})` },
                  ]} />
                  <Popconfirm title={`Gravar o preço novo de ${selecionados.length} item(ns)?`} description="O preço de varejo muda na hora no PDV (markup recalculado pelo custo do cadastro) e o atacado do item é recalculado pelos degraus."
                    onConfirm={() => void aplicar()} disabled={!selecionados.length}>
                    <Button type="primary" icon={<CheckOutlined />} disabled={!selecionados.length} loading={salvando}>Aplicar preço novo ({selecionados.length})</Button>
                  </Popconfirm>
                </Space>
                <Table rowKey="idItem" size="small" dataSource={linhas} columns={colunasSegunda} pagination={{ pageSize: 50, hideOnSinglePage: true }}
                  scroll={{ x: 1100 }}
                  rowSelection={{ selectedRowKeys: selecionados, onChange: k => setSelecionados(k as number[]), getCheckboxProps: s => ({ disabled: !podeAplicar(s) }) }} />
              </>
            ),
          },
          { key: 'atacado', label: 'Atacado', children: <AbaAtacado versao={versao} /> },
          {
            key: 'codigos', label: 'Panorama por código',
            children: (
              <>
                <Segmented style={{ marginBottom: 10 }} value={filtroCodigo} onChange={v => setFiltroCodigo(v as LeituraCodigo | 'TODOS')} options={[
                  { value: 'TODOS', label: `Todos (${grupos.length})` },
                  { value: 'AS_DUAS', label: `As duas linhas (${contaCodigo('AS_DUAS')})` },
                  { value: 'SO_SEGUNDA', label: `Só 2ª linha (${contaCodigo('SO_SEGUNDA')})` },
                  { value: 'SO_PRIMEIRA', label: `Só 1ª linha (${contaCodigo('SO_PRIMEIRA')})` },
                ]} />
                <Table rowKey="codigo" size="small" dataSource={codigosFiltrados} columns={colunasCodigo} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }} />
              </>
            ),
          },
        ]} />
      </Spin>
    </div>
  );
};

export default RolamentosPrecos;
