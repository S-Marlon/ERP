// Rolamentos › 1ª x 2ª linha › Atacado: degraus de desconto sobre o varejo em todos os rolamentos (prévia + aplicar).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Popconfirm, Row, Segmented, Space, Spin, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CheckOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { CampoNumero, CampoPercentual } from '../../../shared/formularios/CamposNumero';
import { ItemAtacado, NivelAtacado, RegraAtacado, rolamentosApi } from './rolamentosApi';
import { pct, real, vezes } from './precosLinhasTela';

const { Text, Paragraph } = Typography;
type Filtro = 'ALTERA' | 'IGUAL' | 'ERRO' | 'TODOS';

const AbaAtacado: React.FC<{ versao: number }> = ({ versao }) => {
  const [carregando, setCarregando] = useState(true);
  const [regra, setRegra] = useState<RegraAtacado | null>(null);
  const [rascunho, setRascunho] = useState<RegraAtacado | null>(null);
  const [itens, setItens] = useState<ItemAtacado[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('ALTERA');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await rolamentosApi.previaAtacado();
      setRegra(r.regra); setRascunho(r.regra); setItens(r.itens);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar, versao]);

  const salvarRegra = async () => {
    if (!rascunho) return;
    setSalvando(true);
    try { await rolamentosApi.salvarConfig({ atacado: rascunho }); message.success('Regra do atacado salva.'); await carregar(); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };
  const aplicar = async () => {
    const ids = itens.filter(i => i.situacao === 'ALTERA').map(i => i.idItem);
    if (!ids.length) return;
    setSalvando(true);
    try {
      const r = await rolamentosApi.aplicarAtacado(ids);
      if (r.ignorados.length) message.warning(`${r.alterados} item(ns) com atacado novo; ${r.ignorados.length} ficaram de fora: ${r.ignorados.map(i => `${i.sku} (${i.motivo})`).join('; ')}`, 8);
      else message.success(`${r.alterados} item(ns) com atacado novo.`);
      await carregar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };

  const conta = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of itens) c[i.situacao] = (c[i.situacao] || 0) + 1;
    return c;
  }, [itens]);
  const linhas = filtro === 'TODOS' ? itens : itens.filter(i => i.situacao === filtro);
  const mudouRegra = rascunho && regra && JSON.stringify(rascunho) !== JSON.stringify(regra);
  type Linha = 'primeira' | 'segunda';
  const setNiveis = (linha: Linha, f: (n: NivelAtacado[]) => NivelAtacado[]) => setRascunho(r => (r ? { ...r, [linha]: f(r[linha]) } : r));
  const setNivel = (linha: Linha, k: number, p: Partial<NivelAtacado>) => setNiveis(linha, ns => ns.map((n, i) => (i === k ? { ...n, ...p } : n)));
  const blocoNiveis = (linha: Linha, titulo: string, dica: string) => rascunho && (
    <Col xs={24} md={12}>
      <Tooltip title={dica}><Text strong>{titulo}</Text></Tooltip>
      <Space direction="vertical" style={{ width: '100%', marginTop: 6 }}>
        {rascunho[linha].map((n, k) => (
          <Row key={k} gutter={8} align="middle">
            <Col><Text>A partir de</Text></Col>
            <Col><CampoNumero value={n.quantidade} min={2} precision={0} style={{ width: 70 }} onChange={v => setNivel(linha, k, { quantidade: Number(v || 0) })} /></Col>
            <Col><Text>un:</Text></Col>
            <Col><CampoPercentual value={n.desconto * 100} min={0} max={90} style={{ width: 95 }} onChange={v => setNivel(linha, k, { desconto: Number(v || 0) / 100 })} /></Col>
            <Col><Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => setNiveis(linha, ns => ns.filter((_, i) => i !== k))} /></Col>
          </Row>
        ))}
        {rascunho[linha].length < 3 && (
          <Button size="small" icon={<PlusOutlined />} onClick={() => setNiveis(linha, ns => {
            const ultimo = ns[ns.length - 1];
            return [...ns, { quantidade: ultimo ? ultimo.quantidade * 2 : 4, desconto: ultimo ? ultimo.desconto + 0.05 : 0.05 }];
          })}>Degrau</Button>
        )}
      </Space>
    </Col>
  );

  const colunas: ColumnsType<ItemAtacado> = [
    {
      title: 'Item', key: 'item', width: 240,
      render: (_, i) => <Space direction="vertical" size={0}><Text>{i.sku}</Text>
        <Space size={4}>{i.linha && <Tag color={i.linha === 1 ? 'blue' : 'default'}>{i.linha}ª linha</Tag>}<Text type="secondary" style={{ fontSize: 12 }}>custo {real(i.custo)}</Text></Space></Space>,
    },
    { title: 'Varejo', dataIndex: 'precoVarejo', width: 100, align: 'right', render: (v: number | null) => real(v) },
    {
      title: 'Atacado hoje', key: 'atual', width: 200,
      render: (_, i) => i.atual.length
        ? <Space size={4} wrap>{i.atual.map(a => <Tag key={a.quantidade}>{a.quantidade}+ un {real(a.preco)}</Tag>)}</Space>
        : <Text type="secondary">sem atacado</Text>,
    },
    {
      title: 'Atacado novo', key: 'novo',
      render: (_, i) => i.plano.erro ? <Text type="danger">{i.plano.erro}</Text> : (
        <Space direction="vertical" size={2}>
          <Space size={4} wrap>
            {i.plano.faixas.map(f => (
              <Tooltip key={f.quantidadeMinima} title={`${pct(f.desconto)} de desconto · ${vezes(f.markup)} o custo${f.limitado ? ' · parou no markup mínimo' : ''}`}>
                <Tag color={f.limitado ? 'cyan' : 'green'}>{f.quantidadeMinima}{f.quantidadeMaxima ? `–${f.quantidadeMaxima}` : '+'} un <b>{real(f.preco)}</b></Tag>
              </Tooltip>
            ))}
          </Space>
          {i.plano.avisos.map(a => <Text key={a} type="warning" style={{ fontSize: 12 }}>{a}</Text>)}
        </Space>
      ),
    },
    {
      title: '', dataIndex: 'situacao', width: 90,
      render: (s: ItemAtacado['situacao']) => <Tag color={s === 'ALTERA' ? 'orange' : s === 'IGUAL' ? 'green' : 'red'}>{s === 'ALTERA' ? 'muda' : s === 'IGUAL' ? 'igual' : 'problema'}</Tag>,
    },
  ];

  return (
    <Spin spinning={carregando}>
      <Paragraph type="secondary" style={{ maxWidth: 900 }}>
        Desconto em degraus sobre o preço de varejo. O par (2 un) continua no varejo, que é a venda mais comum. O desconto em
        porcentagem mantém a 2ª linha na mesma proporção da 1ª em qualquer quantidade. Quando o preço de varejo muda nesta tela,
        o atacado do item é recalculado junto.
      </Paragraph>
      {rascunho && (
        <Card size="small" title="Degraus do atacado" style={{ marginBottom: 14 }}
          extra={<Button type="primary" size="small" icon={<CheckOutlined />} disabled={!mudouRegra} loading={salvando} onClick={() => void salvarRegra()}>Salvar e recalcular</Button>}>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Row gutter={[16, 12]}>
              {blocoNiveis('primeira', '1ª linha', 'Markup de ~2,3x: desconto pequeno, senão o atacado cai no piso e o preço profissional não tem mais o que dar.')}
              {blocoNiveis('segunda', '2ª linha', 'Markup de 5 a 10x: aguenta desconto maior. Sem linha definida, o item usa os degraus da 1ª.')}
            </Row>
            <Space wrap>
              <Tooltip title="O atacado nunca fica abaixo do custo vezes este número (com a taxa da maquininha)">
                <Text type="secondary">Markup mínimo do atacado:</Text>
              </Tooltip>
              <CampoNumero value={rascunho.markupMinimo} min={1} style={{ width: 90 }} onChange={v => setRascunho(r => (r ? { ...r, markupMinimo: Number(v || 0) } : r))} />
            </Space>
          </Space>
        </Card>
      )}
      {(conta.ERRO || 0) > 0 && <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={`${conta.ERRO} item(ns) sem preço de varejo ou sem custo ficam fora do atacado.`} />}
      <Space style={{ marginBottom: 10, width: '100%', justifyContent: 'space-between' }} wrap>
        <Segmented value={filtro} onChange={v => setFiltro(v as Filtro)} options={[
          { value: 'ALTERA', label: `Muda (${conta.ALTERA || 0})` },
          { value: 'IGUAL', label: `Igual (${conta.IGUAL || 0})` },
          { value: 'ERRO', label: `Problema (${conta.ERRO || 0})` },
          { value: 'TODOS', label: `Todos (${itens.length})` },
        ]} />
        <Popconfirm title={`Gravar o atacado de ${conta.ALTERA || 0} rolamento(s)?`} description="Troca o atacado atual pelos degraus da regra; o varejo não muda."
          onConfirm={() => void aplicar()} disabled={!conta.ALTERA || Boolean(mudouRegra)}>
          <Tooltip title={mudouRegra ? 'Salve a regra antes de aplicar' : undefined}>
            <Button type="primary" icon={<CheckOutlined />} disabled={!conta.ALTERA || Boolean(mudouRegra)} loading={salvando}>Aplicar em todos que mudam ({conta.ALTERA || 0})</Button>
          </Tooltip>
        </Popconfirm>
      </Space>
      <Table rowKey="idItem" size="small" dataSource={linhas} columns={colunas} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }} />
    </Spin>
  );
};

export default AbaAtacado;
