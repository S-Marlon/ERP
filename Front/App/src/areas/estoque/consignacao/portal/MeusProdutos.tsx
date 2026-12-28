// Acesso do parceiro (Meus produtos): o parceiro de consignação cuida dos produtos dele que estão na prateleira da loja.
// Define o preço de venda e o custo de compra, ajusta e conta a quantidade e vê a prestação de contas (vendas,
// comissão da loja e repasse). Só o usuário ligado a um parceiro abre esta tela; tudo que muda vai para o histórico
// (auditoria). Regras puras em regrasMeusProdutos.ts; servidor em Backend/src/areas/estoque/consignacao/portal.controller.ts.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, DatePicker, Empty, Flex, Input, Modal, Radio, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { EditOutlined, PrinterOutlined, ReloadOutlined, SwapOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { NumeroTela, Tela, Nota } from '../../../../shared/components/tela/Tela';
import { CampoDinheiro, CampoQuantidade } from '../../../../shared/formularios/CamposNumero';
import { usePaginacao, useTamanhoTabela } from '../../../../shared/core/tabelas/usePaginacao';
import { imprimirHtml } from '../../../../shared/core/impressao/saida';
import { lerConfiguracoes } from '../../../../shared/core/configuracoes/configuracoes';
import { brl, brl4, brlOuTraco, pct } from '../../../../shared/utils/formatar';
import type { PrestacaoContas } from '../consignacaoApi';
import { dataHoraBr, htmlPrestacao } from '../relatorioConta';
import { qtdBr } from '../ItensConsignacao';
import { filtrarProdutos, ganhoPorUnidade, linhasDaContagem, recebePorUnidade, resumoDosProdutos } from './regrasMeusProdutos';
import { LinhaAuditoria, portalApi, ProdutoDoParceiro, RespostaPortal, ROTULO_ACAO } from './portalApi';

const { Text } = Typography;
type Aba = 'PRODUTOS' | 'CONTAGEM' | 'PRESTACAO' | 'HISTORICO';
const erroDe = (e: unknown, padrao: string) => message.error(e instanceof Error ? e.message : padrao);

// ------------------------------------------------------------------ preço e custo

const EditarProduto: React.FC<{ item: ProdutoDoParceiro | null; comissaoPct: number; onFechar: () => void; onSalvo: (itens: ProdutoDoParceiro[]) => void }> = ({ item, comissaoPct, onFechar, onSalvo }) => {
  const [preco, setPreco] = useState<number | null>(null);
  const [custo, setCusto] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setPreco(item?.preco ?? null); setCusto(item?.custoCompra ?? null); }, [item]);
  const salvar = async () => {
    if (!item) return;
    setSalvando(true);
    try {
      const r = await portalApi.salvarPrecos([{ idItem: item.idItem, preco: preco !== item.preco ? preco : null, custoCompra: custo !== item.custoCompra ? custo : null }]);
      message.success(r.alterados ? 'Salvo (fica no histórico).' : 'Nada mudou.');
      onSalvo(r.itens);
    } catch (e) { erroDe(e, 'Erro ao salvar o preço.'); } finally { setSalvando(false); }
  };
  const ganho = ganhoPorUnidade(preco, custo, comissaoPct);
  const mudou = !!item && (preco !== item.preco || custo !== item.custoCompra);
  return (
    <Modal open={!!item} title={item ? `${item.sku} · ${item.nome}` : ''} okText="Salvar" cancelText="Cancelar" onCancel={onFechar} onOk={salvar}
      confirmLoading={salvando} okButtonProps={{ disabled: !mudou || !(preco && preco > 0) }} destroyOnHidden width={460}>
      <Flex vertical gap={12}>
        <div>
          <Text type="secondary">Preço de venda (na prateleira e no PDV)</Text>
          <CampoDinheiro autoFocus style={{ width: '100%' }} min={0.01} value={preco} onChange={v => setPreco(v as number | null)} />
        </div>
        <div>
          <Text type="secondary">Seu custo de compra (por {item?.unidade || 'un'})</Text>
          <CampoDinheiro style={{ width: '100%' }} min={0} precision={4} value={custo} onChange={v => setCusto(v as number | null)} />
        </div>
        <Card size="small">
          <Flex justify="space-between"><Text type="secondary">Comissão da loja ({pct(comissaoPct)})</Text><Text>{preco ? brl(preco - recebePorUnidade(preco, comissaoPct)) : '—'}</Text></Flex>
          <Flex justify="space-between"><Text type="secondary">Você recebe por unidade</Text><Text strong>{preco ? brl(recebePorUnidade(preco, comissaoPct)) : '—'}</Text></Flex>
          <Flex justify="space-between"><Text type="secondary">Sobra para você (recebe − custo)</Text>
            <Text strong type={ganho !== null && ganho < 0 ? 'danger' : undefined}>{brlOuTraco(ganho)}</Text></Flex>
        </Card>
        {ganho !== null && ganho < 0 && <Text type="danger">Com esse preço você recebe menos do que pagou.</Text>}
      </Flex>
    </Modal>
  );
};

// ------------------------------------------------------------------ entrada / saída

const AjustarProduto: React.FC<{ item: ProdutoDoParceiro | null; onFechar: () => void; onFeito: (itens: ProdutoDoParceiro[]) => void }> = ({ item, onFechar, onFeito }) => {
  const [tipo, setTipo] = useState<'ENTRADA' | 'SAIDA'>('ENTRADA');
  const [quantidade, setQuantidade] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setTipo('ENTRADA'); setQuantidade(null); setMotivo(''); }, [item]);
  const lancar = async () => {
    if (!item || !quantidade) return;
    setSalvando(true);
    try {
      const r = await portalApi.ajustar(motivo, false, [{ idItem: item.idItem, tipo, quantidade }]);
      message.success('Ajuste lançado (fica no histórico).');
      onFeito(r.produtos);
    } catch (e) { erroDe(e, 'Erro ao lançar o ajuste.'); } finally { setSalvando(false); }
  };
  return (
    <Modal open={!!item} title={item ? `Ajustar · ${item.sku}` : ''} okText="Lançar" cancelText="Cancelar" onCancel={onFechar} onOk={lancar}
      confirmLoading={salvando} okButtonProps={{ disabled: !quantidade || motivo.trim().length < 3 }} destroyOnHidden width={420}>
      <Flex vertical gap={12}>
        <Text type="secondary">{item?.nome} · hoje: <b>{qtdBr(item?.quantidade ?? 0)} {item?.unidade}</b></Text>
        <Radio.Group value={tipo} onChange={e => setTipo(e.target.value)} optionType="button" buttonStyle="solid"
          options={[{ value: 'ENTRADA', label: 'Entrada (chegou)' }, { value: 'SAIDA', label: 'Saída (tirou, quebrou)' }]} />
        <CampoQuantidade style={{ width: '100%' }} min={0} unidade={item?.unidade} value={quantidade} onChange={v => setQuantidade(v as number | null)} placeholder="Quantidade" />
        <Input.TextArea rows={2} maxLength={200} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo (obrigatório, fica no histórico)" />
      </Flex>
    </Modal>
  );
};

// ------------------------------------------------------------------ contagem

const Contagem: React.FC<{ itens: ProdutoDoParceiro[]; onFeito: (itens: ProdutoDoParceiro[]) => void }> = ({ itens, onFeito }) => {
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();
  const [busca, setBusca] = useState('');
  const [soComSaldo, setSoComSaldo] = useState(true);
  const [contados, setContados] = useState<Record<number, number | null>>({});
  const [motivo, setMotivo] = useState(`Contagem de ${dayjs().format('DD/MM/YYYY')}`);
  const [lancando, setLancando] = useState(false);
  const visiveis = useMemo(() => filtrarProdutos(itens, busca, soComSaldo), [itens, busca, soComSaldo]);
  const linhas = linhasDaContagem(contados);
  const lancar = () => Modal.confirm({
    title: `Lançar a contagem de ${linhas.length} item(ns)?`,
    content: 'A quantidade de cada item passa a ser a contada. A diferença fica no histórico e na prestação de contas.',
    okText: 'Lançar contagem', cancelText: 'Voltar',
    onOk: async () => {
      setLancando(true);
      try {
        const r = await portalApi.ajustar(motivo, true, linhas);
        message.success(`${r.lancados} item(ns) ajustado(s)${r.semDiferenca ? `, ${r.semDiferenca} sem diferença` : ''}.`);
        setContados({});
        onFeito(r.produtos);
      } catch (e) { erroDe(e, 'Erro ao lançar a contagem.'); } finally { setLancando(false); }
    },
  });
  return (
    <Flex vertical gap={12}>
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Flex gap={8} wrap align="center">
          <Input.Search allowClear placeholder="SKU, nome ou categoria" style={{ width: 260 }} value={busca} onChange={e => setBusca(e.target.value)} />
          <Space size={6}><Switch size="small" checked={soComSaldo} onChange={setSoComSaldo} /><Text>Só com saldo</Text></Space>
          <Input style={{ width: 260 }} maxLength={200} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo da contagem" />
          <div style={{ flex: 1 }} />
          <Button type="primary" disabled={!linhas.length || motivo.trim().length < 3} loading={lancando} onClick={lancar}>
            Lançar contagem{linhas.length ? ` (${linhas.length})` : ''}
          </Button>
        </Flex>
      </Card>
      <Nota>Digite quanto tem na prateleira só nos itens que você contou. Os vazios não mudam.</Nota>
      <Card size="small" title={`Itens · ${visiveis.length}`} styles={{ body: { padding: 0 } }}>
        <Table<ProdutoDoParceiro> size={tamanho} rowKey="idItem" dataSource={visiveis} pagination={paginacao}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum item" /> }}
          columns={[
            { title: 'SKU', dataIndex: 'sku', width: 170, render: (v: string) => <Text strong style={{ fontSize: 12 }}>{v}</Text> },
            { title: 'Produto', dataIndex: 'nome' },
            { title: 'No sistema', width: 110, align: 'right', render: (_, i) => `${qtdBr(i.naPrateleira)} ${i.unidade}` },
            {
              title: 'Contado', width: 150, render: (_, i) => (
                <CampoQuantidade size="small" min={0} style={{ width: 130 }} unidade={i.unidade} value={contados[i.idItem] ?? null}
                  onChange={v => setContados(c => ({ ...c, [i.idItem]: v as number | null }))} />
              ),
            },
            {
              title: 'Diferença', width: 100, align: 'right', render: (_, i) => {
                const c = contados[i.idItem];
                if (c === null || c === undefined) return '';
                const d = c - i.naPrateleira;
                return <Text type={d < 0 ? 'danger' : d > 0 ? 'success' : 'secondary'}>{d > 0 ? '+' : ''}{qtdBr(d)}</Text>;
              },
            },
          ]} />
      </Card>
    </Flex>
  );
};

// ------------------------------------------------------------------ prestação de contas

const Prestacao: React.FC = () => {
  const [mes, setMes] = useState(dayjs());
  const [p, setP] = useState<PrestacaoContas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const tamanho = useTamanhoTabela();
  const paginacao = usePaginacao();
  const carregar = useCallback(() => {
    setCarregando(true);
    portalApi.prestacao(mes.startOf('month').format('YYYY-MM-DD'), mes.endOf('month').format('YYYY-MM-DD'))
      .then(setP).catch(e => erroDe(e, 'Erro ao carregar a prestação de contas.')).finally(() => setCarregando(false));
  }, [mes]);
  useEffect(() => { carregar(); }, [carregar]);
  const t = p?.vendas.totais;
  return (
    <Flex vertical gap={12}>
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Flex gap={8} align="center" wrap>
          <DatePicker picker="month" allowClear={false} format="MM/YYYY" value={mes} onChange={d => d && setMes(d)} />
          <div style={{ flex: 1 }} />
          <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
          <Button icon={<PrinterOutlined />} disabled={!p} onClick={() => p && imprimirHtml(htmlPrestacao(p, lerConfiguracoes().empresa, dayjs().format('DD/MM/YYYY')))}>Imprimir</Button>
        </Flex>
      </Card>
      <Flex gap={12} wrap>
        {[
          ['Vendido no mês', brl(t?.valorVenda)], ['Comissão da loja', brl(t?.comissao)], ['Seu repasse', brl(t?.repasse)],
          ['Repasse que entrou', brl(p?.repasse.entrouNoMes)], ['A receber da loja hoje', brl(Math.max(0, -(p?.conta.saldoHoje ?? 0)))],
        ].map(([r, v]) => (
          <Card key={r} size="small" style={{ flex: '1 1 160px' }}><Text type="secondary">{r}</Text><div style={{ fontSize: 18, fontWeight: 600 }}>{v}</div></Card>
        ))}
      </Flex>
      <Card size="small" title="Vendas dos seus itens" styles={{ body: { padding: 0 } }}>
        <Table size={tamanho} rowKey={(l, k) => `${l.idVenda}-${k}`} loading={carregando} dataSource={p?.vendas.linhas || []} pagination={paginacao}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma venda no mês" /> }} scroll={{ x: 800 }}
          columns={[
            { title: 'Data', width: 120, render: (_, l) => dataHoraBr(l.quando) },
            { title: 'Venda', width: 90, render: (_, l) => <>{l.idVenda}{l.tipo !== 'VENDA' && <Tag color="orange" style={{ marginLeft: 4 }}>{l.tipo === 'DEVOLUCAO' ? 'Devolução' : 'Cancelada'}</Tag>}</> },
            { title: 'Item', render: (_, l) => <span><Text strong style={{ fontSize: 12 }}>{l.sku}</Text> {l.nome}</span> },
            { title: 'Qtd', width: 80, align: 'right', render: (_, l) => `${qtdBr(l.quantidade)} ${l.unidade}` },
            { title: 'Valor', width: 100, align: 'right', render: (_, l) => brl(l.valorVenda) },
            { title: 'Comissão', width: 100, align: 'right', render: (_, l) => brl(l.comissao) },
            { title: 'Repasse', width: 100, align: 'right', render: (_, l) => <Text strong>{brl(l.repasse)}</Text> },
          ]} />
      </Card>
    </Flex>
  );
};

// ------------------------------------------------------------------ histórico (auditoria)

const Historico: React.FC = () => {
  const [linhas, setLinhas] = useState<LinhaAuditoria[]>([]);
  const [carregando, setCarregando] = useState(false);
  const tamanho = useTamanhoTabela();
  const paginacao = usePaginacao();
  const carregar = useCallback(() => {
    setCarregando(true);
    portalApi.auditoria().then(setLinhas).catch(e => erroDe(e, 'Erro ao carregar o histórico.')).finally(() => setCarregando(false));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const valor = (l: LinhaAuditoria, v: string | null) => (v === null ? '—' : l.acao === 'PRECO' ? brl(Number(v)) : l.acao === 'CUSTO' ? brl4(Number(v)) : qtdBr(Number(v)));
  return (
    <Card size="small" title={`Histórico · ${linhas.length} mudança(s)`} styles={{ body: { padding: 0 } }}
      extra={<Tooltip title="Recarregar"><Button size="small" icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>}>
      <Table<LinhaAuditoria> size={tamanho} rowKey="id" loading={carregando} dataSource={linhas} pagination={paginacao}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada mudado ainda" /> }}
        columns={[
          { title: 'Quando', width: 130, render: (_, l) => dataHoraBr(l.quando) },
          { title: 'O quê', width: 100, render: (_, l) => <Tag color={ROTULO_ACAO[l.acao].cor}>{ROTULO_ACAO[l.acao].rotulo}</Tag> },
          { title: 'Item', render: (_, l) => <span><Text strong style={{ fontSize: 12 }}>{l.sku}</Text> {l.nome}</span> },
          { title: 'Antes → depois', width: 170, render: (_, l) => <>{valor(l, l.antes)} → <b>{valor(l, l.depois)}</b></> },
          { title: 'Quem', dataIndex: 'operador', width: 120 },
          { title: 'Motivo', dataIndex: 'observacao', render: (v: string | null) => v || '' },
        ]} />
    </Card>
  );
};

// ------------------------------------------------------------------ tela

const MeusProdutos: React.FC = () => {
  const [dados, setDados] = useState<RespostaPortal | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [aba, setAba] = useState<Aba>('PRODUTOS');
  const [busca, setBusca] = useState('');
  const [soComSaldo, setSoComSaldo] = useState(false);
  const [editando, setEditando] = useState<ProdutoDoParceiro | null>(null);
  const [ajustando, setAjustando] = useState<ProdutoDoParceiro | null>(null);
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();

  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setDados(await portalApi.carregar()); } catch (e) { erroDe(e, 'Erro ao carregar os seus produtos.'); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const trocarItens = (itens: ProdutoDoParceiro[]) => setDados(d => (d ? { ...d, itens } : d));

  const itens = dados?.itens || [];
  const comissao = dados?.parceiro.comissaoPct ?? 0;
  const visiveis = useMemo(() => filtrarProdutos(itens, busca, soComSaldo), [itens, busca, soComSaldo]);
  const r = resumoDosProdutos(itens);
  const numeros: NumeroTela[] = [
    { chave: 'produtos', rotulo: 'Seus produtos', valor: String(r.produtos), det: r.semPreco ? `${r.semPreco} sem preço` : undefined, estado: r.semPreco ? 'alerta' : '' },
    { chave: 'saldo', rotulo: 'Com saldo', valor: String(r.comSaldo) },
    { chave: 'custo', rotulo: 'Estoque pelo seu custo', valor: brl(r.valorCusto) },
    { chave: 'venda', rotulo: 'Estoque pelo preço', valor: brl(r.valorVenda), det: `comissão da loja: ${pct(comissao)} da venda` },
  ];

  return (
    <Tela semGrupo titulo={`Meus produtos${dados ? ` · ${dados.parceiro.nome}` : ''}`}
      subtitulo="Seus produtos na prateleira da loja: você define o preço e cuida da quantidade. A loja fica com a comissão de cada venda. Tudo que você muda fica no histórico."
      acoes={<Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>}
      abas={{ valor: aba, onChange: setAba, opcoes: [
        { valor: 'PRODUTOS', rotulo: 'Produtos' }, { valor: 'CONTAGEM', rotulo: 'Contagem' },
        { valor: 'PRESTACAO', rotulo: 'Prestação de contas' }, { valor: 'HISTORICO', rotulo: 'Histórico' },
      ] }}
      numeros={numeros}>
      {aba === 'PRODUTOS' && (
        <Flex vertical gap={12}>
          <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
            <Flex gap={8} wrap align="center">
              <Input.Search allowClear placeholder="SKU, nome ou categoria" style={{ width: 280 }} value={busca} onChange={e => setBusca(e.target.value)} />
              <Space size={6}><Switch size="small" checked={soComSaldo} onChange={setSoComSaldo} /><Text>Só com saldo</Text></Space>
            </Flex>
          </Card>
          <Card size="small" title={`Produtos · ${visiveis.length}`} styles={{ body: { padding: 0 } }}>
            <Table<ProdutoDoParceiro> size={tamanho} rowKey="idItem" loading={carregando} dataSource={visiveis} pagination={paginacao} scroll={{ x: 900 }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum produto" /> }}
              columns={[
                { title: 'SKU', dataIndex: 'sku', width: 170, render: (v: string) => <Text strong style={{ fontSize: 12 }}>{v}</Text> },
                { title: 'Produto', render: (_, i) => <>{i.nome}{i.categoria && <div><Text type="secondary" style={{ fontSize: 11 }}>{i.categoria}</Text></div>}</> },
                { title: 'Quantidade', width: 110, align: 'right', render: (_, i) => <Text type={i.quantidade < 0 ? 'danger' : undefined}>{qtdBr(i.quantidade)} {i.unidade}</Text> },
                { title: 'Preço', width: 100, align: 'right', render: (_, i) => (i.preco ? <Text strong>{brl(i.preco)}</Text> : <Tag color="orange">sem preço</Tag>) },
                { title: <Tooltip title="O preço menos a comissão da loja">Você recebe</Tooltip>, width: 110, align: 'right', render: (_, i) => (i.preco ? brl(recebePorUnidade(i.preco, comissao)) : '—') },
                { title: 'Seu custo', width: 100, align: 'right', render: (_, i) => brlOuTraco(i.custoCompra) },
                {
                  title: <Tooltip title="Você recebe − seu custo, por unidade">Sobra</Tooltip>, width: 100, align: 'right', render: (_, i) => {
                    const g = ganhoPorUnidade(i.preco, i.custoCompra, comissao);
                    return g === null ? '—' : <Text type={g < 0 ? 'danger' : undefined}>{brl(g)}</Text>;
                  },
                },
                {
                  title: '', width: 90, render: (_, i) => (
                    <Space size={4}>
                      <Tooltip title="Preço e custo"><Button size="small" icon={<EditOutlined />} onClick={() => setEditando(i)} /></Tooltip>
                      <Tooltip title="Entrada ou saída"><Button size="small" icon={<SwapOutlined />} onClick={() => setAjustando(i)} /></Tooltip>
                    </Space>
                  ),
                },
              ]} />
          </Card>
        </Flex>
      )}
      {aba === 'CONTAGEM' && <Contagem itens={itens} onFeito={trocarItens} />}
      {aba === 'PRESTACAO' && <Prestacao />}
      {aba === 'HISTORICO' && <Historico />}

      <EditarProduto item={editando} comissaoPct={comissao} onFechar={() => setEditando(null)} onSalvo={l => { setEditando(null); trocarItens(l); }} />
      <AjustarProduto item={ajustando} onFechar={() => setAjustando(null)} onFeito={l => { setAjustando(null); trocarItens(l); }} />
    </Tela>
  );
};

export default MeusProdutos;
