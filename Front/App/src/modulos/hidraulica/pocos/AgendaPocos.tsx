// Obras de poços › Agenda, equipe e máquinas numa tela só: o calendário do mês (ou a lista dos próximos) e, ao lado, o
// dia escolhido com quem da equipe e quais máquinas estão livres, escalados ou parados. Escala-se arrastando a pessoa ou
// máquina para o compromisso (ou pelo menu da linha); os cadastros abrem por ali mesmo. Equipe e máquinas são do módulo
// (separados dos funcionários e da frota da loja). Ao salvar, os avisos de conflito aparecem sem bloquear.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button, Calendar, Card, Col, Dropdown, Empty, Input, List, Modal, Popconfirm, Row, Segmented, Select, Space, Switch, Tag, Tooltip, Typography, message,
} from 'antd';
import type { MenuProps } from 'antd';
import { MoreOutlined, PlusOutlined, ReloadOutlined, TeamOutlined, ToolOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  agendaApi, Compromisso, CompromissoForm, dataBr, diasDoCompromisso, Equipamento, EquipamentoForm, foneBr, FUNCOES_EQUIPE, FuncaoEquipe, Membro, MembroForm,
  Obra, obrasApi, SERVICOS, SITUACOES_AGENDA, SITUACOES_EQUIPAMENTO, SituacaoAgenda, SituacaoEquipamento, TIPOS_AGENDA, TIPOS_EQUIPAMENTO, TipoAgenda, TipoEquipamento,
} from './obrasApi';
import { abrirObra, navPocos, useNavPocos } from './navPocos';
import { comRecurso, escalaDoDia, RecursoNoDia, semRecurso, SituacaoNoDia, TipoRecurso } from './escalaAgenda';
import { CampoTelefone } from '../../../shared/formularios/Campos';
import { BarraFiltros, CaixaAvisos, CampoForm } from './uiPocos';

const { Text } = Typography;
const erro = (e: unknown) => message.error(e instanceof Error ? e.message : 'Erro.');
const iso = (d: Dayjs) => d.format('YYYY-MM-DD');
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEMANA_LONGA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

const vazio = (dia: string): CompromissoForm => ({
  idObra: null, tipo: 'OBRA', titulo: '', local: null, dataInicio: dia, dataFim: dia, horaInicio: null, situacao: 'AGENDADO', observacao: null, equipe: [], equipamentos: [],
});

const mostrarAvisos = (c: Compromisso) => {
  if (!c.avisos.length) return;
  Modal.warning({
    title: 'Agendado, mas atenção',
    content: <List size="small" dataSource={c.avisos} renderItem={a => <List.Item style={{ padding: '4px 0' }}>• {a.texto}</List.Item>} />,
  });
};

const CompromissoModal: React.FC<{
  aberto: Compromisso | CompromissoForm | null; equipe: Membro[]; equipamentos: Equipamento[]; obras: Obra[]; onFechar: () => void; onSalvo: () => void;
}> = ({ aberto, equipe, equipamentos, obras, onFechar, onSalvo }) => {
  const [f, setF] = useState<CompromissoForm>(vazio(iso(dayjs())));
  const existente = aberto && 'idAgenda' in aberto ? aberto : null;
  useEffect(() => {
    if (!aberto) return;
    setF('idAgenda' in aberto ? { ...aberto, equipe: aberto.equipe.map(x => x.id), equipamentos: aberto.equipamentos.map(x => x.id) } : { ...aberto });
  }, [aberto]);
  const mudar = (x: Partial<CompromissoForm>) => setF(a => ({ ...a, ...x }));
  const escolherObra = (idObra: number | undefined) => {
    const o = obras.find(x => x.idObra === idObra);
    if (!o) { mudar({ idObra: null }); return; }
    mudar({ idObra: o.idObra, titulo: f.titulo || o.titulo || `${o.servicos.map(s => SERVICOS[s]).join(' + ')} - ${o.cliente}`, local: f.local || o.cidade || null,
      tipo: o.servicos.length === 1 && (o.servicos[0] === 'MANUTENCAO' || o.servicos[0] === 'LIMPEZA') ? 'MANUTENCAO' : f.tipo });
  };
  const salvar = async () => {
    try {
      const c = existente ? await agendaApi.salvar(existente.idAgenda, f) : await agendaApi.criar(f);
      message.success(existente ? 'Compromisso salvo.' : 'Agendado.');
      mostrarAvisos(c);
      onSalvo();
    } catch (e) { erro(e); }
  };
  const mudarSituacao = async (s: SituacaoAgenda) => {
    if (!existente) return;
    try { await agendaApi.mudar(existente.idAgenda, s); message.success(`Compromisso ${SITUACOES_AGENDA[s].texto.toLowerCase()}.`); onSalvo(); } catch (e) { erro(e); }
  };
  return (
    <Modal open={!!aberto} title={existente ? 'Compromisso' : 'Novo compromisso'} okText="Salvar" cancelText="Voltar" onOk={salvar} onCancel={onFechar} width={680} destroyOnHidden
      footer={(botoes) => (
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            {existente && existente.situacao === 'AGENDADO' && <Button onClick={() => mudarSituacao('REALIZADO')}>Marcar realizado</Button>}
            {existente && existente.situacao === 'AGENDADO' && <Button danger onClick={() => mudarSituacao('CANCELADO')}>Cancelar</Button>}
            {existente && existente.situacao !== 'AGENDADO' && <Button onClick={() => mudarSituacao('AGENDADO')}>Voltar para agendado</Button>}
            {existente && (
              <Popconfirm title="Apagar o compromisso?" description="Use para o que foi lançado por engano (o cancelado fica no histórico)." okText="Apagar" cancelText="Voltar"
                onConfirm={async () => { try { await agendaApi.remover(existente.idAgenda); onSalvo(); } catch (e) { erro(e); } }}>
                <Button type="text" danger>Apagar</Button>
              </Popconfirm>
            )}
          </Space>
          <Space>{botoes}</Space>
        </Space>
      )}>
      <Space direction="vertical" style={{ width: '100%' }} size={10}>
        {existente?.avisos.length
          ? <CaixaAvisos titulo="Atenção neste compromisso" itens={existente.avisos.map((a, i) => ({ chave: String(i), gravidade: 'MEDIA' as const, texto: a.texto }))} />
          : null}
        <Row gutter={[12, 12]}>
          <Col span={14}><CampoForm rotulo="Obra (opcional)">
            <Select allowClear showSearch optionFilterProp="label" style={{ width: '100%' }} placeholder="Sem obra (ex.: visita de orçamento)" value={f.idObra ?? undefined}
              onChange={escolherObra} options={obras.map(o => ({ value: o.idObra, label: `Nº ${o.idObra} · ${o.titulo || o.cliente}${o.cidade ? ` · ${o.cidade}` : ''}` }))} />
          </CampoForm></Col>
          <Col span={10}><CampoForm rotulo="Tipo">
            <Select style={{ width: '100%' }} value={f.tipo} onChange={tipo => mudar({ tipo })}
              options={(Object.keys(TIPOS_AGENDA) as TipoAgenda[]).map(t => ({ value: t, label: TIPOS_AGENDA[t].texto }))} />
          </CampoForm></Col>
        </Row>
        <Row gutter={[12, 12]}>
          <Col span={14}><CampoForm rotulo="Título"><Input maxLength={150} value={f.titulo} onChange={e => mudar({ titulo: e.target.value })} placeholder="Ex.: Perfuração - Sítio São José" /></CampoForm></Col>
          <Col span={10}><CampoForm rotulo="Local"><Input maxLength={150} value={f.local || ''} onChange={e => mudar({ local: e.target.value || null })} placeholder="Cidade / endereço" /></CampoForm></Col>
        </Row>
        <Row gutter={[12, 12]}>
          <Col span={8}><CampoForm rotulo="Início"><Input type="date" value={f.dataInicio} onChange={e => mudar({ dataInicio: e.target.value, dataFim: f.dataFim < e.target.value ? e.target.value : f.dataFim })} /></CampoForm></Col>
          <Col span={8}><CampoForm rotulo="Fim"><Input type="date" value={f.dataFim} min={f.dataInicio} onChange={e => mudar({ dataFim: e.target.value })} /></CampoForm></Col>
          <Col span={8}><CampoForm rotulo="Hora (opcional)"><Input type="time" value={f.horaInicio || ''} onChange={e => mudar({ horaInicio: e.target.value || null })} /></CampoForm></Col>
        </Row>
        <CampoForm rotulo="Quem vai">
          <Select mode="multiple" style={{ width: '100%' }} placeholder="Equipe" value={f.equipe} onChange={v => mudar({ equipe: v })} optionFilterProp="label"
            options={equipe.map(m => ({ value: m.idMembro, label: `${m.nome} (${FUNCOES_EQUIPE[m.funcao].toLowerCase()})` }))} />
        </CampoForm>
        <CampoForm rotulo="Equipamentos">
          <Select mode="multiple" style={{ width: '100%' }} placeholder="Sonda, caminhão, compressor..." value={f.equipamentos} onChange={v => mudar({ equipamentos: v })} optionFilterProp="label"
            options={equipamentos.map(e => ({
              value: e.idEquipamento, label: `${e.nome}${e.identificacao ? ` · ${e.identificacao}` : ''}${e.situacao !== 'ATIVO' ? ` (${SITUACOES_EQUIPAMENTO[e.situacao].texto.toLowerCase()})` : ''}`,
            }))} />
        </CampoForm>
        <CampoForm rotulo="Observação"><Input maxLength={255} value={f.observacao || ''} onChange={e => mudar({ observacao: e.target.value || null })} /></CampoForm>
        {existente?.idObra && (
          <Button size="small" type="link" style={{ padding: 0 }} onClick={() => { onFechar(); abrirObra(existente.idObra!); }}>
            Abrir a obra Nº {existente.idObra}{existente.cliente ? ` · ${existente.cliente}` : ''}{existente.clienteTelefone ? ` · ${foneBr(existente.clienteTelefone)}` : ''}
          </Button>
        )}
      </Space>
    </Modal>
  );
};

/** Etiqueta do compromisso no calendário e na lista; aceita soltar uma pessoa ou máquina arrastada do painel. */
const Etiqueta: React.FC<{ c: Compromisso; onClick: () => void; onSoltar?: (tipo: TipoRecurso, id: number) => void }> = ({ c, onClick, onSoltar }) => {
  const [alvo, setAlvo] = useState(false);
  const aceita = !!onSoltar && c.situacao === 'AGENDADO';
  return (
    <div onClick={e => { e.stopPropagation(); onClick(); }}
      onDragOver={aceita ? e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (!alvo) setAlvo(true); } : undefined}
      onDragLeave={aceita ? () => setAlvo(false) : undefined}
      onDrop={aceita ? e => {
        e.preventDefault(); e.stopPropagation(); setAlvo(false);
        const [tipo, id] = e.dataTransfer.getData('text/plain').split(':');
        if ((tipo === 'PESSOA' || tipo === 'MAQUINA') && Number(id)) onSoltar!(tipo, Number(id));
      } : undefined}
      style={{
        background: alvo ? 'var(--p-cor-clara)' : c.situacao === 'CANCELADO' ? '#f5f5f5' : `${TIPOS_AGENDA[c.tipo].cor}1a`, borderLeft: `3px solid ${TIPOS_AGENDA[c.tipo].cor}`,
        outline: alvo ? '2px dashed var(--p-cor)' : undefined,
        padding: '2px 5px', marginBottom: 2, borderRadius: 4, fontSize: 12, lineHeight: 1.4, cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
        textDecoration: c.situacao === 'CANCELADO' ? 'line-through' : undefined, opacity: c.situacao === 'REALIZADO' ? 0.6 : 1,
      }}>
      {c.avisos.length ? <WarningOutlined style={{ color: '#d48806', marginRight: 3 }} /> : null}
      {c.horaInicio ? `${c.horaInicio} ` : ''}{c.titulo}
      {(c.equipe.length > 0 || c.equipamentos.length > 0) && <span style={{ opacity: .65 }}> · {c.equipe.length + c.equipamentos.length}<TeamOutlined style={{ marginLeft: 2 }} /></span>}
    </div>
  );
};

const MembroModal: React.FC<{ aberto: Membro | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ aberto, onFechar, onSalvo }) => {
  const [f, setF] = useState<MembroForm>({ nome: '', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: true });
  useEffect(() => { if (aberto) setF(aberto === 'novo' ? { nome: '', funcao: 'AJUDANTE', telefone: null, observacao: null, ativo: true } : { ...aberto }); }, [aberto]);
  const salvar = async () => {
    try { if (aberto === 'novo') await agendaApi.criarMembro(f); else if (aberto) await agendaApi.salvarMembro(aberto.idMembro, f); onSalvo(); }
    catch (e) { erro(e); }
  };
  return (
    <Modal open={!!aberto} title={aberto === 'novo' ? 'Nova pessoa da equipe' : 'Pessoa da equipe'} okText="Salvar" cancelText="Voltar" onOk={salvar} onCancel={onFechar} destroyOnHidden>
      <Space direction="vertical" style={{ width: '100%' }} size={10}>
        <CampoForm rotulo="Nome"><Input maxLength={100} value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} /></CampoForm>
        <Row gutter={[12, 12]}>
          <Col span={12}><CampoForm rotulo="Função">
            <Select style={{ width: '100%' }} value={f.funcao} onChange={funcao => setF({ ...f, funcao })}
              options={(Object.keys(FUNCOES_EQUIPE) as FuncaoEquipe[]).map(x => ({ value: x, label: FUNCOES_EQUIPE[x] }))} />
          </CampoForm></Col>
          <Col span={12}><CampoForm rotulo="Telefone"><CampoTelefone value={f.telefone} onChange={t => setF({ ...f, telefone: t || null })} /></CampoForm></Col>
        </Row>
        <CampoForm rotulo="Observação"><Input maxLength={255} value={f.observacao || ''} onChange={e => setF({ ...f, observacao: e.target.value || null })} /></CampoForm>
        <Space><Switch checked={f.ativo} onChange={ativo => setF({ ...f, ativo })} /><Text>{f.ativo ? 'Ativo' : 'Inativo (some da escala)'}</Text></Space>
      </Space>
    </Modal>
  );
};

const EquipamentoModal: React.FC<{ aberto: Equipamento | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ aberto, onFechar, onSalvo }) => {
  const [f, setF] = useState<EquipamentoForm>({ nome: '', tipo: 'SONDA', identificacao: null, situacao: 'ATIVO', observacao: null });
  useEffect(() => { if (aberto) setF(aberto === 'novo' ? { nome: '', tipo: 'SONDA', identificacao: null, situacao: 'ATIVO', observacao: null } : { ...aberto }); }, [aberto]);
  const salvar = async () => {
    try { if (aberto === 'novo') await agendaApi.criarEquipamento(f); else if (aberto) await agendaApi.salvarEquipamento(aberto.idEquipamento, f); onSalvo(); }
    catch (e) { erro(e); }
  };
  return (
    <Modal open={!!aberto} title={aberto === 'novo' ? 'Nova máquina ou equipamento' : 'Máquina ou equipamento'} okText="Salvar" cancelText="Voltar" onOk={salvar} onCancel={onFechar} destroyOnHidden>
      <Space direction="vertical" style={{ width: '100%' }} size={10}>
        <CampoForm rotulo="Nome"><Input maxLength={100} value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Sonda roto-pneumática 1" /></CampoForm>
        <Row gutter={[12, 12]}>
          <Col span={12}><CampoForm rotulo="Tipo">
            <Select style={{ width: '100%' }} value={f.tipo} onChange={tipo => setF({ ...f, tipo })}
              options={(Object.keys(TIPOS_EQUIPAMENTO) as TipoEquipamento[]).map(x => ({ value: x, label: TIPOS_EQUIPAMENTO[x] }))} />
          </CampoForm></Col>
          <Col span={12}><CampoForm rotulo="Placa / nº de série"><Input maxLength={30} value={f.identificacao || ''} onChange={e => setF({ ...f, identificacao: e.target.value || null })} /></CampoForm></Col>
        </Row>
        <CampoForm rotulo="Situação">
          <Select style={{ width: '100%' }} value={f.situacao} onChange={situacao => setF({ ...f, situacao })}
            options={(Object.keys(SITUACOES_EQUIPAMENTO) as SituacaoEquipamento[]).map(x => ({ value: x, label: SITUACOES_EQUIPAMENTO[x].texto }))} />
        </CampoForm>
        <CampoForm rotulo="Observação"><Input maxLength={255} value={f.observacao || ''} onChange={e => setF({ ...f, observacao: e.target.value || null })} placeholder="Ex.: na oficina até dia 30" /></CampoForm>
      </Space>
    </Modal>
  );
};

const SELO_DIA: Record<SituacaoNoDia, { classe: string; texto: string }> = {
  LIVRE: { classe: 's-livre', texto: 'livre' }, ESCALADO: { classe: 's-uso', texto: 'escalado' }, CONFLITO: { classe: 's-conflito', texto: 'em dois lugares' },
  MANUTENCAO: { classe: 's-manut', texto: 'manutenção' }, INATIVO: { classe: 's-livre', texto: 'inativo' },
};
const sigla = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

/** Painel ao lado do calendário: o dia escolhido, os compromissos dele e quem da equipe e quais máquinas estão livres ou
 *  escalados. Arrastar uma linha para um compromisso no calendário (ou usar Escalar) põe a pessoa/máquina nele. */
const PainelEscala: React.FC<{
  dia: string; recursos: RecursoNoDia[]; doDia: Compromisso[];
  onEscalar: (c: Compromisso, tipo: TipoRecurso, id: number) => void; onTirar: (c: Compromisso, tipo: TipoRecurso, id: number) => void;
  onEditar: (tipo: TipoRecurso, id: number) => void; onNovo: (tipo: TipoRecurso) => void; onAgendar: () => void; onAbrir: (c: Compromisso) => void;
}> = ({ dia, recursos, doDia, onEscalar, onTirar, onEditar, onNovo, onAgendar, onAbrir }) => {
  const [inativos, setInativos] = useState(false);
  const titulo = `${SEMANA_LONGA[dayjs(dia).day()]}, ${dayjs(dia).format('DD/MM')}`;
  const agendados = doDia.filter(c => c.situacao === 'AGENDADO');
  const linha = (r: RecursoNoDia) => {
    const escalavel = r.situacao !== 'INATIVO';
    const menu: MenuProps['items'] = [
      ...agendados.filter(c => !r.onde.includes(c)).map(c => ({ key: `+${c.idAgenda}`, label: `Escalar em ${c.titulo}`, onClick: () => onEscalar(c, r.tipo, r.id) })),
      ...r.onde.map(c => ({ key: `-${c.idAgenda}`, danger: true, label: `Tirar de ${c.titulo}`, onClick: () => onTirar(c, r.tipo, r.id) })),
      ...(agendados.length || r.onde.length ? [{ type: 'divider' as const }] : []),
      { key: 'editar', label: r.tipo === 'PESSOA' ? 'Editar a pessoa' : 'Editar a máquina', onClick: () => onEditar(r.tipo, r.id) },
    ];
    return (
      <div className="p-recurso" key={`${r.tipo}${r.id}`} draggable={escalavel} style={{ cursor: escalavel ? 'grab' : 'default', opacity: r.situacao === 'INATIVO' ? .55 : 1 }}
        onDragStart={e => { e.dataTransfer.setData('text/plain', `${r.tipo}:${r.id}`); e.dataTransfer.effectAllowed = 'copy'; }}>
        <span className="p-ava">{r.tipo === 'MAQUINA' ? <ToolOutlined /> : sigla(r.nome)}</span>
        <div style={{ minWidth: 0 }}>
          <div className="p-nome">{r.nome}</div>
          <div className="p-det">{r.onde.length ? `em ${r.onde.map(c => c.titulo).join(' e ')}` : r.detalhe}</div>
        </div>
        <Space size={4}>
          <span className={`p-selo ${SELO_DIA[r.situacao].classe}`}>{SELO_DIA[r.situacao].texto}</span>
          <Dropdown menu={{ items: menu }} trigger={['click']}><Button size="small" type="text" icon={<MoreOutlined />} /></Dropdown>
        </Space>
      </div>
    );
  };
  const grupo = (tipo: TipoRecurso, nome: string, novo: string) => {
    const doTipo = recursos.filter(r => r.tipo === tipo && (inativos || r.situacao !== 'INATIVO'));
    const livres = doTipo.filter(r => r.situacao === 'LIVRE').length;
    return (
      <>
        <div className="p-cab" style={{ borderTop: '1px solid var(--p-linha)', paddingTop: 12 }}>
          <span className="p-rotulo">{nome} <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>· {livres} livre(s)</span></span>
          <button type="button" className="p-link" onClick={() => onNovo(tipo)}><PlusOutlined /> {novo}</button>
        </div>
        {doTipo.length ? doTipo.map(linha) : <div className="p-vazio">Ninguém cadastrado ainda.</div>}
      </>
    );
  };
  return (
    <div className="p-cartao" style={{ position: 'sticky', top: 8 }}>
      <div className="p-cab">
        <h2>{titulo}</h2>
        <Btn tipo="peq prim" icone={<PlusOutlined />} onClick={onAgendar}>Agendar neste dia</Btn>
      </div>
      <div style={{ padding: '0 20px 10px' }}>
        {doDia.length
          ? doDia.map(c => <Etiqueta key={c.idAgenda} c={c} onClick={() => onAbrir(c)} onSoltar={(tipo, id) => onEscalar(c, tipo, id)} />)
          : <Text type="secondary">Nada agendado neste dia.</Text>}
      </div>
      {grupo('PESSOA', 'Equipe', 'Nova pessoa')}
      {grupo('MAQUINA', 'Máquinas', 'Nova máquina')}
      <div className="p-rodape" style={{ justifyContent: 'space-between' }}>
        <Text type="secondary" style={{ fontSize: 13 }}>Arraste uma linha para um compromisso no calendário para escalar.</Text>
        <button type="button" className="p-link" onClick={() => setInativos(!inativos)}>{inativos ? 'esconder inativos' : 'mostrar inativos'}</button>
      </div>
    </div>
  );
};

const Btn: React.FC<{ onClick: () => void; icone?: React.ReactNode; tipo?: string; children: React.ReactNode }> = ({ onClick, icone, tipo = '', children }) => (
  <button type="button" className={`p-btn ${tipo}`} onClick={onClick}>{icone}{children}</button>
);

/** Agenda, equipe e máquinas numa tela só: o calendário à esquerda e, à direita, o dia escolhido com quem está livre. */
const AgendaPocos: React.FC = () => {
  const nav = useNavPocos();
  const [mes, setMes] = useState<Dayjs>(dayjs());
  const [dia, setDia] = useState(iso(dayjs()));
  const [lista, setLista] = useState<Compromisso[]>([]);
  const [equipe, setEquipe] = useState<Membro[]>([]);
  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [aberto, setAberto] = useState<Compromisso | CompromissoForm | null>(null);
  // "cadastrar a equipe / as máquinas" (Primeiros passos) abre o cadastro novo direto
  const pedida = navPocos.get().subvista;
  const [membro, setMembro] = useState<Membro | 'novo' | null>(pedida === 'NOVA_PESSOA' ? 'novo' : null);
  const [maquina, setMaquina] = useState<Equipamento | 'novo' | null>(pedida === 'NOVA_MAQUINA' ? 'novo' : null);
  const [vista, setVista] = useState<'MES' | 'PROXIMOS'>('MES');
  const carregar = useCallback(async () => {
    try { setLista(await agendaApi.periodo(iso(mes.startOf('month').subtract(7, 'day')), iso(mes.endOf('month').add(42, 'day')))); } catch (e) { erro(e); }
  }, [mes]);
  useEffect(() => { carregar(); }, [carregar]);
  const carregarRecursos = useCallback(() => {
    agendaApi.equipe(true).then(setEquipe).catch(() => setEquipe([]));
    agendaApi.equipamentos(true).then(setEquipamentos).catch(() => setEquipamentos([]));
  }, []);
  useEffect(() => {
    carregarRecursos();
    obrasApi.obras().then(l => setObras(l.filter(o => o.situacao !== 'CANCELADA'))).catch(() => setObras([]));
  }, [carregarRecursos]);
  // "Agendar" vindo da obra: abre o compromisso novo já preenchido
  useEffect(() => {
    if (nav.aba !== 'agenda' || !nav.agendarObra) return;
    obrasApi.obra(nav.agendarObra).then(o => {
      const d = o.dataPrevisao && o.dataPrevisao >= iso(dayjs()) ? o.dataPrevisao : iso(dayjs());
      setMes(dayjs(d)); setDia(d);
      setAberto({ ...vazio(d), idObra: o.idObra, titulo: o.titulo || `${o.servicos.map(s => SERVICOS[s]).join(' + ')} - ${o.cliente}`, local: o.cidade || null,
        tipo: o.servicos.length === 1 && (o.servicos[0] === 'MANUTENCAO' || o.servicos[0] === 'LIMPEZA') ? 'MANUTENCAO' : 'OBRA' });
      navPocos.trocarAba('agenda');
    }).catch(erro);
  }, [nav.pedido]);   // eslint-disable-line react-hooks/exhaustive-deps
  const porDia = useMemo(() => {
    const m = new Map<string, Compromisso[]>();
    for (const c of lista) for (const d of diasDoCompromisso(c)) m.set(d, [...(m.get(d) || []), c]);
    return m;
  }, [lista]);
  const hoje = iso(dayjs());
  const proximos = lista.filter(c => c.dataFim >= hoje && c.situacao !== 'CANCELADO').slice(0, 60);
  const comAviso = lista.filter(c => c.avisos.length && c.dataFim >= hoje);
  const doDia = porDia.get(dia) || [];
  const recursos = escalaDoDia(equipe, equipamentos, lista, dia, m => FUNCOES_EQUIPE[m.funcao], e => TIPOS_EQUIPAMENTO[e.tipo]);

  const gravar = async (c: Compromisso, form: CompromissoForm, ok: string) => {
    try { const r = await agendaApi.salvar(c.idAgenda, form); message.success(ok); mostrarAvisos(r); carregar(); } catch (e) { erro(e); }
  };
  const nome = (tipo: TipoRecurso, id: number) => recursos.find(r => r.tipo === tipo && r.id === id)?.nome || 'Escalado';
  const escalar = (c: Compromisso, tipo: TipoRecurso, id: number) => {
    const form = comRecurso(c, tipo, id);
    if (!form) { message.info(`${nome(tipo, id)} já está em ${c.titulo}.`); return; }
    gravar(c, form, `${nome(tipo, id)} escalado em ${c.titulo}.`);
  };
  const tirar = (c: Compromisso, tipo: TipoRecurso, id: number) => gravar(c, semRecurso(c, tipo, id), `${nome(tipo, id)} saiu de ${c.titulo}.`);
  const escolherDia = (d: Dayjs) => { setDia(iso(d)); if (!d.isSame(mes, 'month')) setMes(d); };

  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      <BarraFiltros
        filtros={<>
          <Segmented value={vista} onChange={v => setVista(v as 'MES' | 'PROXIMOS')} options={[{ value: 'MES', label: 'Mês' }, { value: 'PROXIMOS', label: 'Próximos' }]} />
          {(Object.keys(TIPOS_AGENDA) as TipoAgenda[]).map(t => <Tag key={t} color={TIPOS_AGENDA[t].cor} style={{ margin: 0 }}>{TIPOS_AGENDA[t].texto}</Tag>)}
        </>}
        acoes={<>
          <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} onClick={() => { carregar(); carregarRecursos(); }} /></Tooltip>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAberto(vazio(dia))}>Agendar</Button>
        </>} />
      <CaixaAvisos titulo={`${comAviso.length} compromisso(s) com aviso`} itens={comAviso.slice(0, 5).map(c => ({
        chave: String(c.idAgenda), gravidade: 'MEDIA' as const,
        texto: <><b>{dataBr(c.dataInicio)} · {c.titulo}</b>: {c.avisos.map(a => a.texto).join(' ')}</>,
        acao: { rotulo: 'Abrir', onClick: () => setAberto(c) },
      }))} />
      <Row gutter={[14, 14]} align="top">
        <Col xs={24} xl={16} xxl={17}>
          {vista === 'MES'
            ? (
              <Card size="small">
                <Calendar value={dayjs(dia)} onPanelChange={d => { setMes(d); setDia(iso(d)); }} onSelect={(d, info) => { if (info.source === 'date') escolherDia(d); }}
                  cellRender={(d, info) => {
                    if (info.type !== 'date') return info.originNode;
                    const itens = porDia.get(iso(d)) || [];
                    return <div>{itens.slice(0, 4).map(c => <Etiqueta key={c.idAgenda} c={c} onClick={() => setAberto(c)} onSoltar={(tipo, id) => escalar(c, tipo, id)} />)}
                      {itens.length > 4 && <Text type="secondary" style={{ fontSize: 12 }}>+{itens.length - 4}</Text>}</div>;
                  }} />
              </Card>
            )
            : (
              <Card size="small" title="Próximos compromissos">
                <List dataSource={proximos} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada agendado" /> }}
                  renderItem={c => (
                    <List.Item style={{ cursor: 'pointer', background: diasDoCompromisso(c).includes(dia) ? 'var(--p-cor-clara)' : undefined }}
                      onClick={() => { setDia(c.dataInicio < hoje ? hoje : c.dataInicio); setAberto(c); }}
                      onDragOver={c.situacao === 'AGENDADO' ? e => e.preventDefault() : undefined}
                      onDrop={c.situacao === 'AGENDADO' ? e => {
                        e.preventDefault();
                        const [tipo, id] = e.dataTransfer.getData('text/plain').split(':');
                        if ((tipo === 'PESSOA' || tipo === 'MAQUINA') && Number(id)) escalar(c, tipo, Number(id));
                      } : undefined}
                      extra={<Space direction="vertical" size={2} style={{ alignItems: 'flex-end' }}>
                        <Tag color={SITUACOES_AGENDA[c.situacao].cor}>{SITUACOES_AGENDA[c.situacao].texto}</Tag>
                        {c.avisos.length ? <Tooltip title={c.avisos.map(a => a.texto).join(' ')}><Tag color="warning" icon={<WarningOutlined />}>{c.avisos.length} aviso(s)</Tag></Tooltip> : null}
                      </Space>}>
                      <List.Item.Meta
                        avatar={<div style={{ width: 64, textAlign: 'center', borderLeft: `3px solid ${TIPOS_AGENDA[c.tipo].cor}`, paddingLeft: 6 }}>
                          <div style={{ fontWeight: 600 }}>{dataBr(c.dataInicio).slice(0, 5)}</div>
                          <Text type="secondary" style={{ fontSize: 12 }}>{SEMANA[new Date(`${c.dataInicio}T12:00:00`).getDay()]}{c.dataFim !== c.dataInicio ? ` → ${dataBr(c.dataFim).slice(0, 5)}` : ''}</Text>
                        </div>}
                        title={<>{c.horaInicio ? `${c.horaInicio} · ` : ''}{c.titulo}</>}
                        description={<>
                          {[TIPOS_AGENDA[c.tipo].texto, c.local, c.cliente].filter(Boolean).join(' · ')}
                          <div>{c.equipe.map(m => <Tag key={`m${m.id}`}>{m.nome}</Tag>)}{c.equipamentos.map(e => <Tag key={`e${e.id}`} color="cyan">{e.nome}</Tag>)}</div>
                        </>} />
                    </List.Item>
                  )} />
              </Card>
            )}
        </Col>
        <Col xs={24} xl={8} xxl={7}>
          <PainelEscala dia={dia} recursos={recursos} doDia={doDia} onEscalar={escalar} onTirar={tirar} onAbrir={setAberto} onAgendar={() => setAberto(vazio(dia))}
            onNovo={tipo => (tipo === 'PESSOA' ? setMembro('novo') : setMaquina('novo'))}
            onEditar={(tipo, id) => (tipo === 'PESSOA' ? setMembro(equipe.find(m => m.idMembro === id) || null) : setMaquina(equipamentos.find(e => e.idEquipamento === id) || null))} />
        </Col>
      </Row>
      <CompromissoModal aberto={aberto} equipe={equipe.filter(m => m.ativo)} equipamentos={equipamentos.filter(e => e.situacao !== 'INATIVO')} obras={obras}
        onFechar={() => setAberto(null)} onSalvo={() => { setAberto(null); carregar(); }} />
      <MembroModal aberto={membro} onFechar={() => setMembro(null)} onSalvo={() => { setMembro(null); carregarRecursos(); carregar(); }} />
      <EquipamentoModal aberto={maquina} onFechar={() => setMaquina(null)} onSalvo={() => { setMaquina(null); carregarRecursos(); carregar(); }} />
    </Space>
  );
};

export default AgendaPocos;
