// Módulo Poços (HIDRAULICA_POCOS, sem banco): formulário por seções, rascunho automático no navegador, modelos de
// impressão (completo, cobrança, teste de vazão, garantia, em branco) com pré-visualização e arquivo XML para guardar/reabrir.
import React, { useState } from 'react';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { AutoComplete, Button, Card, Checkbox, Col, DatePicker, Descriptions, Drawer, Dropdown, Flex, Form, Input, Row, Segmented, Select, Space, Statistic, Switch, Tag, Tooltip, Typography, Upload, theme } from 'antd';
import {
  ArrowLeftOutlined, BuildOutlined, MoreOutlined, DashboardOutlined, DeleteOutlined, DollarOutlined, DownloadOutlined, ExperimentOutlined, EyeOutlined,
  FileAddOutlined, LineChartOutlined, PlusOutlined, PrinterOutlined, SettingOutlined, UnorderedListOutlined, UploadOutlined, UserOutlined,
} from '@ant-design/icons';
import { RelatorioDaObra, useRelatorioPoco } from './useRelatorioPoco';
import {
  brl, calcularFinanceiro, dataGarantia, FORMAS_PAGAMENTO, novaChave, progresso, resumoTeste, SecaoId, TEXTO_GARANTIA_PADRAO,
} from './relatorioPoco';
import { MODELOS, ModeloId } from './templatesPoco';
import { GRUPOS_OCORRENCIA, GrupoOcorrencia, itensDosGrupos } from './ocorrencias';
import { CAMADAS_GEOLOGICAS, resumoEstrutura, revestimentosDe, svgPerfil, temEstrutura, TIPOS_REVESTIMENTO } from './estruturaPoco';
import { CampoMaterial, useCatalogoMateriais } from './CampoMaterial';
import { barrasDoTrecho, caboSugerido, corDoMaterial, diametroEmNumero, qtdDoRevestimento, textoBarras } from './materiaisPoco';
import { LancarMateriais } from './LancarMateriais';
import { BarraAcoes, ItemLista, ListaEtapas, TituloSecao } from './uiPocos';
import { conferirConjunto, conjuntoDoRelatorio, LUVAS, svgConjunto } from './desenhoConjunto';
import type { MaterialPoco } from './obrasApi';
import { CampoGps } from './CampoGps';
import { CampoEquipe, CampoResponsavel } from './CampoEquipe';
import { derivadosDaObra, ocorrenciasPorParte, partesDaObra } from './formularioObra';
import { preencherVazios } from './mapaRegional';
import { formatarCep, mascaraCep, mascaraCnpj, mascaraCpfCnpj, mascaraTelefone, UFS } from '../../../shared/formularios/documentos';
import { abrirFichaCliente } from './navPocos';
import { CampoDinheiro, CampoNumero } from '../../../shared/formularios/CamposNumero';
import { FORMATOS_DATA } from '../../../shared/formularios/numeros';

const { Title, Text } = Typography;
const { TextArea } = Input;

const UNIDADES = [{ value: '"', label: 'pol' }, { value: 'mm', label: 'mm' }];
const SOLOS = ['Arenoso', 'Argiloso', 'Silte (caxeta)', 'Rocha alterada', 'Rocha sã (cristalino)', 'Sedimentar (misto)'];
const ROTULO_CURTO: Record<ModeloId, string> = { completo: 'Completo', cobranca: 'Cobrança', vazao: 'Teste de vazão', garantia: 'Garantia', branco: 'Em branco' };

/** Seções do relatório na lista da esquerda: nome e para que servem (padrão das telas do módulo). */
const INFO_SECOES: Record<string, { titulo: string; ajuda: string }> = {
  cliente: { titulo: 'Cliente', ajuda: 'Quem é o dono do poço e onde ele fica. Na obra, vem do cadastro do cliente e do local da obra.' },
  dadosPoco: { titulo: 'Dados do poço', ajuda: 'Localização, profundidade, vazão e níveis medidos. Ao concluir a obra, viram a ficha do poço.' },
  perfuracao: { titulo: 'Perfuração e revestimento', ajuda: 'As etapas de perfuração (de, até e diâmetro), o revestimento e o perfil geológico.' },
  limpeza: { titulo: 'Limpeza e desenvolvimento', ajuda: 'A limpeza feita na obra (antes de concluir): quando, como, quanto tempo e a vazão no air-lift.' },
  diagnostico: { titulo: 'Diagnóstico técnico', ajuda: 'O que foi encontrado e as ocorrências da obra.' },
  bombeamento: { titulo: 'Bombeamento', ajuda: 'A bomba instalada: motor, cabo, tubulação e profundidade.' },
  testeVazao: { titulo: 'Teste de vazão', ajuda: 'As leituras do bombeamento e da recuperação, e a vazão estabilizada.' },
  financeiro: { titulo: 'Financeiro', ajuda: 'Valores e pagamento que saem no relatório de cobrança.' },
  empresa: { titulo: 'Empresa e garantia', ajuda: 'Dados da empresa no cabeçalho, chave PIX, texto da garantia e assinaturas. Ficam neste computador e saem em todos os relatórios.' },
};

/** Na obra, as partes levam o nome do trabalho (o impresso continua com os nomes do relatório). */
const INFO_OBRA: Record<string, { titulo: string; ajuda: string }> = {
  perfuracao: { titulo: 'Perfuração', ajuda: 'Etapas, revestimento (vira material da obra), perfil geológico e completação; o desenho do poço vai se montando ao lado.' },
  dadosPoco: { titulo: 'Resultado e observações', ajuda: 'O poço montado sozinho do que foi preenchido (vira a ficha do poço ao concluir), outras ocorrências e as recomendações.' },
};

export default function RelatorioPocoPage({ obra, titulo, onVoltar }: { obra?: RelatorioDaObra; titulo?: string; onVoltar?: () => void } = {}) {
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const p = useRelatorioPoco(obra);
  // dentro da obra (com o que vem dela): cliente e local não se digitam aqui; as partes seguem os serviços da obra
  const daObra = !!obra?.fixos;
  const servicos = obra?.servicos || [];
  const tituloDe = (k: string) => (daObra && INFO_OBRA[k]) || INFO_SECOES[k];
  // profundidade e diâmetro interno saem da perfuração e do revestimento (vão para a ficha do poço)
  const derivados = daObra ? derivadosDaObra(p.valores) : {};
  React.useEffect(() => { if (Object.keys(derivados).length) p.form.setFieldsValue(derivados); }, [JSON.stringify(derivados)]); // eslint-disable-line react-hooks/exhaustive-deps
  const { form, valores } = p;
  const [previa, setPrevia] = useState<ModeloId | null>(null);
  // seção aberta à direita (as outras ficam montadas e escondidas: o formulário é um só e grava tudo)
  // na obra, começa na primeira parte do trabalho (pelos serviços)
  const [secaoAtual, setSecaoAtual] = useState<string>(() => (obra?.fixos ? partesDaObra(obra.servicos)[0] : 'cliente'));

  const unidade = (name: string | Array<string | number>) => (
    <Form.Item name={name} noStyle initialValue={'"'}><Select style={{ width: 82 }} options={UNIDADES} /></Form.Item>
  );

  // Cabeçalho de cada seção: título, quanto já foi preenchido e se entra no relatório
  const cabecalho = (icone: React.ReactNode, titulo: string, secao: string, id?: SecaoId) => {
    const pr = progresso(valores, secao);
    return (
      <Flex justify="space-between" align="center" gap={8} wrap>
        <Space>{icone}<b>{titulo}</b>
          {pr.total > 0 && <Tag color={pr.feitos === pr.total ? 'green' : pr.feitos ? 'blue' : 'default'} style={{ margin: 0 }}>{pr.feitos}/{pr.total}</Tag>}
        </Space>
        {id && (
          <span onClick={e => e.stopPropagation()}>
            <Tooltip title="Incluir esta seção no relatório impresso">
              <Space size={4}><Switch size="small" checked={p.secoes[id]} onChange={v => p.alternarSecao(id, v)} /><Text type="secondary" style={{ fontSize: 12 }}>no relatório</Text></Space>
            </Tooltip>
          </span>
        )}
      </Flex>
    );
  };

  const catalogo = useCatalogoMateriais();
  const [lancando, setLancando] = useState(false);
  /** Material escolhido na linha do revestimento: guarda o id, a cor e o comprimento da barra; o diâmetro, se estiver vazio. */
  const aplicarMaterial = (idx: number, m: MaterialPoco | null) => {
    const linhas = [...(form.getFieldValue('revestimentos') || [])];
    const l = { ...linhas[idx], revIdMaterial: m?.idMaterial ?? null, revCor: m ? corDoMaterial(m) : null, revComprimentoBarra: m?.comprimentoM ?? null };
    const d = m ? diametroEmNumero(m.diametro) : null;
    if (d && !l.revDiam) { l.revDiam = d.valor; l.revDiamUnidade = d.unidade; }
    linhas[idx] = l;
    form.setFieldValue('revestimentos', linhas);
    p.aoMudar({});
  };
  /** Material de um campo simples (tubo edutor, cabo, corda, pré-filtro, cimento): guarda o id (e a cor) no campo dado. */
  const aplicarSimples = (campoId: string, m: MaterialPoco | null, extra: Record<string, unknown> = {}) => {
    form.setFieldsValue({ [campoId]: m?.idMaterial ?? null, ...extra });
    p.aoMudar({});
  };

  // Lista de camadas (perfuração/revestimento): "De" vem da camada anterior
  const camadas = (nome: 'perfuracoes' | 'revestimentos') => {
    const perf = nome === 'perfuracoes';
    const [de, ate, diam, un] = perf ? ['perfDe', 'perfAte', 'perfDiam', 'perfDiamUnidade'] : ['revDe', 'revAte', 'revDiam', 'revDiamUnidade'];
    return (
      <Form.List name={nome}>
        {(campos, { add, remove }) => (
          <Flex vertical gap={6}>
            {campos.map(({ key, name }, i) => (perf ? (
              <Row key={key} gutter={6} align="bottom" wrap={false}>
                <Col flex="90px"><Form.Item label={i === 0 ? 'De' : ''} name={[name, de]} style={{ marginBottom: 0 }}><CampoNumero disabled min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                <Col flex="100px"><Form.Item label={i === 0 ? 'Até' : ''} name={[name, ate]} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="m" placeholder="35" /></Form.Item></Col>
                <Col flex="auto">
                  <Form.Item label={i === 0 ? 'Diâmetro' : ''} style={{ marginBottom: 0 }}>
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item name={[name, diam]} noStyle><CampoNumero min={0} style={{ width: '100%' }} placeholder="6" /></Form.Item>
                      {unidade([name, un])}
                    </Space.Compact>
                  </Form.Item>
                </Col>
                <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} disabled={campos.length === 1} onClick={() => { remove(name); p.aoMudar({ [nome]: true }); }} /></Col>
              </Row>
            ) : (() => {
              // revestimento: trecho e diâmetro; o material do cadastro e quanto foi usado (entra em Materiais da obra)
              const l = valores.revestimentos?.[name] || {};
              const m = catalogo.find(x => x.idMaterial === Number(l.revIdMaterial));
              const qtd = m ? qtdDoRevestimento(l, m) : 0;
              const sugestao = m && !(Number(l.revQtd) > 0) ? qtd : null;
              const barras = textoBarras(barrasDoTrecho(l.revDe, l.revAte, l.revComprimentoBarra), l.revComprimentoBarra);
              return (
                <div key={key} style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: 8, background: '#fafafa' }}>
                  <Form.Item name={[name, 'revChave']} hidden><Input /></Form.Item>
                  <Row gutter={[6, 6]} align="bottom">
                    <Col flex="150px"><Form.Item label="Tipo" name={[name, 'revTipo']} initialValue="EXTERNO" style={{ marginBottom: 0 }}>
                      <Select popupMatchSelectWidth={false} options={TIPOS_REVESTIMENTO.map(x => ({ value: x.valor, label: x.rotulo }))} />
                    </Form.Item></Col>
                    <Col flex="90px"><Form.Item label="De" name={[name, de]} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                    <Col flex="100px"><Form.Item label="Até" name={[name, ate]} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="m" placeholder="35" /></Form.Item></Col>
                    <Col flex="auto" style={{ minWidth: 150 }}>
                      <Form.Item label="Diâmetro" style={{ marginBottom: 0 }}>
                        <Space.Compact style={{ width: '100%' }}>
                          <Form.Item name={[name, diam]} noStyle><CampoNumero min={0} style={{ width: '100%' }} placeholder="6" /></Form.Item>
                          {unidade([name, un])}
                        </Space.Compact>
                      </Form.Item>
                    </Col>
                    <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} onClick={() => { remove(name); p.aoMudar({ [nome]: true }); }} /></Col>
                    <Col flex="auto" style={{ minWidth: 220 }}><Form.Item label="Material (cadastro)" name={[name, 'revMaterial']} style={{ marginBottom: 0 }}>
                      <CampoMaterial categorias={['TUBO', 'FILTRO']} placeholder="Tubo geomecânico 6&quot;..." cor={l.revCor}
                        onEscolher={mat => aplicarMaterial(name, mat)} style={{ width: '100%' }} />
                    </Form.Item></Col>
                    <Col flex="190px">
                      <Form.Item label="Usado" tooltip="Quantos tubos (barras) ou metros foram usados. Vazio = pelo trecho e o comprimento da barra do cadastro." style={{ marginBottom: 0 }}>
                        <Space.Compact style={{ width: '100%' }}>
                          <Form.Item name={[name, 'revQtd']} noStyle><CampoNumero min={0} style={{ width: '100%' }} placeholder={sugestao ? String(sugestao) : '9'} /></Form.Item>
                          <Form.Item name={[name, 'revQtdUnidade']} noStyle initialValue="BARRAS">
                            <Select style={{ width: 92 }} options={[{ value: 'BARRAS', label: 'barras' }, { value: 'M', label: 'metros' }]} />
                          </Form.Item>
                        </Space.Compact>
                      </Form.Item>
                    </Col>
                    <Col flex="120px"><Form.Item label="União" name={[name, 'revUniao']} style={{ marginBottom: 0 }}><Input placeholder="rosca, cola" /></Form.Item></Col>
                    <Col flex="auto" style={{ minWidth: 200 }}><Form.Item label="Motivo / obs." name={[name, 'revObs']} style={{ marginBottom: 0 }}><Input placeholder="Ex.: caimento aos 60 m" /></Form.Item></Col>
                  </Row>
                  {obra?.idObra && <div style={{ marginTop: 6, fontSize: 12 }}>
                    {!m
                      ? <Text type="secondary">Escolha o material do cadastro para entrar em Materiais da obra.</Text>
                      : qtd > 0
                        ? <Text type="success">Entra em Materiais da obra: {String(qtd).replace('.', ',')} {m.unidade === 'm' ? 'm' : qtd === 1 ? 'barra' : 'barras'} de {m.nome}{!(Number(l.revQtd) > 0) && barras ? ` (pelo trecho: ${barras})` : ''}</Text>
                        : <Text type="warning">Informe quantos tubos foram usados: o cadastro não tem o comprimento da barra deste material.</Text>}
                  </div>}
                </div>
              );
            })()))}
            <Space wrap>
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => { const l = form.getFieldValue(nome) || []; add({ [de]: Number(l[l.length - 1]?.[ate]) || 0, [un]: '"', ...(perf ? {} : { revTipo: 'EXTERNO', revChave: novaChave(), revQtdUnidade: 'BARRAS' }) }); }}>
                {perf ? 'Adicionar etapa de perfuração' : 'Adicionar revestimento'}
              </Button>
              {!perf && (
                <Tooltip title="Tubo mais fino colocado por dentro (ex.: o poço desmoronou e foi revestido de novo até o fundo)">
                  <Button type="dashed" icon={<PlusOutlined />} onClick={() => { add({ revDe: 0, revDiamUnidade: '"', revTipo: 'INTERNO', revChave: novaChave(), revQtdUnidade: 'BARRAS' }); p.aoMudar({}); }}>Revestimento interno (complemento)</Button>
                </Tooltip>
              )}
            </Space>
          </Flex>
        )}
      </Form.List>
    );
  };

  // Perfil geológico: camadas de cima para baixo (cada uma começa onde a anterior terminou)
  const perfilGeologico = (
    <Form.List name="perfilGeologico">
      {(campos, { add, remove }) => (
        <Flex vertical gap={6}>
          {campos.map(({ key, name }, i) => (
            <Row key={key} gutter={6} align="bottom" wrap={false}>
              <Col flex="90px"><Form.Item label={i === 0 ? 'De' : ''} name={[name, 'geoDe']} style={{ marginBottom: 0 }}><CampoNumero disabled style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col flex="100px"><Form.Item label={i === 0 ? 'Até' : ''} name={[name, 'geoAte']} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col flex="170px"><Form.Item label={i === 0 ? 'Formação' : ''} name={[name, 'geoTipo']} style={{ marginBottom: 0 }}>
                <Select options={CAMADAS_GEOLOGICAS.map(c => ({ value: c.valor, label: <Space size={6}><span style={{ display: 'inline-block', width: 10, height: 10, background: c.cor, borderRadius: 2 }} />{c.valor}</Space> }))} />
              </Form.Item></Col>
              <Col flex="auto"><Form.Item label={i === 0 ? 'Observação' : ''} name={[name, 'geoObs']} style={{ marginBottom: 0 }}><Input placeholder="Ex.: granito, entrada de água forte" /></Form.Item></Col>
              <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} onClick={() => { remove(name); p.aoMudar({ perfilGeologico: true }); }} /></Col>
            </Row>
          ))}
          <Button type="dashed" icon={<PlusOutlined />} onClick={() => { const l = form.getFieldValue('perfilGeologico') || []; add({ geoDe: Number(l[l.length - 1]?.geoAte) || 0 }); }}>Adicionar camada</Button>
        </Flex>
      )}
    </Form.List>
  );

  // Leituras do teste de vazão: tempo (min), nível (m) e, no bombeamento, vazão (L/h)
  const leituras = (nome: 'testeLeituras' | 'testeRecuperacao', comVazao: boolean) => (
    <Form.List name={nome}>
      {(campos, { add, remove }) => (
        <Flex vertical gap={6}>
          {campos.map(({ key, name }, i) => (
            <Row key={key} gutter={6} align="bottom" wrap={false}>
              <Col flex="1"><Form.Item label={i === 0 ? 'Tempo' : ''} name={[name, 'tempo']} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="min" /></Form.Item></Col>
              <Col flex="1"><Form.Item label={i === 0 ? 'Nível' : ''} name={[name, 'nivel']} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              {comVazao && <Col flex="1"><Form.Item label={i === 0 ? 'Vazão' : ''} name={[name, 'vazao']} style={{ marginBottom: 0 }}><CampoNumero min={0} style={{ width: '100%' }} suffix="L/h" /></Form.Item></Col>}
              <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} onClick={() => { remove(name); p.aoMudar({}); }} /></Col>
            </Row>
          ))}
          <Button type="dashed" icon={<PlusOutlined />} onClick={() => {
            // Próximo tempo: repete o intervalo das duas últimas leituras (15 min no começo)
            const l = form.getFieldValue(nome) || [];
            const passo = l.length >= 2 ? Number(l[l.length - 1]?.tempo || 0) - Number(l[l.length - 2]?.tempo || 0) : 15;
            add({ tempo: l.length ? Number(l[l.length - 1]?.tempo || 0) + (passo > 0 ? passo : 15) : 0 });
          }}>Adicionar leitura</Button>
        </Flex>
      )}
    </Form.List>
  );
  const fin = calcularFinanceiro(valores);
  const teste = resumoTeste(valores);

  const fundoPerfuracao = (valores.perfuracoes || []).reduce((m: number, c: Record<string, unknown>) => Math.max(m, Number(c?.perfAte) || 0), 0);
  const garantiaAte = dataGarantia(valores.dtTermino, valores.garantiaMeses);
  const checks = (itens: Array<[string, string]>) => (
    <Row gutter={[8, 4]}>{itens.map(([k, t]) => (
      <Col xs={24} sm={12} md={8} key={k}><Form.Item name={k} valuePropName="checked" style={{ margin: 0 }}><Checkbox>{t}</Checkbox></Form.Item></Col>
    ))}</Row>
  );
  // Checklist por grupo, com a contagem de marcados no título
  const grupos = (titulo: string, lista: GrupoOcorrencia[]) => (
    <Card size="small" title={titulo} styles={{ body: { padding: '8px 12px' } }}>
      <Flex vertical gap={8}>{lista.map(g => {
        const itens = itensDosGrupos(g);
        const quantos = itens.filter(([k]) => valores[k]).length;
        return (
          <div key={g}>
            <Text strong style={{ fontSize: 12 }}>{GRUPOS_OCORRENCIA[g].titulo}</Text>
            {quantos > 0 && <Tag color="red" style={{ marginLeft: 6, fontSize: 10 }}>{quantos} marcada{quantos > 1 ? 's' : ''}</Tag>}
            {checks(itens)}
          </div>
        );
      })}</Flex>
    </Card>
  );

  // checklist de ocorrências de cada parte da obra (junto do trabalho)
  const ocorrencias = daObra ? ocorrenciasPorParte(servicos) : {};
  const checklistDa = (parte: keyof typeof ocorrencias) => (ocorrencias[parte]?.length
    ? grupos('Ocorrências (só as marcadas saem na impressão)', ocorrencias[parte]!)
    : null);
  const limpezaQuimica = (
    <Form.Item label="Limpeza química (recomendada)" name="manutPeriodicidadeLimpeza">
      <Select allowClear options={[{ value: '6_meses', label: 'A cada 6 meses' }, { value: '12_meses', label: 'Anual' }]} />
    </Form.Item>
  );
  // Resultado da obra: o quadro não se digita, vem das partes (vai para a ficha do poço ao concluir)
  const n2 = (v: unknown) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const resultadoDaObra = (
    <Flex vertical gap={10}>
      <Form.Item name="localizacao" hidden><Input /></Form.Item>
      <Form.Item name="profundidade" hidden><Input /></Form.Item>
      <Form.Item name="diametroInterno" hidden><Input /></Form.Item>
      <Form.Item name="diamInternoUnidade" hidden><Input /></Form.Item>
      <Descriptions size="small" bordered column={{ xs: 1, md: 2 }} items={[
        { key: 'pr', label: 'Profundidade', children: valores.profundidade ? `${n2(valores.profundidade)} m${fundoPerfuracao > 0 ? ' (fundo da perfuração)' : ''}` : '—' },
        { key: 'di', label: 'Diâmetro interno', children: valores.diametroInterno ? `${n2(valores.diametroInterno)}${(valores.diamInternoUnidade || '"') === 'mm' ? ' mm' : '"'}${revestimentosDe(valores).length ? ' (menor revestimento)' : ''}` : '—' },
        { key: 'va', label: 'Vazão', children: teste.vazaoM3h !== null ? `${n2(teste.vazaoM3h)} m³/h (teste de vazão)` : valores.vazaoAprox ? `${valores.vazaoAproxAproximada ? '~' : ''}${n2(valores.vazaoAprox)} L/h (na limpeza)` : '—' },
        { key: 'ni', label: 'Níveis', children: teste.ne !== null || teste.nd !== null ? `estático ${teste.ne !== null ? `${n2(teste.ne)} m` : '—'} · dinâmico ${teste.nd !== null ? `${n2(teste.nd)} m` : '—'}` : '—' },
        { key: 'bo', label: 'Bomba', children: [valores.bombaMarca, valores.bombaProfundidade ? `a ${n2(valores.bombaProfundidade)} m` : null].filter(Boolean).join(' ') || '—' },
        { key: 'gp', label: 'GPS', children: valores.localizacao || '—' },
      ]} />
      {temEstrutura(valores) && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>{resumoEstrutura(valores).map(l => <li key={l}>{l}</li>)}</ul>}
      <Text type="secondary" style={{ fontSize: 13 }}>O quadro acima não se digita: vem das partes (o GPS, de Onde é a obra). Ao concluir a obra, vai para a ficha do poço.</Text>
      {checklistDa('dadosPoco')}
      <Form.Item label="Outras ocorrências na obra" name="obsOcorrencias" style={{ marginBottom: 0 }}>
        <TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder="O que não está nos checklists: o que aconteceu, a profundidade, o que foi feito..." />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={24} md={8}>{limpezaQuimica}</Col>
        <Col xs={24} md={16}><Form.Item label="Observações e recomendações para o cliente" name="manutDiretrizesTexto">
          <TextArea autoSize={{ minRows: 2, maxRows: 5 }} placeholder="Ex.: monitorar a queda de vazão e o nível dinâmico..." />
        </Form.Item></Col>
      </Row>
    </Flex>
  );

  // campos do cliente e do endereço (no relatório avulso, digitados; na obra, vêm da obra e ficam escondidos)
  const camposCliente = (
    <Row gutter={12}>
      <Col xs={24} md={12}><Form.Item label="Nome / razão social" name="cliente"><Input placeholder="Nome completo" /></Form.Item></Col>
      <Col xs={12} md={6}><Form.Item label="CPF / CNPJ" name="documento" normalize={v => mascaraCpfCnpj(v)}><Input inputMode="numeric" placeholder="CPF ou CNPJ" /></Form.Item></Col>
      <Col xs={12} md={6}><Form.Item label="Telefone" name="celular" normalize={v => mascaraTelefone(v)}><Input inputMode="tel" placeholder="(00) 00000-0000" /></Form.Item></Col>
      <Col xs={24} md={10}><Form.Item label="Endereço (rua, nº)" name="endereco"><Input placeholder="Estrada Municipal, km 4" /></Form.Item></Col>
      <Col xs={12} md={5}><Form.Item label="Bairro" name="bairro"><Input /></Form.Item></Col>
      <Col xs={12} md={4}><Form.Item label="Cidade" name="cidade"><Input /></Form.Item></Col>
      <Col xs={8} md={2}><Form.Item label="UF" name="uf"><Select showSearch allowClear options={UFS.map(u => ({ value: u, label: u }))} /></Form.Item></Col>
      <Col xs={16} md={3}><Form.Item label="CEP" name="cep" normalize={v => mascaraCep(v)}><Input inputMode="numeric" placeholder="00000-000" /></Form.Item></Col>
    </Row>
  );

  const secoes = [
    {
      key: 'cliente', label: cabecalho(<UserOutlined style={{ color: token.colorPrimary }} />, 'Cliente / proprietário', 'cliente'),
      children: daObra ? (
        // na obra não se digita de novo: o cliente vem do cadastro e o local, de "Onde é a obra" (topo da página)
        <div>
          <Descriptions size="small" bordered column={{ xs: 1, md: 2 }} items={[
            { key: 'n', label: 'Nome / razão social', children: valores.cliente || '—' },
            { key: 'd', label: 'CPF / CNPJ', children: valores.documento || '—' },
            { key: 't', label: 'Telefone', children: valores.celular || '—' },
            { key: 'e', label: 'Endereço', children: [valores.endereco, valores.bairro].filter(Boolean).join(' · ') || '—' },
            { key: 'c', label: 'Cidade / UF', children: [valores.cidade, valores.uf].filter(Boolean).join('/') || '—' },
            { key: 'p', label: 'CEP', children: formatarCep(valores.cep) || '—' },
          ]} />
          <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 13 }}>
            Vem da obra: o cliente, do cadastro
            {obra?.idCliente ? <> (<a onClick={() => abrirFichaCliente(obra.idCliente!)}>abrir a ficha do cliente</a>)</> : ''}; o endereço e o GPS, de
            {' '}<b>Onde é a obra</b>, no topo da página. Mude lá que o relatório acompanha.
          </Text>
          {/* os campos continuam no formulário (vão para o impresso), só não aparecem */}
          <div style={{ display: 'none' }}>{camposCliente}</div>
        </div>
      ) : camposCliente,
    },
    {
      key: 'dadosPoco', label: cabecalho(<DashboardOutlined style={{ color: token.colorPrimary }} />, 'Dados do poço', 'dadosPoco', 'dadosPoco'),
      children: daObra ? resultadoDaObra : (
        <Row gutter={12}>
          <Col span={24}>
            {daObra ? (
              // na obra, o GPS se edita em "Onde é a obra" (topo da página)
              <Form.Item label="Localização (GPS)">
                <Form.Item name="localizacao" hidden><Input /></Form.Item>
                <Text>{valores.localizacao || '—'}</Text>
                <Text type="secondary" style={{ fontSize: 13 }}> · muda em <b>Onde é a obra</b>, no topo da página</Text>
              </Form.Item>
            ) : (
              <Form.Item label="Localização (GPS)" name="localizacao">
                <CampoGps onEndereco={e => {
                  // o endereço do relatório fica na seção Cliente / proprietário
                  const novo = preencherVazios(form.getFieldsValue(['endereco', 'bairro', 'cidade', 'uf', 'cep']), { ...e, cep: e.cep ? `${e.cep.slice(0, 5)}-${e.cep.slice(5)}` : null });
                  form.setFieldsValue(novo); p.aoMudar({});
                }} />
              </Form.Item>
            )}
          </Col>
          <Col xs={12} md={5}>
            <Form.Item label="Profundidade" name="profundidade"
              extra={fundoPerfuracao > 0 && Number(valores.profundidade) !== fundoPerfuracao
                ? <Button type="link" size="small" style={{ padding: 0 }} onClick={() => { form.setFieldValue('profundidade', fundoPerfuracao); p.aoMudar({}); }}>usar {fundoPerfuracao} m da perfuração</Button>
                : null}>
              <CampoNumero min={0} style={{ width: '100%' }} suffix="m" />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item label="Diâmetro interno" extra={(() => {
              const menor = revestimentosDe(valores).filter(r => r.diametro > 0).sort((a, b) => a.diametro - b.diametro)[0];
              if (!menor) return null;
              const original = (valores.revestimentos || []).find((r: any) => Number(r?.revAte) === menor.ate && Number(r?.revDe) === menor.de);
              if (!original || Number(valores.diametroInterno) === Number(original.revDiam)) return null;
              return <Button type="link" size="small" style={{ padding: 0 }} onClick={() => { form.setFieldsValue({ diametroInterno: original.revDiam, diamInternoUnidade: original.revDiamUnidade || '"' }); p.aoMudar({}); }}>usar {menor.texto} do revestimento</Button>;
            })()}>
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="diametroInterno" noStyle><CampoNumero min={0} style={{ width: '100%' }} /></Form.Item>{unidade('diamInternoUnidade')}
              </Space.Compact>
            </Form.Item>
          </Col>
          <Col xs={12} md={5}><Form.Item label="Última limpeza" name="dtLimpeza"><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={8}>
            <Form.Item label="Vazão na perfuração">
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="vazaoAprox" noStyle><CampoNumero min={0} style={{ width: '100%' }} suffix="L/h" /></Form.Item>
              </Space.Compact>
              <Form.Item name="vazaoAproxAproximada" valuePropName="checked" noStyle><Checkbox style={{ marginTop: 4 }}>valor aproximado (~)</Checkbox></Form.Item>
            </Form.Item>
          </Col>
        </Row>
      ),
    },
    ...(daObra ? [{
      key: 'limpeza', label: cabecalho(<ExperimentOutlined style={{ color: '#13a8a8' }} />, 'Limpeza e desenvolvimento', 'limpeza'),
      children: (
        <Row gutter={12}>
          <Col xs={12} md={6}><Form.Item label="Data da limpeza" name="dtLimpeza"><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item label="Método" name="limpezaMetodo">
            <Select allowClear options={['Air-lift (compressor)', 'Pistoneamento', 'Bombeamento', 'Escova / química'].map(m => ({ value: m, label: m }))} />
          </Form.Item></Col>
          <Col xs={12} md={4}><Form.Item label="Duração" name="limpezaDuracao"><CampoNumero min={0} style={{ width: '100%' }} suffix="h" /></Form.Item></Col>
          <Col xs={12} md={8}>
            <Form.Item label="Vazão na limpeza (air-lift)" tooltip="Sem teste de vazão, é a vazão que vai para a ficha do poço">
              <Form.Item name="vazaoAprox" noStyle><CampoNumero min={0} style={{ width: '100%' }} suffix="L/h" /></Form.Item>
              <Form.Item name="vazaoAproxAproximada" valuePropName="checked" noStyle><Checkbox style={{ marginTop: 4 }}>valor aproximado (~)</Checkbox></Form.Item>
            </Form.Item>
          </Col>
          <Col xs={24}><Form.Item label="Como ficou" name="limpezaObs" style={{ marginBottom: 0 }}>
            <TextArea autoSize={{ minRows: 2, maxRows: 5 }} placeholder="O que saiu (areia, lama, pedra), a cor da água no fim..." />
          </Form.Item></Col>
          {checklistDa('limpeza') && <Col xs={24} style={{ marginTop: 12 }}>{checklistDa('limpeza')}</Col>}
        </Row>
      ),
    }] : []),
    {
      key: 'perfuracao', label: cabecalho(<BuildOutlined style={{ color: '#8c5e3c' }} />, 'Perfuração e revestimento', 'perfuracao', 'perfuracao'),
      children: (
        <Flex vertical gap={12}>
          {daObra ? (
            // na obra, as datas e a garantia são as da obra (revestimento refeito na mesma obra não tem data própria)
            <Row gutter={12} align="bottom">
              <Col xs={24} md={16}>
                <Form.Item label="Datas e garantia (da obra)">
                  <Form.Item name="dtInicio" hidden><DatePicker /></Form.Item>
                  <Form.Item name="dtTermino" hidden><DatePicker /></Form.Item>
                  <Form.Item name="garantiaMeses" hidden><Input /></Form.Item>
                  <Text>
                    Início {valores.dtInicio ? dayjs(valores.dtInicio).format('DD/MM/YYYY') : '—'} · conclusão {valores.dtTermino ? dayjs(valores.dtTermino).format('DD/MM/YYYY') : '—'}
                    {' '}· garantia {valores.garantiaMeses ? `${valores.garantiaMeses} meses${garantiaAte ? ` (até ${garantiaAte})` : ''}` : '—'}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 13 }}> · mudam em Dados da obra</Text>
                </Form.Item>
              </Col>
              <Col xs={24} md={8}><Form.Item label="Formação / solo" name="tipoSolo"><Select allowClear options={SOLOS.map(s => ({ value: s, label: s }))} /></Form.Item></Col>
            </Row>
          ) : (
            <Row gutter={12}>
              <Col xs={12} md={5}><Form.Item label="Início" name="dtInicio"><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={5}><Form.Item label="Conclusão" name="dtTermino"><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item label="Formação / solo" name="tipoSolo"><Select allowClear options={SOLOS.map(s => ({ value: s, label: s }))} /></Form.Item></Col>
              <Col xs={12} md={8}>
                <Form.Item label="Garantia" name="garantiaMeses" extra={garantiaAte ? <Text type="success">válida até {garantiaAte}</Text> : 'informe a conclusão e os meses'}>
                  <Select allowClear options={[3, 6, 9, 12, 18, 24, 36].map(m => ({ value: m, label: `${m} meses` }))} />
                </Form.Item>
              </Col>
            </Row>
          )}
          <Row gutter={12} align="top">
            <Col xs={24} xl={14}>
              <Flex vertical gap={12}>
                <Card size="small" title="Etapas de perfuração">{camadas('perfuracoes')}</Card>
                <Card size="small" title="Revestimento" extra={obra?.idObra ? <Text type="secondary" style={{ fontSize: 12 }}>entra em Materiais da obra</Text> : undefined}>{camadas('revestimentos')}</Card>
                <Card size="small" title="Perfil geológico (o que a perfuração atravessou)">{perfilGeologico}</Card>
              </Flex>
            </Col>
            <Col xs={24} xl={10} style={{ position: 'sticky', top: 8 }}>
              <Card size="small" title="Estrutura do poço">
                {temEstrutura(valores) ? (
                  <Flex vertical gap={6}>
                    <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgPerfil(valores, { altura: 420 }) }} />
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>{resumoEstrutura(valores).map(l => <li key={l}>{l}</li>)}</ul>
                  </Flex>
                ) : <Text type="secondary">Preencha a perfuração e o revestimento para ver o desenho do poço.</Text>}
              </Card>
            </Col>
          </Row>
          <Card size="small" title="Completação (pré-filtro, cimentação, laje e tampa)">
            <Row gutter={10}>
              <Col xs={8} md={3}><Form.Item label="Pré-filtro de" name="compPreFiltroDe"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col xs={8} md={3}><Form.Item label="até" name="compPreFiltroAte"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col xs={16} md={6}><Form.Item label="Material (cascalho)" name="compPreFiltroMaterial">
                <CampoMaterial categorias={['PRE_FILTRO']} onEscolher={m => aplicarSimples('compIdPreFiltro', m)} style={{ width: '100%' }} />
              </Form.Item></Col>
              <Col xs={8} md={3}><Form.Item label="Quantidade" name="compPreFiltroQtd"><CampoNumero min={0} style={{ width: '100%' }} placeholder="sacos" /></Form.Item></Col>
              <Col xs={8} md={3}><Form.Item label="Cimentação de" name="compCimentoDe"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col xs={8} md={3}><Form.Item label="até" name="compCimentoAte"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
              <Col xs={8} md={3}><Form.Item label="Cimento" name="compCimentoQtd" tooltip="Sacos de cimento (o material é o 'Cimento' do cadastro)">
                <CampoNumero min={0} style={{ width: '100%' }} placeholder="sacos" />
              </Form.Item></Col>
              <Col xs={12} md={6}><Form.Item label="Laje de proteção" name="compLaje"><Input placeholder="Ex.: 1 x 1 m, 10 cm" /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item label="Tampa" name="compTampa"><Input placeholder="Ex.: tampa 6&quot; com cadeado" /></Form.Item></Col>
            </Row>
          </Card>
          {checklistDa('perfuracao')}
          {!daObra && (
            <>
              {grupos('Ocorrências na obra (checklist)', ['PERFURACAO', 'LOCAL'])}
              <Form.Item label="Outras ocorrências na obra" name="obsOcorrencias" style={{ marginBottom: 0 }}>
                <TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder="O que não está na lista: o que aconteceu, a profundidade, o que foi feito..." />
              </Form.Item>
            </>
          )}
          <Row gutter={12}>
            <Col xs={24} md={12}><Form.Item label="Equipe / sonda" name="equipePerfuracao"><CampoEquipe tipos={['SONDA', 'COMPRESSOR', 'CAMINHAO', 'GERADOR']} idObra={obra?.idObra} /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item label="Responsável técnico" name="respNomePerf"><CampoResponsavel placeholder="Nome e registro (CREA/CFT)" /></Form.Item></Col>
            <Col xs={24}><Form.Item label="Observações geológicas" name="obsGeraisPerfuracao"><TextArea autoSize={{ minRows: 2, maxRows: 5 }} /></Form.Item></Col>
          </Row>
        </Flex>
      ),
    },
    {
      key: 'diagnostico', label: cabecalho(<ExperimentOutlined style={{ color: '#08979c' }} />, 'Diagnóstico técnico', 'diagnostico', 'diagnostico'),
      children: daObra ? null : (
        <Flex vertical gap={12}>
          {grupos('Anomalias encontradas (checklist; só as marcadas saem na impressão)', ['AGUA', 'POCO', 'BOMBA'])}
          <Row gutter={12}>
            <Col xs={12} md={6}><Form.Item label="Amperagem (leitura)" name="manutAmperagem"><CampoNumero min={0} style={{ width: '100%' }} suffix="A" /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item label="Isolamento (megômetro)" name="manutMegometro"><CampoNumero min={0} style={{ width: '100%' }} suffix="MΩ" /></Form.Item></Col>
            <Col xs={24} md={12}>{limpezaQuimica}</Col>
            <Col xs={24}><Form.Item label="Diretrizes preventivas / observações" name="manutDiretrizesTexto"><TextArea autoSize={{ minRows: 2, maxRows: 5 }} placeholder="Ex.: monitorar a queda de vazão e o nível dinâmico..." /></Form.Item></Col>
          </Row>
        </Flex>
      ),
    },
    {
      key: 'bombeamento', label: cabecalho(<SettingOutlined style={{ color: '#006d77' }} />, 'Sistema de bombeamento', 'bombeamento', 'bombeamento'),
      children: (() => {
        const { conjunto, poco } = conjuntoDoRelatorio({ ...valores, profundidade: valores.profundidade || fundoPerfuracao || null }, teste);
        const temConjunto = !!(conjunto.profundidadeBombaM || conjunto.tuboBarras || conjunto.bombaMarca || conjunto.fioMetros);
        const conferencia = temConjunto ? conferirConjunto(conjunto, poco) : [];
        const total = Number(valores.bombaQtdTubos) * Number(valores.bombaTamTubo);
        const prof = Number(valores.bombaProfundidade) || 0;
        const difere = total > 0 && prof > 0 && Math.abs(total - prof) > 1;
        const sugerido = caboSugerido(valores.bombaProfundidade);
        const usar = (campo: string, v: number) => { form.setFieldValue(campo, v); p.aoMudar({}); };
        const botao = (texto: string, onClick: () => void) => <Button type="link" size="small" style={{ padding: 0, height: 'auto', fontSize: 12 }} onClick={onClick}>{texto}</Button>;
        return (
          <Flex vertical gap={12}>
            <Row gutter={12} align="top">
              <Col xs={24} xl={14}>
                <Flex vertical gap={12}>
                  <Card size="small" title="Bomba">
                    <Row gutter={10}>
                      <Col xs={12} md={8}><Form.Item label="Marca" name="bombaMarca"><Input placeholder="Ebara" /></Form.Item></Col>
                      <Col xs={12} md={8}><Form.Item label="Motor (modelo / potência)" name="imgMotorModelo"><Input placeholder="Franklin 1 HP" /></Form.Item></Col>
                      <Col xs={12} md={8}><Form.Item label="Bombeador" name="imgBombeadorModelo"><Input placeholder="3BPS2-14" /></Form.Item></Col>
                      <Col xs={12} md={8}>
                        <Form.Item label="Profundidade da bomba" name="bombaProfundidade" validateStatus={difere ? 'warning' : undefined}
                          extra={difere ? <Text type="warning" style={{ fontSize: 12 }}>os tubos somam {String(total).replace('.', ',')} m</Text> : null}>
                          <CampoNumero min={0} style={{ width: '100%' }} suffix="m" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={8}><Form.Item label="Instalação" name="bombaDtInstalacao"><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
                    </Row>
                  </Card>
                  <Card size="small" title="Tubo edutor">
                    <Row gutter={10}>
                      <Col xs={24} md={12}><Form.Item label="Tubo (cadastro)" name="bombaTubulacao">
                        <CampoMaterial categorias={['TUBO']} cor={valores.bombaTuboCor} style={{ width: '100%' }}
                          onEscolher={m => aplicarSimples('bombaIdTubo', m, m ? {
                            bombaTuboCor: corDoMaterial(m), ...(m.comprimentoM ? { bombaTamTubo: m.comprimentoM } : {}),
                            ...(m.diametro ? { bombaMedidaTubo: String(m.diametro).replace(/["”]/g, '').trim(), bombaTuboUnidade: /mm/i.test(m.diametro) ? 'mm' : '"' } : {}),
                          } : { bombaTuboCor: null })} />
                      </Form.Item></Col>
                      <Col xs={12} md={6}>
                        <Form.Item label="Diâmetro">
                          <Space.Compact style={{ width: '100%' }}><Form.Item name="bombaMedidaTubo" noStyle><Input placeholder="1" /></Form.Item>{unidade('bombaTuboUnidade')}</Space.Compact>
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={6}><Form.Item label="Luva (união)" name="bombaLuva">
                        <AutoComplete options={LUVAS.map(value => ({ value }))} placeholder="Galvanizada" allowClear />
                      </Form.Item></Col>
                      <Col xs={12} md={6}><Form.Item label="Barras" name="bombaQtdTubos"><CampoNumero min={0} style={{ width: '100%' }} /></Form.Item></Col>
                      <Col xs={12} md={6}><Form.Item label="Comprimento da barra" name="bombaTamTubo"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                      <Col xs={24} md={12}>
                        <Form.Item label="Total">
                          {total > 0 ? (
                            <Space size={6} wrap>
                              <Text type={difere ? 'warning' : undefined}>{textoBarras(Number(valores.bombaQtdTubos), valores.bombaTamTubo)} = <b>{String(total).replace('.', ',')} m</b></Text>
                              {total !== prof && botao(`usar como profundidade da bomba`, () => usar('bombaProfundidade', total))}
                            </Space>
                          ) : <Text type="secondary">barras × comprimento</Text>}
                        </Form.Item>
                      </Col>
                    </Row>
                  </Card>
                  <Card size="small" title="Cabo elétrico e corda">
                    <Row gutter={10}>
                      <Col xs={16} md={16}><Form.Item label="Cabo (cadastro)" name="bombaCabeamento">
                        <CampoMaterial categorias={['CABO']} placeholder="Cabo PP 3x4 mm" style={{ width: '100%' }} onEscolher={m => aplicarSimples('bombaIdCabo', m)} />
                      </Form.Item></Col>
                      <Col xs={8} md={8}>
                        <Form.Item label="Metros" name="bombaCaboMetros"
                          extra={sugerido && Number(valores.bombaCaboMetros) !== sugerido ? botao(`sugerido ${sugerido} m (bomba + 10 m)`, () => usar('bombaCaboMetros', sugerido)) : null}>
                          <CampoNumero min={0} style={{ width: '100%' }} suffix="m" />
                        </Form.Item>
                      </Col>
                      <Col xs={16} md={16}><Form.Item label="Corda de segurança (cadastro)" name="bombaCorda">
                        <CampoMaterial categorias={['CABO']} placeholder="Corda de segurança" style={{ width: '100%' }} onEscolher={m => aplicarSimples('bombaIdCorda', m)} />
                      </Form.Item></Col>
                      <Col xs={8} md={8}><Form.Item label="Metros" name="bombaCordaMetros"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                    </Row>
                  </Card>
                  <Card size="small" title="Funcionamento">
                    <Row gutter={10}>
                      <Col xs={12} md={6}><Form.Item label="Nível estático" name="bombaNivelEstatico" tooltip="Vazio: usa o do teste de vazão no desenho"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                      <Col xs={12} md={6}><Form.Item label="Nível dinâmico" name="bombaNivelDinamico" tooltip="Vazio: usa o do teste de vazão no desenho"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
                      <Col xs={24} md={12}>
                        <Form.Item label="Vazão regulada">
                          <Flex gap={8} align="center">
                            <Form.Item name="bombaVazaoEstimada" noStyle><CampoNumero min={0} style={{ width: '100%' }} suffix="L/h" /></Form.Item>
                            <Form.Item name="bombaVazaoAproximada" valuePropName="checked" noStyle><Checkbox style={{ whiteSpace: 'nowrap' }}>aproximada</Checkbox></Form.Item>
                          </Flex>
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}><Form.Item label="Cavalete de saída" name="bombaCavalete"><Input placeholder="PEAD / galvanizado" /></Form.Item></Col>
                      {daObra && (
                        <>
                          <Col xs={12} md={6}><Form.Item label="Amperagem" name="manutAmperagem"><CampoNumero min={0} style={{ width: '100%' }} suffix="A" /></Form.Item></Col>
                          <Col xs={12} md={6}><Form.Item label="Isolamento" name="manutMegometro" tooltip="Leitura do megômetro"><CampoNumero min={0} style={{ width: '100%' }} suffix="MΩ" /></Form.Item></Col>
                        </>
                      )}
                    </Row>
                  </Card>
                </Flex>
              </Col>
              <Col xs={24} xl={10} style={{ position: 'sticky', top: 8 }}>
                <Card size="small" title="Conjunto instalado">
                  {temConjunto ? (
                    <Flex vertical gap={6}>
                      <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgConjunto(conjunto, poco, { altura: 440, largura: 420 }) }} />
                      {conferencia.length > 0 && (
                        <Flex vertical gap={2}>
                          {conferencia.map(c => <Text key={c.texto} type={c.ok ? 'success' : 'warning'} style={{ fontSize: 12 }}>{c.ok ? '✓' : '⚠'} {c.texto}</Text>)}
                        </Flex>
                      )}
                    </Flex>
                  ) : <Text type="secondary">Preencha a bomba, os tubos e o cabo para ver o desenho do conjunto.</Text>}
                </Card>
              </Col>
            </Row>
            {checklistDa('bombeamento')}
            <Row gutter={12}>
              <Col xs={24} md={12}><Form.Item label="Equipe de instalação" name="equipeInstalacaoBomba"><CampoEquipe tipos={['CAMINHAO', 'GERADOR', 'BOMBA_TESTE']} idObra={obra?.idObra} /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item label="Responsável" name="respNomeBomba"><CampoResponsavel /></Form.Item></Col>
              <Col xs={24}><Form.Item label="Observações da instalação" name="bombaObsGerais"><TextArea autoSize={{ minRows: 2, maxRows: 5 }} /></Form.Item></Col>
            </Row>
          </Flex>
        );
      })(),
    },
    {
      key: 'testeVazao', label: cabecalho(<DashboardOutlined style={{ color: '#1d39c4' }} />, 'Teste de vazão', 'testeVazao', 'testeVazao'),
      children: (
        <Row gutter={12}>
          <Col xs={12} md={8}><Form.Item label="Duração do ensaio" name="testeVazaoDuracao"><CampoNumero min={0} style={{ width: '100%' }} suffix="h" /></Form.Item></Col>
          <Col xs={12} md={8}>
            <Form.Item label="Método" name="testeVazaoMetodo">
              <Select allowClear options={['Fluxo contínuo', 'Estágios', 'Air-lift (compressor)'].map(m => ({ value: m, label: m }))} />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}><Form.Item label="Vazão estabilizada" name="testeVazaoEstabilizada"><CampoNumero min={0} style={{ width: '100%' }} suffix="m³/h" /></Form.Item></Col>
          <Col xs={24} lg={14}><Card size="small" title="Leituras do bombeamento">{leituras('testeLeituras', true)}</Card></Col>
          <Col xs={24} lg={10}><Card size="small" title="Leituras da recuperação (após desligar)">{leituras('testeRecuperacao', false)}</Card></Col>
          <Col xs={24} style={{ marginTop: 8 }}>
            <Flex gap={16} wrap>
              <Statistic title="Rebaixamento" value={teste.rebaixamento ?? '—'} suffix={teste.rebaixamento !== null ? 'm' : ''} />
              <Statistic title="Vazão" value={teste.vazaoM3h ?? '—'} suffix={teste.vazaoM3h !== null ? 'm³/h' : ''} />
              <Statistic title="Vazão específica" value={teste.vazaoEspecifica ?? '—'} suffix={teste.vazaoEspecifica !== null ? 'm³/h/m' : ''} />
              <Statistic title="Recuperação" value={teste.recuperacaoPct ?? '—'} suffix={teste.recuperacaoPct !== null ? '%' : ''} />
            </Flex>
          </Col>
          <Col xs={24} style={{ marginTop: 8 }}><Form.Item label="Comportamento do nível e da recuperação" name="testeVazaoDados"><TextArea autoSize={{ minRows: 3, maxRows: 8 }} /></Form.Item></Col>
          {checklistDa('testeVazao') && <Col xs={24}>{checklistDa('testeVazao')}</Col>}
        </Row>
      ),
    },
    {
      key: 'financeiro', label: cabecalho(<DollarOutlined style={{ color: '#389e0d' }} />, 'Financeiro da obra', 'financeiro', 'financeiro'),
      children: (
        <Flex vertical gap={12}>
          <Row gutter={12}>
            <Col xs={12} md={6}><Form.Item label="Metros contratados" name="finMetrosContratados"><CampoNumero min={0} style={{ width: '100%' }} suffix="m" /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item label="Valor contratado (pacote)" name="finValorContratado"><CampoDinheiro min={0} style={{ width: '100%' }} precision={2} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item label="Valor do metro excedente" name="finValorMetroExcedente"><CampoDinheiro min={0} style={{ width: '100%' }} precision={2} /></Form.Item></Col>
            <Col xs={12} md={6}>
              <Form.Item label="Poço mais raso que o contratado">
                <Form.Item name="finAbaterFalta" valuePropName="checked" noStyle><Checkbox>abater os metros a menos</Checkbox></Form.Item>
                {valores.finAbaterFalta && (
                  <Form.Item name="finValorMetroFalta" noStyle>
                    <CampoDinheiro min={0} size="small" style={{ width: '100%', marginTop: 4 }}
                      placeholder={fin.contratados ? `${(fin.valorContratado / fin.contratados).toFixed(2)} (média)` : 'valor do metro'} />
                  </Form.Item>
                )}
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} lg={10}>
              <Card size="small" title="Adicionais (bomba, instalação, materiais...)">
                <Form.List name="finAdicionais">
                  {(campos, { add, remove }) => (
                    <Flex vertical gap={6}>
                      {campos.map(({ key, name }) => (
                        <Row key={key} gutter={6} wrap={false}>
                          <Col flex="auto"><Form.Item name={[name, 'descricao']} noStyle><Input placeholder="Descrição" /></Form.Item></Col>
                          <Col flex="130px"><Form.Item name={[name, 'valor']} noStyle><CampoDinheiro min={0} style={{ width: '100%' }} precision={2} /></Form.Item></Col>
                          <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} onClick={() => { remove(name); p.aoMudar({}); }} /></Col>
                        </Row>
                      ))}
                      <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({})}>Adicionar</Button>
                    </Flex>
                  )}
                </Form.List>
              </Card>
            </Col>
            <Col xs={24} lg={14}>
              <Card size="small" title="Pagamentos recebidos">
                <Form.List name="finPagamentos">
                  {(campos, { add, remove }) => (
                    <Flex vertical gap={6}>
                      {campos.map(({ key, name }) => (
                        <Row key={key} gutter={6} wrap={false}>
                          <Col flex="130px"><Form.Item name={[name, 'data']} noStyle><DatePicker format={FORMATOS_DATA} style={{ width: '100%' }} /></Form.Item></Col>
                          <Col flex="120px"><Form.Item name={[name, 'forma']} noStyle><Select style={{ width: '100%' }} options={FORMAS_PAGAMENTO.map(x => ({ value: x, label: x }))} /></Form.Item></Col>
                          <Col flex="130px"><Form.Item name={[name, 'valor']} noStyle><CampoDinheiro min={0} style={{ width: '100%' }} precision={2} /></Form.Item></Col>
                          <Col flex="auto"><Form.Item name={[name, 'obs']} noStyle><Input placeholder="Obs. (entrada, parcela...)" /></Form.Item></Col>
                          <Col flex="32px"><Button type="text" danger icon={<DeleteOutlined />} onClick={() => { remove(name); p.aoMudar({}); }} /></Col>
                        </Row>
                      ))}
                      <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ forma: 'PIX' })}>Registrar pagamento</Button>
                    </Flex>
                  )}
                </Form.List>
              </Card>
            </Col>
          </Row>
          <Card size="small" style={{ background: token.colorFillQuaternary }}>
            <Flex gap={24} wrap align="center">
              <Statistic title={`Contratado${fin.contratados ? ` (${fin.contratados} m)` : ''}`} value={brl(fin.valorContratado)} />
              {fin.excedente > 0 && <Statistic title={`Excedente ${fin.excedente} m × ${brl(fin.valorMetroExcedente)}`} value={brl(fin.valorExcedente)} />}
              {fin.falta > 0 && <Statistic title={`${fin.falta} m a menos`} value={fin.abatimento ? `− ${brl(fin.abatimento)}` : 'sem abatimento'} />}
              {fin.totalAdicionais > 0 && <Statistic title="Adicionais" value={brl(fin.totalAdicionais)} />}
              <Statistic title="Total da obra" value={brl(fin.total)} valueStyle={{ fontWeight: 700 }} />
              <Statistic title="Pago" value={brl(fin.pago)} />
              <Statistic title={fin.saldo > 0 ? 'Saldo a receber' : fin.saldo < 0 ? 'Crédito do cliente' : 'Quitado'} value={brl(Math.abs(fin.saldo))}
                valueStyle={{ color: fin.saldo > 0 ? token.colorError : token.colorSuccess, fontWeight: 700 }} />
            </Flex>
            {!fin.profundidade && <Text type="warning" style={{ fontSize: 12 }}>Informe a profundidade do poço (ou a perfuração) para calcular o excedente.</Text>}
          </Card>
          <Form.Item label="Observações para o cliente" name="finObs" style={{ marginBottom: 0 }}><TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder="Ex.: saldo em 2 parcelas..." /></Form.Item>
        </Flex>
      ),
    },
  ];

  // lista da esquerda: cada seção com o quanto já foi preenchido e se entra no relatório impresso
  const visiveis = daObra ? partesDaObra(servicos).map(k => secoes.find(s => s.key === k)!).filter(Boolean) : secoes;
  const itensLista: ItemLista[] = [
    ...visiveis.map(sec => {
      const pr = progresso(valores, sec.key);
      const id = sec.key === 'cliente' ? undefined : (sec.key as SecaoId);
      const fora = id && !p.secoes[id];
      return {
        chave: sec.key, titulo: tituloDe(sec.key)?.titulo || sec.key,
        estado: (pr.total && pr.feitos === pr.total ? 'concluido' : 'normal') as ItemLista['estado'],
        resumo: pr.total ? `${pr.feitos} de ${pr.total} preenchidos${fora ? ' · fora do impresso' : ''}` : (fora ? 'fora do impresso' : undefined),
      };
    }),
    ...(daObra ? [] : [{ chave: 'empresa', titulo: INFO_SECOES.empresa.titulo, resumo: p.empresa.nome || 'nome da empresa no cabeçalho' }]),
  ];
  const chaveNoImpresso = (id: SecaoId) => (
    <Tooltip title="Incluir esta seção no relatório impresso">
      <Space size={4}><Switch size="small" checked={p.secoes[id]} onChange={v => p.alternarSecao(id, v)} /><Text type="secondary" style={{ fontSize: 12 }}>no impresso</Text></Space>
    </Tooltip>
  );
  const empresa = (
    <Flex vertical gap={8}>
      <Row gutter={[12, 8]}>
        <Col xs={24} md={12}><Input placeholder="Nome da empresa" value={p.empresa.nome} onChange={e => p.setEmpresa({ nome: e.target.value })} /></Col>
        <Col xs={24} md={12}><Input placeholder="CNPJ" value={p.empresa.documento} onChange={e => p.setEmpresa({ documento: mascaraCnpj(e.target.value) })} /></Col>
        <Col xs={24} md={12}><Input placeholder="Telefone" value={p.empresa.telefone} onChange={e => p.setEmpresa({ telefone: mascaraTelefone(e.target.value) })} /></Col>
        <Col xs={24} md={12}><Input placeholder="Cidade / UF" value={p.empresa.cidade} onChange={e => p.setEmpresa({ cidade: e.target.value })} /></Col>
        <Col xs={24} md={12}><Input placeholder="Chave PIX (sai na cobrança)" value={p.empresa.pix} onChange={e => p.setEmpresa({ pix: e.target.value })} /></Col>
        <Col xs={24} md={12}><TextArea autoSize={{ minRows: 1, maxRows: 3 }} placeholder="Outros dados para pagamento (banco, agência...)"
          value={p.empresa.dadosPagamento} onChange={e => p.setEmpresa({ dadosPagamento: e.target.value })} /></Col>
      </Row>
      <div>
        <Text strong style={{ fontSize: 13 }}>Condições da garantia</Text>
        <TextArea style={{ marginTop: 4 }} autoSize={{ minRows: 3, maxRows: 8 }} value={p.empresa.textoGarantia ?? TEXTO_GARANTIA_PADRAO} onChange={e => p.setEmpresa({ textoGarantia: e.target.value })} />
      </div>
      <Space size={6}><Switch size="small" checked={p.secoes.assinaturas} onChange={v => p.alternarSecao('assinaturas', v)} /> Campos de assinatura no fim do relatório</Space>
    </Flex>
  );
  const estado = obra
    ? (p.salvoEm ? `Salvo na obra às ${p.salvoEm}.` : 'Grava sozinho na obra a cada alteração.')
    : (p.salvoEm ? `Rascunho salvo neste computador às ${p.salvoEm}. Para guardar de vez, use "Salvar arquivo".` : 'O rascunho é salvo sozinho neste computador.');
  const botaoImprimir = (
    <Dropdown.Button type="primary" icon={<PrinterOutlined />} onClick={() => p.imprimir('completo')}
      menu={{
        items: MODELOS.map(m => ({
          key: m.id,
          icon: m.id === 'cobranca' ? <DollarOutlined /> : m.id === 'vazao' ? <LineChartOutlined /> : <PrinterOutlined />,
          label: <div><div>{m.nome}</div><Text type="secondary" style={{ fontSize: 11 }}>{m.descricao}</Text></div>,
        })),
        onClick: ({ key }) => p.imprimir(key as ModeloId),
      }}>
      Imprimir
    </Dropdown.Button>
  );
  const menuArquivo = (
    <Dropdown trigger={['click']} menu={{
      items: [
        ...(!obra ? [{ key: 'novo', icon: <FileAddOutlined />, label: 'Novo relatório', onClick: p.novo }] : []),
        { key: 'abrir', icon: <UploadOutlined />, label: <Upload accept=".xml" showUploadList={false} beforeUpload={p.importar}><span>Abrir arquivo (.xml)</span></Upload> },
        { key: 'salvar', icon: <DownloadOutlined />, label: 'Salvar arquivo (.xml)', onClick: p.exportar },
      ],
    }}>
      <Button icon={<MoreOutlined />}>Mais</Button>
    </Dropdown>
  );

  return (
    <div style={obra ? undefined : { padding: 16, background: token.colorBgLayout, minHeight: '100vh' }}>
      {/* avulso (Documentos): a tela inteira, com o voltar e o título; dentro da obra, só a barra de ações */}
      {!obra && (
        <Flex align="center" gap={8} style={{ marginBottom: 12 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => (onVoltar ? onVoltar() : navigate('/relatorios'))}>Voltar</Button>
          <Title level={4} style={{ margin: 0 }}>{titulo || 'Relatório técnico avulso'}</Title>
        </Flex>
      )}
      <BarraAcoes estado={estado}>
        <Button icon={<EyeOutlined />} onClick={() => setPrevia('completo')}>Pré-visualizar</Button>
        {obra?.idObra && (
          <Tooltip title="Barras de revestimento e filtro, tubo edutor, cabo, corda, pré-filtro e cimento do relatório em Materiais da obra">
            <Button icon={<UnorderedListOutlined />} onClick={() => setLancando(true)}>Lançar materiais</Button>
          </Tooltip>
        )}
        {menuArquivo}
        {botaoImprimir}
      </BarraAcoes>

      {obra?.idObra && <LancarMateriais aberto={lancando} idObra={obra.idObra} dados={valores} catalogo={catalogo} onFechar={() => setLancando(false)} />}
      <Form form={form} layout="vertical" onValuesChange={p.aoMudar}>
        <Row gutter={[12, 12]} align="top">
          <Col xs={24} md={4} xl={4}>
            <Card size="small" title="Seções do relatório" style={{ position: 'sticky', top: 8 }}>
              <ListaEtapas grupos={[{ itens: itensLista }]} atual={secaoAtual} onEscolher={setSecaoAtual} />
              {!obra && (
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
                  {valores.cliente || 'Sem cliente'} · {valores.profundidade ? `${valores.profundidade} m` : 'sem profundidade'}{garantiaAte ? ` · garantia até ${garantiaAte}` : ''}
                </Text>
              )}
            </Card>
          </Col>
          <Col xs={24} md={20} xl={20}>
            <Card size="small">
              {secoes.map(sec => {
                const id = sec.key === 'cliente' || sec.key === 'limpeza' ? undefined : (sec.key as SecaoId);
                return (
                  <div key={sec.key} style={{ display: sec.key === secaoAtual ? 'block' : 'none' }}>
                    <TituloSecao titulo={tituloDe(sec.key)?.titulo || sec.key} ajuda={tituloDe(sec.key)?.ajuda} extra={id ? chaveNoImpresso(id) : undefined} />
                    {sec.children}
                  </div>
                );
              })}
              <div style={{ display: secaoAtual === 'empresa' ? 'block' : 'none' }}>
                <TituloSecao titulo={INFO_SECOES.empresa.titulo} ajuda={INFO_SECOES.empresa.ajuda} />
                {empresa}
              </div>
            </Card>
          </Col>
        </Row>
      </Form>

      <Drawer open={!!previa} onClose={() => setPrevia(null)} size={960} title="Pré-visualização (A4)" destroyOnHidden
        extra={<Button type="primary" icon={<PrinterOutlined />} onClick={() => { const m = previa; setPrevia(null); if (m) p.imprimir(m); }}>Imprimir este modelo</Button>}>
        {previa && (
          <Flex vertical gap={8} style={{ height: '100%' }}>
            <Segmented block value={previa} onChange={v => setPrevia(v as ModeloId)} options={MODELOS.map(m => ({ value: m.id, label: ROTULO_CURTO[m.id] }))} />
            <iframe title="Pré-visualização do relatório" srcDoc={p.html(previa)} style={{ width: '100%', flex: 1, minHeight: '75vh', border: '1px solid #e2e8f0', background: '#fff' }} />
          </Flex>
        )}
      </Drawer>
    </div>
  );
}
