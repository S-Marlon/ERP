// Estoque › Consignação: mercadoria de outra loja (parceiro) que fica na nossa prateleira e vendemos por comissão.
// Abas: parceiros e acordo, dono de cada categoria (linha), estoque do parceiro (recebimento e retorno) e troca de dono
// (com a compensação). O total físico continua o mesmo; o que é do parceiro fica separado. Ver docs/plano-consignacao.md.
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Col, Empty, Flex, Form, Input, Modal, Popconfirm, Radio, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag, Tooltip, Typography, message,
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
  Parceiro, PosicaoDono, ROTULO_FREQUENCIA, TipoTroca,
} from './consignacaoApi';
import { brl, BuscaItem, LinhaItem, qtdBr, TabelaItens } from './ItensConsignacao';
import { conclusaoDaConta, dataHoraBr, descricaoLinha, htmlConta, htmlPosicao } from './relatorioConta';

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

const LinhasAba: React.FC<{ parceiros: Parceiro[]; linhas: LinhaCategoria[]; onMudou: () => void }> = ({ parceiros, linhas, onMudou }) => {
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
          message="Há item em que a parte do parceiro é maior que o físico: provavelmente foi vendido pelo PDV, que ainda não baixa do parceiro (etapa 4). Confira na prateleira." />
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

const MovimentoParceiroModal: React.FC<{ abrir: boolean; parceiro: Parceiro; linhasCat: LinhaCategoria[]; onFechar: () => void; onFeito: () => void }> = ({ abrir, parceiro, linhasCat, onFechar, onFeito }) => {
  const [tipo, setTipo] = useState<TipoTroca>('TROCA');
  const [direcaoTroca, setDirecaoTroca] = useState<DirecaoTroca>('PARA_PARCEIRO');
  const [categoria, setCategoria] = useState<number | null>(null);
  const [linhas, setLinhas] = useState<LinhaItem[]>([]);
  const [obs, setObs] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (abrir) { setLinhas([]); setObs(''); setCategoria(null); setTipo('TROCA'); setDirecaoTroca('PARA_PARCEIRO'); } }, [abrir]);
  const direcao: DirecaoTroca = tipo === 'ENTREGA' ? 'PARA_PARCEIRO' : tipo === 'COMPRA' ? 'DO_PARCEIRO' : direcaoTroca;
  const compra = tipo === 'COMPRA';
  const custoDe = (l: LinhaItem) => (compra ? l.custoUnitario || 0 : direcao === 'PARA_PARCEIRO' ? l.custoNosso : l.custoParceiro);
  const disponivel = (l: ItemConsignacao) => (direcao === 'PARA_PARCEIRO' ? l.nosso : l.doParceiro);
  const valor = linhas.reduce((a, l) => a + (l.quantidade || 0) * custoDe(l), 0);
  const mudarTipo = (t: TipoTroca) => { setTipo(t); setLinhas([]); };
  const carregarCategoria = async () => {
    if (!categoria) return;
    setCarregando(true);
    try {
      const itens = await consignacaoApi.trocaSugerida(parceiro.id, direcao, categoria);
      setLinhas(ls => [...ls, ...itens.filter(i => !ls.some(l => l.idItem === i.idItem)).map(i => paraLinha(i, i.quantidadeSugerida ?? disponivel(i), null))]);
      if (!itens.length) message.info(direcao === 'PARA_PARCEIRO' ? 'Nada nosso com saldo nesta categoria.' : 'Nada do parceiro com saldo nesta categoria.');
    } catch (e) { erro(e, 'Erro ao carregar.'); } finally { setCarregando(false); }
  };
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
            <Button onClick={carregarCategoria} loading={carregando} disabled={!categoria}>Trazer itens da categoria</Button>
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
        <Col xs={12} md={5}><Card size="small"><Statistic title="Mercadoria que passamos" value={brl(conta?.passamos ?? 0)} /></Card></Col>
        <Col xs={12} md={5}><Card size="small"><Statistic title="Mercadoria que recebemos" value={brl(conta?.recebemos ?? 0)} /></Card></Col>
        <Col xs={12} md={5}><Card size="small"><Statistic title="Ele pagou / pagamos" value={`${brl(conta?.recebidoDele ?? 0)} / ${brl(conta?.pagamos ?? 0)}`} valueStyle={{ fontSize: 16 }} /></Card></Col>
        <Col xs={12} md={9}>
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
          rowExpandable: l => !!l.itens?.length,
          expandedRowRender: l => (
            <Table<ItemTroca> size="small" rowKey="idItem" pagination={false} dataSource={l.itens || []}
              columns={[
                { title: 'Código', dataIndex: 'sku', width: 140 }, { title: 'Item', dataIndex: 'nome' },
                { title: 'Qtd', align: 'right', render: (_, i) => `${qtdBr(i.quantidade)} ${i.unidade}` },
                { title: 'Custo un.', align: 'right', render: (_, i) => brl(i.custoUnitario) },
                { title: 'Total', align: 'right', render: (_, i) => brl(i.valorTotal) },
              ]} />
          ),
        }}
        columns={[
          { title: 'Data', width: 130, render: (_, l) => dataHoraBr(l.data) },
          { title: 'Nº', width: 60, render: (_, l) => `${l.origem === 'ACERTO' ? 'P' : 'M'}${l.id}` },
          {
            title: 'O que foi', render: (_, l) => (
              <span style={{ textDecoration: l.valido ? undefined : 'line-through', color: l.valido ? undefined : '#999' }}>
                <Tag color={l.tipo === 'ACERTO' ? 'gold' : l.tipo === 'ENTREGA' ? 'orange' : l.tipo === 'COMPRA' ? 'blue' : 'purple'}>
                  {l.tipo === 'ACERTO' ? 'Pagamento' : l.tipo === 'ENTREGA' ? 'Entrega' : l.tipo === 'COMPRA' ? 'Compra' : 'Troca'}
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
      </Text>
      <MovimentoParceiroModal abrir={movimento} parceiro={parceiro} linhasCat={linhasCat} onFechar={() => setMovimento(false)}
        onFeito={() => { setMovimento(false); carregar(); onMudou(); }} />
      <PagamentoModal abrir={pagamento} parceiro={parceiro} saldo={conta?.saldo ?? 0} onFechar={() => setPagamento(false)}
        onFeito={() => { setPagamento(false); carregar(); }} />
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
      <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message="Por enquanto: cadastro, dono das categorias, estoque do parceiro (com a entrada de NF do parceiro), mercadoria entre as lojas (troca, entrega e compra), a conta com o parceiro e a posição por dono. A venda ainda não separa a comissão nem baixa da parte do parceiro (etapas 4 e 5 do plano); até lá, anote à parte as vendas de itens dele." />
      <Tabs activeKey={aba} onChange={setAba} items={[
        { key: 'parceiros', label: 'Parceiros e acordo', children: <ParceirosAba parceiros={parceiros} onMudou={mudou} /> },
        { key: 'linhas', label: 'Dono das categorias', children: <LinhasAba parceiros={parceiros} linhas={linhas} onMudou={mudou} /> },
        { key: 'estoque', label: 'Estoque do parceiro', children: parceiro ? <EstoqueAba parceiro={parceiro} versao={versao} onMudou={mudou} /> : semParceiro },
        { key: 'conta', label: 'Conta com o parceiro', children: parceiro ? <ContaAba parceiro={parceiro} linhasCat={linhas} versao={versao} onMudou={mudou} /> : semParceiro },
        { key: 'posicao', label: 'Posição por dono', children: parceiro ? <PosicaoAba parceiro={parceiro} versao={versao} /> : semParceiro },
      ]} />
    </div>
  );
};

export default Consignacao;
