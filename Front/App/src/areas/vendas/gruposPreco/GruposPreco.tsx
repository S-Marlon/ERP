// Vendas › Preço profissional: grupos de clientes (Bicicletaria, Mecânico, Revenda...) com desconto próprio nos produtos
// escolhidos (todos, categoria, família, tag ou item), também no atacado, sem passar do piso de margem. O cliente do
// grupo vê o preço no PDV e no orçamento sem pedir a senha de desconto (o preço do grupo é o de tabela dele).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Input, List, Popconfirm, Row, Select, Space, Spin, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DeleteOutlined, PlusOutlined, SaveOutlined, UserAddOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { API_URL } from '../../../shared/api/config';
import { CampoNumero, CampoPercentual } from '../../../shared/formularios/CamposNumero';
import { AlvoRegra, ClienteDoGrupo, GrupoPreco, gruposPrecoApi, OpcoesGrupos, RegraGrupo, ROTULO_ALVO } from './gruposPrecoApi';

const { Title, Text, Paragraph } = Typography;
const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const NOVO: Omit<GrupoPreco, 'idGrupo' | 'clientes'> & { idGrupo?: number } = { nome: '', descricao: '', markupMinimo: 1.3, ativo: true, regras: [] };

type Rascunho = typeof NOVO;
type RegraTela = RegraGrupo & { chave: number };

/** Busca de item ou de cliente com digitação (Select remoto). */
const useBusca = (url: (termo: string) => string, ler: (d: any) => Array<{ value: number; label: string }>) => {
  const [opcoes, setOpcoes] = useState<Array<{ value: number; label: string }>>([]);
  const [buscando, setBuscando] = useState(false);
  const buscar = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return (termo: string) => {
      if (timer) clearTimeout(timer);
      if (termo.trim().length < 2) return;
      timer = setTimeout(async () => {
        setBuscando(true);
        try { const r = await fetch(url(termo)); setOpcoes(ler(await r.json())); } catch { setOpcoes([]); } finally { setBuscando(false); }
      }, 300);
    };
  }, [url, ler]);
  return { opcoes, buscando, buscar };
};
const urlItens = (t: string) => `${API_URL}/api/vendas/pdv/itens?tenant_id=1&limit=20&incluirNaoPublicaveis=true&query=${encodeURIComponent(t)}`;
const lerItens = (d: any) => (Array.isArray(d?.data) ? d.data : []).map((i: any) => ({ value: Number(i.id), label: `${i.sku} · ${i.name}` }));
const urlClientes = (t: string) => `${API_URL}/api/vendas/pdv/clientes?tenant_id=1&busca=${encodeURIComponent(t)}`;
const lerClientes = (d: any) => (Array.isArray(d) ? d : []).map((c: any) => ({ value: Number(c.id), label: `${c.nome}${c.documento ? ` · ${c.documento}` : ''}` }));

const GruposPreco: React.FC = () => {
  const [carregando, setCarregando] = useState(true);
  const [grupos, setGrupos] = useState<GrupoPreco[]>([]);
  const [opcoes, setOpcoes] = useState<OpcoesGrupos>({ categorias: [], familias: [], tags: [] });
  const [selecionado, setSelecionado] = useState<number | 'novo' | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho>(NOVO);
  const [regras, setRegras] = useState<RegraTela[]>([]);
  const [clientes, setClientes] = useState<ClienteDoGrupo[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [nomesItens, setNomesItens] = useState<Record<number, string>>({});
  const itens = useBusca(urlItens, lerItens);
  const busClientes = useBusca(urlClientes, lerClientes);

  const carregar = useCallback(async (manter?: number | null) => {
    setCarregando(true);
    try {
      const [lista, op] = await Promise.all([gruposPrecoApi.listar(), gruposPrecoApi.opcoes()]);
      setGrupos(lista); setOpcoes(op);
      const alvo = manter ?? lista[0]?.idGrupo ?? null;
      setSelecionado(alvo);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  // Abre o grupo escolhido no editor
  useEffect(() => {
    if (selecionado === 'novo') { setRascunho(NOVO); setRegras([]); setClientes([]); return; }
    const g = grupos.find(x => x.idGrupo === selecionado);
    if (!g) return;
    setRascunho({ idGrupo: g.idGrupo, nome: g.nome, descricao: g.descricao, markupMinimo: g.markupMinimo, ativo: g.ativo, regras: g.regras });
    setRegras(g.regras.map((r, i) => ({ ...r, chave: i })));
    setNomesItens(n => ({ ...n, ...Object.fromEntries(g.regras.filter(r => r.alvo === 'ITEM' && r.idAlvo).map(r => [r.idAlvo, r.nomeAlvo || `#${r.idAlvo}`])) }));
    gruposPrecoApi.clientes(g.idGrupo).then(setClientes).catch(() => setClientes([]));
  }, [selecionado, grupos]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await gruposPrecoApi.salvar({ ...rascunho, regras: regras.map(({ chave: _c, nomeAlvo: _n, ...x }) => x) });
      message.success('Grupo salvo.');
      await carregar(r.idGrupo);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };
  const excluir = async () => {
    if (typeof selecionado !== 'number') return;
    try { await gruposPrecoApi.excluir(selecionado); message.success('Grupo excluído.'); await carregar(null); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  };
  const incluirCliente = async (idPessoa: number) => {
    if (typeof selecionado !== 'number') return;
    try {
      await gruposPrecoApi.definirGrupo(idPessoa, selecionado);
      message.success('Cliente incluído (se estava em outro grupo, mudou para este).');
      setClientes(await gruposPrecoApi.clientes(selecionado));
      setGrupos(gs => gs.map(g => (g.idGrupo === selecionado ? { ...g, clientes: g.clientes + 1 } : g)));
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  };
  const tirarCliente = async (idPessoa: number) => {
    if (typeof selecionado !== 'number') return;
    try { await gruposPrecoApi.definirGrupo(idPessoa, null); setClientes(c => c.filter(x => x.idPessoa !== idPessoa)); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  };

  const setRegra = (chave: number, p: Partial<RegraGrupo>) => setRegras(rs => rs.map(r => (r.chave === chave ? { ...r, ...p } : r)));
  const opcoesDoAlvo = (r: RegraTela) => {
    if (r.alvo === 'CATEGORIA') return opcoes.categorias.map(c => ({ value: c.id, label: c.nome }));
    if (r.alvo === 'FAMILIA') return opcoes.familias.map(f => ({ value: f.id, label: f.nome }));
    if (r.alvo === 'TAG') return opcoes.tags.map(t => ({ value: t.id, label: t.nome }));
    const jaEscolhido = r.idAlvo && !itens.opcoes.some(o => o.value === r.idAlvo) ? [{ value: r.idAlvo, label: nomesItens[r.idAlvo] || `#${r.idAlvo}` }] : [];
    return [...jaEscolhido, ...itens.opcoes];
  };

  const colunasRegras: ColumnsType<RegraTela> = [
    {
      title: 'Onde vale', key: 'alvo', width: 170,
      render: (_, r) => <Select value={r.alvo} style={{ width: '100%' }} onChange={(v: AlvoRegra) => setRegra(r.chave, { alvo: v, idAlvo: null })}
        options={(Object.keys(ROTULO_ALVO) as AlvoRegra[]).map(a => ({ value: a, label: ROTULO_ALVO[a] }))} />,
    },
    {
      title: 'Qual', key: 'idAlvo',
      render: (_, r) => r.alvo === 'TODOS' ? <Text type="secondary">Todos os produtos da loja</Text> : (
        <Select showSearch value={r.idAlvo ?? undefined} style={{ width: '100%' }} placeholder={r.alvo === 'ITEM' ? 'Digite o SKU ou nome' : 'Escolha'}
          optionFilterProp="label" options={opcoesDoAlvo(r)} loading={r.alvo === 'ITEM' && itens.buscando}
          onSearch={r.alvo === 'ITEM' ? itens.buscar : undefined} filterOption={r.alvo === 'ITEM' ? false : undefined}
          notFoundContent={r.alvo === 'TAG' && !opcoes.tags.length ? 'Nenhuma tag cadastrada (Catálogo › Tags)' : undefined}
          onChange={(v: number) => {
            const label = opcoesDoAlvo(r).find(o => o.value === v)?.label;
            if (r.alvo === 'ITEM' && label) setNomesItens(n => ({ ...n, [v]: label }));
            setRegra(r.chave, { idAlvo: v });
          }} />
      ),
    },
    {
      title: 'Desconto', key: 'desconto', width: 190,
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <CampoPercentual value={r.desconto * 100} min={0} max={95} style={{ width: 110 }} onChange={v => setRegra(r.chave, { desconto: Number(v || 0) / 100 })} />
          <Text type="secondary" style={{ fontSize: 12 }}>{real(10)} vira {real(Math.round(10 * (1 - r.desconto) * 100) / 100)}</Text>
        </Space>
      ),
    },
    {
      title: <Tooltip title="O desconto do grupo vale também sobre o preço de atacado (quem leva mais paga ainda menos)">No atacado</Tooltip>,
      key: 'atacado', width: 100, align: 'center',
      render: (_, r) => <Switch size="small" checked={r.aplicaAtacado} onChange={v => setRegra(r.chave, { aplicaAtacado: v })} />,
    },
    { title: '', key: 'x', width: 44, render: (_, r) => <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => setRegras(rs => rs.filter(x => x.chave !== r.chave))} /> },
  ];

  const colunasClientes: ColumnsType<ClienteDoGrupo> = [
    { title: 'Cliente', dataIndex: 'nome' },
    { title: 'No grupo desde', dataIndex: 'desde', width: 130 },
    { title: 'Vendas', dataIndex: 'vendas', width: 80, align: 'right' },
    { title: <Tooltip title="Quanto o cliente deixou de pagar pelo preço profissional (vendas concluídas)">Desconto dado</Tooltip>, dataIndex: 'descontoDado', width: 130, align: 'right', render: (v: number) => real(v) },
    {
      title: '', key: 'x', width: 44,
      render: (_, c) => <Popconfirm title={`Tirar ${c.nome} do grupo?`} onConfirm={() => void tirarCliente(c.idPessoa)}><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Popconfirm>,
    },
  ];

  const editando = selecionado !== null;
  return (
    <div style={{ padding: 16 }}>
      <Title level={3} style={{ margin: 0 }}>Preço profissional</Title>
      <Paragraph type="secondary" style={{ maxWidth: 900 }}>
        Clientes da área (bicicletaria, mecânico, revenda) cadastrados num grupo compram os produtos das regras com desconto próprio,
        também no atacado. No PDV e no orçamento o preço já aparece com o desconto e não pede a senha de desconto. O preço nunca fica
        abaixo do custo vezes o markup mínimo do grupo (com a taxa da maquininha).
      </Paragraph>
      <Spin spinning={carregando}>
        <Row gutter={16}>
          <Col xs={24} md={7}>
            <Card size="small" title="Grupos" extra={<Button size="small" icon={<PlusOutlined />} onClick={() => setSelecionado('novo')}>Novo</Button>}>
              {grupos.length ? (
                <List size="small" dataSource={grupos} renderItem={g => (
                  <List.Item onClick={() => setSelecionado(g.idGrupo)}
                    style={{ cursor: 'pointer', background: selecionado === g.idGrupo ? 'rgba(22,119,255,0.08)' : undefined, paddingInline: 8, borderRadius: 6 }}>
                    <Space direction="vertical" size={0} style={{ width: '100%' }}>
                      <Space><Text strong>{g.nome}</Text>{!g.ativo && <Tag>desligado</Tag>}</Space>
                      <Text type="secondary" style={{ fontSize: 12 }}>{g.clientes} cliente(s) · {g.regras.length} regra(s)</Text>
                    </Space>
                  </List.Item>
                )} />
              ) : <Empty description="Nenhum grupo ainda" image={Empty.PRESENTED_IMAGE_SIMPLE}><Button type="primary" icon={<PlusOutlined />} onClick={() => setSelecionado('novo')}>Criar o primeiro</Button></Empty>}
            </Card>
          </Col>
          <Col xs={24} md={17}>
            {editando ? (
              <Space direction="vertical" size={14} style={{ width: '100%' }}>
                <Card size="small" title={selecionado === 'novo' ? 'Novo grupo' : rascunho.nome}
                  extra={<Space>
                    {typeof selecionado === 'number' && (
                      <Popconfirm title="Excluir o grupo?" description="Os clientes saem do grupo; as vendas já feitas continuam registradas." onConfirm={() => void excluir()}>
                        <Button size="small" danger icon={<DeleteOutlined />}>Excluir</Button>
                      </Popconfirm>
                    )}
                    <Button size="small" type="primary" icon={<SaveOutlined />} loading={salvando} onClick={() => void salvar()}>Salvar</Button>
                  </Space>}>
                  <Row gutter={[12, 8]}>
                    <Col xs={24} md={8}><Text type="secondary">Nome</Text><Input value={rascunho.nome} maxLength={60} placeholder="Ex.: Bicicletaria" onChange={e => setRascunho(r => ({ ...r, nome: e.target.value }))} /></Col>
                    <Col xs={24} md={8}><Text type="secondary">Descrição</Text><Input value={rascunho.descricao} maxLength={255} placeholder="Opcional" onChange={e => setRascunho(r => ({ ...r, descricao: e.target.value }))} /></Col>
                    <Col xs={12} md={5}>
                      <Tooltip title="O preço do grupo nunca fica abaixo do custo vezes este número (com a taxa da maquininha). 1,3 = 30% acima do custo."><Text type="secondary">Markup mínimo</Text></Tooltip>
                      <CampoNumero value={rascunho.markupMinimo} min={1} style={{ width: '100%' }} onChange={v => setRascunho(r => ({ ...r, markupMinimo: Number(v || 0) }))} />
                    </Col>
                    <Col xs={12} md={3}><Text type="secondary">Ativo</Text><div><Switch checked={rascunho.ativo} onChange={v => setRascunho(r => ({ ...r, ativo: v }))} /></div></Col>
                  </Row>
                  <Space style={{ marginTop: 14, marginBottom: 8, width: '100%', justifyContent: 'space-between' }}>
                    <Text strong>Regras</Text>
                    <Button size="small" icon={<PlusOutlined />} onClick={() => setRegras(rs => [...rs, { chave: Date.now(), alvo: 'CATEGORIA', idAlvo: null, desconto: 0.3, aplicaAtacado: true }])}>Regra</Button>
                  </Space>
                  <Table rowKey="chave" size="small" dataSource={regras} columns={colunasRegras} pagination={false} scroll={{ x: 700 }}
                    locale={{ emptyText: 'Sem regras: o grupo não muda preço nenhum. Ex.: Categoria "Rolamentos" com 30%.' }} />
                  <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
                    Valendo mais de uma regra para o mesmo produto, ganha a mais específica: item, depois tag, família, categoria e por fim "todos".
                  </Text>
                </Card>

                {typeof selecionado === 'number' && (
                  <Card size="small" title={`Clientes do grupo (${clientes.length})`}
                    extra={<Select showSearch style={{ width: 300 }} placeholder={<span><UserAddOutlined /> Incluir cliente (nome, CPF/CNPJ, telefone)</span>}
                      filterOption={false} onSearch={busClientes.buscar} loading={busClientes.buscando} options={busClientes.opcoes} value={null as unknown as number}
                      onChange={(v: number) => void incluirCliente(v)} />}>
                    <Table rowKey="idPessoa" size="small" dataSource={clientes} columns={colunasClientes} pagination={{ pageSize: 20, hideOnSinglePage: true }}
                      locale={{ emptyText: 'Nenhum cliente neste grupo. Inclua aqui ou no cadastro do cliente.' }} />
                  </Card>
                )}
                {selecionado === 'novo' && <Alert type="info" showIcon message="Salve o grupo para incluir os clientes." />}
              </Space>
            ) : !carregando && <Empty description="Escolha ou crie um grupo" />}
          </Col>
        </Row>
      </Spin>
    </div>
  );
};

export default GruposPreco;
