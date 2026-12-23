// Estoque › Armazenagem: onde guardar os terminais e adaptadores hidráulicos (e os rolamentos, caixa por código). Cada móvel (prateleira de gavetinhas,
// estante de bins ou anexo) tem uma regra: linha = bitola (dash), colunas na ordem fixa das formas. "Montar pela regra"
// mostra a prévia antes de gravar; móvel planejado serve para simular antes de comprar. O endereço do móvel montado vai
// para o estoque (PDV e inventário). Ver docs/plano-armazenagem.md.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Col, Empty, Flex, Popconfirm, Row, Segmented, Space, Table, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import { AppstoreOutlined, BuildOutlined, CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined, OrderedListOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, TagsOutlined } from '@ant-design/icons';
import { armazenagemApi, DetalheMovel, Gaveta, MovelResumo, Painel, PlanoMontagem, Vaga } from './armazenagemApi';
import { ARRANJOS, FORMAS, rotuloRosca, TIPOS } from './armazenagemRegras';
import { LegendaFormas, MapaMovel } from './MapaMovel';
import { GavetaModal, MovelModal, OrdemModelosModal, RecipientesModal } from './ArmazenagemModais';
import { PlantaArmazenagem } from './PlantaArmazenagem';
import { CHAVE_FOTOS_MAPA, colaDoMovel } from './colaArmazenagem';
import { EtiquetasGavetasModal } from './EtiquetasGavetasModal';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import { dataBr, hojeIso } from '../../../shared/utils/formatar';
import { CHAVE_PLANTA, EVENTO_PLANTA, faceNaPlanta, lerPlanta, modulosDasTorres, mudarTipoNaPlanta, TipoModulo } from './plantaRegras';

const { Text, Title } = Typography;
const erro = (e: unknown) => message.error(e instanceof Error ? e.message : 'Erro.');
const COR_SITUACAO: Record<string, string> = { PLANEJADO: 'blue', MONTADO: 'green', DESATIVADO: 'default' };
const TEXTO_SITUACAO: Record<string, string> = { PLANEJADO: 'planejado', MONTADO: 'montado', DESATIVADO: 'desativado' };

const CartaoMovel: React.FC<{ m: MovelResumo; ativo: boolean; onClick: () => void }> = ({ m, ativo, onClick }) => (
  <Card size="small" hoverable onClick={onClick} style={{ borderColor: ativo ? '#1677ff' : undefined, boxShadow: ativo ? '0 0 0 1px #1677ff' : undefined, opacity: m.situacao === 'DESATIVADO' ? 0.6 : 1 }}>
    <Flex justify="space-between" align="start" gap={6}>
      <div style={{ minWidth: 0 }}>
        <Text strong>{m.nome}</Text>
        <div><Text type="secondary" style={{ fontSize: 12 }}>{TIPOS[m.tipo].rotulo.split(' (')[0]} · {m.conteudo.toLowerCase()}{m.lugar ? ` · ${m.lugar}` : ''}</Text></div>
      </div>
      <Space size={2} direction="vertical" align="end">
        {m.rosca && <Tag color="geekblue" style={{ margin: 0 }}>{rotuloRosca(m.rosca)}</Tag>}
        <Tag color={COR_SITUACAO[m.situacao]} style={{ margin: 0 }}>{TEXTO_SITUACAO[m.situacao]}</Tag>
      </Space>
    </Flex>
    <Text type="secondary" style={{ fontSize: 12 }}>
      {m.gavetas} gaveta(s) · {m.comItem} com item{m.livres ? ` · ${m.livres} livre(s)` : ''}{m.reservadas ? ` · ${m.reservadas} reservada(s)` : ''}
    </Text>
  </Card>
);

const PainelMovel: React.FC<{ id: number; painel: Painel; onMudou: () => void; onEditar: () => void }> = ({ id, painel, onMudou, onEditar }) => {
  const [d, setD] = useState<DetalheMovel | null>(null);
  const [plano, setPlano] = useState<PlanoMontagem | null>(null);
  const [montando, setMontando] = useState(false);
  const [gaveta, setGaveta] = useState<Gaveta | null>(null);
  const [etiquetas, setEtiquetas] = useState(false);
  const [, setVersaoPlanta] = useState(0);   // muda o tipo na planta pelo cartão: redesenha
  const carregar = useCallback(() => armazenagemApi.movel(id).then(setD).catch(erro), [id]);
  useEffect(() => { setD(null); setPlano(null); carregar(); }, [carregar]);
  const resumo = painel.moveis.find(m => m.idMovel === id);
  // na prévia: as gavetas do plano mais as reservadas e bloqueadas, que ficam onde estão
  const gavetasPrevia = useMemo(() => (plano && d ? [...plano.posicoes, ...d.posicoes.filter(p => (p.situacao === 'RESERVADA' || p.situacao === 'BLOQUEADA') && !plano.refeitas?.includes(p.idPosicao ?? -1))] : []), [plano, d]);
  const mudaram = useMemo(() => {
    if (!plano || !d) return undefined;
    const antes = new Map(d.posicoes.filter(p => p.item).map(p => [p.item!.idItem, `${p.linha}.${p.coluna}.${p.andar}`]));
    return new Set(plano.posicoes.filter(p => p.item && antes.get(p.item.idItem) !== `${p.linha}.${p.coluna}.${p.andar}`).map(p => `${p.linha}.${p.coluna}.${p.andar}`));
  }, [plano, d]);
  if (!d) return <Card loading />;
  const m = d.movel;
  const rolamentos = m.conteudo === 'ROLAMENTOS';
  // como o móvel está na aba Planta (salva neste navegador): ilha mostra cada nível dividido em face A e face B
  const planta = lerPlanta(localStorage.getItem(CHAVE_PLANTA));
  // estante de bins tem uma face só: nunca é ilha
  const naPlanta = m.tipo === 'ESTANTE' ? null : faceNaPlanta(planta, id);
  const tipoNaSala: TipoModulo = naPlanta?.tipo ?? 'PAREDE';
  const mudarTipo = (tipo: TipoModulo) => {
    const ids = painel.moveis.filter(x => x.situacao !== 'DESATIVADO').map(x => x.idMovel);
    const modulos = (x: number) => { const r = painel.moveis.find(y => y.idMovel === x); return r?.tipo === 'PRATELEIRA' && r.conteudo !== 'ROLAMENTOS' ? modulosDasTorres(r.porLinha) : 1; };
    localStorage.setItem(CHAVE_PLANTA, JSON.stringify(mudarTipoNaPlanta(planta, id, tipo, ids, modulos)));
    window.dispatchEvent(new Event(EVENTO_PLANTA));
    setVersaoPlanta(v => v + 1);
  };
  const montar = async (aplicar: boolean) => {
    setMontando(true);
    try {
      const r = await armazenagemApi.montar(id, aplicar);
      if (aplicar) {
        message.success(m.situacao === 'MONTADO' ? 'Móvel arrumado: o endereço dos itens foi para o estoque (PDV e inventário).' : 'Arrumação gravada (planejado: o estoque não muda).');
        setPlano(null); carregar(); onMudou();
      } else setPlano(r);
    } catch (e) { erro(e); } finally { setMontando(false); }
  };
  const excluir = async () => {
    try { await armazenagemApi.excluirMovel(id); message.success('Móvel excluído.'); onMudou(); } catch (e) { erro(e); }
  };
  const imprimirCola = () => void imprimirHtml(colaDoMovel(m, d.posicoes, {
    fotos: localStorage.getItem(CHAVE_FOTOS_MAPA) === '1', hoje: dataBr(hojeIso()), linhas: d.linhas,
  }));
  const itensNoPlano = plano?.posicoes.filter(p => p.item).length ?? 0;
  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Card size="small"
        title={<Space wrap><span>{m.nome}</span>{m.rosca && <Tag color="geekblue">{rotuloRosca(m.rosca)}{m.exclusivo ? ' · exclusiva' : ''}</Tag>}<Tag color={COR_SITUACAO[m.situacao]}>{TEXTO_SITUACAO[m.situacao]}</Tag>
          {naPlanta?.tipo === 'ILHA' && <Tooltip title="Na planta este móvel é uma ilha de 40 cm usada pelos dois lados: cada nível tem a face A de um lado e a face B do outro, de costas."><Tag color="purple">ilha dupla face · face A + face B</Tag></Tooltip>}
          {naPlanta?.tipo === 'MEIA_ILHA' && <Tooltip title="Na planta este móvel é a metade de uma ilha: encosta de costas em outro móvel e os dois juntos formam a ilha de 40 cm."><Tag color="purple">{naPlanta.par ? `meia ilha · face ${naPlanta.face} da ilha com #${naPlanta.par} (de costas)` : 'meia ilha · ainda sem o par de costas na planta'}</Tag></Tooltip>}
          <Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>{TIPOS[m.tipo].rotulo} · {m.conteudo.toLowerCase()}{m.lugar ? ` · ${m.lugar}` : ''}</Text></Space>}
        extra={!plano && <Space>
          <Tooltip title={rolamentos ? 'O sistema arruma os códigos das séries deste móvel pela regra (uma caixa por código, níveis pelo arranjo). Mostra a prévia antes de gravar.' : 'O sistema arruma os itens que este móvel aceita pela regra (bitola na linha, formas na ordem). Mostra a prévia antes de gravar.'}>
            <Button type="primary" icon={<BuildOutlined />} loading={montando} onClick={() => montar(false)} disabled={m.situacao === 'DESATIVADO'}>Montar pela regra</Button>
          </Tooltip>
          <Tooltip title="Folha para levar na arrumação: o desenho do móvel com o endereço, a medida e o SKU de cada gaveta (com as fotos, se estiverem ligadas no mapa) e a lista na ordem, com quadradinho para marcar.">
            <Button icon={<PrinterOutlined />} disabled={!d.posicoes.length} onClick={imprimirCola}>Imprimir cola</Button>
          </Tooltip>
          <Tooltip title="Etiquetas para colar na frente das gavetas (folha A4 de adesivo): medida, SKU e endereço.">
            <Button icon={<TagsOutlined />} disabled={!d.posicoes.some(p => p.situacao === 'ITEM')} onClick={() => setEtiquetas(true)}>Etiquetas</Button>
          </Tooltip>
          <Button icon={<EditOutlined />} onClick={onEditar}>Editar</Button>
          <Popconfirm title="Excluir o móvel e as gavetas dele?" description={m.situacao === 'MONTADO' ? 'O endereço destes itens sai do estoque.' : undefined} onConfirm={excluir}>
            <Button danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {m.tipo !== 'ESTANTE' && <Flex align="center" gap={8} wrap>
            <Text type="secondary" style={{ fontSize: 12 }}>Na sala:</Text>
            <Segmented size="small" value={tipoNaSala} onChange={v => mudarTipo(v as TipoModulo)} options={[
              { value: 'PAREDE', label: 'Parede (uma frente)' },
              { value: 'ILHA', label: 'Ilha (face A + face B)' },
              { value: 'MEIA_ILHA', label: 'Meia ilha (de costas com outro)' },
            ]} />
            <Text type="secondary" style={{ fontSize: 12 }}>o mesmo da aba Planta</Text>
          </Flex>}
          {rolamentos
            ? <Text type="secondary" style={{ fontSize: 12 }}>{ARRANJOS[m.arranjo || 'SERIE'].rotulo} · séries: {m.series || 'todas'}{m.porLinha ? ` · ${m.porLinha} caixas por nível` : ''}{m.porTorre && m.porTorre > 1 ? ` · torres de ${m.porTorre}` : ''} · cada caixa guarda todas as versões do código</Text>
            : <LegendaFormas formas={m.formas} />}
          {plano && (
            <div style={{ border: '1px solid #bae6fd', background: '#f0f9ff', borderRadius: 8, padding: '10px 14px' }}>
              <Flex justify="space-between" align="center" gap={12} wrap>
                <div>
                  <Text strong>Prévia da arrumação</Text>
                  <div><Text type="secondary">
                    {itensNoPlano} {rolamentos ? 'código(s)' : 'item(ns)'} no móvel · {plano.mudam} mudam de lugar (marcados em azul){plano.sobras.length ? ` · ${plano.sobras.length} ficaram de fora (lista abaixo)` : ' · todos couberam'}
                    {m.situacao === 'PLANEJADO' ? ' · móvel planejado: gravar não muda o estoque.' : ''}
                  </Text></div>
                </div>
                <Space>
                  <Button icon={<CloseOutlined />} onClick={() => setPlano(null)}>Descartar</Button>
                  <Popconfirm title="Gravar esta arrumação?" description={m.situacao === 'MONTADO' ? 'O endereço dos itens no estoque (PDV e inventário) muda junto.' : undefined} onConfirm={() => montar(true)}>
                    <Button type="primary" icon={<CheckOutlined />} loading={montando}>Gravar a arrumação</Button>
                  </Popconfirm>
                </Space>
              </Flex>
            </div>
          )}
          <MapaMovel tipo={m.tipo} altura={!/^\s*torres\b/i.test(m.nome)} ilha={naPlanta?.tipo === 'ILHA'} limiteTorres={m.tipo === 'PRATELEIRA' && !rolamentos ? m.porLinha : null} gavetas={plano ? gavetasPrevia : d.posicoes} linhasPlano={plano?.linhas ?? d.linhas} mudaram={mudaram}
            onGaveta={plano ? undefined : setGaveta} onNova={plano ? undefined : g => setGaveta({ ...g, forma: null, situacao: 'LIVRE', idRecipiente: null, item: null })} />
        </Space>
      </Card>
      {etiquetas && <EtiquetasGavetasModal aberto onFechar={() => setEtiquetas(false)} nomeMovel={m.nome} tipoMovel={m.tipo} gavetas={d.posicoes} />}
      {plano && plano.sobras.length > 0 && (
        <Card size="small" title={`Ficaram de fora (${plano.sobras.length})`} extra={<Text type="secondary">vão para um anexo ou para outro móvel</Text>}>
          <Table size="small" rowKey="idItem" dataSource={plano.sobras} pagination={{ pageSize: 15, hideOnSinglePage: true }}
            columns={[{ title: 'Item', key: 'i', render: (_, s) => <>{s.nome} <Text type="secondary" style={{ fontSize: 11 }}>{s.sku}</Text></> }, { title: 'Por quê', dataIndex: 'motivo', width: 300 }]} />
        </Card>
      )}
      {resumo && !plano && <Text type="secondary" style={{ fontSize: 12 }}>{d.candidatos.length} {rolamentos ? 'código(s) de rolamento' : 'item(ns)'} do cadastro cabem na regra deste móvel; {resumo.comItem} já estão nele.</Text>}
      <GavetaModal aberta={!!gaveta} idMovel={id} empilha={m.tipo !== 'ESTANTE'} rolamentos={rolamentos} gaveta={gaveta} candidatos={d.candidatos} formas={m.formas} recipientes={painel.recipientes}
        onFechar={() => setGaveta(null)} onSalvo={() => { setGaveta(null); carregar(); onMudou(); }} />
    </Space>
  );
};

const VagasAPreencher: React.FC<{ vagas: Vaga[]; onAbrir: (idMovel: number) => void }> = ({ vagas, onAbrir }) => (
  <Card size="small">
    <Text type="secondary">Gavetas guardadas para itens que ainda não estão no cadastro (você sabe que existem e vai comprar). Quando cadastrar o item, ponha-o na gaveta.</Text>
    <Table<Vaga> size="small" rowKey="idPosicao" dataSource={vagas} pagination={{ pageSize: 30, hideOnSinglePage: true }} style={{ marginTop: 8 }}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma vaga reservada. No mapa do móvel, clique numa gaveta e escolha Vaga reservada." /> }}
      columns={[
        { title: 'O que vai', dataIndex: 'descricao' },
        { title: 'Bitola', dataIndex: 'rotuloDash', width: 120 },
        { title: 'Forma', dataIndex: 'forma', width: 140, render: (f: Vaga['forma']) => (f ? FORMAS[f].rotulo : '—') },
        { title: 'Onde', dataIndex: 'endereco', width: 240, render: (v: string, r) => <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onAbrir(r.idMovel)}>{v}</Button> },
        { title: 'Desde', dataIndex: 'desde', width: 110, render: (v: string) => v.split('-').reverse().join('/') },
      ]} />
  </Card>
);

const ArmazenagemPagina: React.FC = () => {
  const [p, setP] = useState<Painel | null>(null);
  const [aba, setAba] = useState('MOVEIS');
  const [aberto, setAberto] = useState<number | null>(null);
  const [editando, setEditando] = useState<'NOVO' | number | null>(null);
  const [modelos, setModelos] = useState(false);
  const [ordemModelos, setOrdemModelos] = useState(false);
  const [versao, setVersao] = useState(0);   // muda quando o móvel é editado, para o mapa recarregar
  const carregar = useCallback(() => armazenagemApi.painel().then(r => {
    setP(r);
    setAberto(a => (a && r.moveis.some(m => m.idMovel === a) ? a : r.moveis[0]?.idMovel ?? null));
  }).catch(erro), []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!p) return <div style={{ padding: 16 }}><Card loading /></div>;
  const movelEditado = typeof editando === 'number' ? p.moveis.find(m => m.idMovel === editando) || null : null;
  return (
    <div style={{ padding: 16 }}>
      <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Armazenagem</Title>
          <Text type="secondary">Terminais e adaptadores hidráulicos: móvel por rosca, linha por bitola (de cima para baixo) e as formas sempre na mesma ordem. Rolamentos: uma caixa por código, níveis por série, furo ou código corrido.</Text>
        </div>
        <Space>
          <Tooltip title="Atualizar"><Button icon={<ReloadOutlined />} onClick={carregar} /></Tooltip>
          <Button icon={<OrderedListOutlined />} onClick={() => setOrdemModelos(true)}>Ordem dos adaptadores</Button>
          <Button icon={<AppstoreOutlined />} onClick={() => setModelos(true)}>Modelos de gaveta ({p.recipientes.length})</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditando('NOVO')}>Novo móvel</Button>
        </Space>
      </Flex>
      <Tabs activeKey={aba} onChange={setAba} items={[
        {
          key: 'MOVEIS', label: `Móveis (${p.moveis.length})`, children: p.moveis.length ? (
            <Row gutter={12}>
              <Col xs={24} lg={6}>
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  {p.moveis.map(m => <CartaoMovel key={m.idMovel} m={m} ativo={m.idMovel === aberto} onClick={() => setAberto(m.idMovel)} />)}
                </Space>
              </Col>
              <Col xs={24} lg={18}>
                {aberto && <PainelMovel key={`${aberto}-${versao}`} id={aberto} painel={p} onMudou={carregar} onEditar={() => setEditando(aberto)} />}
              </Col>
            </Row>
          ) : (
            <Card><Empty description={<>Nenhum móvel ainda. Comece pela prateleira de uma rosca (ex.: <b>Prateleira JIC</b>, terminais) ou simule a EF82 como estante planejada.</>}>
              <Space>
                {!p.recipientes.length && <Button onClick={() => setModelos(true)}>Cadastrar os modelos de gaveta</Button>}
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditando('NOVO')}>Novo móvel</Button>
              </Space>
            </Empty></Card>
          ),
        },
        { key: 'VAGAS', label: `Vagas a preencher (${p.vagas.length})`, children: <VagasAPreencher vagas={p.vagas} onAbrir={id => { setAberto(id); setAba('MOVEIS'); }} /> },
        { key: 'PLANTA', label: 'Planta', children: <PlantaArmazenagem moveis={p.moveis} /> },
      ]} />
      <MovelModal aberto={editando !== null} movel={movelEditado} recipientes={p.recipientes} onFechar={() => setEditando(null)}
        onSalvo={id => { setEditando(null); setAberto(id); setVersao(v => v + 1); carregar(); }} />
      <RecipientesModal aberto={modelos} recipientes={p.recipientes} onFechar={() => setModelos(false)} onMudou={carregar} />
      <OrdemModelosModal aberto={ordemModelos} roscaInicial={p.moveis.find(m => m.idMovel === aberto)?.rosca} onFechar={() => setOrdemModelos(false)} />
    </div>
  );
};

export default ArmazenagemPagina;
