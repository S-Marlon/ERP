// Obras de poços › mapa regional (etapa 2). Camadas que ligam e desligam: os poços dos clientes (marcador grande, com a
// cor da situação da última obra), os poços de referência da base pública (pontinhos cinza, nunca misturados com os
// nossos) e o potencial hídrico (a grade do maperf). A referência e o potencial vêm direto dos GeoJSON do maperf (o
// servidor lê a pasta; não vão para o banco). Clicar no mapa analisa o raio em volta do ponto; clicar no poço de um
// cliente mostra o dono e as obras, com atalhos para a obra, a ficha do poço e a do cliente. Regiões novas entram pelo
// botão SIAGAS (base pública do Serviço Geológico do Brasil, baixada por município ou pela área da tela); clicar num poço
// de referência abre a ficha completa dele no SIAGAS (camadas do terreno, revestimento, teste de bombeamento).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Checkbox, Col, Descriptions, Empty, List, Modal, Row, Select, Space, Tag, Tooltip, Typography, message } from 'antd';
import { CloseOutlined, CloudDownloadOutlined, EnvironmentOutlined, FileSearchOutlined, FileTextOutlined, FolderOpenOutlined, ReloadOutlined, UserOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { Circle, CircleMarker, MapContainer, Rectangle, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { AnaliseRegiao, CelulaPotencial, foneBr, LocalMunicipio, obrasApi, PocoNoMapa, ReferenciaNoMapa, RegiaoBaixada, ResumoMapa, SERVICOS, SITUACOES_OBRA } from './obrasApi';
import {
  AreaMapa, Camadas, COR_REFERENCIA_SECA, corDoPoco, corPotencial, enquadramento, FAIXAS_POTENCIAL, LEGENDA_POCOS, lerCamadas, POCOS_MINIMOS_ANALISE, referenciaSeca,
  textoRaio, textoVazao,
} from './mapaRegional';
import RegioesSiagas from './RegioesSiagas';
import FichaSiagasModal from './FichaSiagasModal';
import BuscaCidade from './BuscaCidade';
import RelatorioRegiaoModal from './RelatorioRegiaoModal';
import { dataBr } from '../../../shared/utils/formatar';
import { abrirFichaCliente, abrirFichaPoco, abrirObra, useNavPocos } from './navPocos';
import { CaixaAvisos, Nota } from './uiPocos';

const { Text } = Typography;
const CHAVE_CAMADAS = 'pocos.mapa.camadas';
const RAIOS = [500, 1000, 2000, 3000, 5000, 10000];
const COR_REFERENCIA = '#6b7c93';

// As camadas grandes ficam guardadas enquanto a tela está aberta (trocar de aba não baixa de novo).
let cacheReferencias: ReferenciaNoMapa[] | null = null;
let cachePotencial: CelulaPotencial[] | null = null;

const lerCamadasSalvas = () => { try { return lerCamadas(localStorage.getItem(CHAVE_CAMADAS)); } catch { return lerCamadas(null); } };

/** Move o mapa quando chega um pedido de foco (ponto ou os poços de um cliente). */
const Foco: React.FC<{ alvo: { centro: [number, number]; zoom: number } | null; limites: [number, number][] | null; pedido: number }> = ({ alvo, limites, pedido }) => {
  const map = useMap();
  useEffect(() => {
    if (limites && limites.length > 1) map.fitBounds(limites, { padding: [40, 40], maxZoom: 15 });
    else if (limites && limites.length === 1) map.setView(limites[0], 15);
    else if (alvo) map.setView(alvo.centro, alvo.zoom);
  }, [pedido]);   // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

/** O Leaflet não percebe sozinho quando a caixa do mapa muda de tamanho (ampliar/reduzir): avisa a cada mudança. */
const AjustaTamanho: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const caixa = map.getContainer();
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(caixa);
    return () => obs.disconnect();
  }, [map]);
  return null;
};

/** Avisa a área que está aparecendo no mapa (para baixar os poços do SIAGAS dela). */
const AreaVisivel: React.FC<{ onMudar: (a: AreaMapa) => void }> = ({ onMudar }) => {
  const map = useMap();
  const avisar = () => { const b = map.getBounds(); onMudar({ latMin: b.getSouth(), latMax: b.getNorth(), lonMin: b.getWest(), lonMax: b.getEast() }); };
  useMapEvents({ moveend: avisar, zoomend: avisar });
  useEffect(() => { avisar(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

const CliqueNoMapa: React.FC<{ onClique: (lat: number, lon: number) => void }> = ({ onClique }) => {
  useMapEvents({ click: e => onClique(e.latlng.lat, e.latlng.lng) });
  return null;
};

const m1 = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const Analise: React.FC<{ a: AnaliseRegiao }> = ({ a }) => (
  <>
    {/* o número que interessa ao orçar, em destaque */}
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', background: '#f0f7ff', border: '1px solid #d6e8ff', borderRadius: 8, padding: '8px 12px', marginBottom: 8 }}>
      <div style={{ textAlign: 'center', minWidth: 86 }}>
        <div style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.1, color: '#0958d9' }}>{a.metrosSugeridos === null ? '—' : `${a.metrosSugeridos} m`}</div>
        <Text type="secondary" style={{ fontSize: 11 }}>previsão de perfuração</Text>
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.6 }}>
        <div><Text strong>{a.quantidade}</Text> poço{a.quantidade === 1 ? '' : 's'} no raio{a.nossos ? <Text type="secondary"> ({a.nossos} nosso{a.nossos > 1 ? 's' : ''})</Text> : null}</div>
        {a.secos ? <div><Text type="danger">{a.secos} seco{a.secos > 1 ? 's' : ''} (fora das médias)</Text></div> : null}
        {a.quantidade - a.secos < POCOS_MINIMOS_ANALISE && <div><Text type="warning">Poucos poços: previsão menos segura</Text></div>}
      </div>
    </div>
    <Descriptions size="small" column={1} items={[
      { key: 'm', label: 'Profundidade', children: a.profundidadeMedia === null ? '—' : <>mediana {m1(a.profundidadeMediana)} m · média {m1(a.profundidadeMedia)} m</> },
      { key: 'f', label: 'Faixa', children: a.profundidadeMin === null ? '—' : `${m1(a.profundidadeMin)} a ${m1(a.profundidadeMax)} m` },
      { key: 'v', label: 'Vazão média', children: textoVazao(a.vazaoMediaM3h) },
      { key: 'n', label: 'Níveis médios', children: a.nivelEstaticoMedio === null && a.nivelDinamicoMedio === null ? '—'
        : <>estático {m1(a.nivelEstaticoMedio)} m · dinâmico {m1(a.nivelDinamicoMedio)} m</> },
      ...(a.potencial === null ? [] : [{ key: 'p', label: 'Potencial', children: <><span style={{ display: 'inline-block', width: 12, height: 12, background: corPotencial(a.potencial), border: '1px solid #999', marginRight: 6, verticalAlign: 'middle' }} />{m1(a.potencial)}</> }]),
    ]} />
  </>
);

/** Os arquivos do maperf que o servidor leu (para trocar uma região, é só trocar o arquivo na pasta). */
const ArquivosModal: React.FC<{ open: boolean; resumo: ResumoMapa | null; onFechar: () => void }> = ({ open, resumo, onFechar }) => {
  const lista = (tipo: 'POCOS' | 'POTENCIAL', unidade: string) => (
    <List size="small" dataSource={(resumo?.arquivos || []).filter(a => a.tipo === tipo)} locale={{ emptyText: 'Nenhum arquivo' }} renderItem={a => (
      <List.Item><Tooltip title={a.caminho}><Text>{a.regiao}</Text></Tooltip><Text type="secondary">{a.quantidade.toLocaleString('pt-BR')} {unidade}</Text></List.Item>
    )} />
  );
  return (
    <Modal open={open} title="Arquivos do maperf" footer={null} onCancel={onFechar} width={600}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Text type="secondary">Lidos direto da pasta (não vão para o banco). Para mudar uma região, troque o arquivo e clique em recarregar.</Text>
        <Text code copyable style={{ fontSize: 12 }}>{resumo?.pasta}</Text>
        {!!resumo?.erros.length && <CaixaAvisos titulo="Arquivos que não deu para ler" itens={resumo.erros.map((e, i) => ({ chave: String(i), gravidade: 'MEDIA' as const, texto: e }))} />}
        <Row gutter={12}>
          <Col span={12}><Text strong>Poços de referência</Text>{lista('POCOS', 'poços')}</Col>
          <Col span={12}><Text strong>Potencial hídrico</Text>{lista('POTENCIAL', 'células')}</Col>
        </Row>
      </Space>
    </Modal>
  );
};

/** Embutido na tela "Clientes e poços": a lista ao lado manda o foco e recebe o poço clicado. */
export interface MapaEmbutido {
  /** Só estes poços dos clientes aparecem (os da lista filtrada); null = todos */
  visiveis: Set<number> | null;
  /** Pedido de foco vindo da lista: um poço (com GPS) ou os poços de um cliente */
  foco: { pedido: number; idPoco?: number; idCliente?: number } | null;
  onEscolherPoco: (p: PocoNoMapa) => void;
  /** Mapa grande (o tamanho da tela inteira) ou pequeno, ao lado da lista */
  grande: boolean;
  /** Botão de ampliar/reduzir, na barra das camadas */
  botaoTamanho: React.ReactNode;
}

const MapaPocos: React.FC<{ embutido?: MapaEmbutido }> = ({ embutido }) => {
  const nav = useNavPocos();
  const [camadas, setCamadas] = useState<Camadas>(lerCamadasSalvas);
  const [resumo, setResumo] = useState<ResumoMapa | null>(null);
  const [nossos, setNossos] = useState<PocoNoMapa[]>([]);
  const [referencias, setReferencias] = useState<ReferenciaNoMapa[]>(cacheReferencias || []);
  const [potencial, setPotencial] = useState<CelulaPotencial[]>(cachePotencial || []);
  const [raio, setRaio] = useState(2000);
  const [ponto, setPonto] = useState<{ latitude: number; longitude: number } | null>(null);
  const [analise, setAnalise] = useState<AnaliseRegiao | null>(null);
  const [analisando, setAnalisando] = useState(false);
  const [selecionado, setSelecionado] = useState<PocoNoMapa | null>(null);
  const [referencia, setReferencia] = useState<ReferenciaNoMapa | null>(null);
  const [cidade, setCidade] = useState<LocalMunicipio | null>(null);
  const [baixandoCidade, setBaixandoCidade] = useState(false);
  const [verArquivos, setVerArquivos] = useState(false);
  const [verRegioes, setVerRegioes] = useState(false);
  const [area, setArea] = useState<AreaMapa | null>(null);
  const [fichaPonto, setFichaPonto] = useState<string | null>(null);
  const [verRelatorio, setVerRelatorio] = useState(false);
  const [focoLocal, setFocoLocal] = useState<{ pedido: number; alvo: { centro: [number, number]; zoom: number } | null; limites: [number, number][] | null }>({ pedido: 0, alvo: null, limites: null });

  const carregar = useCallback(async () => {
    try {
      const [r, n] = await Promise.all([obrasApi.mapaResumo(), obrasApi.mapaPocos()]);
      setResumo(r); setNossos(n);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (camadas.referencias && !cacheReferencias) obrasApi.mapaReferencias().then(r => { cacheReferencias = r; setReferencias(r); }).catch(e => message.error(e.message));
    if (camadas.potencial && !cachePotencial) obrasApi.mapaPotencial().then(p => { cachePotencial = p; setPotencial(p); }).catch(e => message.error(e.message));
  }, [camadas.referencias, camadas.potencial]);
  const mudarCamada = (k: keyof Camadas, v: boolean) => setCamadas(c => {
    const n = { ...c, [k]: v };
    try { localStorage.setItem(CHAVE_CAMADAS, JSON.stringify(n)); } catch { /* sem armazenamento: só não lembra */ }
    return n;
  });

  const analisar = useCallback(async (latitude: number, longitude: number, r = raio) => {
    setPonto({ latitude, longitude });
    setAnalisando(true);
    try { setAnalise(await obrasApi.analisar(latitude, longitude, r)); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setAnalisando(false); }
  }, [raio]);
  useEffect(() => { if (ponto) analisar(ponto.latitude, ponto.longitude, raio); }, [raio]);   // eslint-disable-line react-hooks/exhaustive-deps

  // pedidos de "ver no mapa" vindos da obra, do poço ou do cliente
  useEffect(() => {
    if (nav.aba !== 'mapa') return;
    if (nav.foco) {
      const { latitude, longitude, idPoco } = nav.foco;
      setFocoLocal(f => ({ pedido: f.pedido + 1, alvo: enquadramento([], { latitude, longitude }), limites: null }));
      setSelecionado(nossos.find(p => p.idPoco === idPoco) || null);
      mudarCamada('nossos', true);
    } else if (nav.focoCliente) {
      const dele = nossos.filter(p => p.idProprietario === nav.focoCliente);
      if (dele.length) {
        setFocoLocal(f => ({ pedido: f.pedido + 1, alvo: null, limites: dele.map(p => [p.latitude, p.longitude] as [number, number]) }));
        setSelecionado(dele.length === 1 ? dele[0] : null);
        mudarCamada('nossos', true);
      }
    }
  }, [nav.pedido, nossos.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  // pedidos de foco da lista ao lado (tela "Clientes e poços")
  useEffect(() => {
    const f = embutido?.foco;
    if (!f) return;
    const alvos = nossos.filter(p => (f.idPoco ? p.idPoco === f.idPoco : p.idProprietario === f.idCliente));
    if (!alvos.length) return;
    setFocoLocal(x => ({ pedido: x.pedido + 1, alvo: null, limites: alvos.map(p => [p.latitude, p.longitude] as [number, number]) }));
    setSelecionado(alvos.length === 1 ? alvos[0] : null);
    setReferencia(null);
  }, [embutido?.foco?.pedido, nossos.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = embutido?.visiveis ? nossos.filter(p => embutido.visiveis!.has(p.idPoco)) : nossos;

  const inicio = useMemo(() => enquadramento(nossos, nav.foco), []);   // eslint-disable-line react-hooks/exhaustive-deps
  // quando os poços chegam depois do mapa abrir (sem foco pedido), enquadra neles
  useEffect(() => {
    if (!nav.foco && !nav.focoCliente && nossos.length) setFocoLocal(f => (f.pedido ? f : { pedido: 1, alvo: enquadramento(nossos), limites: null }));
  }, [nossos.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  const recarregarCamadas = async () => {
    cacheReferencias = null; cachePotencial = null;
    await carregar();
    if (camadas.referencias) { const r = await obrasApi.mapaReferencias(); cacheReferencias = r; setReferencias(r); } else setReferencias([]);
    if (camadas.potencial) { const p = await obrasApi.mapaPotencial(); cachePotencial = p; setPotencial(p); } else setPotencial([]);
  };
  /** Uma região do SIAGAS entrou ou saiu: relê as referências e, se entrou, vai até ela. */
  const regiaoMudou = async (baixada: RegiaoBaixada | null) => {
    if (baixada) {
      mudarCamada('referencias', true);
      setFocoLocal(f => ({ pedido: f.pedido + 1, alvo: null, limites: baixada.limites }));
    }
    cacheReferencias = null;
    try {
      await carregar();
      const r = await obrasApi.mapaReferencias(); cacheReferencias = r; setReferencias(r);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao recarregar o mapa.'); }
  };
  const totalRef = resumo?.referencias ?? 0;
  // servidor ainda sem a parte do SIAGAS (não recarregou): o mapa funciona sem ela
  const regioesSiagas = resumo?.siagas?.regioes ?? [];
  const totalPot = resumo?.potencial ?? 0;

  const irParaPonto = (gps: { latitude: number; longitude: number }) => {
    setFocoLocal(f => ({ pedido: f.pedido + 1, alvo: enquadramento([], gps), limites: null }));
    analisar(gps.latitude, gps.longitude);
  };
  const irParaCidade = (c: LocalMunicipio) => {
    setCidade(c);
    setFocoLocal(f => ({ pedido: f.pedido + 1, alvo: null, limites: c.limites }));
  };
  const regiaoDaCidade = cidade ? regioesSiagas.find(r => r.filtro.tipo === 'MUNICIPIO' && r.filtro.geocodigo === cidade.geocodigo) : undefined;
  const baixarCidade = async () => {
    if (!cidade) return;
    setBaixandoCidade(true);
    try {
      const r = await obrasApi.siagasBaixarRegiao({ uf: cidade.uf, geocodigo: cidade.geocodigo, municipio: cidade.nome });
      message.success(`${r.nome}: ${r.quantidade.toLocaleString('pt-BR')} poço${r.quantidade === 1 ? '' : 's'} no mapa.`);
      if (r.aviso) message.info(r.aviso, 6);
      await regiaoMudou(r);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao baixar a região do SIAGAS.'); }
    finally { setBaixandoCidade(false); }
  };

  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Row gutter={[12, 8]} align="middle" justify="space-between">
          <Col>
            <Space wrap size={[16, 4]}>
              <Checkbox checked={camadas.nossos} onChange={e => mudarCamada('nossos', e.target.checked)}>
                <Tag color="green" style={{ marginRight: 4 }}>●</Tag>Poços dos clientes ({visiveis.length}{resumo && resumo.nossos.total > resumo.nossos.comGps ? ` de ${resumo.nossos.total}` : ''})
              </Checkbox>
              <Checkbox checked={camadas.referencias} onChange={e => mudarCamada('referencias', e.target.checked)} disabled={!totalRef}>
                <span style={{ color: COR_REFERENCIA }}>•</span> Referência pública ({totalRef.toLocaleString('pt-BR')}){regioesSiagas.length ? ` · ${regioesSiagas.length} ${regioesSiagas.length > 1 ? 'regiões' : 'região'} do SIAGAS` : ''}
              </Checkbox>
              <Checkbox checked={camadas.potencial} onChange={e => mudarCamada('potencial', e.target.checked)} disabled={!totalPot}>
                Potencial hídrico{totalPot ? '' : ' (sem arquivos)'}
              </Checkbox>
              <Checkbox checked={camadas.satelite} onChange={e => mudarCamada('satelite', e.target.checked)}>Satélite</Checkbox>
            </Space>
          </Col>
          <Col>
            <Space wrap>
              <BuscaCidade onCidade={irParaCidade} onCoordenada={irParaPonto} width={embutido && !embutido.grande ? 200 : 240} />
              {/* mapa pequeno (ao lado da lista): só as camadas, a busca e o ampliar; as ferramentas de análise no mapa grande */}
              {(!embutido || embutido.grande) && <>
                <Text type="secondary">Raio</Text>
                <Select size="small" style={{ width: 90 }} value={raio} onChange={setRaio} options={RAIOS.map(r => ({ value: r, label: textoRaio(r) }))} />
                <Tooltip title="Baixar os poços do SIAGAS de um município ou da área do mapa"><Button size="small" icon={<CloudDownloadOutlined />} onClick={() => setVerRegioes(true)}>SIAGAS</Button></Tooltip>
                <Tooltip title="Os GeoJSON do maperf que o servidor leu"><Button size="small" icon={<FolderOpenOutlined />} onClick={() => setVerArquivos(true)}>Arquivos</Button></Tooltip>
                <Tooltip title="Recarregar (relê os arquivos que mudaram)"><Button size="small" icon={<ReloadOutlined />} onClick={recarregarCamadas} /></Tooltip>
              </>}
              {embutido?.botaoTamanho}
            </Space>
          </Col>
        </Row>
      </Card>
      {resumo && !totalRef && !totalPot && (
        <Nota titulo="Mapa sem a base pública">Baixe os poços do SIAGAS da sua região pelo botão SIAGAS (por município ou pela área do mapa). Os GeoJSON do maperf, se tiver, ficam em {resumo.pasta} (subpastas get_pocos_with_center e get_hydric_potential_raster_with_center) ou na pasta de MAPERF_DIR no .env do backend.</Nota>
      )}
      <Row gutter={10}>
        <Col xs={24} lg={embutido ? 24 : 17}>
          <div style={{ height: embutido ? (embutido.grande ? 'calc(100vh - 420px)' : 410) : 'calc(100vh - 330px)', minHeight: embutido ? (embutido.grande ? 380 : 320) : 460, borderRadius: 8, overflow: 'hidden', border: '1px solid #f0f0f0', position: 'relative' }}>
            <MapContainer center={inicio.centro} zoom={inicio.zoom} preferCanvas style={{ height: '100%', width: '100%' }}>
              {camadas.satelite
                ? <>
                    <TileLayer key="sat" attribution="Imagens &copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
                    {/* nomes das cidades e divisas por cima da foto (sem isso o satélite não mostra onde se está) */}
                    <TileLayer key="nomes" url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
                  </>
                : <TileLayer key="osm" attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />}
              <AjustaTamanho />
              <Foco alvo={focoLocal.alvo} limites={focoLocal.limites} pedido={focoLocal.pedido} />
              <AreaVisivel onMudar={setArea} />
              <CliqueNoMapa onClique={(lat, lon) => { setSelecionado(null); setReferencia(null); analisar(lat, lon); }} />
              {camadas.potencial && potencial.map((c, i) => (
                <Rectangle key={`p${i}`} bounds={[[c[0], c[2]], [c[1], c[3]]]} interactive={false}
                  pathOptions={{ stroke: false, fillColor: corPotencial(c[4]), fillOpacity: 0.5 }} />
              ))}
              {ponto && <Circle center={[ponto.latitude, ponto.longitude]} radius={raio} interactive={false} pathOptions={{ color: '#cf1322', weight: 2, fillOpacity: 0.08 }} />}
              {camadas.referencias && referencias.map(r => (
                <CircleMarker key={`r${r[0]}`} center={[r[1], r[2]]} radius={3} bubblingMouseEvents={false}
                  pathOptions={{ color: COR_REFERENCIA, weight: 1, fillColor: referencia?.[0] === r[0] ? '#ffd666' : referenciaSeca(r[7]) ? COR_REFERENCIA_SECA : '#a7b4c6', fillOpacity: 0.9 }}
                  eventHandlers={{ click: () => { setReferencia(r); setSelecionado(null); } }} />
              ))}
              {camadas.nossos && visiveis.map(p => (
                <CircleMarker key={`n${p.idPoco}`} center={[p.latitude, p.longitude]} radius={selecionado?.idPoco === p.idPoco ? 11 : 8} bubblingMouseEvents={false}
                  pathOptions={{ color: selecionado?.idPoco === p.idPoco ? '#000' : '#fff', weight: 3, fillColor: corDoPoco(p), fillOpacity: 1 }}
                  eventHandlers={{ click: () => { setSelecionado(p); setReferencia(null); embutido?.onEscolherPoco(p); } }} />
              ))}
            </MapContainer>
            <div style={{ position: 'absolute', left: 10, bottom: 22, zIndex: 500, background: 'rgba(255,255,255,0.92)', padding: '6px 8px', borderRadius: 6, fontSize: 11, lineHeight: 1.6 }}>
              {camadas.nossos && LEGENDA_POCOS.map(l => (
                <div key={l.texto}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: l.cor, border: '2px solid #fff', boxShadow: '0 0 0 1px #bbb', marginRight: 6 }} />{l.texto}</div>
              ))}
              {camadas.referencias && <div><span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: '#a7b4c6', border: `1px solid ${COR_REFERENCIA}`, margin: '0 8px 0 2px' }} />referência pública</div>}
              {camadas.referencias && <div><span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: COR_REFERENCIA_SECA, border: `1px solid ${COR_REFERENCIA}`, margin: '0 8px 0 2px' }} />referência seca</div>}
              {camadas.potencial && (
                <div style={{ marginTop: 4 }}>
                  potencial: {[...FAIXAS_POTENCIAL].reverse().slice(1).map(f => <span key={f.cor} title={`> ${f.acima}`} style={{ display: 'inline-block', width: 14, height: 10, background: f.cor, border: '1px solid #ccc' }} />)} mais água
                </div>
              )}
            </div>
          </div>
        </Col>
        <Col xs={24} lg={embutido ? 24 : 7} style={embutido ? { marginTop: 10 } : undefined}>
          {/* embutido: os quadros embaixo do mapa, lado a lado */}
          <div style={embutido
            ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10, alignItems: 'start' }
            : { display: 'flex', flexDirection: 'column', gap: 10 }}>
            {cidade && (
              <Card size="small" title={<Space><EnvironmentOutlined />{cidade.nome}/{cidade.uf}</Space>}
                extra={<Button size="small" type="text" icon={<CloseOutlined />} aria-label="Fechar" onClick={() => setCidade(null)} />}>
                {regiaoDaCidade
                  ? <Space direction="vertical" size={4}>
                      <Text>{regiaoDaCidade.quantidade.toLocaleString('pt-BR')} poço{regiaoDaCidade.quantidade === 1 ? '' : 's'} do SIAGAS no mapa</Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>Baixados em {dataBr(regiaoDaCidade.baixadoEm)}</Text>
                      <Button size="small" icon={<ReloadOutlined />} loading={baixandoCidade} onClick={baixarCidade}>Atualizar os poços</Button>
                    </Space>
                  : <Space direction="vertical" size={4}>
                      <Text type="secondary">Os poços do SIAGAS desta cidade ainda não estão no mapa.</Text>
                      <Button size="small" type="primary" icon={<CloudDownloadOutlined />} loading={baixandoCidade} onClick={baixarCidade}>Baixar os poços do SIAGAS</Button>
                    </Space>}
                <div style={{ marginTop: 6 }}>
                  <Button size="small" type="link" style={{ padding: 0 }} onClick={() => analisar(cidade.latitude, cidade.longitude)}>Analisar o centro da cidade</Button>
                </div>
              </Card>
            )}
            {selecionado && (
              <Card size="small" title={<Space><EnvironmentOutlined />{selecionado.identificacao}</Space>}
                extra={<Button size="small" type="link" onClick={() => analisar(selecionado.latitude, selecionado.longitude)}>Analisar aqui</Button>}>
                <Descriptions size="small" column={1} items={[
                  { key: 'c', label: 'Cliente', children: selecionado.proprietario ? <>{selecionado.proprietario}{selecionado.telefone ? <Text type="secondary"> · {foneBr(selecionado.telefone)}</Text> : null}</> : '—' },
                  { key: 'l', label: 'Local', children: selecionado.cidade || `${selecionado.latitude}, ${selecionado.longitude}` },
                  { key: 'p', label: 'Profundidade', children: selecionado.profundidadeM ? `${selecionado.profundidadeM} m` : '—' },
                  { key: 'v', label: 'Vazão', children: selecionado.vazaoLh ? `${selecionado.vazaoLh.toLocaleString('pt-BR')} L/h` : '—' },
                  { key: 'n', label: 'Nível estático', children: selecionado.nivelEstaticoM ? `${selecionado.nivelEstaticoM} m` : '—' },
                  { key: 'o', label: 'Obras', children: selecionado.ultimaObra
                    ? <>{selecionado.obras} · última Nº {selecionado.ultimaObra.idObra} <Tag color={SITUACOES_OBRA[selecionado.ultimaObra.situacao].cor}>{SITUACOES_OBRA[selecionado.ultimaObra.situacao].texto}</Tag>
                        <div><Text type="secondary" style={{ fontSize: 12 }}>{selecionado.ultimaObra.servicos.map(s => SERVICOS[s]).join(' + ')}</Text></div></>
                    : 'nenhuma' },
                ]} />
                <Space wrap style={{ marginTop: 6 }}>
                  <Button size="small" type="primary" icon={<EnvironmentOutlined />} onClick={() => abrirFichaPoco(selecionado.idPoco)}>Ficha do poço</Button>
                  {selecionado.idProprietario && <Button size="small" icon={<UserOutlined />} onClick={() => abrirFichaCliente(selecionado.idProprietario!)}>Cliente</Button>}
                  {selecionado.ultimaObra && <Button size="small" icon={<FileSearchOutlined />} onClick={() => abrirObra(selecionado.ultimaObra!.idObra)}>Última obra</Button>}
                </Space>
              </Card>
            )}
            {referencia && (
              <Card size="small" title={<Space>Poço {referencia[6]}<Text type="secondary" style={{ fontSize: 12 }}>{referencia[10] === 'S' ? 'SIAGAS' : 'maperf'}</Text></Space>}
                extra={<Button size="small" type="link" onClick={() => analisar(referencia[1], referencia[2])}>Analisar aqui</Button>}>
                <Descriptions size="small" column={1} items={[
                  { key: 'm', label: 'Município', children: referencia[5] || '—' },
                  ...(referencia[7] ? [{ key: 's', label: 'Situação', children: <Tag color={referenciaSeca(referencia[7]) ? 'red' : 'default'}>{referencia[7]}</Tag> }] : []),
                  { key: 'p', label: 'Profundidade', children: referencia[3] !== null ? `${referencia[3]} m` : '—' },
                  { key: 'v', label: 'Vazão', children: textoVazao(referencia[4]) },
                  ...(referencia[8] != null || referencia[9] != null ? [{ key: 'n', label: 'Níveis', children: `estático ${referencia[8] ?? '—'} m · dinâmico ${referencia[9] ?? '—'} m` }] : []),
                  { key: 'g', label: 'GPS', children: `${referencia[1]}, ${referencia[2]}` },
                ]} />
                <Button size="small" type="primary" icon={<FileTextOutlined />} style={{ marginTop: 6 }} disabled={!referencia[6]} onClick={() => setFichaPonto(referencia[6])}>Ficha completa (camadas, teste)</Button>
              </Card>
            )}
            <Card size="small" loading={analisando} title={`Região (raio de ${textoRaio(raio)})`}
              extra={analise && <Tooltip title="Relatório por escrito para mandar ao cliente"><Button size="small" icon={<WhatsAppOutlined />} onClick={() => setVerRelatorio(true)}>Relatório</Button></Tooltip>}>
              {analise
                ? <>
                    <Analise a={analise} />
                    <Text type="secondary" style={{ fontSize: 12 }}>A sugestão é a mediana das profundidades, arredondada de 10 em 10 m. Na obra nova, o botão da calculadora faz a mesma conta.</Text>
                  </>
                : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Clique no mapa para ver os poços em volta: quantos, a profundidade e a vazão" />}
            </Card>
          </div>
        </Col>
      </Row>
      <ArquivosModal open={verArquivos} resumo={resumo} onFechar={() => setVerArquivos(false)} />
      <RegioesSiagas open={verRegioes} regioes={regioesSiagas} area={area} onFechar={() => setVerRegioes(false)} onMudou={regiaoMudou} />
      <FichaSiagasModal ponto={fichaPonto} onFechar={() => setFichaPonto(null)} />
      <RelatorioRegiaoModal analise={analise} open={verRelatorio} onFechar={() => setVerRelatorio(false)} />
    </Space>
  );
};

export default MapaPocos;
