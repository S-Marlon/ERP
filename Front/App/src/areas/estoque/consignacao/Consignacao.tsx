// Estoque › Consignação: mercadoria de outra loja (parceiro) que fica na nossa prateleira e vendemos por comissão.
// Abas: parceiros e acordo, dono de cada categoria (linha), estoque do parceiro (recebimento e retorno) e troca de dono
// (com a compensação). O total físico continua o mesmo; o que é do parceiro fica separado. Ver docs/plano-consignacao.md.
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Col, DatePicker, Empty, Flex, Form, Input, Modal, Popconfirm, Radio, Row, Segmented, Select, Space, Statistic, Switch, Table, Tabs, Tag, Tooltip, Typography, message,
} from 'antd';
import { DollarOutlined, EditOutlined, ExportOutlined, ImportOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, SwapOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { CampoCpfCnpj } from '../../../shared/formularios/Campos';
import { CampoData, CampoDinheiro, CampoPercentual } from '../../../shared/formularios/CamposNumero';
import { formatarDocumento } from '../../../shared/formularios/documentos';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import { lerConfiguracoes } from '../../../shared/core/configuracoes/configuracoes';
import {
  ContaParceiro, consignacaoApi, DadosParceiro, DirecaoAcerto, DirecaoTroca, FORMAS_ACERTO, ItemConsignacao, ItemTroca, LinhaCategoria, LinhaConta,
  LinhaVendaParceiro, Parceiro, PosicaoDono, PrestacaoContas, ROTULO_FREQUENCIA, TipoTroca,
} from './consignacaoApi';
import { HistoricoDoParceiro } from './portal/HistoricoDoParceiro';
import { brl, BuscaItem, LinhaItem, qtdBr, TabelaItens } from './ItensConsignacao';
import { conclusaoDaConta, dataHoraBr, descricaoLinha, ehDia, htmlConta, htmlPosicao, htmlPrestacao, nomeDoPeriodo } from './relatorioConta';

const { Text, Title } = Typography;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`);
const erro = (e: unknown, padrao: string) => message.error(e instanceof Error ? e.message : padrao);
const paraLinha = (i: ItemConsignacao, quantidade: number | null, custo: number | null): LinhaItem => ({ ...i, quantidade, custoUnitario: custo });

// ------------------------------------------------------------------ parceiros

const ParceiroModal: React.FC<{ abrir: Parceiro | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ abrir, onFechar, onSalvo }) => {
  const [form] = Form.useForm();
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!abrir) return;
    const p = abrir === 'novo' ? null : abrir;
    form.setFieldsValue({
      nome: p?.nome || '', cnpj: p?.cnpj || '', contato: p?.contato || '', chavePix: p?.chavePix || '',
      comissao: p ? p.comissaoPct * 100 : 8, margemPadrao: p ? (p.margemPadrao === null ? null : p.margemPadrao * 100) : 30,
      margemMinima: p?.margemMinima === null || p?.margemMinima === undefined ? null : p.margemMinima * 100,
      acertoFrequencia: p?.acertoFrequencia || 'MENSAL', ativo: p ? p.ativo : true, observacao: p?.observacao || '',
    });
  }, [abrir, form]);
  const salvar = async () => {
    const v = await form.validateFields();
    const d: DadosParceiro = {
      nome: v.nome, cnpj: v.cnpj || null, contato: v.contato || null, chavePix: v.chavePix || null,
      comissaoPct: Number(v.comissao) / 100, margemPadrao: v.margemPadrao === null || v.margemPadrao === undefined ? null : Number(v.margemPadrao) / 100,
      margemMinima: v.margemMinima === null || v.margemMinima === undefined ? null : Number(v.margemMinima) / 100,
      acertoFrequencia: v.acertoFrequencia, ativo: v.ativo, observacao: v.observacao || null,
    };
    setSalvando(true);
    try { await consignacaoApi.salvarParceiro(abrir === 'novo' ? null : abrir!.id, d); message.success('Parceiro salvo.'); onSalvo(); } catch (e) { erro(e, 'Erro ao salvar.'); } finally { setSalvando(false); }
  };
  return (
    <Modal open={!!abrir} title={abrir === 'novo' ? 'Novo parceiro' : 'Parceiro e acordo'} onCancel={onFechar} onOk={salvar} okText="Salvar" confirmLoading={salvando} destroyOnHidden width={640}>
      <Form form={form} layout="vertical" requiredMark={false}>
        <Row gutter={12}>
          <Col span={14}><Form.Item name="nome" label="Nome da loja" rules={[{ required: true, message: 'Informe o nome.' }]}><Input maxLength={150} /></Form.Item></Col>
          <Col span={10}><Form.Item name="cnpj" label="CNPJ"><CampoCpfCnpj tipo="CNPJ" /></Form.Item></Col>
          <Col span={12}><Form.Item name="contato" label="Contato"><Input maxLength={100} placeholder="Pessoa e telefone" /></Form.Item></Col>
          <Col span={12}><Form.Item name="chavePix" label="Chave PIX (para o acerto)"><Input maxLength={100} /></Form.Item></Col>
        </Row>
        <Card size="small" title="Acordo" styles={{ body: { paddingBottom: 0 } }}>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="comissao" label={<Tooltip title="Sobre o que entra de fato: sem a taxa do cartão e com o frete.">Nossa comissão</Tooltip>}
                rules={[{ required: true, message: 'Informe a comissão.' }]}><CampoPercentual style={{ width: '100%' }} min={0} max={50} /></Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="margemPadrao" label={<Tooltip title="Margem para formar o preço dos itens dele. Cada categoria pode ter a sua.">Margem do preço</Tooltip>}>
                <CampoPercentual style={{ width: '100%' }} min={0} max={90} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="margemMinima" label={<Tooltip title="Preço mínimo: abaixo dele a venda pede autorização.">Margem mínima</Tooltip>}>
                <CampoPercentual style={{ width: '100%' }} min={0} max={90} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="acertoFrequencia" label="Acerto">
                <Select options={Object.entries(ROTULO_FREQUENCIA).map(([value, label]) => ({ value, label }))} />
              </Form.Item>
            </Col>
            <Col span={8}><Form.Item name="ativo" label="Ativo" valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
        </Card>
        <Form.Item name="observacao" label="Observação" style={{ marginTop: 12 }}><Input maxLength={255} /></Form.Item>
      </Form>
    </Modal>
  );
};

const ParceirosAba: React.FC<{ parceiros: Parceiro[]; onMudou: () => void }> = ({ parceiros, onMudou }) => {
  const [editar, setEditar] = useState<Parceiro | 'novo' | null>(null);
  return (
    <>
      <Flex justify="flex-end" style={{ marginBottom: 8 }}><Button type="primary" icon={<PlusOutlined />} onClick={() => setEditar('novo')}>Novo parceiro</Button></Flex>
      <Table<Parceiro> size="small" rowKey="id" pagination={false} dataSource={parceiros} locale={{ emptyText: <Empty description="Cadastre a loja parceira para começar." /> }}
        columns={[
          { title: 'Parceiro', render: (_, p) => <Space direction="vertical" size={0}><Text strong>{p.nome}</Text>{p.cnpj && <Text type="secondary" style={{ fontSize: 12 }}>{formatarDocumento(p.cnpj)}</Text>}</Space> },
          { title: 'Comissão', align: 'right', render: (_, p) => pct(p.comissaoPct) },
          { title: 'Margem / mínima', align: 'right', render: (_, p) => `${pct(p.margemPadrao)} / ${pct(p.margemMinima)}` },
          { title: 'Acerto', render: (_, p) => ROTULO_FREQUENCIA[p.acertoFrequencia] },
          { title: 'Categorias', align: 'right', dataIndex: 'categorias' },
          { title: 'Estoque dele', align: 'right', render: (_, p) => <span>{brl(p.valorEstoque || 0)} <Text type="secondary" style={{ fontSize: 12 }}>({p.itensComSaldo || 0} itens)</Text></span> },
          { title: '', render: (_, p) => (p.ativo ? <Tag color="green">ativo</Tag> : <Tag>inativo</Tag>) },
          { title: '', width: 50, render: (_, p) => <Button size="small" icon={<EditOutlined />} onClick={() => setEditar(p)} /> },
        ]} />
      <ParceiroModal abrir={editar} onFechar={() => setEditar(null)} onSalvo={() => { setEditar(null); onMudou(); }} />
    </>
  );
};

// ------------------------------------------------------------------ dono das categorias

const LinhasAba: React.FC<{
  parceiros: Parceiro[]; linhas: LinhaCategoria[]; onMudou: () => void; onTransferir: (idParceiro: number, idCategoria: number) => void;
}> = ({ parceiros, linhas, onMudou, onTransferir }) => {
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState<number | null>(null);
  const ativos = parceiros.filter(p => p.ativo);
  const definir = async (l: LinhaCategoria, idParceiro: number | null, margemPct: number | null) => {
    setSalvando(l.idCategoria);
    try { await consignacaoApi.definirDono(l.idCategoria, idParceiro, margemPct); onMudou(); } catch (e) { erro(e, 'Erro ao salvar.'); } finally { setSalvando(null); }
  };
  const visiveis = linhas.filter(l => !busca || l.caminho.toLowerCase().includes(busca.toLowerCase()));
  return (
    <>
      <Flex gap={8} align="center" style={{ marginBottom: 8 }} wrap>
        <Input.Search allowClear placeholder="Filtrar categoria" style={{ width: 260 }} onChange={e => setBusca(e.target.value)} />
        <Text type="secondary" style={{ fontSize: 12 }}>
          Categoria sem dono é nossa. A subcategoria herda o dono da de cima, a menos que tenha um próprio. O dono da linha é o padrão da entrada de NF e da troca de dono.
        </Text>
      </Flex>
      <Table<LinhaCategoria> size="small" rowKey="idCategoria" dataSource={visiveis} pagination={{ pageSize: 50, showSizeChanger: false }}
        columns={[
          { title: 'Categoria', render: (_, l) => <span style={{ paddingLeft: l.nivel * 16 }}>{l.nivel > 0 ? '↳ ' : ''}<Text strong={l.nivel === 0}>{l.nome}</Text></span> },
          { title: 'Itens', dataIndex: 'itens', align: 'right', width: 70 },
          {
            title: 'Dono', width: 260, render: (_, l) => (
              <Space size={4}>
                <Select style={{ width: 200 }} size="small" loading={salvando === l.idCategoria} value={l.herdado ? undefined : (l.idParceiro ?? 0)}
                  placeholder={l.herdado ? `herda: ${l.parceiro}` : undefined}
                  options={[{ value: 0, label: 'Nosso' }, ...ativos.map(p => ({ value: p.id, label: p.nome }))]}
                  onChange={v => definir(l, v || null, v ? l.margemPct : null)} />
                {l.herdado && <Tag color="blue" style={{ margin: 0 }}>herdado</Tag>}
              </Space>
            ),
          },
          {
            title: '', width: 190, render: (_, l) => (l.idParceiro && !l.herdado ? (
              <Tooltip title={`Passa para ${l.parceiro} o que é nosso nesta categoria (e nas de baixo), pelo nosso custo. Fica na prateleira; entra na conta com ele.`}>
                <Button size="small" icon={<SwapOutlined />} onClick={() => onTransferir(l.idParceiro!, l.idCategoria)}>Transferir o nosso para ele</Button>
              </Tooltip>
            ) : null),
          },
          {
            title: <Tooltip title="Exceção da margem do parceiro nesta categoria (vazio = a margem padrão dele)">Margem</Tooltip>, width: 120,
            render: (_, l) => (l.idParceiro && !l.herdado
              ? <CampoPercentual size="small" style={{ width: 100 }} min={0} max={90} defaultValue={l.margemPct === null ? undefined : l.margemPct * 100}
                placeholder={pct(parceiros.find(p => p.id === l.idParceiro)?.margemPadrao)}
                onBlur={e => {
                  const t = (e.target as HTMLInputElement).value.replace('%', '').replace(',', '.').trim();
                  const v = t === '' ? null : Number(t) / 100;
                  if (v !== l.margemPct) definir(l, l.idParceiro, v);
                }} />
              : null),
          },
        ]} />
    </>
  );
};

// ------------------------------------------------------------------ estoque do parceiro

const MovimentoModal: React.FC<{ modo: 'RECEBER' | 'DEVOLVER' | null; parceiro: Parceiro; onFechar: () => void; onFeito: () => void }> = ({ modo, parceiro, onFechar, onFeito }) => {
  const [linhas, setLinhas] = useState<LinhaItem[]>([]);
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (modo) { setLinhas([]); setObs(''); } }, [modo]);
  const receber = modo === 'RECEBER';
  const valor = linhas.reduce((a, l) => a + (l.quantidade || 0) * (receber ? l.custoUnitario || 0 : l.custoParceiro), 0);
  const confirmar = async () => {
    const validas = linhas.filter(l => (l.quantidade || 0) > 0);
    if (!validas.length) { message.warning('Informe as quantidades.'); return; }
    if (receber && validas.some(l => !(l.custoUnitario! > 0))) { message.warning('Informe o custo (o que o parceiro pagou) de cada item.'); return; }
    setSalvando(true);
    try {
      const r = receber
        ? await consignacaoApi.receber(parceiro.id, validas.map(l => ({ idItem: l.idItem, quantidade: l.quantidade!, custoUnitario: l.custoUnitario! })), obs)
        : await consignacaoApi.devolver(parceiro.id, validas.map(l => ({ idItem: l.idItem, quantidade: l.quantidade! })), obs);
      message.success(`${receber ? 'Recebido' : 'Devolvido'}: ${r.itens} ${r.itens === 1 ? 'item' : 'itens'}, ${brl(r.valor)}.`);
      onFeito();
    } catch (e) { erro(e, 'Erro ao salvar.'); } finally { setSalvando(false); }
  };
  return (
    <Modal open={!!modo} width={900} destroyOnHidden onCancel={onFechar} onOk={confirmar} confirmLoading={salvando}
      okText={receber ? 'Dar entrada' : 'Devolver'} title={receber ? `Receber mercadoria de ${parceiro.nome}` : `Devolver mercadoria a ${parceiro.nome}`}>
      <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
        {receber
          ? 'Mercadoria do parceiro que chegou (ou a carga inicial, por contagem): entra na prateleira como dele, com o custo dele. Veio com nota fiscal? Use a Entrada de NF e marque a nota como do parceiro (Dono da mercadoria).'
          : 'Sai da prateleira e da parte do parceiro, pelo custo dele.'}
      </Text>
      <BuscaItem idParceiro={parceiro.id} onEscolher={i => setLinhas(ls => (ls.some(l => l.idItem === i.idItem) ? ls
        : [...ls, paraLinha(i, receber ? null : i.doParceiro, i.custoParceiro || i.custoNosso || null)]))} />
      <div style={{ marginTop: 8 }}>
        <TabelaItens linhas={linhas} onMudar={setLinhas} comCusto={receber} rotuloCusto="Custo do parceiro"
          limite={receber ? undefined : l => Math.min(l.doParceiro, l.total)} />
      </div>
      <Flex justify="space-between" align="center" style={{ marginTop: 8 }} gap={12}>
        <Input placeholder="Observação (ex.: carga inicial, NF 1234)" value={obs} onChange={e => setObs(e.target.value)} maxLength={150} style={{ maxWidth: 420 }} />
        <Text strong>Valor pelo custo: {brl(valor)}</Text>
      </Flex>
    </Modal>
  );
};

const EstoqueAba: React.FC<{ parceiro: Parceiro; versao: number; onMudou: () => void }> = ({ parceiro, versao, onMudou }) => {
  const [dados, setDados] = useState<Awaited<ReturnType<typeof consignacaoApi.estoque>> | null>(null);
  const [busca, setBusca] = useState('');
  const [modo, setModo] = useState<'RECEBER' | 'DEVOLVER' | null>(null);
  const carregar = () => consignacaoApi.estoque(parceiro.id, busca).then(setDados).catch(e => erro(e, 'Erro ao carregar.'));
  useEffect(() => { carregar(); }, [parceiro.id, versao]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Itens dele na prateleira" value={dados?.resumo.itens ?? 0} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Quantidade" value={qtdBr(dados?.resumo.quantidade ?? 0)} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Valor pelo custo dele" value={brl(dados?.resumo.valor ?? 0)} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Parceiro acima do físico" value={dados?.resumo.inconsistentes ?? 0}
          valueStyle={{ color: dados?.resumo.inconsistentes ? '#cf1322' : undefined }} /></Card></Col>
      </Row>
      {!!dados?.resumo.inconsistentes && (
        <Alert type="warning" showIcon style={{ marginBottom: 8 }}
          message="Há item em que a parte do parceiro é maior que o físico: saiu por fora do sistema ou houve perda. Conte o item (inventário ou ajuste por contagem): a contagem acerta a parte dele e o que faltar aparece na prestação de contas." />
      )}
      <Flex gap={8} style={{ marginBottom: 8 }} wrap>
        <Input.Search allowClear placeholder="Buscar item" style={{ width: 280 }} value={busca} onChange={e => setBusca(e.target.value)} onSearch={carregar} />
        <Button icon={<ReloadOutlined />} onClick={carregar} />
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<ImportOutlined />} onClick={() => setModo('RECEBER')}>Receber mercadoria</Button>
        <Button icon={<ExportOutlined />} onClick={() => setModo('DEVOLVER')}>Devolver ao parceiro</Button>
      </Flex>
      <Table<ItemConsignacao> size="small" rowKey="idItem" dataSource={dados?.itens || []} pagination={{ pageSize: 50, showSizeChanger: false }}
        columns={[
          { title: 'Código', dataIndex: 'sku', width: 140 },
          { title: 'Item', render: (_, i) => <span>{i.nome}{i.inconsistente && <Tag color="red" style={{ marginLeft: 4 }}>acima do físico</Tag>}</span> },
          { title: 'Categoria', dataIndex: 'categoria', width: 160 },
          { title: 'Físico', align: 'right', width: 80, render: (_, i) => qtdBr(i.total) },
          { title: 'Nosso', align: 'right', width: 80, render: (_, i) => qtdBr(i.nosso) },
          { title: 'Dele', align: 'right', width: 80, render: (_, i) => <Text strong>{qtdBr(i.doParceiro)}</Text> },
          { title: 'Custo dele', align: 'right', width: 110, render: (_, i) => brl(i.custoParceiro) },
          { title: 'Valor', align: 'right', width: 120, render: (_, i) => brl(i.valorParceiro) },
        ]} />
      <MovimentoModal modo={modo} parceiro={parceiro} onFechar={() => setModo(null)} onFeito={() => { setModo(null); carregar(); onMudou(); }} />
    </>
  );
};

// ------------------------------------------------------------------ movimento entre as lojas

const TIPOS: Array<{ value: TipoTroca; label: string; ajuda: string }> = [
  { value: 'TROCA', label: 'Só trocar o dono', ajuda: 'A mercadoria fica na nossa prateleira e só muda de dono. Vale o custo de quem entrega.' },
  { value: 'ENTREGA', label: 'Entregar a ele (sai daqui)', ajuda: 'Mercadoria nossa que vai para a loja dele: sai do nosso estoque pelo nosso custo e entra na conta como "passamos".' },
  { value: 'COMPRA', label: 'Comprar dele (entra como nosso)', ajuda: 'Mercadoria dele que chega já como nossa: entra no nosso estoque pelo custo dele e entra na conta como "recebemos".' },
];

export interface InicioMovimento { tipo: TipoTroca; direcao: DirecaoTroca; idCategoria?: number | null }

const MovimentoParceiroModal: React.FC<{
  abrir: boolean; parceiro: Parceiro; linhasCat: LinhaCategoria[]; inicial?: InicioMovimento | null; onFechar: () => void; onFeito: () => void;
}> = ({ abrir, parceiro, linhasCat, inicial, onFechar, onFeito }) => {
  const [tipo, setTipo] = useState<TipoTroca>('TROCA');
  const [direcaoTroca, setDirecaoTroca] = useState<DirecaoTroca>('PARA_PARCEIRO');
  const [categoria, setCategoria] = useState<number | null>(null);
  const [linhas, setLinhas] = useState<LinhaItem[]>([]);
  const [obs, setObs] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!abrir) return;
    setLinhas([]); setObs(''); setCategoria(inicial?.idCategoria ?? null); setTipo(inicial?.tipo ?? 'TROCA'); setDirecaoTroca(inicial?.direcao ?? 'PARA_PARCEIRO');
    // aberto a partir de uma categoria: já traz os itens com saldo dela
    if (inicial?.idCategoria) void carregarCategoria(inicial.idCategoria, inicial.tipo === 'COMPRA' ? 'DO_PARCEIRO' : inicial.tipo === 'ENTREGA' ? 'PARA_PARCEIRO' : inicial.direcao);
  }, [abrir]); // eslint-disable-line react-hooks/exhaustive-deps
  const direcao: DirecaoTroca = tipo === 'ENTREGA' ? 'PARA_PARCEIRO' : tipo === 'COMPRA' ? 'DO_PARCEIRO' : direcaoTroca;
  const compra = tipo === 'COMPRA';
  const custoDe = (l: LinhaItem) => (compra ? l.custoUnitario || 0 : direcao === 'PARA_PARCEIRO' ? l.custoNosso : l.custoParceiro);
  const disponivel = (l: ItemConsignacao) => (direcao === 'PARA_PARCEIRO' ? l.nosso : l.doParceiro);
  const valor = linhas.reduce((a, l) => a + (l.quantidade || 0) * custoDe(l), 0);
  const mudarTipo = (t: TipoTroca) => { setTipo(t); setLinhas([]); };
  async function carregarCategoria(idCat: number | null = categoria, dir: DirecaoTroca = direcao) {
    if (!idCat) return;
    setCarregando(true);
    try {
      const itens = await consignacaoApi.trocaSugerida(parceiro.id, dir, idCat);
      setLinhas(ls => [...ls, ...itens.filter(i => !ls.some(l => l.idItem === i.idItem))
        .map(i => paraLinha(i, i.quantidadeSugerida ?? (dir === 'PARA_PARCEIRO' ? i.nosso : i.doParceiro), null))]);
      if (!itens.length) message.info(dir === 'PARA_PARCEIRO' ? 'Nada nosso com saldo nesta categoria.' : 'Nada do parceiro com saldo nesta categoria.');
    } catch (e) { erro(e, 'Erro ao carregar.'); } finally { setCarregando(false); }
  }
  const confirmar = async () => {
    const validas = linhas.filter(l => (l.quantidade || 0) > 0);
    if (!validas.length) { message.warning('Informe as quantidades.'); return; }
    if (compra && validas.some(l => !(l.custoUnitario! > 0))) { message.warning('Informe o custo (o que o parceiro pagou) de cada item.'); return; }
    setSalvando(true);
    try {
      const r = await consignacaoApi.registrarTroca(parceiro.id, direcao, tipo,
        validas.map(l => ({ idItem: l.idItem, quantidade: l.quantidade!, ...(compra ? { custoUnitario: l.custoUnitario! } : {}) })), obs);
      message.success(`Movimento M${r.id} registrado: ${r.itens} ${r.itens === 1 ? 'item' : 'itens'}, ${brl(r.valor)}.`);
      onFeito();
    } catch (e) { erro(e, 'Erro ao registrar.'); } finally { setSalvando(false); }
  };
  return (
    <Modal open={abrir} width={980} destroyOnHidden onCancel={onFechar} onOk={confirmar} confirmLoading={salvando} okText="Registrar"
      title={`Mercadoria entre nós e ${parceiro.nome}`}>
      <Radio.Group value={tipo} optionType="button" buttonStyle="solid" onChange={e => mudarTipo(e.target.value)}
        options={TIPOS.map(t => ({ value: t.value, label: t.label }))} />
      <Text type="secondary" style={{ display: 'block', margin: '6px 0 8px', fontSize: 12 }}>{TIPOS.find(t => t.value === tipo)!.ajuda}</Text>
      <Flex gap={8} wrap align="center" style={{ marginBottom: 8 }}>
        {tipo === 'TROCA' && (
          <Radio.Group value={direcaoTroca} onChange={e => { setDirecaoTroca(e.target.value); setLinhas([]); }}
            options={[{ value: 'PARA_PARCEIRO', label: `Nosso → ${parceiro.nome}` }, { value: 'DO_PARCEIRO', label: `${parceiro.nome} → nosso` }]} />
        )}
        {!compra && (
          <>
            <Select showSearch allowClear style={{ width: 320 }} placeholder="Categoria (traz os itens com saldo)" value={categoria ?? undefined} onChange={v => setCategoria(v ?? null)}
              optionFilterProp="label" options={linhasCat.map(l => ({ value: l.idCategoria, label: l.caminho }))} />
            <Button onClick={() => carregarCategoria()} loading={carregando} disabled={!categoria}>Trazer itens da categoria</Button>
          </>
        )}
      </Flex>
      <BuscaItem idParceiro={parceiro.id} onEscolher={i => setLinhas(ls => (ls.some(l => l.idItem === i.idItem) ? ls
        : [...ls, paraLinha(i, null, compra ? (i.custoParceiro || i.custoNosso || null) : null)]))} />
      <div style={{ marginTop: 8 }}>
        <TabelaItens linhas={linhas} onMudar={setLinhas} comCusto={compra} rotuloCusto="Custo dele" limite={compra ? undefined : disponivel} />
      </div>
      <Flex justify="space-between" align="center" style={{ marginTop: 8 }} gap={12}>
        <Input placeholder="Observação (ex.: divisão das linhas: bombas)" value={obs} onChange={e => setObs(e.target.value)} maxLength={255} style={{ maxWidth: 420 }} />
        <Text strong>Valor {compra ? 'pelo custo dele' : direcao === 'PARA_PARCEIRO' ? 'pelo nosso custo' : 'pelo custo dele'}: {brl(valor)}</Text>
      </Flex>
    </Modal>
  );
};

const PagamentoModal: React.FC<{ abrir: boolean; parceiro: Parceiro; saldo: number; onFechar: () => void; onFeito: () => void }> = ({ abrir, parceiro, saldo, onFechar, onFeito }) => {
  const [data, setData] = useState(dayjs());
  const [direcao, setDirecao] = useState<DirecaoAcerto>('RECEBEMOS');
  const [valor, setValor] = useState<number | null>(null);
  const [forma, setForma] = useState('PIX');
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!abrir) return;
    setData(dayjs()); setForma('PIX'); setObs('');
    // sugere zerar a conta: se ele nos deve, ele paga; se devemos, nós pagamos
    setDirecao(saldo < 0 ? 'PAGAMOS' : 'RECEBEMOS'); setValor(Math.abs(saldo) > 0.004 ? Math.round(Math.abs(saldo) * 100) / 100 : null);
  }, [abrir, saldo]);
  const confirmar = async () => {
    if (!(valor && valor > 0)) { message.warning('Informe o valor.'); return; }
    setSalvando(true);
    try {
      await consignacaoApi.registrarAcerto(parceiro.id, { data: data.format('YYYY-MM-DD'), direcao, valor, forma, observacao: obs });
      message.success('Pagamento registrado.');
      onFeito();
    } catch (e) { erro(e, 'Erro ao registrar.'); } finally { setSalvando(false); }
  };
  return (
    <Modal open={abrir} destroyOnHidden onCancel={onFechar} onOk={confirmar} confirmLoading={salvando} okText="Registrar" title={`Pagamento com ${parceiro.nome}`}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Radio.Group value={direcao} optionType="button" buttonStyle="solid" onChange={e => setDirecao(e.target.value)}
          options={[{ value: 'RECEBEMOS', label: `${parceiro.nome} nos pagou` }, { value: 'PAGAMOS', label: `Pagamos a ${parceiro.nome}` }]} />
        <Flex gap={8}>
          <CampoData value={data} onChange={d => { if (d && !Array.isArray(d)) setData(d); }} allowClear={false} style={{ width: 150 }} />
          <CampoDinheiro style={{ width: 170 }} min={0} value={valor} onChange={v => setValor(v ?? null)} />
          <Select style={{ width: 160 }} value={forma} onChange={setForma} options={FORMAS_ACERTO} />
        </Flex>
        <Input placeholder="Observação" value={obs} onChange={e => setObs(e.target.value)} maxLength={255} />
        <Text type="secondary" style={{ fontSize: 12 }}>Fica só na conta com o parceiro: não entra no caixa nem no financeiro (isso vem com as etapas 4 e 5).</Text>
      </Space>
    </Modal>
  );
};

const ContaAba: React.FC<{ parceiro: Parceiro; linhasCat: LinhaCategoria[]; versao: number; onMudou: () => void }> = ({ parceiro, linhasCat, versao, onMudou }) => {
  const [conta, setConta] = useState<ContaParceiro | null>(null);
  const [movimento, setMovimento] = useState(false);
  const [pagamento, setPagamento] = useState(false);
  const carregar = () => consignacaoApi.conta(parceiro.id).then(setConta).catch(e => erro(e, 'Erro ao carregar.'));
  useEffect(() => { carregar(); }, [parceiro.id, versao]); // eslint-disable-line react-hooks/exhaustive-deps
  const nossa = lerConfiguracoes().empresa.nomeFantasia || lerConfiguracoes().empresa.razaoSocial || 'Nossa loja';
  const imprimir = () => conta && imprimirHtml(htmlConta(conta, lerConfiguracoes().empresa, dayjs().format('DD/MM/YYYY')));
  const estornar = async (id: number) => { try { await consignacaoApi.estornarAcerto(id); message.success('Pagamento estornado.'); carregar(); } catch (e) { erro(e, 'Erro ao estornar.'); } };
  const corSaldo = conta?.aFavorDe === 'NOS' ? '#389e0d' : conta?.aFavorDe === 'PARCEIRO' ? '#cf1322' : undefined;
  return (
    <>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={12} md={4}><Card size="small"><Statistic title="Mercadoria que passamos" value={brl(conta?.passamos ?? 0)} valueStyle={{ fontSize: 17 }} /></Card></Col>
        <Col xs={12} md={4}><Card size="small"><Statistic title="Mercadoria que recebemos" value={brl(conta?.recebemos ?? 0)} valueStyle={{ fontSize: 17 }} /></Card></Col>
        <Col xs={12} md={4}>
          <Card size="small">
            <Tooltip title="O que é dele do que entrou das vendas dos itens dele (sem a nossa comissão). Venda a prazo entra quando o cliente paga.">
              <Statistic title="Repasse das vendas dele" value={brl(conta?.repasses ?? 0)} valueStyle={{ fontSize: 17 }} />
            </Tooltip>
            {!!conta?.repassePendente && <Text type="secondary" style={{ fontSize: 11 }}>+ {brl(conta.repassePendente)} a prazo, quando o cliente pagar</Text>}
            {!!conta?.recebidoPeloParceiro && <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>Pagas na conta dele: {brl(conta.recebidoPeloParceiro)}</Text>}
          </Card>
        </Col>
        <Col xs={12} md={4}><Card size="small"><Statistic title="Ele pagou / pagamos" value={`${brl(conta?.recebidoDele ?? 0)} / ${brl(conta?.pagamos ?? 0)}`} valueStyle={{ fontSize: 15 }} /></Card></Col>
        <Col xs={24} md={8}>
          <Card size="small">
            <Statistic title="Saldo" value={brl(Math.abs(conta?.saldo ?? 0))} valueStyle={{ color: corSaldo }}
              suffix={<Text type="secondary" style={{ fontSize: 13 }}>{conta ? conclusaoDaConta(conta, nossa, parceiro.nome) : ''}</Text>} />
          </Card>
        </Col>
      </Row>
      <Flex gap={8} style={{ marginBottom: 8 }} wrap>
        <Button type="primary" icon={<SwapOutlined />} onClick={() => setMovimento(true)} disabled={!parceiro.ativo}>Movimentar mercadoria</Button>
        <Button icon={<DollarOutlined />} onClick={() => setPagamento(true)}>Registrar pagamento</Button>
        <Button icon={<PrinterOutlined />} onClick={imprimir} disabled={!conta?.linhas.length}>Imprimir conta</Button>
        <Button icon={<ReloadOutlined />} onClick={carregar} />
      </Flex>
      <Table<LinhaConta> size="small" rowKey="chave" dataSource={conta?.linhas || []} pagination={false} locale={{ emptyText: 'Nada lançado ainda.' }}
        rowClassName={l => (l.valido ? '' : 'linha-estornada')}
        expandable={{
          rowExpandable: l => !!l.itens?.length || !!l.vendas?.length,
          expandedRowRender: l => (l.vendas?.length ? (
            <Space wrap size={4}>
              {l.vendas.map((v, k) => <Tag key={k}>Venda {v.idVenda}{v.aPrazo ? ' (recebimento a prazo)' : ''}: {brl(v.valor)}</Tag>)}
            </Space>
          ) : (
            <Table<ItemTroca> size="small" rowKey="idItem" pagination={false} dataSource={l.itens || []}
              columns={[
                { title: 'Código', dataIndex: 'sku', width: 140 }, { title: 'Item', dataIndex: 'nome' },
                { title: 'Qtd', align: 'right', render: (_, i) => `${qtdBr(i.quantidade)} ${i.unidade}` },
                { title: 'Custo un.', align: 'right', render: (_, i) => brl(i.custoUnitario) },
                { title: 'Total', align: 'right', render: (_, i) => brl(i.valorTotal) },
              ]} />
          )),
        }}
        columns={[
          { title: 'Data', width: 130, render: (_, l) => (ehDia(l) ? dataHoraBr(l.data.slice(0, 10)) : dataHoraBr(l.data)) },
          { title: 'Nº', width: 60, render: (_, l) => (ehDia(l) ? '—' : `${l.origem === 'ACERTO' ? 'P' : 'M'}${l.id}`) },
          {
            title: 'O que foi', render: (_, l) => (
              <span style={{ textDecoration: l.valido ? undefined : 'line-through', color: l.valido ? undefined : '#999' }}>
                <Tag color={l.tipo === 'REPASSE' ? 'cyan' : l.tipo === 'RECEBIDO' ? 'magenta' : l.tipo === 'ACERTO' ? 'gold' : l.tipo === 'ENTREGA' ? 'orange' : l.tipo === 'COMPRA' ? 'blue' : 'purple'}>
                  {l.tipo === 'REPASSE' ? 'Vendas' : l.tipo === 'RECEBIDO' ? 'Na conta dele' : l.tipo === 'ACERTO' ? 'Pagamento' : l.tipo === 'ENTREGA' ? 'Entrega' : l.tipo === 'COMPRA' ? 'Compra' : 'Troca'}
                </Tag>
                {descricaoLinha(l, parceiro.nome)}{l.valido ? '' : ' (estornado)'}
              </span>
            ),
          },
          { title: 'Observação', dataIndex: 'observacao' },
          {
            title: 'Valor', align: 'right', width: 130, render: (_, l) => (
              <Text style={{ color: !l.valido ? '#999' : l.efeito < 0 ? '#cf1322' : '#389e0d' }}>{l.efeito < 0 ? '− ' : '+ '}{brl(Math.abs(l.valido ? l.efeito : l.valor))}</Text>
            ),
          },
          { title: 'Saldo', align: 'right', width: 130, render: (_, l) => <Text strong>{brl(l.saldo)}</Text> },
          {
            title: '', width: 50, render: (_, l) => (l.origem === 'ACERTO' && l.valido
              ? <Popconfirm title="Estornar este pagamento?" onConfirm={() => estornar(l.id)}><Button size="small" type="link" danger>estornar</Button></Popconfirm>
              : null),
          },
        ]} />
      <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
        Saldo positivo: {parceiro.nome} nos deve. Mercadoria pelo custo de entrada de quem entregou. Mercadoria dele que só foi recebida (continua dele) não entra na conta.
        As vendas dos itens dele entram como repasse (o que é dele do que entrou): à vista no dia da venda, a prazo quando o cliente paga.
        Venda paga na conta dele (PIX ou maquininha dele) soma o valor recebido: ele fica com o dinheiro todo e nos deve a comissão e o que for nosso.
      </Text>
      <MovimentoParceiroModal abrir={movimento} parceiro={parceiro} linhasCat={linhasCat} onFechar={() => setMovimento(false)}
        onFeito={() => { setMovimento(false); carregar(); onMudou(); }} />
      <PagamentoModal abrir={pagamento} parceiro={parceiro} saldo={conta?.saldo ?? 0} onFechar={() => setPagamento(false)}
        onFeito={() => { setPagamento(false); carregar(); }} />
    </>
  );
};

// ------------------------------------------------------------------ prestação de contas (semana ou mês)

/** Semana do acerto: segunda a domingo da data. */
const semanaDe = (d: dayjs.Dayjs) => {
  const segunda = d.subtract((d.day() + 6) % 7, 'day');
  return { inicio: segunda.format('YYYY-MM-DD'), fim: segunda.add(6, 'day').format('YYYY-MM-DD') };
};
const mesDe = (d: dayjs.Dayjs) => ({ inicio: d.startOf('month').format('YYYY-MM-DD'), fim: d.endOf('month').format('YYYY-MM-DD') });

const ROTULO_TIPO_VENDA: Record<string, { rotulo: string; cor: string }> = {
  VENDA: { rotulo: 'Venda', cor: 'green' }, DEVOLUCAO: { rotulo: 'Devolução', cor: 'orange' }, CANCELAMENTO: { rotulo: 'Cancelamento', cor: 'red' },
};

const PrestacaoAba: React.FC<{ parceiro: Parceiro; versao: number }> = ({ parceiro, versao }) => {
  // acerto semanal: abre na semana; senão, no mês
  const [modo, setModo] = useState<'SEMANA' | 'MES'>(parceiro.acertoFrequencia === 'SEMANAL' ? 'SEMANA' : 'MES');
  const [data, setData] = useState(dayjs());
  const periodo = modo === 'SEMANA' ? semanaDe(data) : mesDe(data);
  const [p, setP] = useState<PrestacaoContas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const carregar = () => {
    setCarregando(true);
    consignacaoApi.prestacao(parceiro.id, periodo).then(setP).catch(e => erro(e, 'Erro ao carregar.')).finally(() => setCarregando(false));
  };
  useEffect(carregar, [parceiro.id, periodo.inicio, periodo.fim, versao]); // eslint-disable-line react-hooks/exhaustive-deps
  const imprimir = () => p && imprimirHtml(htmlPrestacao(p, lerConfiguracoes().empresa, dayjs().format('DD/MM/YYYY')));
  const t = p?.vendas.totais;
  const nossa = lerConfiguracoes().empresa.nomeFantasia || lerConfiguracoes().empresa.razaoSocial || 'Nossa loja';
  const saldoTxt = (v: number) => (v > 0.004 ? `${parceiro.nome} deve ${brl(v)}` : v < -0.004 ? `${nossa} deve ${brl(-v)}` : 'zerado');
  return (
    <>
      <Flex gap={8} align="center" wrap style={{ marginBottom: 12 }}>
        <Segmented value={modo} onChange={v => setModo(v as 'SEMANA' | 'MES')} options={[{ value: 'SEMANA', label: 'Semana' }, { value: 'MES', label: 'Mês' }]} />
        {modo === 'SEMANA'
          ? <DatePicker allowClear={false} format="DD/MM/YYYY" value={data} onChange={d => d && setData(d)} />
          : <DatePicker picker="month" allowClear={false} format="MM/YYYY" value={data} onChange={d => d && setData(d)} />}
        <Text strong>{nomeDoPeriodo({ mes: modo === 'MES' ? data.format('YYYY-MM') : null, ...periodo })}</Text>
        <div style={{ flex: 1 }} />
        <Button icon={<ReloadOutlined />} onClick={carregar} loading={carregando} />
        <Button type="primary" icon={<PrinterOutlined />} onClick={imprimir} disabled={!p}>Imprimir prestação de contas</Button>
      </Flex>
      {p && (
        <Alert type={Math.abs(p.conta.saldoFimDoMes) < 0.005 ? 'success' : p.conta.saldoFimDoMes > 0 ? 'info' : 'warning'} showIcon style={{ marginBottom: 12 }}
          title={<Text strong style={{ fontSize: 15 }}>Acerto do período: {Math.abs(p.conta.saldoFimDoMes) < 0.005 ? 'conta zerada' : saldoTxt(p.conta.saldoFimDoMes)}</Text>}
          description={<>
            Começou o período com {saldoTxt(p.conta.saldoInicio)}.
            {p.recebidoPeloParceiro.total > 0.004 && <> Vendas pagas na conta dele no período: <b>{brl(p.recebidoPeloParceiro.total)}</b> (ele recebeu o dinheiro todo).</>}
            {' '}Hoje: {saldoTxt(p.conta.saldoHoje)}.
          </>} />
      )}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={12} md={5}><Card size="small"><Statistic title="Vendido dele" value={brl(t?.valorVenda ?? 0)} valueStyle={{ fontSize: 17 }} /></Card></Col>
        <Col xs={12} md={5}><Card size="small"><Statistic title="Base (+ frete − taxas)" value={brl(t?.base ?? 0)} valueStyle={{ fontSize: 17 }} /></Card></Col>
        <Col xs={12} md={4}><Card size="small"><Statistic title={`Nossa comissão (${pct(parceiro.comissaoPct)})`} value={brl(t?.comissao ?? 0)} valueStyle={{ fontSize: 17, color: '#389e0d' }} /></Card></Col>
        <Col xs={12} md={5}><Card size="small"><Statistic title="Repasse a ele" value={brl(t?.repasse ?? 0)} valueStyle={{ fontSize: 17, color: '#722ed1' }} /></Card></Col>
        <Col xs={24} md={5}>
          <Card size="small">
            <Statistic title="Repasse que entrou no período" value={brl(p?.repasse.entrouNoMes ?? 0)} valueStyle={{ fontSize: 17 }} />
            {!!p?.repasse.pendenteAPrazo && <Text type="secondary" style={{ fontSize: 11 }}>+ {brl(p.repasse.pendenteAPrazo)} a prazo, quando o cliente pagar</Text>}
          </Card>
        </Col>
      </Row>
      <Card size="small" title="Vendas dos itens dele" style={{ marginBottom: 12 }} styles={{ body: { padding: 0 } }}>
        <Table<LinhaVendaParceiro> size="small" rowKey={(l, k) => `${l.idVenda}-${k}`} loading={carregando} dataSource={p?.vendas.linhas || []} pagination={false}
          locale={{ emptyText: 'Nenhuma venda de item dele no período.' }} scroll={{ x: 900 }}
          columns={[
            { title: 'Data', width: 120, render: (_, l) => dataHoraBr(l.quando) },
            { title: 'Venda', width: 120, render: (_, l) => <span>{l.idVenda} <Tag color={ROTULO_TIPO_VENDA[l.tipo].cor} style={{ marginLeft: 4 }}>{ROTULO_TIPO_VENDA[l.tipo].rotulo}</Tag></span> },
            { title: 'Item', render: (_, l) => <span><Text strong style={{ fontSize: 12 }}>{l.sku}</Text> {l.nome}</span> },
            { title: 'Qtd', align: 'right', width: 80, render: (_, l) => `${qtdBr(l.quantidade)} ${l.unidade}` },
            { title: 'Valor', align: 'right', width: 100, render: (_, l) => brl(l.valorVenda) },
            { title: 'Frete', align: 'right', width: 80, render: (_, l) => brl(l.frete) },
            { title: 'Taxa', align: 'right', width: 80, render: (_, l) => brl(l.taxa) },
            { title: 'Base', align: 'right', width: 100, render: (_, l) => brl(l.base) },
            { title: 'Comissão', align: 'right', width: 100, render: (_, l) => <Text style={{ color: '#389e0d' }}>{brl(l.comissao)}</Text> },
            { title: 'Repasse', align: 'right', width: 100, render: (_, l) => <Text strong style={{ color: '#722ed1' }}>{brl(l.repasse)}</Text> },
          ]} />
      </Card>
      <Row gutter={12}>
        <Col xs={24} md={12}>
          <Card size="small" title="Mercadoria dele: chegou, devolvida e diferenças de inventário" style={{ marginBottom: 12 }}>
            {!p?.mercadoria.recebida.length && !p?.mercadoria.devolvida.length && !p?.mercadoria.ajustes?.length ? <Text type="secondary">Nada no período.</Text> : (
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                {p.mercadoria.recebida.map((m, k) => <div key={`r${k}`}><Tag color="green">chegou</Tag>{m.sku} · {m.nome}: {qtdBr(m.quantidade)} · {brl(m.valor)}</div>)}
                {p.mercadoria.devolvida.map((m, k) => <div key={`d${k}`}><Tag color="orange">devolvida</Tag>{m.sku} · {m.nome}: {qtdBr(m.quantidade)} · {brl(m.valor)}</div>)}
                {(p.mercadoria.ajustes || []).map((m, k) => (
                  <div key={`a${k}`}><Tag color={m.quantidade < 0 ? 'red' : 'blue'}>{m.quantidade < 0 ? 'falta' : 'sobra'}</Tag>{m.sku} · {m.nome}: {qtdBr(m.quantidade)} · {brl(m.valor)}</div>
                ))}
              </Space>
            )}
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card size="small" title="Conta e estoque" style={{ marginBottom: 12 }}>
            <Space direction="vertical" size={2}>
              <Text>Saldo da conta no fim do período: <b>{saldoTxt(p?.conta.saldoFimDoMes ?? 0)}</b></Text>
              <Text>Saldo hoje: <b>{saldoTxt(p?.conta.saldoHoje ?? 0)}</b></Text>
              <Text>Estoque dele na prateleira hoje: <b>{p?.estoqueHoje.itens ?? 0} itens · {brl(p?.estoqueHoje.valor ?? 0)}</b></Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {p?.trocas.length ? `${p.trocas.length} movimento(s) de mercadoria entre as lojas` : 'Sem movimento de mercadoria entre as lojas'} ·{' '}
                {p?.pagamentos.length ? `${p.pagamentos.length} pagamento(s) no período` : 'sem pagamentos no período'}. Detalhes na aba Conta com o parceiro.
              </Text>
            </Space>
          </Card>
        </Col>
      </Row>
    </>
  );
};

// ------------------------------------------------------------------ posição por dono

const PosicaoAba: React.FC<{ parceiro: Parceiro; versao: number }> = ({ parceiro, versao }) => {
  const [pos, setPos] = useState<PosicaoDono | null>(null);
  const [carregando, setCarregando] = useState(false);
  const carregar = () => {
    setCarregando(true);
    consignacaoApi.posicao(parceiro.id).then(setPos).catch(e => erro(e, 'Erro ao carregar.')).finally(() => setCarregando(false));
  };
  useEffect(carregar, [parceiro.id, versao]); // eslint-disable-line react-hooks/exhaustive-deps
  const imprimir = () => pos && imprimirHtml(htmlPosicao(pos, lerConfiguracoes().empresa, dayjs().format('DD/MM/YYYY')));
  return (
    <>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Nosso na prateleira (nosso custo)" value={brl(pos?.valorNosso ?? 0)} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title={`De ${parceiro.nome} (custo dele)`} value={brl(pos?.valorParceiro ?? 0)} valueStyle={{ color: '#722ed1' }} /></Card></Col>
        <Col xs={24} md={12}>
          <Flex gap={8} justify="flex-end" style={{ height: '100%' }} align="center">
            <Button icon={<ReloadOutlined />} onClick={carregar} loading={carregando}>Atualizar</Button>
            <Button icon={<PrinterOutlined />} onClick={imprimir} disabled={!pos}>Imprimir posição</Button>
          </Flex>
        </Col>
      </Row>
      <Table size="small" rowKey="categoria" loading={carregando} dataSource={pos?.categorias || []} pagination={false}
        expandable={{
          expandedRowRender: g => (
            <Table<PosicaoDono['itens'][number]> size="small" rowKey="idItem" pagination={false}
              dataSource={(pos?.itens || []).filter(i => (i.categoria || 'Sem categoria') === g.categoria)}
              columns={[
                { title: 'Código', dataIndex: 'sku', width: 140 },
                { title: 'Item', render: (_, i) => <span>{i.nome}{i.inconsistente && <Tag color="red" style={{ marginLeft: 4 }}>parceiro acima do físico</Tag>}</span> },
                { title: 'Físico', align: 'right', render: (_, i) => qtdBr(i.total) },
                { title: 'Nosso', align: 'right', render: (_, i) => qtdBr(i.nosso) },
                { title: 'Nosso custo', align: 'right', render: (_, i) => brl(i.custoNosso) },
                { title: 'Valor nosso', align: 'right', render: (_, i) => brl(i.valorNosso) },
                { title: 'Dele', align: 'right', render: (_, i) => (i.doParceiro ? <Text strong style={{ color: '#722ed1' }}>{qtdBr(i.doParceiro)}</Text> : '—') },
                { title: 'Custo dele', align: 'right', render: (_, i) => (i.doParceiro ? brl(i.custoParceiro) : '—') },
                { title: 'Valor dele', align: 'right', render: (_, i) => (i.doParceiro ? brl(i.valorParceiro) : '—') },
              ]} />
          ),
        }}
        columns={[
          { title: 'Categoria', dataIndex: 'categoria' },
          { title: 'Itens', dataIndex: 'itens', align: 'right' },
          { title: 'Qtd nossa', align: 'right', render: (_, g) => qtdBr(g.qtdNosso) },
          { title: 'Valor nosso', align: 'right', render: (_, g) => brl(g.valorNosso) },
          { title: 'Qtd dele', align: 'right', render: (_, g) => (g.qtdParceiro ? <Text style={{ color: '#722ed1' }}>{qtdBr(g.qtdParceiro)}</Text> : '—') },
          { title: 'Valor dele', align: 'right', render: (_, g) => (g.valorParceiro ? <Text strong style={{ color: '#722ed1' }}>{brl(g.valorParceiro)}</Text> : '—') },
        ]} />
    </>
  );
};

// ------------------------------------------------------------------ página

const Consignacao: React.FC = () => {
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [linhas, setLinhas] = useState<LinhaCategoria[]>([]);
  const [idParceiro, setIdParceiro] = useState<number | null>(null);
  const [aba, setAba] = useState('parceiros');
  const [versao, setVersao] = useState(0);
  const carregar = () => {
    consignacaoApi.parceiros().then(ps => {
      setParceiros(ps);
      setIdParceiro(atual => (atual && ps.some(p => p.id === atual) ? atual : ps.find(p => p.ativo)?.id ?? ps[0]?.id ?? null));
    }).catch(e => erro(e, 'Erro ao carregar.'));
    consignacaoApi.linhas().then(setLinhas).catch(e => erro(e, 'Erro ao carregar as categorias.'));
  };
  useEffect(carregar, []);
  const parceiro = useMemo(() => parceiros.find(p => p.id === idParceiro) || null, [parceiros, idParceiro]);
  const mudou = () => { setVersao(v => v + 1); carregar(); };
  const semParceiro = <Empty description="Cadastre o parceiro na aba Parceiros." />;
  // transferir mercadoria entre nós e o parceiro (troca de dono, entrega ou compra), de qualquer aba
  const [transferir, setTransferir] = useState<(InicioMovimento & { idParceiro: number }) | null>(null);
  const parceiroDaTransferencia = transferir ? parceiros.find(p => p.id === transferir.idParceiro) || null : null;

  return (
    <div style={{ padding: 16 }}>
      <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 8 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Consignação</Title>
          <Text type="secondary">Mercadoria de outra loja na nossa prateleira: vendemos e ganhamos comissão; o estoque é dele.</Text>
        </div>
        {parceiros.length > 0 && (
          <Space>
            <Text>Parceiro:</Text>
            <Select style={{ width: 240 }} value={idParceiro ?? undefined} onChange={setIdParceiro}
              options={parceiros.map(p => ({ value: p.id, label: `${p.nome}${p.ativo ? '' : ' (inativo)'}` }))} />
          </Space>
        )}
      </Flex>
      {parceiro?.ativo && (
        <Card size="small" style={{ marginBottom: 12 }} styles={{ body: { padding: '8px 12px' } }}>
          <Flex gap={8} wrap align="center">
            <Text strong>Transferir mercadoria:</Text>
            <Tooltip title="O nosso passa a ser dele e continua na prateleira (ex.: as nossas bombas viram dele). Pelo nosso custo; entra na conta com ele.">
              <Button type="primary" icon={<SwapOutlined />} onClick={() => setTransferir({ idParceiro: parceiro.id, tipo: 'TROCA', direcao: 'PARA_PARCEIRO' })}>
                Do nosso estoque → {parceiro.nome}
              </Button>
            </Tooltip>
            <Tooltip title="O dele passa a ser nosso e continua na prateleira. Pelo custo dele; entra na conta com ele.">
              <Button icon={<SwapOutlined />} onClick={() => setTransferir({ idParceiro: parceiro.id, tipo: 'TROCA', direcao: 'DO_PARCEIRO' })}>
                Do estoque de {parceiro.nome} → nosso
              </Button>
            </Tooltip>
            <Tooltip title="Mercadoria nossa que vai para a loja dele: sai da nossa prateleira.">
              <Button icon={<ExportOutlined />} onClick={() => setTransferir({ idParceiro: parceiro.id, tipo: 'ENTREGA', direcao: 'PARA_PARCEIRO' })}>Entregar na loja dele</Button>
            </Tooltip>
            <Tooltip title="Mercadoria dele que chega já como nossa (ex.: os óleos dele): entra no nosso estoque pelo custo dele.">
              <Button icon={<ImportOutlined />} onClick={() => setTransferir({ idParceiro: parceiro.id, tipo: 'COMPRA', direcao: 'DO_PARCEIRO' })}>Comprar dele</Button>
            </Tooltip>
          </Flex>
        </Card>
      )}
      <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message="As vendas (PDV, pedido faturado e Mercado Livre) já baixam da parte dele e separam a nossa comissão do repasse. No Mercado Livre a base é o que o ML paga (sem a tarifa e o frete) e o repasse conta quando o ML libera o dinheiro." />
      <Tabs activeKey={aba} onChange={setAba} items={[
        { key: 'parceiros', label: 'Parceiros e acordo', children: <ParceirosAba parceiros={parceiros} onMudou={mudou} /> },
        { key: 'linhas', label: 'Dono das categorias', children: <LinhasAba parceiros={parceiros} linhas={linhas} onMudou={mudou}
          onTransferir={(idP, idCategoria) => setTransferir({ idParceiro: idP, tipo: 'TROCA', direcao: 'PARA_PARCEIRO', idCategoria })} /> },
        { key: 'estoque', label: 'Estoque do parceiro', children: parceiro ? <EstoqueAba parceiro={parceiro} versao={versao} onMudou={mudou} /> : semParceiro },
        { key: 'conta', label: 'Conta com o parceiro', children: parceiro ? <ContaAba parceiro={parceiro} linhasCat={linhas} versao={versao} onMudou={mudou} /> : semParceiro },
        { key: 'prestacao', label: 'Prestação de contas', children: parceiro ? <PrestacaoAba parceiro={parceiro} versao={versao} /> : semParceiro },
        { key: 'posicao', label: 'Posição por dono', children: parceiro ? <PosicaoAba parceiro={parceiro} versao={versao} /> : semParceiro },
        { key: 'historico', label: 'Histórico do parceiro', children: parceiro
          ? <Flex vertical gap={8}>
              <Text type="secondary">O que {parceiro.nome} mudou pelo acesso dele (Meus produtos): preço, custo, ajuste e contagem, com quem fez e o motivo.</Text>
              <HistoricoDoParceiro chave={`${parceiro.id}-${versao}`} buscar={() => consignacaoApi.auditoria(parceiro.id)} />
            </Flex>
          : semParceiro },
      ]} />
      {parceiroDaTransferencia && (
        <MovimentoParceiroModal abrir={!!transferir} parceiro={parceiroDaTransferencia} linhasCat={linhas} inicial={transferir}
          onFechar={() => setTransferir(null)} onFeito={() => { setTransferir(null); mudou(); }} />
      )}
    </div>
  );
};

export default Consignacao;
