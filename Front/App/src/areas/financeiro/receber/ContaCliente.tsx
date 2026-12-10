// Conta do cliente: o que ele deve (parcelas a prazo), o crédito que tem na loja (sinais, devoluções), orçamentos e pedidos
// em aberto e os pagamentos. "Receber" lança um valor solto que abate das parcelas mais antigas (pode usar o crédito).
// Usada no cadastro do cliente (Parceiros › Clientes) e no PDV (selo "Deve R$").
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Checkbox, Col, Empty, Input, Modal, Row, Select, Space, Spin, Statistic, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DollarOutlined, ReloadOutlined } from '@ant-design/icons';
import { ContaCliente as Conta, CreditoDoCliente, receberApi, ROTULO_SITUACAO, ReciboConta, Titulo } from './receberApi';
import { previaAbatimento, htmlRecibo } from './contaClienteRegras';
import { operadorAtual, ROTULO_FORMA } from '../../vendas/caixa/caixaApi';
import { caixaStore, useCaixa } from '../../vendas/caixa/caixaStore';
import { CampoDinheiro } from '../../../shared/formularios/CamposNumero';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import { lerConfiguracoes } from '../../../shared/core/configuracoes/configuracoes';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { brl, dataBr } from '../../../shared/utils/formatar';
import { VendaCompletaDrawer } from '../../vendas/ajustes/VendaCompletaDrawer';

const { Text } = Typography;
const FORMAS = ['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'TRANSFERENCIA'];
const rotuloForma = (f: string) => (f === 'SINAL' ? 'Crédito na loja' : ROTULO_FORMA[f] || f);
const r2 = (v: number) => Math.round(v * 100) / 100;

export const origemDoCredito = (c: CreditoDoCliente) => {
  if (!c.origem) return c.forma === 'CREDITO_LOJA' ? 'Crédito na loja' : 'Sinal recebido no caixa';
  if (c.origem === 'ORCAMENTO') return `Pago no orçamento Nº ${c.idOrigem}${c.statusOrigem === 'ORCAMENTO' ? ' (orçamento ainda aberto)' : ''}`;
  if (c.origem === 'DEVOLUCAO') return `Crédito da devolução Nº ${c.idOrigem}`;
  if (c.origem === 'PEDIDO') return `Entrada do pedido faturado Nº ${c.idOrigem}`;
  if (c.origem === 'HIDRAULICA_MONTAGENS_OS') return `Sinal da OS Nº ${c.idOrigem}`;
  return `${c.origem} Nº ${c.idOrigem ?? ''}`;
};

const ROTULO_PEDIDO: Record<string, { texto: string; cor: string }> = {
  ORCAMENTO: { texto: 'Orçamento', cor: 'blue' }, SUSPENSA: { texto: 'Venda suspensa', cor: 'orange' },
  PEDIDO: { texto: 'Pedido faturado', cor: 'purple' }, FATURADO: { texto: 'Pedido faturado (nota emitida)', cor: 'purple' },
};

// ---------------------------------------------------------------------------------------------
// Receber pela conta
// ---------------------------------------------------------------------------------------------
const ModalReceberConta: React.FC<{ conta: Conta | null; onFechar: () => void; onRecebido: (r: ReciboConta) => void }> = ({ conta, onFechar, onRecebido }) => {
  const { caixa, carregado } = useCaixa();
  const [creditos, setCreditos] = useState<number[]>([]);
  const [valor, setValor] = useState<number | null>(null);
  const [forma, setForma] = useState('DINHEIRO');
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!conta) return;
    setCreditos([]); setForma('DINHEIRO'); setObservacao(''); setValor(conta.emAberto);
    if (!carregado) caixaStore.recarregar();
  }, [conta]); // eslint-disable-line react-hooks/exhaustive-deps

  const devido = conta?.emAberto || 0;
  const creditoUsado = r2(Math.min(devido, (conta?.creditos || []).filter(c => creditos.includes(c.idCredito)).reduce((a, c) => a + c.saldo, 0)));
  const maximo = r2(Math.max(0, devido - creditoUsado));
  // ao marcar crédito, o valor a receber cai para o que sobra
  useEffect(() => { setValor(v => (v === null ? v : Math.min(Number(v) || 0, maximo))); }, [maximo]);
  const pago = r2(creditoUsado + Math.min(Number(valor) || 0, maximo));
  const previa = useMemo(() => {
    const titulos = (conta?.titulos || []).map(t => ({ idTitulo: t.idTitulo, vencimento: t.vencimento, saldo: t.saldo }));
    return previaAbatimento(titulos, pago);
  }, [conta, pago]);
  const tituloDe = (id: number) => conta?.titulos.find(t => t.idTitulo === id);

  const receber = async () => {
    if (!conta) return;
    setSalvando(true);
    try {
      const r = await receberApi.receberDaConta(conta.idCliente, { valor: Math.min(Number(valor) || 0, maximo), forma, creditos, observacao });
      caixaStore.recarregar();
      onRecebido(r);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao receber pela conta do cliente.');
    } finally { setSalvando(false); }
  };

  const precisaCaixa = (Number(valor) || 0) > 0;
  return (
    <Modal open={!!conta} title={conta ? `Receber de ${conta.cliente}` : ''} okText="Receber" cancelText="Voltar" width={620} destroyOnHidden
      onOk={receber} onCancel={onFechar} confirmLoading={salvando}
      okButtonProps={{ disabled: !(pago > 0) || (precisaCaixa && !caixa) }}>
      {conta && (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>Deve <b>{brl(devido)}</b>. O valor abate das parcelas mais antigas (as sem prazo por último).</Text>
          {conta.creditos.length > 0 && (
            <Card size="small" title={`Usar o crédito que ele tem na loja (${brl(conta.credito)})`}>
              <Checkbox.Group value={creditos} onChange={v => setCreditos(v as number[])} style={{ width: '100%' }}>
                <Space direction="vertical">
                  {conta.creditos.map(c => (
                    <Checkbox key={c.idCredito} value={c.idCredito}>
                      Nº {c.idCredito} · {brl(c.saldo)} · {origemDoCredito(c)} <Text type="secondary" style={{ fontSize: 12 }}>({dataBr(c.data)})</Text>
                    </Checkbox>
                  ))}
                </Space>
              </Checkbox.Group>
              {conta.creditos.some(c => creditos.includes(c.idCredito) && c.statusOrigem === 'ORCAMENTO') && (
                <Alert type="warning" showIcon style={{ marginTop: 8 }} title="Um crédito escolhido foi pago num orçamento ainda aberto: usado aqui, ele não paga mais aquele orçamento." />
              )}
            </Card>
          )}
          <Row gutter={8}>
            <Col span={12}>
              <Text type="secondary" style={{ fontSize: 12 }}>Recebido agora</Text>
              <CampoDinheiro min={0} max={maximo} precision={2} style={{ width: '100%' }} size="large" value={valor} onChange={setValor} />
            </Col>
            <Col span={12}>
              <Text type="secondary" style={{ fontSize: 12 }}>Forma</Text>
              <Select size="large" value={forma} onChange={setForma} style={{ width: '100%' }} options={FORMAS.map(f => ({ value: f, label: ROTULO_FORMA[f] || f }))} />
            </Col>
          </Row>
          {precisaCaixa && carregado && !caixa && (
            <Alert type="warning" showIcon title="O valor recebido agora entra no caixa do dia: abra o caixa primeiro."
              action={<Button size="small" onClick={() => caixaStore.mostrar('abrir')}>Abrir caixa</Button>} />
          )}
          <Input placeholder="Observação (opcional)" maxLength={200} value={observacao} onChange={e => setObservacao(e.target.value)} />
          {previa.length > 0 && (
            <Table size="small" pagination={false} rowKey="idTitulo" dataSource={previa} columns={[
              { title: 'Parcela', key: 'd', render: (_, p) => tituloDe(p.idTitulo)?.descricao || `Parcela ${p.idTitulo}` },
              { title: 'Vencimento', key: 'v', width: 110, render: (_, p) => (tituloDe(p.idTitulo)?.vencimento ? dataBr(tituloDe(p.idTitulo)!.vencimento) : 'sem prazo') },
              { title: 'Abate', dataIndex: 'valor', width: 110, align: 'right' as const, render: (v: number) => brl(v) },
              { title: '', dataIndex: 'quita', width: 80, render: (q: boolean) => (q ? <Tag color="green">quita</Tag> : <Tag>parcial</Tag>) },
            ]} />
          )}
          <Text>Fica devendo: <b>{brl(r2(devido - pago))}</b></Text>
        </Space>
      )}
    </Modal>
  );
};

// ---------------------------------------------------------------------------------------------
// Conta
// ---------------------------------------------------------------------------------------------
export const ContaClientePainel: React.FC<{ idCliente: number }> = ({ idCliente }) => {
  const [vendaAberta, setVendaAberta] = useState<number | null>(null);
  const [conta, setConta] = useState<Conta | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [recebendo, setRecebendo] = useState<Conta | null>(null);
  const paginacao = usePaginacao({ itensPorPagina: 10 });
  const paginacaoPagamentos = usePaginacao({ itensPorPagina: 10 });
  const tamanho = useTamanhoTabela();

  const carregar = () => {
    setCarregando(true);
    receberApi.conta(idCliente).then(setConta).catch(e => message.error(e instanceof Error ? e.message : 'Erro ao carregar a conta.'))
      .finally(() => setCarregando(false));
  };
  useEffect(carregar, [idCliente]); // eslint-disable-line react-hooks/exhaustive-deps

  const recebido = (r: ReciboConta) => {
    setRecebendo(null);
    const c = conta;
    carregar();
    Modal.success({
      title: `Recebido ${brl(r.recebido + r.usadoCredito)}`,
      content: `Fica devendo ${brl(r.devidoDepois)}.`,
      okText: 'Imprimir recibo', closable: true,
      onOk: () => imprimirHtml(htmlRecibo({
        empresa: lerConfiguracoes().empresa.nomeFantasia || lerConfiguracoes().empresa.razaoSocial || 'Loja',
        cliente: c?.cliente || '', data: new Date().toLocaleString('pt-BR').slice(0, 17), operador: operadorAtual(),
        linhas: r.recibo, recebido: r.recebido, usadoCredito: r.usadoCredito, devidoAntes: r.devidoAntes, devidoDepois: r.devidoDepois, rotuloForma,
      })),
    });
  };

  if (!conta) return carregando ? <Spin /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Conta não carregada" />;
  const parados = conta.pedidos.filter(p => p.status === 'ORCAMENTO' && p.recebido > 0);

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Row gutter={[12, 12]} align="middle">
        <Col xs={12} md={5}><Statistic title="Deve" value={conta.emAberto} formatter={v => brl(Number(v))} valueStyle={{ color: conta.emAberto > 0 ? '#cf1322' : undefined }} /></Col>
        <Col xs={12} md={5}>
          <Statistic title={`Vencido${conta.qtdVencidas ? ` (${conta.qtdVencidas})` : ''}`} value={conta.vencido} formatter={v => brl(Number(v))}
            valueStyle={{ color: conta.vencido > 0 ? '#cf1322' : undefined }} />
        </Col>
        <Col xs={12} md={5}><Statistic title="Crédito na loja" value={conta.credito} formatter={v => brl(Number(v))} valueStyle={{ color: conta.credito > 0 ? '#389e0d' : undefined }} /></Col>
        <Col xs={12} md={5}>
          <Statistic title="Limite a prazo" value={conta.limite === null ? 'sem limite' : brl(conta.limite)}
            suffix={conta.disponivel !== null ? <Text type="secondary" style={{ fontSize: 12 }}>disp. {brl(conta.disponivel)}</Text> : undefined} />
        </Col>
        <Col xs={24} md={4} style={{ textAlign: 'right' }}>
          <Space>
            <Tooltip title="Atualizar"><Button icon={<ReloadOutlined />} onClick={carregar} loading={carregando} /></Tooltip>
            <Button type="primary" icon={<DollarOutlined />} disabled={!(conta.emAberto > 0)} onClick={() => setRecebendo(conta)}>Receber</Button>
          </Space>
        </Col>
      </Row>
      {conta.bloqueado && <Alert type="error" showIcon title="Cliente bloqueado para compras a prazo." />}
      {parados.map(p => (
        <Alert key={p.id} type="warning" showIcon
          title={`O orçamento Nº ${p.id} tem ${brl(p.recebido)} pagos e ainda não virou venda: venda o orçamento no PDV (o pagamento entra como "Sinal") ou registre o motivo se mudou.`} />
      ))}

      <Card size="small" title={`Parcelas em aberto (${conta.titulos.length})`}>
        <Table<Titulo> size={tamanho} rowKey="idTitulo" dataSource={conta.titulos} pagination={paginacao}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Não deve nada" /> }}
          columns={[
            { title: 'Venda', dataIndex: 'idVenda', width: 80, render: (v: number | null) => (v ? <Tooltip title="Ver a venda, os itens e ajustar"><a onClick={() => setVendaAberta(v)}>#{v}</a></Tooltip> : '—') },
            { title: 'Parcela', key: 'p', render: (_, t) => t.descricao || `${t.parcela}/${t.totalParcelas}` },
            {
              title: 'Vencimento', key: 'v', width: 170, render: (_, t) => (
                <Space size={4}>
                  <span>{t.vencimento ? dataBr(t.vencimento) : 'sem prazo'}</span>
                  <Tag color={ROTULO_SITUACAO[t.situacao].color} style={{ margin: 0 }}>{ROTULO_SITUACAO[t.situacao].label}{t.diasAtraso > 0 ? ` ${t.diasAtraso}d` : ''}</Tag>
                </Space>
              ),
            },
            { title: 'Valor', dataIndex: 'valor', width: 110, align: 'right' as const, render: (v: number) => brl(v) },
            { title: 'Pago', dataIndex: 'valorPago', width: 110, align: 'right' as const, render: (v: number) => (v > 0 ? brl(v) : '—') },
            { title: 'Saldo', dataIndex: 'saldo', width: 110, align: 'right' as const, render: (v: number) => <b>{brl(v)}</b> },
          ]} />
      </Card>

      {conta.creditos.length > 0 && (
        <Card size="small" title={`Crédito na loja (${brl(conta.credito)})`}>
          <Table<CreditoDoCliente> size={tamanho} rowKey="idCredito" dataSource={conta.creditos} pagination={false} columns={[
            { title: 'Nº', dataIndex: 'idCredito', width: 70 },
            { title: 'Data', dataIndex: 'data', width: 100, render: (d: string) => dataBr(d) },
            { title: 'De onde veio', key: 'o', render: (_, c) => <span>{origemDoCredito(c)}{c.observacao ? <Text type="secondary" style={{ fontSize: 12 }}> · {c.observacao}</Text> : null}</span> },
            { title: 'Saldo', dataIndex: 'saldo', width: 110, align: 'right' as const, render: (v: number) => <b>{brl(v)}</b> },
          ]} />
          <Text type="secondary" style={{ fontSize: 12 }}>Usa-se no PDV (forma "Sinal") ou para abater a dívida no botão Receber.</Text>
        </Card>
      )}

      {conta.pedidos.length > 0 && (
        <Card size="small" title="Orçamentos, vendas suspensas e pedidos em aberto">
          <Table size={tamanho} rowKey="id" dataSource={conta.pedidos} pagination={false} columns={[
            { title: 'Nº', dataIndex: 'id', width: 70 },
            { title: 'Tipo', dataIndex: 'status', width: 210, render: (s: string, p) => (
              <Space size={4}>
                <Tag color={ROTULO_PEDIDO[s]?.cor} style={{ margin: 0 }}>{ROTULO_PEDIDO[s]?.texto || s}</Tag>
                {s === 'ORCAMENTO' && <Tag color={p.valido ? 'green' : 'default'} style={{ margin: 0 }}>{p.valido ? `até ${dataBr(p.validade)}` : 'vencido'}</Tag>}
              </Space>
            ) },
            { title: 'Data', dataIndex: 'data', width: 100, render: (d: string) => dataBr(d) },
            { title: 'Total', dataIndex: 'total', width: 110, align: 'right' as const, render: (v: number) => brl(v) },
            { title: 'Já pago', dataIndex: 'recebido', width: 110, align: 'right' as const, render: (v: number) => (v > 0 ? <Text type="success">{brl(v)}</Text> : '—') },
          ]} />
        </Card>
      )}

      <Card size="small" title="Pagamentos recebidos">
        <Table size={tamanho} rowKey="idBaixa" dataSource={conta.pagamentos} pagination={paginacaoPagamentos}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum pagamento de parcela ainda" /> }}
          columns={[
            { title: 'Quando', dataIndex: 'quando', width: 140, render: (q: string) => `${dataBr(q)} ${q.slice(11, 16)}` },
            { title: 'Parcela', key: 'd', render: (_, b) => b.descricao || `Parcela ${b.idTitulo}` },
            { title: 'Forma', dataIndex: 'forma', width: 130, render: (f: string) => rotuloForma(f) },
            { title: 'Valor', dataIndex: 'valor', width: 110, align: 'right' as const, render: (v: number, b) => (b.estornado ? <Text delete type="secondary">{brl(v)}</Text> : brl(v)) },
            { title: '', key: 'e', width: 90, render: (_, b) => (b.estornado ? <Tag color="red">estornado</Tag> : null) },
          ]} />
      </Card>

      <VendaCompletaDrawer idVenda={vendaAberta} onFechar={() => setVendaAberta(null)} onAlterada={carregar} />
      <ModalReceberConta conta={recebendo} onFechar={() => setRecebendo(null)} onRecebido={recebido} />
    </Space>
  );
};
