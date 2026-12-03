// Obras de poços › Clientes e poços: uma tela só no lugar das abas Clientes, Poços e Mapa. A lista à esquerda (cada
// cliente com os poços dele embaixo) e o mapa à direita com só os poços da lista. Clicar no cliente enquadra os poços
// dele; clicar no poço vai até ele; clicar no ponto do mapa marca o cliente na lista. Os nomes abrem as fichas.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Col, Empty, Flex, Input, Row, Segmented, Space, Spin, Tag, Tooltip, Typography, message } from 'antd';
import { AimOutlined, CompressOutlined, ExpandOutlined, FileSearchOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { ClientePoco, FiltroClientes, foneBr, obrasApi, Poco } from './obrasApi';
import { abrirFichaPoco, useNavPocos } from './navPocos';
import { ClienteFicha } from './ClientesPoco';
import { PocoModal } from './ObrasAba';
import MapaPocos, { MapaEmbutido } from './MapaPocos';
import { useRecursosPocos } from './recursosPocos';
import { filtrarClientesEPocos } from './clientesEPocosFiltro';

const { Text } = Typography;
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const FILTROS: { value: FiltroClientes | 'TODOS'; label: string }[] = [
  { value: 'TODOS', label: 'Todos' }, { value: 'ABERTA', label: 'Com obra aberta' }, { value: 'VENCIDO', label: 'Com vencido' }, { value: 'SEM_TELEFONE', label: 'Sem telefone' },
];
const ALTURA = 'calc(100vh - 290px)';
const CHAVE_MAPA_GRANDE = 'pocos.clientes.mapaGrande';
const lerMapaGrande = () => { try { return localStorage.getItem(CHAVE_MAPA_GRANDE) === '1'; } catch { return false; } };

const ClientesEPocos: React.FC = () => {
  const nav = useNavPocos();
  const recursos = useRecursosPocos();
  const [clientes, setClientes] = useState<ClientePoco[]>([]);
  const [pocos, setPocos] = useState<Poco[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState('');
  const [cidade, setCidade] = useState('');
  const [filtro, setFiltro] = useState<FiltroClientes | 'TODOS'>('TODOS');
  const [marcado, setMarcado] = useState<number | null>(null);
  const [foco, setFoco] = useState<MapaEmbutido['foco']>(null);
  const [fichaCliente, setFichaCliente] = useState<number | 'novo' | null>(null);
  const [editandoPoco, setEditandoPoco] = useState<Poco | 'novo' | null>(null);
  // mapa pequeno ao lado da lista (padrão) ou grande; a escolha fica guardada neste computador
  const [mapaGrande, setMapaGrande] = useState(lerMapaGrande);
  const trocarTamanho = () => setMapaGrande(g => {
    try { localStorage.setItem(CHAVE_MAPA_GRANDE, g ? '0' : '1'); } catch { /* sem armazenamento: só não lembra */ }
    return !g;
  });

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [c, p] = await Promise.all([obrasApi.clientes('', { cidade, filtro: filtro === 'TODOS' ? null : filtro }), obrasApi.pocos({})]);
      setClientes(c); setPocos(p);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
  }, [cidade, filtro]);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);

  // pedidos de outras telas: abrir o cadastro do cliente ou editar os dados do poço
  useEffect(() => {
    if (nav.abrirCliente) setFichaCliente(nav.abrirCliente);
    if (nav.abrirPoco) {
      const p = pocos.find(x => x.idPoco === nav.abrirPoco);
      if (p) setEditandoPoco(p);
    }
  }, [nav.pedido, pocos.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  const r = useMemo(() => filtrarClientesEPocos(clientes, pocos, busca, filtro === 'TODOS' && !cidade.trim()), [clientes, pocos, busca, filtro, cidade]);
  const visiveis = useMemo(() => new Set(r.idsPocos), [r]);

  const focarCliente = (c: ClientePoco) => {
    setMarcado(c.idCliente);
    setFoco(f => ({ pedido: (f?.pedido || 0) + 1, idCliente: c.idCliente }));
  };
  const focarPoco = (p: Poco) => {
    if (p.latitude === null || p.longitude === null || !recursos.usaMapa) { abrirFichaPoco(p.idPoco); return; }
    setMarcado(p.idProprietario);
    setFoco(f => ({ pedido: (f?.pedido || 0) + 1, idPoco: p.idPoco }));
  };
  const escolhidoNoMapa = (idCliente: number | null) => {
    setMarcado(idCliente);
    if (idCliente) document.getElementById(`cli-pocos-${idCliente}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const linhaPoco = (p: Poco) => (
    <Flex key={p.idPoco} align="center" gap={6} onClick={e => { e.stopPropagation(); focarPoco(p); }}
      style={{ padding: '2px 0 2px 14px', cursor: 'pointer' }}>
      <AimOutlined style={{ color: p.latitude !== null ? '#389e0d' : '#bfbfbf', fontSize: 12 }} />
      <Text style={{ fontSize: 13 }}>{p.identificacao}</Text>
      <Text type="secondary" style={{ fontSize: 12, flex: 1, minWidth: 0 }} ellipsis>
        {[p.profundidadeM && `${p.profundidadeM} m`, p.vazaoLh && `${Number(p.vazaoLh).toLocaleString('pt-BR')} L/h`, p.bairro, p.cidade].filter(Boolean).join(' · ')}
      </Text>
      {p.latitude === null && <Text type="warning" style={{ fontSize: 11 }}>sem GPS</Text>}
      {p.situacao !== 'ATIVO' && <Tag style={{ margin: 0, fontSize: 11 }}>{p.situacao === 'SECO' ? 'seco' : 'desativado'}</Tag>}
      <Tooltip title="Ficha do poço">
        <Button size="small" type="text" icon={<FileSearchOutlined />} onClick={e => { e.stopPropagation(); abrirFichaPoco(p.idPoco); }} />
      </Tooltip>
    </Flex>
  );

  const lista = (
    <div style={{ height: ALTURA, minHeight: 420, overflowY: 'auto', margin: '-4px -8px', padding: '0 4px' }}>
      {!r.grupos.length && !r.semDono.length && !carregando && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ marginTop: 40 }} description={busca || cidade || filtro !== 'TODOS' ? 'Ninguém com esse filtro' : 'Nenhum cliente de poço ainda'} />
      )}
      {r.grupos.map(({ cliente: c, pocos: dele }) => (
        <div key={c.idCliente} id={`cli-pocos-${c.idCliente}`} onClick={() => focarCliente(c)}
          style={{ padding: '8px 8px 6px', borderRadius: 6, cursor: 'pointer', borderBottom: '1px solid #f0f0f0', background: marcado === c.idCliente ? '#e6f4ff' : undefined }}>
          <Flex justify="space-between" align="center" gap={8}>
            <span style={{ minWidth: 0 }}>
              <a onClick={e => { e.stopPropagation(); setFichaCliente(c.idCliente); }}><Text strong>{c.nome}</Text></a>
              {c.tipoPessoa === 'PJ' && <Tag style={{ margin: '0 0 0 6px', fontSize: 11 }}>empresa</Tag>}
            </span>
            <Space size={4} style={{ flexShrink: 0 }}>
              {c.obrasAbertas > 0 && <Tag color="processing" style={{ margin: 0 }}>{c.obrasAbertas} obra(s) aberta(s)</Tag>}
              {c.aReceber > 0 && <Text type={c.vencido ? 'danger' : 'warning'} style={{ fontSize: 12 }}>{brl(c.aReceber)}{c.vencido ? ' vencido' : ''}</Text>}
            </Space>
          </Flex>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {[foneBr(c.telefone) || 'sem telefone', c.cidade && `${c.cidade}${c.uf ? `/${c.uf}` : ''}`].filter(Boolean).join(' · ')}
          </Text>
          <div style={{ marginTop: 2 }}>
            {dele.length ? dele.map(linhaPoco) : <Text type="secondary" style={{ fontSize: 12, paddingLeft: 14 }}>nenhum poço cadastrado</Text>}
          </div>
        </div>
      ))}
      {!!r.semDono.length && (
        <div style={{ padding: '8px 8px 6px' }}>
          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Poços sem proprietário</Text>
          {r.semDono.map(linhaPoco)}
        </div>
      )}
    </div>
  );

  return (
    <Flex vertical gap={12}>
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Flex justify="space-between" align="center" gap={8} wrap>
          <Space wrap size={8}>
            <Input allowClear placeholder="Cliente, telefone, CPF/CNPJ ou poço" style={{ width: 280 }} value={busca} onChange={e => setBusca(e.target.value)} />
            <Input allowClear placeholder="Cidade" style={{ width: 140 }} value={cidade} onChange={e => setCidade(e.target.value)} />
            <Segmented value={filtro} onChange={v => setFiltro(v as typeof filtro)} options={FILTROS} />
          </Space>
          <Space size={6}>
            <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
            <Button icon={<PlusOutlined />} onClick={() => setEditandoPoco('novo')}>Novo poço</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setFichaCliente('novo')}>Novo cliente</Button>
          </Space>
        </Flex>
      </Card>
      <Row gutter={[12, 12]} align="top">
        <Col xs={24} lg={!recursos.usaMapa ? 24 : mapaGrande ? 10 : 13} xxl={!recursos.usaMapa ? 24 : mapaGrande ? 9 : 14}>
          <Card size="small" title={`${r.grupos.length} cliente(s) · ${r.idsPocos.length} poço(s)`}
            extra={r.semGps > 0 ? <Text type="secondary" style={{ fontSize: 12 }}>{r.semGps} sem GPS (fora do mapa)</Text> : null}>
            <Spin spinning={carregando}>{lista}</Spin>
          </Card>
        </Col>
        {recursos.usaMapa && (
          <Col xs={24} lg={mapaGrande ? 14 : 11} xxl={mapaGrande ? 15 : 10}>
            <MapaPocos embutido={{
              visiveis, foco, onEscolherPoco: p => escolhidoNoMapa(p.idProprietario), grande: mapaGrande,
              botaoTamanho: (
                <Tooltip title={mapaGrande ? 'Mapa menor, ao lado da lista' : 'Mapa maior'}>
                  <Button size="small" icon={mapaGrande ? <CompressOutlined /> : <ExpandOutlined />} onClick={trocarTamanho}>{mapaGrande ? 'Reduzir' : 'Ampliar'}</Button>
                </Tooltip>
              ),
            }} />
          </Col>
        )}
      </Row>
      <ClienteFicha idCliente={fichaCliente} onFechar={() => setFichaCliente(null)}
        onSalvo={() => { carregar(); if (fichaCliente === 'novo') setFichaCliente(null); }} />
      <PocoModal poco={editandoPoco} onFechar={() => setEditandoPoco(null)} onSalvo={() => { setEditandoPoco(null); carregar(); }} />
    </Flex>
  );
};

export default ClientesEPocos;
