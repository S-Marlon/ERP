// Obras de poços › Obras e poços (etapa 1): a lista de obras por situação, a obra nova (cliente de poço, poço já
// cadastrado, novo ou criado ao concluir a perfuração), a obra aberta com a situação e o relatório técnico gravando nela,
// a ficha dos poços e os clientes de poço. "Ver no mapa" leva à aba do mapa (etapa 2) já no ponto.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Col, Dropdown, Empty, Flex, Form, Input, Modal, Row, Segmented, Select, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import {
  ArrowRightOutlined, CalculatorOutlined, CalendarOutlined, CheckCircleOutlined, CheckOutlined, EditOutlined, EnvironmentOutlined, PlusOutlined, ReloadOutlined,
  ColumnHeightOutlined, GlobalOutlined, MoreOutlined, ThunderboltOutlined, ToolOutlined, UserOutlined,
} from '@ant-design/icons';
import { EtapaForm, etapasDoFormObra, faltaObrigatorio } from './etapasFormObra';
import { contaMetragem } from './contaSaldoObra';
import { AreaPocos, BarraFiltros, CampoForm, ItemLista, ListaEtapas, TituloSecao } from './uiPocos';
import { avisoMetroExcedente, FASES_OBRA, localDaObra, localEPoco, metragemDaObra, ParteNaObra, partesDaObra, pendenciasFora, separarPassagens } from './navegacaoObra';
import {
  centralApi, cobrancaApi, CobrancaObra as CobrancaResumo, ConjuntoForm, ContratoCentral, contarObras, dataBr, FechamentoContrato, foneBr, Obra, ObraForm, obrasApi, Poco, PocoForm, Servico, SERVICOS, SituacaoObra, SITUACOES_OBRA,
} from './obrasApi';
import RelatorioPocoPage from './RelatorioPocoPage';
import { CampoCep, CampoUf } from '../../../shared/formularios/Campos';
import { formatarCep } from '../../../shared/formularios/documentos';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { ClientePocoModal } from './ClientesPoco';
import { FechamentoModal } from './FechamentoContrato';
import { Bloco, CamposConjunto } from './ConjuntoPoco';
import { conferirConjunto, svgConjunto } from './desenhoConjunto';
import { svgPerfil } from './estruturaPoco';
import { diametroEmNumero } from './materiaisPoco';
import { CampoData } from '../../../shared/formularios/CamposNumero';
import dayjs from 'dayjs';
import { AReceberObras, CobrancaDaObra } from './CobrancaObra';
import { CadastroMateriais, MateriaisDaObra } from './MateriaisObra';
import { HistoricoDoPoco } from './ManutencaoPocos';
import { ProcessoDaObra } from './ProcessoObra';
import { OrcamentoEContrato, OrcamentoRapido } from './OrcamentoContrato';
import { CustosResultadoObra } from './CustosResultadoObra';
import { ConcluirObraModal } from './ConcluirObraModal';
import { DatasObraModal } from './DatasObraModal';
import { ConferenciaPoco } from './ConferenciaPoco';
import { NaFaixa } from './faixaPocos';
import { DocumentosDaObra } from './DocumentosObra';
import { lerGpsTexto, textoRaio } from './mapaRegional';
import { abrirFichaCliente, abrirFichaPoco, agendarObra, ParteObra, useNavPocos, useNivelPocos, verNoMapa, VistaObras } from './navPocos';
import { DestinoPasso, parteDaSituacao, proximoPasso, rotuloDestino } from './proximoPasso';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import { brlOuTraco as brl } from '../../../shared/utils/formatar';

const { Text } = Typography;
const ORDEM: SituacaoObra[] = ['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA'];
/** Largura máxima da área de obras (em monitor largo o resto vira margem dos dois lados). */

const pocoVazio = (): PocoForm => ({
  identificacao: '', idProprietario: null, endereco: null, bairro: null, cidade: null, uf: null, cep: null, gps: null, profundidadeM: null, diametro: null,
  vazaoLh: null, nivelEstaticoM: null, nivelDinamicoM: null, tipoSolo: null, dataPerfuracao: null, perfuradoPor: 'NOS', perfuradoPorNome: null, situacao: 'ATIVO', observacao: null,
});
const obraVazia = (): ObraForm => ({
  idCliente: null, idPoco: null, servicos: ['PERFURACAO'], titulo: null, dataPrevisao: null, garantiaMeses: 12, metrosPrevistos: null,
  valorContratado: null, valorParcelado: null, valorMetroExcedente: null, valorSinal: null, sinalQuando: 'ANTES', observacao: null,
  escopo: null, prazoExecucaoDias: null, formaPagamento: null, validadeOrcamentoDias: null,
});

/** Campos de endereço e GPS do poço (usados no poço novo da obra e na ficha). */

const CamposLocal: React.FC<{ p: Partial<PocoForm>; mudar: (x: Partial<PocoForm>) => void }> = ({ p, mudar }) => {
  const obterGps = () => navigator.geolocation?.getCurrentPosition(
    pos => mudar({ gps: `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}` }),
    () => message.warning('Não deu para pegar a localização deste aparelho.'),
  );
  return (
    <Row gutter={[10, 8]}>
      <Col span={14}><Text>Endereço</Text><Input value={p.endereco || ''} onChange={e => mudar({ endereco: e.target.value || null })} placeholder="Estrada Municipal, km 4" /></Col>
      <Col span={10}><Text>Bairro</Text><Input value={p.bairro || ''} onChange={e => mudar({ bairro: e.target.value || null })} /></Col>
      <Col span={8}><Text>Cidade</Text><Input value={p.cidade || ''} onChange={e => mudar({ cidade: e.target.value || null })} /></Col>
      <Col span={3}><Text>UF</Text><CampoUf style={{ width: '100%' }} value={p.uf || undefined} onChange={v => mudar({ uf: v || null })} /></Col>
      <Col span={5}><Text>CEP</Text>
        <CampoCep value={p.cep} onChange={cep => mudar({ cep: cep || null })}
          onEndereco={e => mudar({ endereco: p.endereco || e.logradouro || null, bairro: p.bairro || e.bairro || null, cidade: e.cidade || p.cidade || null, uf: e.uf || p.uf || null })} />
      </Col>
      <Col span={8}>
        <Text>Localização (GPS)</Text>
        <Input value={p.gps || ''} onChange={e => mudar({ gps: e.target.value || null })} placeholder="-23.550520, -46.633308"
          suffix={<Button type="link" size="small" icon={<EnvironmentOutlined />} onClick={obterGps}>Obter</Button>} />
      </Col>
    </Row>
  );
};

/**
 * Página da obra › "Local e poço": onde é a obra (endereço, cidade, GPS com rota) e as medidas principais do poço,
 * à vista na primeira página. O local se edita aqui mesmo (grava no relatório técnico, que é o que vai nos documentos).
 */
const LocalEPocoCartao: React.FC<{ obra: Obra; onSalvo: () => void; onRelatorio: () => void }> = ({ obra, onSalvo, onRelatorio }) => {
  const [editando, setEditando] = useState<Partial<PocoForm> | null>(null);
  const [salvando, setSalvando] = useState(false);
  const rel = (obra.relatorio || {}) as Record<string, any>;
  const l = localEPoco(rel, obra);
  const txt = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v));
  const abrir = () => setEditando({
    endereco: txt(rel.endereco), bairro: txt(rel.bairro) ?? obra.bairro ?? null, cidade: txt(rel.cidade) ?? obra.cidade, uf: txt(rel.uf) ?? obra.uf ?? null,
    cep: txt(rel.cep), gps: txt(rel.localizacao) ?? (l.gps ? `${l.gps.latitude}, ${l.gps.longitude}` : null),
  });
  const salvar = async () => {
    if (!editando) return;
    if (editando.gps && !lerGpsTexto(editando.gps)) { message.error('GPS inválido: informe "latitude, longitude" (ex.: -23.550520, -46.633308).'); return; }
    setSalvando(true);
    try {
      await obrasApi.salvarRelatorio(obra.idObra, {
        ...rel, endereco: editando.endereco ?? null, bairro: editando.bairro ?? null, cidade: editando.cidade ?? null, uf: editando.uf ?? null,
        cep: editando.cep ?? null, localizacao: editando.gps ?? null,
      });
      message.success('Local da obra salvo.');
      setEditando(null);
      onSalvo();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar o local da obra.'); } finally { setSalvando(false); }
  };
  const nada = (t: string) => <Text type="secondary" style={{ fontWeight: 400 }}>{t}</Text>;
  return (
    <div className="p-cartao" style={{ marginBottom: 14 }}>
      <div className="p-cab"><h2>Local e poço</h2>
        <Space size={16}>
          {obra.idPoco && <button type="button" className="p-link" onClick={() => abrirFichaPoco(obra.idPoco!)}>ficha do poço</button>}
          <button type="button" className="p-link" onClick={abrir}><EditOutlined /> editar local</button>
        </Space>
      </div>
      <div className="p-blocos-grupo">
        <div className="p-rotulo">Onde é a obra</div>
        <div className="p-blocos">
          <div className="p-bloco" style={{ gridColumn: 'span 2' }}><div className="p-chave">Endereço</div>
            <div className="p-valor">{l.endereco || nada('não informado')}</div></div>
          <div className="p-bloco"><div className="p-chave">Cidade</div>
            <div className="p-valor">{l.cidadeUf || nada('não informada')}{l.cep && <Text type="secondary" style={{ fontSize: 13 }}> · CEP {formatarCep(l.cep)}</Text>}</div></div>
          <div className={`p-bloco${l.gpsInvalido ? ' alerta' : ''}`}><div className="p-chave">GPS</div>
            <div className="p-valor">
              {l.gps ? (
                <Space size={10} wrap>
                  <span className="p-num" style={{ fontSize: 13 }}>{l.gps.latitude.toFixed(5)}, {l.gps.longitude.toFixed(5)}</span>
                  <a href={`https://www.google.com/maps?q=${l.gps.latitude},${l.gps.longitude}`} target="_blank" rel="noreferrer"><GlobalOutlined /> rota</a>
                  <a onClick={() => verNoMapa(l.gps!.latitude, l.gps!.longitude, obra.idPoco ?? undefined)}><EnvironmentOutlined /> mapa</a>
                </Space>
              ) : l.gpsInvalido
                ? <Tooltip title={`Não deu para ler "${l.gpsInvalido}" como coordenada.`}><a onClick={abrir}>corrigir</a></Tooltip>
                : <a onClick={abrir}>informar</a>}
            </div></div>
        </div>
      </div>
      <div className="p-blocos-grupo">
        <div className="p-rotulo">O poço</div>
        {l.dados.length ? (
          <div className="p-blocos">
            {l.dados.map(d => <div key={d.rotulo} className="p-bloco"><div className="p-chave">{d.rotulo}</div><div className="p-valor p-num">{d.valor}</div></div>)}
          </div>
        ) : <div style={{ marginTop: 6 }}>{nada('Sem medidas ainda (profundidade, vazão, níveis): ')}<a onClick={onRelatorio}>preencher no relatório técnico</a></div>}
      </div>
      <Modal open={!!editando} title="Onde é a obra" okText="Salvar" cancelText="Cancelar" confirmLoading={salvando} onOk={salvar} onCancel={() => setEditando(null)} width={720} destroyOnHidden>
        {editando && <CamposLocal p={editando} mudar={x => setEditando(p => ({ ...p, ...x }))} />}
        {obra.idPoco && <Alert type="info" showIcon style={{ marginTop: 12 }} message="Isto muda o local desta obra (relatório e documentos). O endereço do poço cadastrado se corrige na ficha do poço." />}
      </Modal>
    </div>
  );
};

export const PocoModal: React.FC<{ poco: Poco | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ poco, onFechar, onSalvo }) => {
  const [p, setP] = useState(pocoVazio());
  const [cliente, setCliente] = useState<{ id: number; nome: string } | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [parte, setParte] = useState<'FICHA' | 'HISTORICO'>('FICHA');
  // motobomba já instalada (só no poço novo; depois fica na ficha do poço › Bomba e instalação)
  const [formBomba] = Form.useForm<ConjuntoForm>();
  const [comBomba, setComBomba] = useState(false);
  useEffect(() => {
    if (!poco) return;
    setParte('FICHA');
    setComBomba(false);
    formBomba.resetFields();
    if (poco === 'novo') { setP(pocoVazio()); setCliente(null); return; }
    setP({ ...poco, gps: poco.latitude !== null && poco.longitude !== null ? `${poco.latitude}, ${poco.longitude}` : null });
    setCliente(poco.idProprietario ? { id: poco.idProprietario, nome: poco.proprietario || '' } : null);
  }, [poco]);
  const mudar = (x: Partial<PocoForm>) => setP(a => ({ ...a, ...x }));
  // prévia: o poço pelo cadastro (profundidade, diâmetro e níveis) e, com a motobomba, o conjunto
  const bombaValores: Partial<ConjuntoForm> = Form.useWatch([], formBomba) || {};
  const niveis = { profundidadeM: p.profundidadeM, nivelEstaticoM: p.nivelEstaticoM, nivelDinamicoM: p.nivelDinamicoM };
  const diam = diametroEmNumero(p.diametro);
  const pocoDesenho = Number(p.profundidadeM) > 0 ? {
    perfuracoes: [{ perfDe: 0, perfAte: p.profundidadeM, perfDiam: diam?.valor, perfDiamUnidade: diam?.unidade || '"' }], revestimentos: [], revestimentoDesconhecido: true,
    bombaNivelEstatico: p.nivelEstaticoM, bombaNivelDinamico: p.nivelDinamicoM,
  } : null;
  const novo = poco === 'novo';
  const num = (k: 'profundidadeM' | 'vazaoLh' | 'nivelEstaticoM' | 'nivelDinamicoM', suf: string) => (
    <CampoNumero min={0} style={{ width: '100%' }} suffix={suf} value={p[k] ?? undefined} onChange={v => mudar({ [k]: v === null ? null : Number(v) } as any)} />
  );
  const salvar = async () => {
    try {
      const dados = { ...p, idProprietario: cliente?.id ?? null };
      if (poco === 'novo') {
        const conjunto = comBomba ? formBomba.getFieldsValue() : null;
        const novo = await obrasApi.criarPoco({ ...dados, conjunto });
        message.success(`Poço salvo: ${novo.identificacao}${conjunto ? ' (com a motobomba)' : ''}.`);
      } else if (poco) { await obrasApi.salvarPoco(poco.idPoco, dados); message.success('Poço salvo.'); }
      onSalvo();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  };
  return (
    <Modal open={!!poco} title={poco === 'novo' ? 'Novo poço' : `Poço · ${poco && poco.identificacao}`} okText="Salvar" cancelText="Voltar" onOk={salvar} onCancel={onFechar}
      width={parte === 'HISTORICO' ? 900 : 'min(1180px, 96vw)'} okButtonProps={{ style: parte === 'HISTORICO' ? { display: 'none' } : undefined }} destroyOnHidden
      styles={{ body: { maxHeight: '78vh', overflowY: 'auto', paddingRight: 8 } }}>
      {poco && poco !== 'novo' && (
        <Segmented style={{ marginBottom: 10 }} value={parte} onChange={v => setParte(v as 'FICHA' | 'HISTORICO')}
          options={[{ value: 'FICHA', label: 'Ficha' }, { value: 'HISTORICO', label: 'Histórico e manutenção' }]} />
      )}
      {parte === 'HISTORICO' && poco && poco !== 'novo' ? <HistoricoDoPoco idPoco={poco.idPoco} onAbrirObra={onFechar} /> : (
      <Row gutter={16}>
        <Col xs={24} lg={15}>
          <Flex vertical gap={10}>
            {poco && poco !== 'novo' && (
              <Space wrap>
                {poco.latitude !== null && poco.longitude !== null && (
                  <Button size="small" icon={<EnvironmentOutlined />} onClick={() => { onFechar(); verNoMapa(poco.latitude!, poco.longitude!, poco.idPoco); }}>Ver no mapa</Button>
                )}
                {poco.idProprietario && <Button size="small" icon={<UserOutlined />} onClick={() => { onFechar(); abrirFichaCliente(poco.idProprietario!); }}>Ficha do cliente</Button>}
                <Button size="small" icon={<ToolOutlined />} onClick={() => { onFechar(); abrirFichaPoco(poco.idPoco, 'BOMBA'); }}>Motobomba e fotos do poço</Button>
              </Space>
            )}

            <Bloco icone={<UserOutlined />} titulo="Identificação e proprietário" cor="#006d77">
              <Row gutter={[10, 8]} style={{ marginBottom: 8 }}>
                <Col xs={24} md={14}><Text>Identificação</Text><Input maxLength={100} value={p.identificacao} onChange={e => mudar({ identificacao: e.target.value })}
                  placeholder={cliente ? `Vazio = "Poço de ${cliente.nome}"` : p.cidade || p.bairro ? `Vazio = "Poço (${p.cidade || p.bairro}) #1"` : 'Vazio = "Poço (cidade) #1"'} /></Col>
                <Col xs={24} md={10}><Text>Proprietário</Text>
                  <Button block icon={<UserOutlined />} onClick={() => setEscolhendo(true)}>{cliente?.nome || 'Escolher no cadastro'}</Button>
                </Col>
                <Col span={24}><Text>Situação</Text>
                  <Segmented block value={p.situacao} onChange={situacao => mudar({ situacao: situacao as PocoForm['situacao'] })}
                    options={[{ value: 'ATIVO', label: 'Ativo' }, { value: 'SECO', label: 'Seco' }, { value: 'DESATIVADO', label: 'Desativado' }]} />
                </Col>
              </Row>
            </Bloco>

            <Bloco icone={<EnvironmentOutlined />} titulo="Localização" cor="#13a8a8">
              <div style={{ marginBottom: 8 }}><CamposLocal p={p} mudar={mudar} /></div>
            </Bloco>

            <Bloco icone={<ColumnHeightOutlined />} titulo="Dados do poço" cor="#722ed1">
              <Row gutter={[10, 8]} style={{ marginBottom: 8 }}>
                <Col xs={12} md={6}><Text>Profundidade</Text>{num('profundidadeM', 'm')}</Col>
                <Col xs={12} md={6}><Text>Diâmetro</Text><Input value={p.diametro || ''} placeholder='6"' onChange={e => mudar({ diametro: e.target.value || null })} /></Col>
                <Col xs={12} md={6}><Text>Vazão</Text>{num('vazaoLh', 'L/h')}</Col>
                <Col xs={12} md={6}><Text>Solo</Text><Input value={p.tipoSolo || ''} placeholder="Rocha, argila..." onChange={e => mudar({ tipoSolo: e.target.value || null })} /></Col>
                <Col xs={12} md={6}><Text>Nível estático</Text>{num('nivelEstaticoM', 'm')}</Col>
                <Col xs={12} md={6}><Text>Nível dinâmico</Text>{num('nivelDinamicoM', 'm')}</Col>
                <Col xs={12} md={12}><Text>Perfurado em</Text>
                  <CampoData style={{ width: '100%' }} value={p.dataPerfuracao ? dayjs(p.dataPerfuracao) : null}
                    disabledDate={d => d.isAfter(dayjs(), 'day')}
                    onChange={d => { const x = Array.isArray(d) ? d[0] : d; mudar({ dataPerfuracao: x ? x.format('YYYY-MM-DD') : null }); }} />
                </Col>
                <Col span={24}><Text>Quem perfurou</Text>
                  <Segmented block value={p.perfuradoPor} onChange={perfuradoPor => mudar({ perfuradoPor: perfuradoPor as PocoForm['perfuradoPor'] })}
                    options={[{ value: 'NOS', label: 'Nós' }, { value: 'TERCEIRO', label: 'Outra empresa' }, { value: 'DESCONHECIDO', label: 'Não sei' }]} />
                </Col>
                {p.perfuradoPor === 'TERCEIRO' && <Col span={24}><Text>Empresa que perfurou</Text><Input value={p.perfuradoPorNome || ''} onChange={e => mudar({ perfuradoPorNome: e.target.value || null })} /></Col>}
              </Row>
            </Bloco>

            {novo && (
              <Bloco icone={<ThunderboltOutlined />} titulo="Motobomba instalada" cor="#2f54eb"
                extra={<Switch size="small" checked={comBomba} onChange={setComBomba} checkedChildren="informar" unCheckedChildren="não sei agora" />}>
                {comBomba ? (
                  <Form form={formBomba} layout="vertical" initialValues={{ bombaTipo: 'SUBMERSA' }} style={{ marginBottom: 8 }}>
                    <CamposConjunto comDataDeInstalacao />
                  </Form>
                ) : <Text type="secondary" style={{ display: 'block', marginBottom: 10 }}>Bomba, tubo (barras), fio, corda, quadro e cabeça do poço. Dá para informar depois na ficha do poço › Bomba e instalação.</Text>}
              </Bloco>
            )}
          </Flex>
        </Col>
        <Col xs={24} lg={9}>
          {/* o desenho acompanha o que está sendo preenchido */}
          <div style={{ position: 'sticky', top: 0 }}>
            <Card size="small" title="Como fica">
              {novo && comBomba ? (
                <>
                  <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgConjunto(bombaValores, niveis, { altura: 440, largura: 420 }) }} />
                  <ul style={{ paddingLeft: 18, margin: '6px 0 0', fontSize: 12 }}>
                    {conferirConjunto(bombaValores, niveis).map(x => <li key={x.texto} style={{ color: x.ok ? undefined : '#d46b08' }}>{x.ok ? '✓ ' : '⚠ '}{x.texto}</li>)}
                  </ul>
                </>
              ) : pocoDesenho ? (
                <>
                  <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgPerfil(pocoDesenho, { altura: 420, largura: 420 }) }} />
                  <Text type="secondary" style={{ fontSize: 12 }}>Desenho pelo cadastro. O revestimento e o perfil geológico entram em ficha › Estrutura.</Text>
                </>
              ) : <Text type="secondary">Informe a profundidade (e o diâmetro) para ver o desenho do poço.</Text>}
            </Card>
          </div>
        </Col>
      </Row>
      )}
      <ClientePocoModal open={escolhendo} onFechar={() => setEscolhendo(false)}
        onSelecionar={c => { setEscolhendo(false); setCliente({ id: c.idCliente, nome: c.nome }); }} />
    </Modal>
  );
};

/** Obra nova ou edição dos dados da obra (a situação muda na obra aberta): um passo a passo com as etapas à esquerda. */
const ObraModal: React.FC<{
  obra: Obra | 'nova' | null; onFechar: () => void; onSalva: (o: Obra) => void;
  /** Obra nova vinda da ficha do cliente ou do poço: já com o cliente (e o poço) escolhidos */
  inicial?: { idCliente: number; cliente: string; idPoco?: number | null } | null;
  /** O excedente já virou adicional (pendente ou aprovado) na cobrança */
  excedenteLancado?: boolean;
}> = ({ obra, onFechar, onSalva, inicial, excedenteLancado = false }) => {
  const [f, setF] = useState(obraVazia());
  // metros perfurados no total: ficam no relatório técnico (a profundidade); aqui dá para conferir e corrigir
  const [perfurado, setPerfurado] = useState<number | null>(null);
  const [cliente, setCliente] = useState<{ id: number; nome: string } | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [modoPoco, setModoPoco] = useState<'EXISTENTE' | 'NOVO' | 'DEPOIS'>('DEPOIS');
  const [pocos, setPocos] = useState<Poco[]>([]);
  const [novoPoco, setNovoPoco] = useState<Partial<PocoForm>>({ perfuradoPor: 'NOS' });
  // onde é a obra enquanto o poço não existe (vai perfurar): fica no relatório e a conclusão cria o poço com ele
  const [local, setLocal] = useState<Partial<PocoForm>>({});
  const [salvando, setSalvando] = useState(false);
  const [estimativa, setEstimativa] = useState<string | null>(null);
  const [atual, setAtual] = useState(0);
  const [tentou, setTentou] = useState(false);
  useEffect(() => {
    if (!obra) return;
    setEstimativa(null); setAtual(0); setTentou(false);
    if (obra === 'nova') {
      setF({ ...obraVazia(), idPoco: inicial?.idPoco ?? null });
      setCliente(inicial ? { id: inicial.idCliente, nome: inicial.cliente } : null);
      setModoPoco(inicial?.idPoco ? 'EXISTENTE' : 'DEPOIS');
      setNovoPoco({ perfuradoPor: 'NOS' });
      setLocal({});
      return;
    }
    const rel = (obra.relatorio || {}) as Record<string, any>;
    const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
    setLocal({ endereco: txt(rel.endereco), bairro: txt(rel.bairro), cidade: txt(rel.cidade), uf: txt(rel.uf), cep: txt(rel.cep), gps: txt(rel.localizacao) });
    setNovoPoco({ perfuradoPor: 'NOS', endereco: txt(rel.endereco), bairro: txt(rel.bairro), cidade: txt(rel.cidade), uf: txt(rel.uf), cep: txt(rel.cep), gps: txt(rel.localizacao) });
    setF({ ...obra, semCliente: !obra.idCliente, contratante: obra.idCliente ? null : obra.cliente });
    setCliente(obra.idCliente ? { id: obra.idCliente, nome: obra.cliente || '' } : null);
    setModoPoco(obra.idPoco ? 'EXISTENTE' : 'DEPOIS');
    setPerfurado(Number(obra.relatorio?.profundidade) || null);
  }, [obra]);
  useEffect(() => { if (obra) obrasApi.pocos({ idProprietario: cliente?.id ?? null }).then(setPocos).catch(() => setPocos([])); }, [obra, cliente]);
  const mudar = (x: Partial<ObraForm>) => setF(a => ({ ...a, ...x }));
  const etapas = etapasDoFormObra({
    f, cliente: f.semCliente ? (f.contratante || 'Sem cliente') : cliente?.nome ?? null, servicos: SERVICOS, modoPoco,
    nomePoco: pocos.find(x => x.idPoco === f.idPoco)?.identificacao ?? null, novoPocoNome: novoPoco.identificacao || null,
    localDepois: [local.endereco, local.bairro, local.cidade].filter(Boolean).join(', ') || (local.gps ? 'GPS' : null),
  });
  const etapa = etapas[atual];
  const salvar = async () => {
    const falta = faltaObrigatorio(etapas);
    if (falta) {
      setTentou(true);
      setAtual(etapas.indexOf(falta));
      message.warning(`Falta preencher: ${falta.titulo.toLowerCase()}.`);
      return;
    }
    setSalvando(true);
    try {
      const dados = { ...f, idCliente: f.semCliente ? null : cliente?.id ?? null, contratante: f.semCliente ? f.contratante || null : null,
        idPoco: modoPoco === 'EXISTENTE' ? f.idPoco : null };
      const extra = modoPoco === 'NOVO' ? { novoPoco } : modoPoco === 'DEPOIS' ? { local } : {};
      const r = obra === 'nova'
        ? await obrasApi.criarObra({ ...dados, ...extra })
        : await obrasApi.salvarObra((obra as Obra).idObra, { ...dados, ...extra });
      // metros perfurados mudados aqui vão para o relatório técnico (a profundidade medida); parte do relatório que
      // o servidor acabou de gravar (o local), para não voltar o que estava antes
      const existente = obra !== 'nova' ? (obra as Obra) : null;
      if (existente && perfurado !== (Number(existente.relatorio?.profundidade) || null)) {
        await obrasApi.salvarRelatorio(existente.idObra, { ...(r.relatorio || existente.relatorio || {}), profundidade: perfurado });
      }
      message.success(obra === 'nova' ? `Obra ${r.idObra} criada.` : 'Obra salva.');
      onSalva(r);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setSalvando(false); }
  };
  /** GPS do poço escolhido (ou do poço novo) para estimar a profundidade pelos poços da região. */
  const gpsDaObra = () => {
    if (modoPoco === 'NOVO') return lerGpsTexto(novoPoco.gps);
    if (modoPoco === 'DEPOIS') return lerGpsTexto(local.gps);
    const p = modoPoco === 'EXISTENTE' ? pocos.find(x => x.idPoco === f.idPoco) : null;
    return p && p.latitude !== null && p.longitude !== null ? { latitude: p.latitude, longitude: p.longitude } : null;
  };
  const estimar = async () => {
    const gps = gpsDaObra();
    if (!gps) { message.info('Para estimar, o poço precisa do GPS (escolha um poço com GPS ou preencha a localização do poço novo).'); return; }
    try {
      const a = await obrasApi.analisar(gps.latitude, gps.longitude, 2000);
      if (!a.metrosSugeridos) { setEstimativa(`Nenhum poço com profundidade num raio de ${textoRaio(a.raioM)}.`); return; }
      mudar({ metrosPrevistos: a.metrosSugeridos });
      setEstimativa(`${a.quantidade} poço(s) em ${textoRaio(a.raioM)}: mediana ${a.profundidadeMediana} m (de ${a.profundidadeMin} a ${a.profundidadeMax} m)`
        + `${a.vazaoMediaM3h !== null ? `, vazão média ${a.vazaoMediaM3h} m³/h` : ''}${a.potencial !== null ? `, potencial ${a.potencial.toFixed(0)}` : ''}.`);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
  };
  const num = (k: 'metrosPrevistos' | 'valorContratado' | 'valorParcelado' | 'valorMetroExcedente' | 'garantiaMeses' | 'valorSinal', props: object) => (
    <CampoNumero min={0} style={{ width: '100%' }} value={f[k] ?? undefined} onChange={v => mudar({ [k]: v === null ? null : Number(v) } as any)} {...props} />
  );
  const porMetro = f.valorContratado && f.metrosPrevistos ? f.valorContratado / f.metrosPrevistos : null;
  const avisoExcedente = avisoMetroExcedente(f.valorContratado, f.metrosPrevistos, f.valorMetroExcedente);
  const conta = contaMetragem(f.metrosPrevistos, perfurado, avisoExcedente ? null : f.valorMetroExcedente);

  // os campos de cada etapa
  const conteudo: Record<EtapaForm, React.ReactNode> = {
    CLIENTE: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <CampoForm rotulo="Cliente" obrigatorio ajuda="Cliente de poço do módulo (separado do cadastro de clientes da loja). Não achou? Cadastre na mesma janela. Serviço para outra empresa, sem os dados do proprietário: marque &quot;Sem cliente&quot;.">
          {!f.semCliente && (
            <Button size="large" block icon={<UserOutlined />} onClick={() => setEscolhendo(true)} type={cliente ? 'default' : 'primary'} ghost={!cliente}
              danger={tentou && !cliente} style={{ justifyContent: 'flex-start' }}>
              {cliente?.nome || 'Escolher o cliente (ou cadastrar)'}
            </Button>
          )}
          <Checkbox style={{ marginTop: f.semCliente ? 0 : 8 }} checked={!!f.semCliente}
            onChange={e => { mudar({ semCliente: e.target.checked }); if (e.target.checked) { setCliente(null); mudar({ semCliente: true, idPoco: null }); } }}>
            Sem cliente (serviço para outra empresa)
          </Checkbox>
          {f.semCliente && (
            <Input style={{ marginTop: 8 }} maxLength={120} allowClear placeholder="Empresa contratante (opcional): aparece no lugar do cliente"
              value={f.contratante || ''} onChange={e => mudar({ contratante: e.target.value || null })} />
          )}
        </CampoForm>
        <CampoForm rotulo="O que vai ser feito" obrigatorio ajuda="Marque todos os serviços da obra: eles aparecem no orçamento e definem o que o relatório técnico pede.">
          <Checkbox.Group value={f.servicos} onChange={v => mudar({ servicos: v as Servico[] })} style={{ width: '100%' }}>
            <Row gutter={[8, 8]}>
              {(Object.keys(SERVICOS) as Servico[]).map(s => (
                <Col xs={24} sm={12} key={s}>
                  <div style={{ border: `1px solid ${f.servicos.includes(s) ? '#91caff' : '#f0f0f0'}`, background: f.servicos.includes(s) ? '#e6f4ff' : undefined, borderRadius: 6, padding: '6px 10px' }}>
                    <Checkbox value={s}>{SERVICOS[s]}</Checkbox>
                  </div>
                </Col>
              ))}
            </Row>
          </Checkbox.Group>
        </CampoForm>
      </Space>
    ),
    POCO: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <CampoForm rotulo="O poço da obra" ajuda="Vai perfurar? Marque o primeiro e preencha onde é. Serviço num poço que já existe: escolha no cadastro ou cadastre agora.">
          <Segmented block value={modoPoco} onChange={v => setModoPoco(v as typeof modoPoco)} options={[
            { value: 'DEPOIS', label: 'Poço novo (vai perfurar)' },
            { value: 'EXISTENTE', label: `Já cadastrado${pocos.length ? ` (${pocos.length})` : ''}` },
            { value: 'NOVO', label: 'Existe, sem cadastro' },
          ]} />
        </CampoForm>
        {modoPoco === 'EXISTENTE' && (
          <CampoForm rotulo="Poço" ajuda={cliente ? 'Os poços deste cliente.' : f.semCliente ? 'Todos os poços do cadastro: busque pelo nome ou pela cidade.' : 'Escolha o cliente primeiro para ver os poços dele.'}>
            <Select style={{ width: '100%' }} showSearch optionFilterProp="label" placeholder="Escolha o poço"
              value={f.idPoco ?? undefined} onChange={idPoco => mudar({ idPoco })}
              options={pocos.map(p => ({ value: p.idPoco, label: `${p.identificacao}${p.cidade ? ` · ${p.cidade}` : ''}${p.profundidadeM ? ` · ${p.profundidadeM} m` : ''}` }))} />
          </CampoForm>
        )}
        {modoPoco === 'NOVO' && (
          <>
            <CampoForm rotulo="Identificação do poço" ajuda='Vazio = "Poço de <cliente>" (sem cliente, "Poço (cidade) #1").'>
              <Input value={novoPoco.identificacao || ''} onChange={e => setNovoPoco(p => ({ ...p, identificacao: e.target.value }))} placeholder="Ex.: Poço do sítio" />
            </CampoForm>
            <CampoForm rotulo="Onde fica o poço" ajuda="O CEP preenche o endereço; o GPS põe o poço no mapa (Obter = a localização deste aparelho).">
              <CamposLocal p={novoPoco} mudar={x => setNovoPoco(p => ({ ...p, ...x }))} />
            </CampoForm>
          </>
        )}
        {modoPoco === 'DEPOIS' && (
          <>
            <CampoForm rotulo="Onde é a obra" ajuda="O CEP preenche o endereço; o GPS (Obter = a localização deste aparelho) ajuda a estimar a profundidade pelos poços da região.">
              <CamposLocal p={local} mudar={x => setLocal(l => ({ ...l, ...x }))} />
            </CampoForm>
            <Text type="secondary" style={{ fontSize: 12 }}>
              O poço é cadastrado sozinho ao concluir a obra, neste local e com a profundidade, a vazão e o GPS que o relatório técnico medir.
            </Text>
          </>
        )}
      </Space>
    ),
    VALORES: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Metros contratados" ajuda="A calculadora estima pelos poços da região (raio de 2 km), se o poço tiver GPS.">
              <Space.Compact style={{ width: '100%' }}>
                {num('metrosPrevistos', { suffix: 'm' })}
                <Tooltip title="Estimar pelos poços da região (raio de 2 km)"><Button icon={<CalculatorOutlined />} onClick={estimar} /></Tooltip>
              </Space.Compact>
            </CampoForm>
          </Col>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Valor contratado" ajuda={porMetro ? `Sai a ${brl(Math.round(porMetro * 100) / 100)} por metro.` : 'O valor fechado para os metros contratados.'}>
              {num('valorContratado', { prefix: 'R$', precision: 2 })}
            </CampoForm>
          </Col>
        </Row>
        {estimativa && <Alert type="info" showIcon message={estimativa} closable onClose={() => setEstimativa(null)} />}
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Preço do metro excedente (R$ por metro)"
              ajuda="Preço de 1 metro além do contratado (não o total): o sistema multiplica pelos metros a mais.">
              {num('valorMetroExcedente', { prefix: 'R$', suffix: '/m', precision: 2 })}
            </CampoForm>
          </Col>
          {obra !== 'nova' && (
            <Col xs={24} md={12}>
              <CampoForm rotulo="Metros perfurados no total" ajuda="É a profundidade do relatório técnico; mudando aqui, o relatório recebe o novo valor ao salvar.">
                <CampoNumero min={0} suffix="m" style={{ width: '100%' }} value={perfurado ?? undefined} placeholder="ainda não informado"
                  onChange={v => setPerfurado(v === null || v === undefined ? null : Number(v))} />
              </CampoForm>
            </Col>
          )}
        </Row>
        {avisoExcedente && <Alert type="warning" showIcon message="Confira o metro excedente" description={avisoExcedente} />}
        {/* a conta montada: contratado + a mais = perfurado, e quanto o excedente vale */}
        {conta && (
          <div style={{ background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 6, padding: '8px 12px' }}>
            <Text>
              <b>{conta.contratadoM} m</b> contratados {conta.faltou ? <>− <b>{Math.round((conta.contratadoM - conta.perfuradoM) * 100) / 100} m</b> que não precisou</> : <>+ <b>{conta.excedenteM} m</b> a mais</>} = <b>{conta.perfuradoM} m</b> perfurados
            </Text>
            {conta.excedenteM > 0 && (
              <div style={{ marginTop: 4 }}>
                <Text>Excedente: {conta.excedenteM} m × {f.valorMetroExcedente && !avisoExcedente ? brl(f.valorMetroExcedente) : 'R$ ?'} = <b>{conta.valorExcedente !== null ? brl(conta.valorExcedente) : 'informe o preço do metro'}</b></Text>
                {' '}{excedenteLancado
                  ? <Tag color="green" style={{ marginLeft: 6 }}>já lançado como adicional</Tag>
                  : <Tag color="red" style={{ marginLeft: 6 }}>ainda não cobrado: lance em Sinal e cobrança</Tag>}
              </div>
            )}
          </div>
        )}
      </Space>
    ),
    PAGAMENTO: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Sinal" ajuda="Vazio = sem sinal.">{num('valorSinal', { prefix: 'R$', precision: 2 })}</CampoForm>
          </Col>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Quando o sinal é pago"
              ajuda={f.valorSinal ? (f.sinalQuando === 'ANTES' ? 'A obra só pode começar com o sinal recebido.' : 'O sinal fica a receber e é pago no dia da perfuração.') : 'Informe o sinal para escolher.'}>
              <Select style={{ width: '100%' }} value={f.sinalQuando} onChange={sinalQuando => mudar({ sinalQuando })} disabled={!f.valorSinal}
                options={[{ value: 'ANTES', label: 'Antes de começar (segura o início)' }, { value: 'NO_ATO', label: 'No dia da perfuração' }]} />
            </CampoForm>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Total se parcelado no cartão" ajuda="Vazio = só à vista. Aparece no orçamento ao lado do valor à vista.">{num('valorParcelado', { prefix: 'R$', precision: 2 })}</CampoForm>
          </Col>
          <Col xs={24} md={12}>
            <CampoForm rotulo="Garantia" ajuda="Conta a partir da conclusão da obra.">{num('garantiaMeses', { suffix: 'meses', max: 120 })}</CampoForm>
          </Col>
        </Row>
        <Text type="secondary" style={{ fontSize: 12 }}>As parcelas do saldo (à vista, parcelado, cheques) são lançadas depois, em Sinal e cobrança.</Text>
      </Space>
    ),
    PDF: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <CampoForm rotulo="Escopo (o que será feito)" ajuda="Uma linha por item. Sai no orçamento em PDF como a lista do que está incluso.">
          <Input.TextArea rows={4} maxLength={5000} value={f.escopo || ''} onChange={e => mudar({ escopo: e.target.value || null })}
            placeholder={'Ex.: Perfuração de até 120 m em 6"\nRevestimento geomecânico, pré-filtro e laje de proteção\nTeste de vazão de 6 h'} />
        </CampoForm>
        <Row gutter={16}>
          <Col xs={12} md={8}>
            <CampoForm rotulo="Prazo de execução">
              <CampoNumero min={1} max={365} suffix="dias" style={{ width: '100%' }} value={f.prazoExecucaoDias ?? undefined} onChange={v => mudar({ prazoExecucaoDias: v === null ? null : Number(v) })} />
            </CampoForm>
          </Col>
          <Col xs={12} md={8}>
            <CampoForm rotulo="Validade do orçamento" ajuda="Vazio = a padrão.">
              <CampoNumero min={1} max={365} suffix="dias" style={{ width: '100%' }} value={f.validadeOrcamentoDias ?? undefined} onChange={v => mudar({ validadeOrcamentoDias: v === null ? null : Number(v) })} />
            </CampoForm>
          </Col>
        </Row>
        <CampoForm rotulo="Forma de pagamento (texto do orçamento)" ajuda="Vazio = a forma padrão da configuração.">
          <Input maxLength={255} value={f.formaPagamento || ''} onChange={e => mudar({ formaPagamento: e.target.value || null })} placeholder="Ex.: 30% de sinal e o saldo em 3 cheques" />
        </CampoForm>
      </Space>
    ),
    OUTROS: (
      <Space direction="vertical" size={18} style={{ width: '100%' }}>
        <CampoForm rotulo="Título" ajuda="Para achar a obra na lista (vazio = os serviços).">
          <Input maxLength={150} value={f.titulo || ''} onChange={e => mudar({ titulo: e.target.value || null })} placeholder="Ex.: Perfuração + bomba - Sítio São José" />
        </CampoForm>
        <CampoForm rotulo="Início previsto">
          <Input type="date" style={{ maxWidth: 220 }} value={f.dataPrevisao || ''} onChange={e => mudar({ dataPrevisao: e.target.value || null })} />
        </CampoForm>
        <CampoForm rotulo="Observação interna" ajuda="Só para a equipe; não sai no orçamento.">
          <Input.TextArea rows={2} maxLength={255} value={f.observacao || ''} onChange={e => mudar({ observacao: e.target.value || null })} />
        </CampoForm>
      </Space>
    ),
  };

  const ultimo = atual === etapas.length - 1;
  return (
    <Modal open={!!obra} width={980} onCancel={onFechar} destroyOnHidden styles={{ body: { paddingTop: 8 } }}
      title={
        <div>
          <div>{obra === 'nova' ? 'Nova obra (orçamento)' : `Dados da obra nº ${obra && (obra as Obra).idObra}`}</div>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            {obra === 'nova' ? 'A obra começa como orçamento. Só o cliente e o serviço são obrigatórios; o resto pode ficar para depois.' : 'Mude o que precisar e salve. As etapas com ✓ já estão preenchidas.'}
          </Text>
        </div>
      }
      footer={
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>Etapa {atual + 1} de {etapas.length} · <Text type="danger">*</Text> obrigatório</Text>
          <Space>
            <Button onClick={onFechar}>Cancelar</Button>
            <Button disabled={atual === 0} onClick={() => setAtual(a => a - 1)}>Anterior</Button>
            {!ultimo && <Button onClick={() => setAtual(a => a + 1)}>Próximo</Button>}
            <Button type="primary" loading={salvando} onClick={() => void salvar()}>{obra === 'nova' ? 'Criar obra' : 'Salvar'}</Button>
          </Space>
        </Flex>
      }>
      <Row gutter={24}>
        {/* etapas: o que já está preenchido (✓), o que falta e o nível de cada uma */}
        <Col xs={24} md={8} style={{ borderRight: '1px solid #f0f0f0' }}>
          <ListaEtapas atual={etapa.etapa} onEscolher={k => setAtual(etapas.findIndex(e => e.etapa === k))}
            grupos={[{ itens: etapas.map((e): ItemLista => ({
              chave: e.etapa, titulo: e.titulo, nivel: e.nivel, resumo: e.resumo,
              estado: e.completa ? 'concluido' : tentou && e.nivel === 'obrigatório' ? 'erro' : 'normal',
            })) }]} />
        </Col>
        {/* a etapa atual: para que serve e os campos */}
        <Col xs={24} md={16}>
          <div style={{ minHeight: 360 }}>
            <TituloSecao numero={atual + 1} titulo={etapa.titulo} nivel={etapa.nivel} ajuda={etapa.ajuda} />
            {conteudo[etapa.etapa]}
          </div>
        </Col>
      </Row>
      <ClientePocoModal open={escolhendo} onFechar={() => setEscolhendo(false)}
        onSelecionar={c => { setEscolhendo(false); setCliente({ id: c.idCliente, nome: c.nome }); mudar({ idPoco: null }); }} />
    </Modal>
  );
};

/** A obra aberta: a situação (com as passagens possíveis) e o relatório técnico gravando nela. */
const ObraAberta: React.FC<{ idObra: number; parte?: ParteObra; onVoltar: () => void }> = ({ idObra, parte: parteInicial, onVoltar }) => {
  const [obra, setObra] = useState<Obra | null>(null);
  const [corrigindoDatas, setCorrigindoDatas] = useState(false);
  // sem parte pedida, a obra abre onde está o trabalho da situação (orçamento, sinal, relatório, processo)
  const [parteEscolhida, setParte] = useState<ParteObra | null>(parteInicial || null);
  const [versaoCobranca, setVersaoCobranca] = useState(0);
  const [editando, setEditando] = useState(false);
  const [versao, setVersao] = useState(0);
  const [fechando, setFechando] = useState<{ para?: SituacaoObra } | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  // o que falta nesta obra: as mesmas pendências da Central
  const [pendencias, setPendencias] = useState<ContratoCentral['pendencias']>([]);
  // total com os adicionais, recebido e metros perfurados (do relatório) para o quadro de valores
  const [cobranca, setCobranca] = useState<CobrancaResumo | null>(null);
  const carregar = useCallback(() => {
    obrasApi.obra(idObra).then(setObra).catch(e => message.error(e.message));
    cobrancaApi.daObra(idObra).then(setCobranca).catch(() => setCobranca(null));
    centralApi.carregar().then(c => setPendencias(c.contratos.find(x => x.idObra === idObra)?.pendencias || [])).catch(() => setPendencias([]));
  }, [idObra]);
  useEffect(() => { carregar(); }, [carregar]);
  // na trilha do topo: "Central › Obras e orçamentos › Obra nº 4 · cliente"; subir fecha a obra
  useNivelPocos(`Obra nº ${idObra}${obra?.cliente ? ` · ${obra.cliente}` : ''}`, onVoltar);
  if (!obra) return null;
  const parte = parteEscolhida || parteDaSituacao(obra.situacao);
  const passo = proximoPasso(obra.situacao, pendencias);
  const outras = pendencias.filter(p => p.texto !== passo.texto);
  const irPara = (d: DestinoPasso) => {
    if (d === 'DADOS_OBRA') setEditando(true);
    else if (d === 'POCO') { if (obra.idPoco) abrirFichaPoco(obra.idPoco); else setEditando(true); }
    else if (d === 'CLIENTE') { if (obra.idCliente) abrirFichaCliente(obra.idCliente); }
    else setParte(d);
  };
  // sair do orçamento pede o fechamento do contrato (escrito ou informal), se a obra ainda não tem
  const pedeFechamento = (s: SituacaoObra) => obra.situacao === 'ORCAMENTO' && s !== 'CANCELADA' && !obra.formaContrato;
  const mudar = async (s: SituacaoObra, fechamento?: FechamentoContrato) => {
    try {
      const r = await obrasApi.mudarSituacao(obra.idObra, s, fechamento);
      setFechando(null);
      message.success(`Obra ${SITUACOES_OBRA[s].texto.toLowerCase()}.${r.pocoAtualizado ? ' A ficha do poço recebeu o que o relatório mediu.' : ''}${r.conjuntoRegistrado ? ' A bomba do relatório entrou como instalada no poço.' : ''}`);
      carregar();
      setVersaoCobranca(v => v + 1);
      return true;
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); return false; }
  };
  const indice = ORDEM.indexOf(obra.situacao);
  // a próxima etapa é o botão principal; voltar, cancelar e reabrir ficam no menu "Mais"
  const { avancar, outras: outrasPassagens } = separarPassagens(obra.situacao, obra.proximas);
  const passar = (s: SituacaoObra) => {
    if (pedeFechamento(s)) setFechando({ para: s });
    else if (s === 'CONCLUIDA') setConcluindo(true);
    else Modal.confirm({ title: `${SITUACOES_OBRA[s].acao}?`, okText: 'Sim', cancelText: 'Voltar', okButtonProps: { danger: s === 'CANCELADA' }, onOk: () => mudar(s) });
  };
  const partes = partesDaObra(obra.situacao, pendencias);
  const fora = pendenciasFora(pendencias);
  const cancelada = obra.situacao === 'CANCELADA';
  const metragem = metragemDaObra(obra.metrosPrevistos, cobranca?.metrosPerfurados ?? null,
    !!cobranca?.adicionais.some(a => a.tipo === 'METRO_EXCEDENTE' && (a.situacao === 'PENDENTE' || a.situacao === 'APROVADO')));
  const resumo = cobranca?.resumo;
  const excedenteRuim = avisoMetroExcedente(obra.valorContratado, obra.metrosPrevistos, obra.valorMetroExcedente);
  const infoParte = partes.find(p => p.parte === parte);
  const corBarra = (g: ParteNaObra['gravidade'] | 'ALTA' | 'MEDIA' | 'BAIXA') => (g === 'ALTA' ? 'var(--p-vermelho)' : g === 'MEDIA' ? 'var(--p-laranja)' : 'var(--p-cinza)');
  const valores = [
    { key: 'v', label: 'Contratado', children: <>{brl(obra.valorContratado)}{obra.metrosPrevistos ? <Text type="secondary" style={{ fontSize: 13 }}> · {obra.metrosPrevistos} m</Text> : null}</> },
    // metros perfurados além do contratado (relatório técnico): o excedente precisa virar adicional cobrado
    ...(metragem.excedente > 0 ? [{
      key: 'pf', label: 'Perfurado', children: (
        <Space size={6} wrap>
          <Text>{metragem.perfurados} m <Text type="warning">(+{metragem.excedente} m)</Text></Text>
          {metragem.naoCobrado && (
            <Tooltip title={excedenteRuim || (obra.valorMetroExcedente ? 'Lance o adicional sugerido em Sinal e cobrança.' : 'Informe o preço do metro excedente em Dados da obra para o sistema calcular.')}>
              <a onClick={() => (excedenteRuim || !obra.valorMetroExcedente ? setEditando(true) : setParte('COBRANCA'))}><span className="p-selo s-conflito">não cobrado</span></a>
            </Tooltip>
          )}
        </Space>
      ),
    }] : []),
    ...(obra.valorMetroExcedente ? [{
      key: 'ex', label: 'Metro excedente', children: excedenteRuim
        ? <Tooltip title={excedenteRuim}><a onClick={() => setEditando(true)}><Text type="danger">{brl(obra.valorMetroExcedente)}/m</Text> <span className="p-selo s-conflito">conferir</span></a></Tooltip>
        : `${brl(obra.valorMetroExcedente)}/m`,
    }] : []),
    ...(resumo && (resumo.adicionaisAprovados || resumo.adicionaisPendentes) ? [{
      key: 'tf', label: 'Valor final', children: (
        <Space direction="vertical" size={0}>
          <Text strong>{brl(resumo.total)}</Text>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {resumo.adicionaisAprovados ? `+ ${brl(resumo.adicionaisAprovados)} adicionais` : ''}
            {resumo.adicionaisPendentes ? `${resumo.adicionaisAprovados ? ' · ' : ''}${brl(resumo.adicionaisPendentes)} aguardando aprovação` : ''}
          </Text>
        </Space>
      ),
    }] : []),
    ...(obra.valorSinal ? [{ key: 's', label: 'Sinal', children: <>{brl(obra.valorSinal)} <Text type="secondary" style={{ fontSize: 13 }}>{obra.sinalQuando === 'ANTES' ? 'antes do início' : 'no ato'}</Text></> }] : []),
    { key: 'p', label: 'Início previsto', children: dataBr(obra.dataPrevisao) },
    {
      key: 'i', label: 'Início', children: obra.situacao === 'EM_EXECUCAO' || obra.situacao === 'CONCLUIDA'
        ? <Tooltip title="Corrigir as datas reais (obra já feita lançada depois)"><a onClick={() => setCorrigindoDatas(true)}>{dataBr(obra.dataInicio)} <EditOutlined /></a></Tooltip>
        : dataBr(obra.dataInicio),
    },
    {
      key: 't', label: 'Conclusão', children: obra.situacao === 'CONCLUIDA'
        ? <Tooltip title="Corrigir as datas reais (obra já feita lançada depois)"><a onClick={() => setCorrigindoDatas(true)}>{dataBr(obra.dataTermino)} <EditOutlined /></a></Tooltip>
        : dataBr(obra.dataTermino),
    },
    { key: 'g', label: 'Garantia até', children: dataBr(obra.garantiaAte) },
    {
      key: 'k', label: 'Contrato', children: obra.formaContrato
        ? <Tooltip title={obra.combinadoComo || undefined}>
            <a onClick={() => setFechando({})}>
              <span className={`p-selo ${obra.formaContrato === 'ESCRITO' ? 's-ok' : 's-manut'}`}>{obra.formaContrato === 'ESCRITO' ? 'escrito' : 'informal'}</span>
              {obra.fechadoEm ? ` ${dataBr(obra.fechadoEm)}` : ''}
            </a>
          </Tooltip>
        : obra.situacao === 'ORCAMENTO' || cancelada ? '—' : <a onClick={() => setFechando({})}>registrar</a>,
    },
  ];
  const kpi = (rotulo: string, valor: React.ReactNode, det: React.ReactNode, estado: '' | 'ok' | 'ruim', ir: () => void) => (
    <div className="p-kpi" onClick={ir} role="button">
      <div className="p-rotulo">{rotulo}</div><div className="p-v p-num">{valor}</div><div className={`p-det ${estado}`}>{det}</div>
    </div>
  );
  const totalFinal = resumo?.total || obra.valorContratado || 0;
  return (
    <>
      {/* cabeçalho da obra na faixa escura: quem e onde, a etapa, o botão principal, os números e as partes como abas */}
      <NaFaixa>
        <div className="p-obra">
          <div className="p-obra-topo">
            <div style={{ minWidth: 0 }}>
              <div className="p-sobre">
                <span>Obra nº {obra.idObra}</span>
                <span className="p-situacao">{SITUACOES_OBRA[obra.situacao].texto}</span>
                {obra.servicos.map(s => <span key={s} className="p-chip">{SERVICOS[s]}</span>)}
              </div>
              <h1>
                {obra.idCliente ? (
                  <Tooltip title={fora.cliente ? 'Falta dado no cadastro do cliente' : 'Ficha do cliente'}>
                    <a onClick={() => abrirFichaCliente(obra.idCliente!)}>{obra.cliente}</a>
                  </Tooltip>
                ) : (
                  // serviço para outra empresa: sem ficha de cliente
                  <Tooltip title="Obra sem cliente (serviço para outra empresa)"><span>{obra.cliente || 'Sem cliente'}</span></Tooltip>
                )}
                {fora.cliente > 0 && <span className="p-ponto" />}
                {obra.telefone && <span className="p-fone">{foneBr(obra.telefone)}</span>}
              </h1>
              <div className="p-sub">
                <EnvironmentOutlined />{' '}
                {obra.idPoco
                  ? <Tooltip title={fora.poco ? 'Falta dado na ficha do poço' : 'Ficha do poço'}><a onClick={() => abrirFichaPoco(obra.idPoco!)}>{obra.poco}</a></Tooltip>
                  : 'poço: criado ao concluir'}
                {fora.poco > 0 && <span className="p-ponto" />}
                {localDaObra(obra) && <> · {localDaObra(obra)}</>}
                {obra.titulo && <> · {obra.titulo}</>}
              </div>
            </div>
            <Space size={8} wrap>
              <Badge count={fora.dados} size="small">
                <button type="button" className="p-btn fantasma" onClick={() => setEditando(true)}><EditOutlined />Dados da obra</button>
              </Badge>
              <Dropdown trigger={['click']} menu={{
                items: [
                  ...outrasPassagens.map(s => ({ key: s, label: SITUACOES_OBRA[s].acao, danger: s === 'CANCELADA', onClick: () => passar(s) })),
                  ...(outrasPassagens.length ? [{ type: 'divider' as const }] : []),
                  { key: 'agendar', icon: <CalendarOutlined />, label: 'Agendar', disabled: cancelada, onClick: () => agendarObra(obra.idObra) },
                  { key: 'mapa', icon: <EnvironmentOutlined />, label: obra.latitude === null ? 'Ver no mapa (o poço não tem GPS)' : 'Ver no mapa',
                    disabled: obra.latitude === null || obra.longitude === null, onClick: () => verNoMapa(obra.latitude!, obra.longitude!, obra.idPoco ?? undefined) },
                ],
              }}>
                <button type="button" className="p-btn fantasma"><MoreOutlined />Mais</button>
              </Dropdown>
              {avancar && <button type="button" className="p-btn prim" onClick={() => passar(avancar)}><ArrowRightOutlined />{SITUACOES_OBRA[avancar].acao}</button>}
            </Space>
          </div>
          {cancelada
            ? <div className="p-sub" style={{ color: '#fbbf24', marginTop: 12 }}>Obra cancelada. Para retomar, use Mais › Voltar para orçamento.</div>
            : (
              <div className="p-etapas">
                {ORDEM.map((s, i) => (
                  <div key={s} className={`p-etapa ${i < indice ? 'feita' : i === indice ? 'atual' : ''}`}>
                    <span className="p-bola">{i < indice ? <CheckOutlined /> : i + 1}</span>{SITUACOES_OBRA[s].texto}
                  </div>
                ))}
              </div>
            )}
          <div className="p-kpis">
            {kpi('Contratado', brl(obra.valorContratado), obra.metrosPrevistos ? `${obra.metrosPrevistos} m previstos` : 'sem metragem', '', () => setEditando(true))}
            {metragem.perfurados
              ? kpi('Perfurado', `${metragem.perfurados} m`, metragem.excedente > 0 ? `+${metragem.excedente} m${metragem.naoCobrado ? ' · excedente não cobrado' : ' · excedente lançado'}` : 'dentro do contratado',
                metragem.naoCobrado ? 'ruim' : metragem.excedente > 0 ? 'ok' : '', () => setParte(metragem.naoCobrado ? 'COBRANCA' : 'RELATORIO'))
              : kpi('Perfurado', '—', 'preencha o relatório técnico', '', () => setParte('RELATORIO'))}
            {kpi('Recebido', brl(resumo?.recebido ?? 0),
              !totalFinal ? 'sem valor ainda' : resumo && resumo.aReceber <= 0.004 ? 'quitado' : `falta ${brl(resumo?.aReceber ?? totalFinal)}`,
              resumo && totalFinal && resumo.aReceber <= 0.004 ? 'ok' : '', () => setParte('COBRANCA'))}
            {kpi(obra.situacao === 'CONCLUIDA' ? 'Garantia até' : 'Início',
              obra.situacao === 'CONCLUIDA' ? dataBr(obra.garantiaAte) : dataBr(obra.dataInicio || obra.dataPrevisao),
              obra.situacao === 'CONCLUIDA' ? `concluída em ${dataBr(obra.dataTermino)}` : obra.dataInicio ? `previsto ${dataBr(obra.dataPrevisao)}` : 'início previsto', '',
              () => (obra.situacao === 'EM_EXECUCAO' || obra.situacao === 'CONCLUIDA' ? setCorrigindoDatas(true) : setEditando(true)))}
          </div>
          {/* partes da obra como abas, por fase: a da etapa com um ponto, com pendência (número) e para depois (apagada) */}
          <div className="p-partes">
            {FASES_OBRA.map(f => (
              <div key={f.fase} className="p-fase">
                <span className="p-fase-nome">{f.titulo}</span>
                <div className="p-fase-abas">
                  {partes.filter(p => p.fase === f.fase).map(p => (
                    <Tooltip key={p.parte} title={p.dica} mouseEnterDelay={0.5}>
                      <button type="button" onClick={() => setParte(p.parte)}
                        className={`p-parte${p.parte === parte ? ' ativa' : ''}${p.estado === 'DEPOIS' ? ' depois' : ''}`}>
                        {p.estado === 'AGORA' && <span className="p-agora" />}{p.titulo}
                        {p.pendencias > 0 && <span className="p-conta" style={{ background: corBarra(p.gravidade) }}>{p.pendencias}</span>}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </NaFaixa>

      {/* onde é a obra e as medidas do poço, à vista (antes ficavam só no relatório técnico) */}
      <LocalEPocoCartao obra={obra} onRelatorio={() => setParte('RELATORIO')}
        onSalvo={() => obrasApi.obra(obra.idObra).then(o => { setObra(o); setVersao(v => v + 1); }).catch(e => message.error(e.message))} />

      {/* valores e datas em destaque (blocos com o número grande) e, ao lado, o que falta, compacto */}
      <Row gutter={[14, 14]} style={{ marginBottom: 14 }}>
        <Col xs={{ span: 24, order: 2 }} xl={{ span: 10, order: 2 }} xxl={{ span: 9, order: 2 }}>
          <div className="p-cartao p-compacta" style={{ height: '100%' }}>
            <div className="p-cab"><h2>O que falta</h2><span className="p-extra">{cancelada ? 'obra cancelada' : SITUACOES_OBRA[obra.situacao].texto.toLowerCase()}</span></div>
            <div className="p-grupo">
              {!cancelada && (
                <div className="p-tarefa">
                  <span className="p-barra" style={{ background: passo.destino ? 'var(--p-cor)' : 'var(--p-verde)' }} />
                  <div className="p-oque"><span className="p-rotulo" style={{ marginRight: 8 }}>{passo.destino ? 'Próximo passo' : 'Tudo em dia'}</span>{passo.texto}</div>
                  {passo.destino && passo.botao ? <button type="button" className="p-btn peq prim" onClick={() => irPara(passo.destino!)}>{passo.botao}</button> : <CheckCircleOutlined style={{ color: 'var(--p-verde)', fontSize: 18 }} />}
                </div>
              )}
              {outras.map((p, i) => (
                <div className="p-tarefa" key={i}>
                  <span className="p-barra" style={{ background: corBarra(p.gravidade) }} />
                  <div className="p-oque" style={{ fontWeight: 500 }}>{p.texto}</div>
                  <button type="button" className="p-btn peq" onClick={() => irPara(p.acao)}>{rotuloDestino(p.acao)}</button>
                </div>
              ))}
            </div>
            {/* conferência da metragem: contrato, relatório, ficha do poço e etapas de perfuração */}
            {!cancelada && (
              <div style={{ padding: '0 20px 16px' }}>
                <ConferenciaPoco idPoco={obra.idPoco} contratadoM={obra.metrosPrevistos} relatorioM={Number(obra.relatorio?.profundidade) || null}
                  excedenteCobrado={!metragem.naoCobrado} onCobrarExcedente={() => setParte('COBRANCA')} onCorrigido={carregar} versao={versao + versaoCobranca} />
              </div>
            )}
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} xl={{ span: 14, order: 1 }} xxl={{ span: 15, order: 1 }}>
          <div className="p-cartao" style={{ height: '100%' }}>
            <div className="p-cab"><h2>Valores e datas</h2>
              <button type="button" className="p-link" onClick={() => setEditando(true)}><EditOutlined /> editar dados da obra</button></div>
            {[
              { titulo: 'Valores', chaves: ['v', 'tf', 'pf', 'ex', 's'] },
              { titulo: 'Datas e contrato', chaves: ['p', 'i', 't', 'g', 'k'] },
            ].map(g => (
              <div key={g.titulo} className="p-blocos-grupo">
                <div className="p-rotulo">{g.titulo}</div>
                <div className="p-blocos">
                  {valores.filter(v => g.chaves.includes(v.key)).map(v => (
                    <div key={v.key} className={`p-bloco${(v.key === 'pf' && metragem.naoCobrado) || (v.key === 'ex' && excedenteRuim) ? ' alerta' : ''}${v.key === 'v' || v.key === 'tf' ? ' forte' : ''}`}>
                      <div className="p-chave">{v.label}</div>
                      <div className="p-valor p-num">{v.children}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Col>
      </Row>

      {/* a parte escolhida: o mesmo título (o nome e para que serve) e o conteúdo na largura toda */}
      {infoParte && <TituloSecao titulo={infoParte.titulo} ajuda={infoParte.dica} />}
      {parte === 'RELATORIO'
        ? (
          <RelatorioPocoPage key={versao}
            obra={{ idObra: obra.idObra, dados: obra.relatorio || {}, salvar: dados => obrasApi.salvarRelatorio(obra.idObra, dados) }} />
        )
        : parte === 'ORCAMENTO'
          ? <OrcamentoEContrato obra={obra} onMudou={() => { carregar(); setVersaoCobranca(v => v + 1); }} />
        : parte === 'PROCESSO'
          ? <ProcessoDaObra idObra={obra.idObra} cancelada={obra.situacao === 'CANCELADA'} />
        : parte === 'COBRANCA'
          ? <CobrancaDaObra key={versaoCobranca} idObra={obra.idObra} cancelada={obra.situacao === 'CANCELADA'} onMudou={carregar} />
        : parte === 'DOCUMENTOS'
          ? <DocumentosDaObra idObra={obra.idObra} />
        : parte === 'CUSTOS'
          ? <CustosResultadoObra idObra={obra.idObra} cancelada={obra.situacao === 'CANCELADA'} />
          : <MateriaisDaObra idObra={obra.idObra} cancelada={obra.situacao === 'CANCELADA'} />}
      <DatasObraModal obra={corrigindoDatas ? obra : null} onFechar={() => setCorrigindoDatas(false)} onSalvo={setObra} />
      <ConcluirObraModal aberto={concluindo} idObra={obra.idObra} perfuracao={obra.servicos.includes('PERFURACAO')}
        onFechar={() => setConcluindo(false)} onVerMateriais={() => { setConcluindo(false); setParte('MATERIAIS'); }}
        onConcluir={async () => { if (await mudar('CONCLUIDA')) setConcluindo(false); }} />
      <FechamentoModal aberto={!!fechando} inicial={obra} onFechar={() => setFechando(null)}
        titulo={fechando?.para ? `Como o contrato foi fechado? · ${SITUACOES_OBRA[fechando.para].acao}` : 'Contrato da obra'}
        okTexto={fechando?.para ? SITUACOES_OBRA[fechando.para].acao : 'Salvar'}
        onConfirmar={async f => {
          if (fechando?.para) { await mudar(fechando.para, f); return; }
          try { await obrasApi.definirContrato(obra.idObra, f); message.success('Contrato registrado.'); setFechando(null); carregar(); }
          catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
        }} />
      <ObraModal obra={editando ? obra : null} onFechar={() => setEditando(false)}
        excedenteLancado={!!cobranca?.adicionais.some(a => a.tipo === 'METRO_EXCEDENTE' && (a.situacao === 'PENDENTE' || a.situacao === 'APROVADO'))}
        onSalva={() => { setEditando(false); carregar(); setVersao(v => v + 1); setVersaoCobranca(v => v + 1); }} />
    </>
  );
};

const ListaObras: React.FC<{ onAbrir: (id: number) => void; novaPara?: { idCliente: number; cliente: string; idPoco?: number | null } | null; pedido?: number }> = ({ onAbrir, novaPara, pedido }) => {
  const paginacao = usePaginacao();
  const tamanhoTabela = useTamanhoTabela();
  const [obras, setObras] = useState<Obra[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [situacao, setSituacao] = useState<SituacaoObra | 'TODAS'>('TODAS');
  const [busca, setBusca] = useState('');
  const [nova, setNova] = useState(false);
  const [orcamento, setOrcamento] = useState(false);
  // pedido da ficha do cliente ou do poço: abre a obra nova já com eles
  useEffect(() => { if (novaPara) setNova(true); }, [pedido]); // eslint-disable-line react-hooks/exhaustive-deps
  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setObras(await obrasApi.obras({ busca })); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setCarregando(false); }
  }, [busca]);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);
  const c = contarObras(obras);
  const visiveis = obras.filter(o => situacao === 'TODAS' || o.situacao === situacao);
  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <BarraFiltros
        filtros={<>
          <Input allowClear placeholder="Cliente, título, poço, cidade ou nº da obra" style={{ width: 300 }} value={busca} onChange={e => setBusca(e.target.value)} />
          <Segmented value={situacao} onChange={v => setSituacao(v as typeof situacao)}
            options={[
              { value: 'TODAS', label: `Todas (${obras.length})` },
              ...(['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA', 'CANCELADA'] as SituacaoObra[])
                .filter(s => s !== 'CANCELADA' || c.CANCELADA)
                .map(s => ({
                  value: s,
                  label: <span style={s === 'AGUARDANDO_SINAL' && c[s] ? { color: '#d48806' } : undefined}>{SITUACOES_OBRA[s].texto} ({c[s]})</span>,
                })),
            ]} />
        </>}
        acoes={<>
          <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
          <Button icon={<PlusOutlined />} onClick={() => setNova(true)}>Nova obra</Button>
          <Button type="primary" icon={<CalculatorOutlined />} onClick={() => setOrcamento(true)}>Orçamento rápido</Button>
        </>} />
      <Card size="small" title={`${visiveis.length} obra(s)${situacao === 'TODAS' ? '' : ` · ${SITUACOES_OBRA[situacao].texto.toLowerCase()}`}`}>
        <Table<Obra>
          size={tamanhoTabela} rowKey="idObra" loading={carregando} dataSource={visiveis} pagination={paginacao}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma obra ainda" /> }}
          onRow={o => ({ onClick: () => onAbrir(o.idObra), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Nº', dataIndex: 'idObra', width: 60, render: (v: number) => <Text type="secondary">{v}</Text> },
            {
              // o operador procura pelo cliente e pelo lugar ("o poço do bairro X, na cidade Y, do cliente Z")
              title: 'Cliente e local', render: (_, o) => (
                <div style={{ lineHeight: 1.4 }}>
                  <Text strong style={{ fontSize: 14 }}>{o.cliente || 'Sem cliente'}</Text>
                  {!o.idCliente && <Tag style={{ marginLeft: 6 }}>outra empresa</Tag>}
                  <div>
                    <EnvironmentOutlined style={{ color: '#8c8c8c', marginRight: 4 }} />
                    <Text>{[o.poco, localDaObra(o)].filter(Boolean).join(' · ') || <Text type="secondary">local ainda não informado</Text>}</Text>
                  </div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {o.titulo || o.servicos.map(s => SERVICOS[s]).join(' + ')}{o.metrosPrevistos ? ` · ${o.metrosPrevistos} m` : ''}
                  </Text>
                </div>
              ),
            },
            { title: 'Contratado', width: 120, align: 'right', render: (_, o) => brl(o.valorContratado) },
            { title: 'Datas', width: 150, render: (_, o) => <Text style={{ fontSize: 12 }}>{o.dataTermino ? `concluída ${dataBr(o.dataTermino)}` : o.dataInicio ? `iniciada ${dataBr(o.dataInicio)}` : `prevista ${dataBr(o.dataPrevisao)}`}</Text> },
            { title: 'Situação', width: 150, render: (_, o) => <Tag color={SITUACOES_OBRA[o.situacao].cor}>{SITUACOES_OBRA[o.situacao].texto}</Tag> },
          ]}
        />
      </Card>
      <ObraModal obra={nova ? 'nova' : null} inicial={novaPara} onFechar={() => setNova(false)} onSalva={o => { setNova(false); onAbrir(o.idObra); }} />
      <OrcamentoRapido aberto={orcamento} onFechar={() => setOrcamento(false)} />
    </Space>
  );
};

const ObrasAba: React.FC = () => {
  const nav = useNavPocos();
  const [vista, setVista] = useState<VistaObras>(nav.vista || 'OBRAS');
  const [aberta, setAberta] = useState<number | null>(nav.abrirObra ?? null);
  const [parte, setParte] = useState(nav.parteObra);
  // pedidos vindos do mapa ou da ficha do cliente ("abrir obra", "ficha do poço", "ficha do cliente")
  useEffect(() => {
    if (nav.aba !== 'obras' || !nav.vista) return;
    setVista(nav.vista);
    setAberta(nav.abrirObra ?? null);
    setParte(nav.parteObra);
  }, [nav.pedido]);   // eslint-disable-line react-hooks/exhaustive-deps
  // largura limitada e centralizada (margem dos dois lados): em tela larga as linhas e os quadros não esticam
  return (
    <AreaPocos>
      {aberta
        ? <ObraAberta key={`${aberta}-${nav.pedido}`} idObra={aberta} parte={parte} onVoltar={() => setAberta(null)} />
        : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {vista === 'OBRAS' && <ListaObras onAbrir={setAberta} novaPara={nav.novaObra ?? null} pedido={nav.pedido} />}
            {vista === 'RECEBER' && <AReceberObras />}
            {vista === 'MATERIAIS' && <CadastroMateriais />}
          </Space>
        )}
    </AreaPocos>
  );
};

export default ObrasAba;
