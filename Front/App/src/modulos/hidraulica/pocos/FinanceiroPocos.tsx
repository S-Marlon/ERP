// Financeiro › Poços: o dinheiro das obras visto do Financeiro (só com o módulo ligado). O a receber das parcelas
// (vencido, hoje, a vencer, sem prazo) com atalho para receber, os recebimentos do período e o resultado por obra.
// A cobrança continua no módulo: aqui só se lê e se recebe a parcela (o mesmo receber da obra).
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Col, Empty, Flex, Row, Segmented, Space, Statistic, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DollarOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  AReceberObra, cobrancaApi, dataBr, foneBr, FORMAS_RECEBIMENTO, LucroObra, painelApi, periodoRapido, RecebimentoDoPeriodo,
  SITUACOES_OBRA, SITUACOES_PARCELA, totaisAReceber, totaisRecebidos,
} from './obrasApi';
import { ReceberModal } from './CobrancaObra';
import { abrirObra } from './navPocos';
import { enderecoDaSecao, secaoDaAba } from './secoesPocos';
import { brl, brlOuTraco } from '../../../shared/utils/formatar';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';

const { Text, Title } = Typography;
type Rapido = 'MES' | 'MES_ANTERIOR' | 'ANO';
type FiltroReceber = 'TODAS' | 'VENCIDO' | 'A_VENCER' | 'SEM_PRAZO';
type FiltroObras = 'PERIODO' | 'ABERTAS' | 'TODAS';

const FinanceiroPocos: React.FC = () => {
  const navigate = useNavigate();
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();
  const [rapido, setRapido] = useState<Rapido>('MES');
  const [aReceber, setAReceber] = useState<AReceberObra[]>([]);
  const [recebimentos, setRecebimentos] = useState<RecebimentoDoPeriodo[]>([]);
  const [obras, setObras] = useState<LucroObra[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [filtro, setFiltro] = useState<FiltroReceber>('TODAS');
  const [filtroObras, setFiltroObras] = useState<FiltroObras>('PERIODO');
  const [recebendo, setRecebendo] = useState<AReceberObra | null>(null);

  const carregar = useCallback(async () => {
    const { de, ate } = periodoRapido(rapido, new Date());
    setCarregando(true);
    try {
      const [a, r, p] = await Promise.all([cobrancaApi.aReceber(), cobrancaApi.recebimentos(de, ate), painelApi.carregar(de, ate)]);
      setAReceber(a); setRecebimentos(r); setObras(p.obras);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao carregar o financeiro das obras.'); }
    finally { setCarregando(false); }
  }, [rapido]);
  useEffect(() => { carregar(); }, [carregar]);

  // abre a obra na parte de cobrança, dentro do módulo
  const verObra = (idObra: number) => { abrirObra(idObra, 'COBRANCA'); navigate(enderecoDaSecao(secaoDaAba('obras', 'OBRAS'))); };

  const t = totaisAReceber(aReceber);
  const rec = totaisRecebidos(recebimentos);
  const visiveis = aReceber.filter(p => filtro === 'TODAS' || (filtro === 'A_VENCER' ? p.situacao === 'A_VENCER' || p.situacao === 'VENCE_HOJE' : p.situacao === filtro));
  const obrasVisiveis = obras.filter(o => filtroObras === 'TODAS' || (filtroObras === 'PERIODO' ? o.concluidaNoPeriodo
    : ['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO'].includes(o.situacao)));
  const somaObras = (campo: 'total' | 'custo' | 'lucro') => Math.round(obrasVisiveis.reduce((s, o) => s + Math.round(o[campo] * 100), 0)) / 100;

  const cartao = (titulo: string, valor: number, chave: FiltroReceber, cor?: string) => (
    <Col xs={12} md={6}>
      <Card size="small" hoverable onClick={() => setFiltro(chave)} style={filtro === chave ? { borderColor: cor || '#1677ff' } : undefined}>
        <Statistic title={titulo} value={valor} formatter={v => brl(Number(v))} valueStyle={cor && valor ? { color: cor } : undefined} />
      </Card>
    </Col>
  );

  return (
    <div style={{ padding: 24 }}>
      <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 16 }}>
        <div>
          <Title level={3} style={{ margin: 0 }}>Poços · financeiro das obras</Title>
          <Text type="secondary">O que as obras têm a receber, o que entrou no período e o resultado de cada obra. A cobrança é feita na obra.</Text>
        </div>
        <Space>
          <Segmented<Rapido> value={rapido} onChange={setRapido}
            options={[{ value: 'MES', label: 'Este mês' }, { value: 'MES_ANTERIOR', label: 'Mês passado' }, { value: 'ANO', label: 'Este ano' }]} />
          <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
        </Space>
      </Flex>

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[12, 12]}>
          {cartao('Vencido', t.VENCIDO, 'VENCIDO', '#cf1322')}
          {cartao('Vence hoje e a vencer', t.VENCE_HOJE + t.A_VENCER, 'A_VENCER')}
          {cartao('Sem prazo', t.SEM_PRAZO, 'SEM_PRAZO', '#722ed1')}
          {cartao('Total a receber', t.total, 'TODAS')}
        </Row>

        <Card size="small" title={`A receber · ${visiveis.length} parcela(s)`} extra={<Text type="secondary">{brl(visiveis.reduce((s, p) => s + p.saldo, 0))}</Text>}>
          <Table<AReceberObra> size={tamanho} rowKey="idParcela" loading={carregando} dataSource={visiveis} pagination={paginacao}
            scroll={{ x: true }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada a receber" /> }}
            columns={[
              { title: 'Cliente', render: (_, p) => <><Text strong>{p.cliente || '—'}</Text>{p.telefone ? <Text type="secondary" style={{ fontSize: 12 }}> · {foneBr(p.telefone)}</Text> : null}</> },
              {
                title: 'Obra', render: (_, p) => (
                  <><a onClick={() => verObra(p.idObra)}>{p.descricao}{p.obra ? ` · ${p.obra}` : ''}</a> <Tag style={{ marginLeft: 4 }}>{SITUACOES_OBRA[p.obraSituacao].texto}</Tag></>
                ),
              },
              { title: 'Vencimento', width: 110, render: (_, p) => (p.vencimento ? dataBr(p.vencimento) : <Text type="secondary">sem prazo</Text>) },
              { title: 'Saldo', width: 120, align: 'right', render: (_, p) => <Text strong>{brl(p.saldo)}</Text> },
              { title: 'Situação', width: 140, render: (_, p) => <Tag color={SITUACOES_PARCELA[p.situacao].cor}>{SITUACOES_PARCELA[p.situacao].texto}{p.diasAtraso ? ` · ${p.diasAtraso} d` : ''}</Tag> },
              { title: '', width: 110, render: (_, p) => <Button size="small" type="primary" icon={<DollarOutlined />} onClick={() => setRecebendo(p)}>Receber</Button> },
            ]} />
        </Card>

        <Row gutter={[16, 16]}>
          <Col xs={24} xl={10}>
            <Card size="small" title={`Recebido no período · ${rec.qtd} recebimento(s)`} extra={<Text strong>{brl(rec.total)}</Text>} style={{ height: '100%' }}>
              {rec.porForma.length > 0 && (
                <Flex wrap gap={6} style={{ marginBottom: 8 }}>
                  {rec.porForma.map(f => <Tag key={f.forma}>{FORMAS_RECEBIMENTO[f.forma]} {brl(f.valor)}</Tag>)}
                </Flex>
              )}
              <Table<RecebimentoDoPeriodo> size={tamanho} rowKey="idRecebimento" loading={carregando} dataSource={recebimentos} pagination={paginacao}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada recebido no período" /> }}
                columns={[
                  { title: 'Data', width: 90, render: (_, r) => dataBr(r.em.slice(0, 10)) },
                  { title: 'Cliente · obra', render: (_, r) => <><a onClick={() => verObra(r.idObra)}>{r.cliente || r.obra || `Obra ${r.idObra}`}</a><Text type="secondary" style={{ fontSize: 12 }}> · {r.parcela}</Text></> },
                  { title: 'Forma', width: 100, render: (_, r) => FORMAS_RECEBIMENTO[r.forma] },
                  {
                    title: 'Valor', width: 110, align: 'right', render: (_, r) => (r.estornadoEm
                      ? <Tooltip title={`Estornado em ${dataBr(r.estornadoEm.slice(0, 10))}`}><Text delete type="secondary">{brl(r.valor)}</Text></Tooltip>
                      : brl(r.valor)),
                  },
                ]} />
            </Card>
          </Col>
          <Col xs={24} xl={14}>
            <Card size="small" style={{ height: '100%' }}
              title={<Flex align="center" gap={8} wrap>
                <span>Resultado por obra</span>
                <Segmented<FiltroObras> size="small" value={filtroObras} onChange={setFiltroObras}
                  options={[{ value: 'PERIODO', label: 'Concluídas no período' }, { value: 'ABERTAS', label: 'Em andamento' }, { value: 'TODAS', label: 'Todas' }]} />
              </Flex>}
              extra={<Text type="secondary">lucro {brl(somaObras('lucro'))}</Text>}>
              <Table<LucroObra> size={tamanho} rowKey="idObra" loading={carregando} dataSource={obrasVisiveis} pagination={paginacao}
                scroll={{ x: true }}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma obra" /> }}
                columns={[
                  { title: 'Obra', render: (_, o) => <><a onClick={() => verObra(o.idObra)}>{o.titulo}</a>{o.cliente ? <Text type="secondary" style={{ fontSize: 12 }}> · {o.cliente}</Text> : null}</> },
                  { title: 'Total', width: 110, align: 'right', render: (_, o) => brl(o.total) },
                  { title: 'A receber', width: 110, align: 'right', render: (_, o) => brlOuTraco(o.aReceber) },
                  { title: 'Custo', width: 110, align: 'right', render: (_, o) => <>{brl(o.custo)}{o.custoEstimado && <Tooltip title="Tem material ainda não conferido (entra o previsto)"><Text type="warning"> *</Text></Tooltip>}</> },
                  { title: 'Lucro', width: 110, align: 'right', render: (_, o) => <Text type={o.lucro < 0 ? 'danger' : undefined}>{brl(o.lucro)}</Text> },
                  { title: 'Margem', width: 80, align: 'right', render: (_, o) => (o.margem === null ? '—' : `${o.margem.toLocaleString('pt-BR')}%`) },
                ]} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Total {brl(somaObras('total'))} · custo {brl(somaObras('custo'))}. Lucro = contrato + adicionais aprovados − materiais − custos lançados na obra.
              </Text>
            </Card>
          </Col>
        </Row>
      </Space>

      <ReceberModal parcela={recebendo} onFechar={() => setRecebendo(null)} onFeito={() => { setRecebendo(null); carregar(); }} />
    </div>
  );
};

export default FinanceiroPocos;
