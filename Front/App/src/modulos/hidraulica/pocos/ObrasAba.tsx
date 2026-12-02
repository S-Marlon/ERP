// Obras de poços › Obras e poços (etapa 1): a lista de obras por situação, a obra nova (cliente de poço, poço já
// cadastrado, novo ou criado ao concluir a perfuração), a obra aberta com a situação e o relatório técnico gravando nela,
// a ficha dos poços e os clientes de poço. "Ver no mapa" leva à aba do mapa (etapa 2) já no ponto.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Col, Descriptions, Dropdown, Empty, Flex, Form, Input, Modal, Row, Segmented, Select, Space, Statistic, Steps, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import {
  AimOutlined, ArrowRightOutlined, CalculatorOutlined, CalendarOutlined, CheckCircleOutlined, EditOutlined, EnvironmentOutlined, PlusOutlined, ReloadOutlined,
  ColumnHeightOutlined, MoreOutlined, ThunderboltOutlined, ToolOutlined, UserOutlined,
} from '@ant-design/icons';
import { EtapaForm, etapasDoFormObra, faltaObrigatorio, NivelEtapa } from './etapasFormObra';
import { contaMetragem } from './contaSaldoObra';
import { avisoMetroExcedente, FASES_OBRA, localDaObra, metragemDaObra, ParteNaObra, partesDaObra, pendenciasFora, separarPassagens } from './navegacaoObra';
import {
  centralApi, cobrancaApi, CobrancaObra as CobrancaResumo, ConjuntoForm, ContratoCentral, contarObras, dataBr, FechamentoContrato, foneBr, GRAVIDADES, Obra, ObraForm, obrasApi, Poco, PocoForm, Servico, SERVICOS, SituacaoObra, SITUACOES_OBRA,
} from './obrasApi';
import RelatorioPocoPage from './RelatorioPocoPage';
import { CampoCep, CampoUf } from '../../../shared/formularios/Campos';
import { ClientePocoModal, ListaClientes } from './ClientesPoco';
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
import { DocumentosDaObra } from './DocumentosObra';
import { lerGpsTexto, textoRaio } from './mapaRegional';
import { abrirFichaCliente, abrirFichaPoco, agendarObra, ParteObra, useNavPocos, useNivelPocos, verNoMapa, VistaObras } from './navPocos';
import { DestinoPasso, parteDaSituacao, proximoPasso, rotuloDestino } from './proximoPasso';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';

const { Text, Paragraph } = Typography;
const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const ORDEM: SituacaoObra[] = ['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA'];
/** Largura máxima da área de obras (em monitor largo o resto vira margem dos dois lados). */
const LARGURA_MAXIMA = 1360;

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

const PocoModal: React.FC<{ poco: Poco | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ poco, onFechar, onSalvo }) => {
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

/** Um campo do formulário: o rótulo em cima, o campo e, embaixo, a explicação curta (fora do formulário: recriar a cada
 *  render tiraria o foco dos campos). */
const CampoForm: React.FC<{ rotulo: string; obrigatorio?: boolean; ajuda?: React.ReactNode; children: React.ReactNode }> = ({ rotulo, obrigatorio, ajuda, children }) => (
  <div>
    <div style={{ marginBottom: 4 }}><Text strong style={{ fontSize: 13 }}>{rotulo}</Text>{obrigatorio && <Text type="danger"> *</Text>}</div>
    {children}
    {ajuda && <div style={{ marginTop: 4 }}><Text type="secondary" style={{ fontSize: 12 }}>{ajuda}</Text></div>}
  </div>
);
const COR_NIVEL: Record<NivelEtapa, string> = { 'obrigatório': 'red', recomendado: 'blue', opcional: 'default' };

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
      return;
    }
    setF({ ...obra });
    setCliente({ id: obra.idCliente, nome: obra.cliente });
    setModoPoco(obra.idPoco ? 'EXISTENTE' : 'DEPOIS');
    setPerfurado(Number(obra.relatorio?.profundidade) || null);
  }, [obra]);
  useEffect(() => { if (obra) obrasApi.pocos({ idProprietario: cliente?.id ?? null }).then(setPocos).catch(() => setPocos([])); }, [obra, cliente]);
  const mudar = (x: Partial<ObraForm>) => setF(a => ({ ...a, ...x }));
  const etapas = etapasDoFormObra({
    f, cliente: cliente?.nome ?? null, servicos: SERVICOS, modoPoco,
    nomePoco: pocos.find(x => x.idPoco === f.idPoco)?.identificacao ?? null, novoPocoNome: novoPoco.identificacao || null,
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
      const dados = { ...f, idCliente: cliente?.id ?? null, idPoco: modoPoco === 'EXISTENTE' ? f.idPoco : null };
      const r = obra === 'nova'
        ? await obrasApi.criarObra(modoPoco === 'NOVO' ? { ...dados, novoPoco: novoPoco } : dados)
        : await obrasApi.salvarObra((obra as Obra).idObra, dados);
      // metros perfurados mudados aqui vão para o relatório técnico (a profundidade medida)
      const existente = obra !== 'nova' ? (obra as Obra) : null;
      if (existente && perfurado !== (Number(existente.relatorio?.profundidade) || null)) {
        await obrasApi.salvarRelatorio(existente.idObra, { ...(existente.relatorio || {}), profundidade: perfurado });
      }
      message.success(obra === 'nova' ? `Obra ${r.idObra} criada.` : 'Obra salva.');
      onSalva(r);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setSalvando(false); }
  };
  /** GPS do poço escolhido (ou do poço novo) para estimar a profundidade pelos poços da região. */
  const gpsDaObra = () => {
    if (modoPoco === 'NOVO') return lerGpsTexto(novoPoco.gps);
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
        <CampoForm rotulo="Cliente" obrigatorio ajuda="Cliente de poço do módulo (separado do cadastro de clientes da loja). Não achou? Cadastre na mesma janela.">
          <Button size="large" block icon={<UserOutlined />} onClick={() => setEscolhendo(true)} type={cliente ? 'default' : 'primary'} ghost={!cliente}
            danger={tentou && !cliente} style={{ justifyContent: 'flex-start' }}>
            {cliente?.nome || 'Escolher o cliente (ou cadastrar)'}
          </Button>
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
        <CampoForm rotulo="Como ligar o poço">
          <Segmented block value={modoPoco} onChange={v => setModoPoco(v as typeof modoPoco)} options={[
            { value: 'EXISTENTE', label: `Já cadastrado${pocos.length ? ` (${pocos.length})` : ''}` },
            ...(obra === 'nova' ? [{ value: 'NOVO', label: 'Cadastrar agora' }] : []),
            { value: 'DEPOIS', label: 'Criar ao concluir' },
          ]} />
        </CampoForm>
        {modoPoco === 'EXISTENTE' && (
          <CampoForm rotulo="Poço" ajuda={cliente ? 'Os poços deste cliente.' : 'Escolha o cliente primeiro para ver os poços dele.'}>
            <Select style={{ width: '100%' }} showSearch optionFilterProp="label" placeholder="Escolha o poço"
              value={f.idPoco ?? undefined} onChange={idPoco => mudar({ idPoco })}
              options={pocos.map(p => ({ value: p.idPoco, label: `${p.identificacao}${p.cidade ? ` · ${p.cidade}` : ''}${p.profundidadeM ? ` · ${p.profundidadeM} m` : ''}` }))} />
          </CampoForm>
        )}
        {modoPoco === 'NOVO' && (
          <>
            <CampoForm rotulo="Identificação do poço" ajuda='Vazio = "Poço de <cliente>" (o 2º poço do mesmo cliente vira #2).'>
              <Input value={novoPoco.identificacao || ''} onChange={e => setNovoPoco(p => ({ ...p, identificacao: e.target.value }))} placeholder="Ex.: Poço do sítio" />
            </CampoForm>
            <CamposLocal p={novoPoco} mudar={x => setNovoPoco(p => ({ ...p, ...x }))} />
          </>
        )}
        {modoPoco === 'DEPOIS' && (
          <Alert type="info" showIcon message="O poço é criado ao concluir a obra" description="Na perfuração, ao concluir, o sistema cria o poço com a profundidade, a vazão e o GPS que o relatório técnico mediu." />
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
          <Steps orientation="vertical" size="small" current={atual} onChange={setAtual}
            items={etapas.map((e, i) => ({
              title: <Text strong={i === atual}>{e.titulo}</Text>,
              status: i === atual ? 'process' : e.completa ? 'finish' : tentou && e.nivel === 'obrigatório' ? 'error' : 'wait',
              description: (
                <div style={{ paddingBottom: 6 }}>
                  <Tag color={COR_NIVEL[e.nivel]} style={{ margin: 0, fontSize: 11 }}>{e.nivel}</Tag>
                  {e.resumo && <div><Text type="secondary" style={{ fontSize: 12 }}>{e.resumo}</Text></div>}
                </div>
              ),
            }))} />
        </Col>
        {/* a etapa atual: para que serve e os campos */}
        <Col xs={24} md={16}>
          <div style={{ minHeight: 360 }}>
            <Flex align="center" gap={8}>
              <Text strong style={{ fontSize: 16 }}>{atual + 1}. {etapa.titulo}</Text>
              <Tag color={COR_NIVEL[etapa.nivel]} style={{ margin: 0 }}>{etapa.nivel}</Tag>
            </Flex>
            <Paragraph type="secondary" style={{ marginTop: 4, marginBottom: 16 }}>{etapa.ajuda}</Paragraph>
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
    else if (d === 'CLIENTE') abrirFichaCliente(obra.idCliente);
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
  const corGravidade = (g: ParteNaObra['gravidade']) => (g === 'ALTA' ? '#ff4d4f' : g === 'MEDIA' ? '#fa8c16' : '#8c8c8c');
  const botaoParte = (p: ParteNaObra) => {
    const ativa = parte === p.parte;
    const dica = `${p.dica}${p.estado === 'AGORA' ? ' · É o trabalho desta etapa.' : p.estado === 'DEPOIS' ? ' · É de uma etapa mais adiante (dá para adiantar).' : ''}${p.pendencias ? ` · ${p.pendencias} pendência(s).` : ''}`;
    return (
      <Tooltip key={p.parte} title={dica}>
        <Badge count={p.pendencias} size="small" color={corGravidade(p.gravidade)} offset={[-6, 4]} style={{ display: 'block' }}>
          <Button block type={ativa ? 'primary' : 'default'} onClick={() => setParte(p.parte)}
            icon={p.estado === 'AGORA' ? <ArrowRightOutlined /> : undefined}
            style={{ justifyContent: 'flex-start', ...(!ativa ? (p.estado === 'AGORA' ? { borderColor: '#1677ff', color: '#1677ff', fontWeight: 600 }
              : p.estado === 'DEPOIS' ? { borderStyle: 'dashed', color: '#8c8c8c' } : {}) : {}) }}>
            {p.titulo}
          </Button>
        </Badge>
      </Tooltip>
    );
  };
  return (
    <Space direction="vertical" size={0} style={{ width: '100%' }}>
      {/* cabeçalho em duas colunas: à esquerda quem/onde, a etapa e o próximo passo; à direita valores e datas */}
      <Row gutter={[12, 12]} style={{ marginBottom: 8 }}>
        <Col xs={24} xl={16}>
          <Card size="small" style={{ height: '100%' }}>
            <Flex justify="space-between" wrap gap={12} align="start">
              <div style={{ minWidth: 0, flex: 1 }}>
                <Space size={8} wrap align="center">
                  <Text type="secondary" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>Obra nº {obra.idObra}</Text>
                  <Tag color={SITUACOES_OBRA[obra.situacao].cor} style={{ margin: 0 }}>{SITUACOES_OBRA[obra.situacao].texto}</Tag>
                </Space>
                {/* o operador pensa no cliente e no lugar: "o poço do bairro X, na cidade Y, do cliente Z" */}
                <div style={{ marginTop: 2 }}>
                  <Badge dot={fora.cliente > 0} offset={[6, 4]}>
                    <Tooltip title={fora.cliente ? 'Falta dado no cadastro do cliente' : 'Ficha do cliente'}>
                      <a onClick={() => abrirFichaCliente(obra.idCliente)} style={{ fontSize: 18, fontWeight: 600, color: 'inherit' }}>{obra.cliente}</a>
                    </Tooltip>
                  </Badge>
                  {obra.telefone && <Text type="secondary" style={{ marginLeft: 10 }}>{foneBr(obra.telefone)}</Text>}
                </div>
                <Flex gap={6} wrap align="center" style={{ marginTop: 2 }}>
                  <EnvironmentOutlined style={{ color: '#8c8c8c' }} />
                  {obra.idPoco
                    ? <Badge dot={fora.poco > 0} offset={[4, 2]}><Tooltip title={fora.poco ? 'Falta dado na ficha do poço' : 'Ficha do poço'}><a onClick={() => abrirFichaPoco(obra.idPoco!)}>{obra.poco}</a></Tooltip></Badge>
                    : <Text type="secondary">poço: criado ao concluir</Text>}
                  {localDaObra(obra) && <Text>· {localDaObra(obra)}</Text>}
                </Flex>
                <div style={{ marginTop: 6 }}>
                  {obra.servicos.map(s => <Tag key={s} style={{ marginInlineEnd: 4 }}>{SERVICOS[s]}</Tag>)}
                  {obra.titulo && <Text type="secondary" style={{ fontSize: 12 }}>{obra.titulo}</Text>}
                </div>
              </div>
              <Space wrap>
                {avancar && <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => passar(avancar)}>{SITUACOES_OBRA[avancar].acao}</Button>}
                <Dropdown trigger={['click']} menu={{
                  items: [
                    ...outrasPassagens.map(s => ({ key: s, label: SITUACOES_OBRA[s].acao, danger: s === 'CANCELADA', onClick: () => passar(s) })),
                    ...(outrasPassagens.length ? [{ type: 'divider' as const }] : []),
                    { key: 'agendar', icon: <CalendarOutlined />, label: 'Agendar', disabled: cancelada, onClick: () => agendarObra(obra.idObra) },
                    { key: 'mapa', icon: <EnvironmentOutlined />, label: obra.latitude === null ? 'Ver no mapa (o poço não tem GPS)' : 'Ver no mapa',
                      disabled: obra.latitude === null || obra.longitude === null, onClick: () => verNoMapa(obra.latitude!, obra.longitude!, obra.idPoco ?? undefined) },
                  ],
                }}>
                  <Button icon={<MoreOutlined />}>Mais</Button>
                </Dropdown>
              </Space>
            </Flex>
            {cancelada
              ? <Alert type="warning" showIcon style={{ marginTop: 10 }} message="Obra cancelada. Para retomar, use Mais › Voltar para orçamento." />
              : <Steps size="small" style={{ marginTop: 12 }} current={indice} items={ORDEM.map(s => ({ title: SITUACOES_OBRA[s].texto }))} />}
            {/* próximo passo logo abaixo da etapa: o que fazer agora e o que mais falta */}
            {!cancelada && (
              <div style={{
                marginTop: 10, padding: '8px 12px', borderRadius: 6,
                background: passo.destino ? '#e6f4ff' : '#f6ffed', border: `1px solid ${passo.destino ? '#91caff' : '#b7eb8f'}`,
              }}>
                <Flex justify="space-between" align="center" wrap gap={8}>
                  <span>
                    {passo.destino ? <ArrowRightOutlined style={{ color: '#1677ff' }} /> : <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    <Text strong style={{ marginLeft: 6 }}>Próximo passo:</Text> {passo.texto}
                  </span>
                  {passo.destino && passo.botao && <Button size="small" type="primary" onClick={() => irPara(passo.destino!)}>{passo.botao}</Button>}
                </Flex>
                {outras.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <Text type="secondary" style={{ fontSize: 12, marginRight: 6 }}>Também falta:</Text>
                    {outras.map((p, i) => (
                      <Tooltip key={i} title={`Abrir ${rotuloDestino(p.acao).toLowerCase()}`}>
                        <Tag color={GRAVIDADES[p.gravidade]} style={{ cursor: 'pointer', marginBottom: 3, whiteSpace: 'normal' }} onClick={() => irPara(p.acao)}>{p.texto}</Tag>
                      </Tooltip>
                    ))}
                  </div>
                )}
              </div>
            )}
            {/* conferência da metragem: contrato, relatório, ficha do poço e etapas de perfuração */}
            {!cancelada && (
              <div style={{ marginTop: 10 }}>
                <ConferenciaPoco idPoco={obra.idPoco} contratadoM={obra.metrosPrevistos} relatorioM={Number(obra.relatorio?.profundidade) || null}
                  excedenteCobrado={!metragem.naoCobrado} onCobrarExcedente={() => setParte('COBRANCA')} onCorrigido={carregar} versao={versao + versaoCobranca} />
              </div>
            )}
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card size="small" style={{ height: '100%' }} title="Valores e datas"
            extra={<Badge count={fora.dados} size="small"><Button size="small" icon={<EditOutlined />} onClick={() => setEditando(true)}>Dados da obra</Button></Badge>}>
            <Descriptions size="small" column={1} colon={false} styles={{ label: { width: 110, color: '#8c8c8c' } }} items={[
              { key: 'v', label: 'Contratado', children: <>{brl(obra.valorContratado)}{obra.metrosPrevistos ? <Text type="secondary" style={{ fontSize: 12 }}> · {obra.metrosPrevistos} m</Text> : null}</> },
              // metros perfurados além do contratado (relatório técnico): o excedente precisa virar adicional cobrado
              ...(metragem.excedente > 0 ? [{
                key: 'pf', label: 'Perfurado', children: (
                  <Space direction="vertical" size={0}>
                    <Text>{metragem.perfurados} m <Text type="warning">(+{metragem.excedente} m)</Text></Text>
                    {metragem.naoCobrado && (
                      <Tooltip title={excedenteRuim || (obra.valorMetroExcedente ? 'Lance o adicional sugerido em Sinal e cobrança.' : 'Informe o preço do metro excedente em Dados da obra para o sistema calcular.')}>
                        <a onClick={() => (excedenteRuim || !obra.valorMetroExcedente ? setEditando(true) : setParte('COBRANCA'))}>
                          <Tag color="red" style={{ margin: 0 }}>excedente não cobrado</Tag>
                        </a>
                      </Tooltip>
                    )}
                  </Space>
                ),
              }] : []),
              ...(obra.valorMetroExcedente ? [{
                key: 'ex', label: 'Metro excedente', children: excedenteRuim
                  ? <Tooltip title={excedenteRuim}><a onClick={() => setEditando(true)}><Text type="danger">{brl(obra.valorMetroExcedente)}/m</Text> <Tag color="red" style={{ margin: 0 }}>conferir</Tag></a></Tooltip>
                  : `${brl(obra.valorMetroExcedente)}/m`,
              }] : []),
              ...(resumo && (resumo.adicionaisAprovados || resumo.adicionaisPendentes) ? [{
                key: 'tf', label: 'Valor final', children: (
                  <Space direction="vertical" size={0}>
                    <Text strong>{brl(resumo.total)}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {resumo.adicionaisAprovados ? `+ ${brl(resumo.adicionaisAprovados)} adicionais` : ''}
                      {resumo.adicionaisPendentes ? `${resumo.adicionaisAprovados ? ' · ' : ''}${brl(resumo.adicionaisPendentes)} aguardando aprovação` : ''}
                    </Text>
                  </Space>
                ),
              }] : []),
              ...(resumo && resumo.total > 0 ? [{
                key: 'rc', label: 'Recebido', children: <>{brl(resumo.recebido)} {resumo.aReceber > 0.004 ? <Text type="secondary" style={{ fontSize: 12 }}>· falta {brl(resumo.aReceber)}</Text> : <Tag color="green" style={{ margin: 0 }}>quitado</Tag>}</>,
              }] : []),
              ...(obra.valorSinal ? [{ key: 's', label: 'Sinal', children: <>{brl(obra.valorSinal)} <Text type="secondary" style={{ fontSize: 12 }}>{obra.sinalQuando === 'ANTES' ? 'antes do início' : 'no ato'}</Text></> }] : []),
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
                        <Tag color={obra.formaContrato === 'ESCRITO' ? 'green' : 'orange'} style={{ margin: 0 }}>{obra.formaContrato === 'ESCRITO' ? 'escrito' : 'informal'}</Tag>
                        {obra.fechadoEm ? ` ${dataBr(obra.fechadoEm)}` : ''}
                      </a>
                    </Tooltip>
                  : obra.situacao === 'ORCAMENTO' || cancelada ? '—' : <a onClick={() => setFechando({})}>registrar</a>,
              },
            ]} />
          </Card>
        </Col>
      </Row>
      {/* partes da obra numa coluna à esquerda, por fase: a da etapa (seta azul), com pendência (número) e para depois
          (tracejada); o conteúdo da parte fica à direita, sem esticar pela largura toda */}
      <Row gutter={[12, 12]} align="top">
        <Col xs={24} lg={6} xxl={5}>
          <Card size="small" title="Partes da obra" style={{ position: 'sticky', top: 8 }}
            extra={<Button size="small" type="link" onClick={onVoltar} style={{ padding: 0 }}>Voltar às obras</Button>}>
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {FASES_OBRA.map(f => (
                <div key={f.fase}>
                  <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>{f.titulo}</Text>
                  <Space direction="vertical" size={6} style={{ width: '100%', marginTop: 4 }}>{partes.filter(p => p.fase === f.fase).map(botaoParte)}</Space>
                </div>
              ))}
              <Text type="secondary" style={{ fontSize: 11 }}>
                <ArrowRightOutlined style={{ color: '#1677ff' }} /> desta etapa · <Badge color="#fa8c16" /> com pendência · <span style={{ borderBottom: '1px dashed #8c8c8c' }}>tracejado</span> = para depois
              </Text>
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={18} xxl={19}>
            {parte === 'RELATORIO'
              ? (
                <div>
                  <RelatorioPocoPage key={versao} titulo={`Relatório técnico · obra ${obra.idObra}`} onVoltar={onVoltar}
                    obra={{ idObra: obra.idObra, dados: obra.relatorio || {}, salvar: dados => obrasApi.salvarRelatorio(obra.idObra, dados) }} />
                </div>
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
        </Col>
      </Row>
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
    </Space>
  );
};

const ListaObras: React.FC<{ onAbrir: (id: number) => void; novaPara?: { idCliente: number; cliente: string; idPoco?: number | null } | null; pedido?: number }> = ({ onAbrir, novaPara, pedido }) => {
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
      <Row gutter={[12, 12]}>
        {(['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA'] as SituacaoObra[]).map(s => (
          <Col xs={12} md={6} key={s}>
            <Card size="small" hoverable onClick={() => setSituacao(situacao === s ? 'TODAS' : s)} style={situacao === s ? { borderColor: '#1677ff' } : undefined}>
              <Statistic title={SITUACOES_OBRA[s].texto} value={c[s]} valueStyle={s === 'AGUARDANDO_SINAL' && c[s] ? { color: '#d48806' } : undefined} />
            </Card>
          </Col>
        ))}
      </Row>
      <Card size="small"
        title={<Input allowClear placeholder="Cliente, título, poço, cidade ou nº da obra" style={{ width: 320 }} value={busca} onChange={e => setBusca(e.target.value)} />}
        extra={<Space>
          <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
          <Button icon={<PlusOutlined />} onClick={() => setNova(true)}>Nova obra</Button>
          <Button type="primary" icon={<CalculatorOutlined />} onClick={() => setOrcamento(true)}>Orçamento rápido</Button>
        </Space>}>
        <Table<Obra>
          size="small" rowKey="idObra" loading={carregando} dataSource={visiveis} pagination={{ pageSize: 50, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhuma obra ainda" /> }}
          onRow={o => ({ onClick: () => onAbrir(o.idObra), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Nº', dataIndex: 'idObra', width: 60, render: (v: number) => <Text type="secondary">{v}</Text> },
            {
              // o operador procura pelo cliente e pelo lugar ("o poço do bairro X, na cidade Y, do cliente Z")
              title: 'Cliente e local', render: (_, o) => (
                <div style={{ lineHeight: 1.4 }}>
                  <Text strong style={{ fontSize: 14 }}>{o.cliente}</Text>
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

const ListaPocos: React.FC<{ abrir?: number; pedido?: number }> = ({ abrir, pedido }) => {
  const [pocos, setPocos] = useState<Poco[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<Poco | 'novo' | null>(null);
  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setPocos(await obrasApi.pocos({ busca })); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setCarregando(false); }
  }, [busca]);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);
  useEffect(() => {
    if (!abrir) return;
    const achado = pocos.find(p => p.idPoco === abrir);
    if (achado) setEditando(achado);
    else obrasApi.pocos({}).then(l => { const p = l.find(x => x.idPoco === abrir); if (p) setEditando(p); }).catch(() => undefined);
  }, [abrir, pedido]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card size="small"
      title={<Input allowClear placeholder="Identificação, cidade, endereço ou proprietário" style={{ width: 320 }} value={busca} onChange={e => setBusca(e.target.value)} />}
      extra={<Space>
        <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditando('novo')}>Novo poço</Button>
      </Space>}>
      <Table<Poco>
        size="small" rowKey="idPoco" loading={carregando} dataSource={pocos} pagination={{ pageSize: 50, hideOnSinglePage: true }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum poço ainda: eles nascem das obras de perfuração ou cadastre os que vocês atendem" /> }}
        onRow={p => ({ onClick: () => abrirFichaPoco(p.idPoco), style: { cursor: 'pointer' } })}
        columns={[
          {
            title: 'Poço', render: (_, p) => (
              <div style={{ lineHeight: 1.35 }}>
                <Text strong><AimOutlined /> {p.identificacao}</Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>{[p.proprietario, p.cidade && `${p.cidade}${p.uf ? `/${p.uf}` : ''}`].filter(Boolean).join(' · ')}</Text></div>
              </div>
            ),
          },
          { title: 'Profundidade', width: 110, align: 'right', render: (_, p) => (p.profundidadeM ? `${p.profundidadeM} m` : '—') },
          { title: 'Vazão', width: 110, align: 'right', render: (_, p) => (p.vazaoLh ? `${Number(p.vazaoLh).toLocaleString('pt-BR')} L/h` : '—') },
          { title: 'NE / ND', width: 110, align: 'right', render: (_, p) => (p.nivelEstaticoM || p.nivelDinamicoM ? `${p.nivelEstaticoM ?? '—'} / ${p.nivelDinamicoM ?? '—'} m` : '—') },
          {
            title: 'Mapa', width: 70, align: 'center', render: (_, p) => (p.latitude !== null && p.longitude !== null
              ? <Tooltip title={`Ver no mapa (${p.latitude}, ${p.longitude})`}>
                  <Button size="small" type="text" icon={<EnvironmentOutlined style={{ color: '#389e0d' }} />}
                    onClick={e => { e.stopPropagation(); verNoMapa(p.latitude!, p.longitude!, p.idPoco); }} />
                </Tooltip>
              : <Tooltip title="Sem GPS"><Text type="secondary">—</Text></Tooltip>),
          },
          { title: 'Perfurado por', width: 130, render: (_, p) => (p.perfuradoPor === 'NOS' ? <Tag color="blue">nós</Tag> : p.perfuradoPor === 'TERCEIRO' ? <Tag>{p.perfuradoPorNome || 'terceiro'}</Tag> : <Tag>não sei</Tag>) },
          { title: 'Obras', dataIndex: 'obras', width: 70, align: 'center' },
          { title: 'Situação', width: 100, render: (_, p) => <Tag color={p.situacao === 'ATIVO' ? 'green' : 'default'}>{p.situacao === 'ATIVO' ? 'Ativo' : p.situacao === 'SECO' ? 'Seco' : 'Desativado'}</Tag> },
        ]}
      />
      <PocoModal poco={editando} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); carregar(); }} />
    </Card>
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
    <div style={{ maxWidth: LARGURA_MAXIMA, margin: '0 auto', padding: '0 16px' }}>
      {aberta
        ? <ObraAberta key={`${aberta}-${nav.pedido}`} idObra={aberta} parte={parte} onVoltar={() => setAberta(null)} />
        : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {vista === 'OBRAS' && <ListaObras onAbrir={setAberta} novaPara={nav.novaObra ?? null} pedido={nav.pedido} />}
            {vista === 'POCOS' && <ListaPocos abrir={nav.abrirPoco} pedido={nav.pedido} />}
            {vista === 'CLIENTES' && <ListaClientes abrir={nav.abrirCliente} pedido={nav.pedido} />}
            {vista === 'RECEBER' && <AReceberObras />}
            {vista === 'MATERIAIS' && <CadastroMateriais />}
          </Space>
        )}
    </div>
  );
};

export default ObrasAba;
