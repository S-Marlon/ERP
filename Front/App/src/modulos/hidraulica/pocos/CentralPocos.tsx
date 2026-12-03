// Obras de poços › Central (tela inicial do módulo), no visual novo: faixa escura com o resumo do dia (a receber, obras
// em andamento, contatos, agenda) e os acessos rápidos; embaixo, subindo por cima da faixa, o que fazer (uma lista só, por
// urgência, cada item com o botão que leva aonde se resolve), a equipe e as máquinas hoje e os documentos a emitir com as
// obras por etapa. As regras ficam em centralHoje.ts.
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Col, Popover, Progress, Row, Segmented, Space, Statistic, Table, Tag, Tooltip, Typography, message } from 'antd';
import {
  CalendarOutlined, CalculatorOutlined, DollarOutlined, FileTextOutlined, InboxOutlined, PhoneOutlined, PrinterOutlined, ReloadOutlined,
  TeamOutlined, ToolOutlined, WhatsAppOutlined,
} from '@ant-design/icons';
import {
  agendaApi, Central, centralApi, ClientePlano, Compromisso, Equipamento, FaseContrato, FASES_CONTRATO, foneBr, FUNCOES_EQUIPE, Membro,
} from './obrasApi';
import { abrirFichaCliente, abrirFichaPoco, abrirObra, documentosDaObra, navPocos } from './navPocos';
import { OrcamentoRapido } from './OrcamentoContrato';
import { PrimeirosPassos } from './InicioPocos';
import { GRUPOS_TAREFA, recursosDeHoje, resumoTarefas, ROTULO_ACAO, SituacaoRecurso, Tarefa, tarefasDoDia } from './centralHoje';
import './temaPocos.css';

const { Text } = Typography;
const brl0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const FASES: FaseContrato[] = ['NEGOCIACAO', 'SINAL', 'EXECUCAO', 'FECHAMENTO'];
const COR_GRAVIDADE = { ALTA: 'var(--p-vermelho)', MEDIA: 'var(--p-laranja)', BAIXA: 'var(--p-cinza)' };
const SELO: Record<SituacaoRecurso, { classe: string; texto: string }> = {
  EM_USO: { classe: 's-uso', texto: 'em obra' }, LIVRE: { classe: 's-livre', texto: 'livre' },
  PRONTO: { classe: 's-ok', texto: 'pronta' }, MANUTENCAO: { classe: 's-manut', texto: 'manutenção' },
};
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const dataDeHoje = () => { const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

/** Vai para o lugar onde a tarefa se resolve. */
const resolver = (t: Tarefa) => {
  if (t.acao === 'CONTATOS') return navPocos.ir({ aba: 'atendimento' });
  if (t.acao === 'SENSORES') return navPocos.ir({ aba: 'iot' });
  if (t.acao === 'RECEBER') return navPocos.ir({ aba: 'obras', vista: 'RECEBER' });
  if (t.acao === 'POCO' && t.idPoco) return abrirFichaPoco(t.idPoco);
  if (t.acao === 'CLIENTE' && t.idCliente) return abrirFichaCliente(t.idCliente);
  if (t.idObra) abrirObra(t.idObra, t.acao === 'PROCESSO' ? 'PROCESSO' : t.acao === 'COBRANCA' ? 'COBRANCA' : t.acao === 'MATERIAIS' ? 'MATERIAIS' : 'RELATORIO');
};

const Btn: React.FC<{ onClick: () => void; icone?: React.ReactNode; tipo?: string; children: React.ReactNode }> = ({ onClick, icone, tipo = '', children }) => (
  <button type="button" className={`p-btn ${tipo}`} onClick={onClick}>{icone}{children}</button>
);

/** O que fazer: uma lista só, agrupada por urgência; "Quando puder" mostra as primeiras e abre o resto. */
const OQueFazer: React.FC<{ tarefas: Tarefa[] }> = ({ tarefas }) => {
  const [tudo, setTudo] = useState(false);
  const primeira = tarefas[0]?.chave;
  return (
    <div className="p-cartao">
      <div className="p-cab"><h2>O que fazer</h2><span className="p-extra">ordenado por urgência</span></div>
      {!tarefas.length && <div className="p-vazio">Nada pendente: contratos, cobranças e contatos em dia.</div>}
      {GRUPOS_TAREFA.map(g => {
        const doGrupo = tarefas.filter(t => t.gravidade === g.gravidade);
        if (!doGrupo.length) return null;
        const limite = tudo || g.gravidade === 'ALTA' ? doGrupo.length : 6;
        return (
          <div className="p-grupo" key={g.gravidade}>
            <div className="p-rotulo"><span className="p-bolinha" style={{ background: COR_GRAVIDADE[g.gravidade] }} />{g.titulo} <small>· {doGrupo.length}</small></div>
            {doGrupo.slice(0, limite).map(t => (
              <div className="p-tarefa" key={t.chave}>
                <span className="p-barra" style={{ background: COR_GRAVIDADE[g.gravidade] }} />
                <div><div className="p-oque">{t.texto}</div><div className="p-onde">{t.onde}{t.valor ? ` · ${brl0(t.valor)}` : ''}</div></div>
                <Btn tipo={`peq${t.chave === primeira ? ' prim' : ''}`} onClick={() => resolver(t)}>{ROTULO_ACAO[t.acao]}</Btn>
              </div>
            ))}
            {doGrupo.length > limite && <button type="button" className="p-link" onClick={() => setTudo(true)}>mais {doGrupo.length - limite}</button>}
          </div>
        );
      })}
    </div>
  );
};

/** A equipe e as máquinas hoje, pela agenda do dia. */
const EquipeEMaquinas: React.FC<{ equipe: Membro[] | null; maquinas: Equipamento[] | null; agenda: Compromisso[] }> = ({ equipe, maquinas, agenda }) => {
  const recursos = equipe && maquinas ? recursosDeHoje(equipe, maquinas, agenda, m => FUNCOES_EQUIPE[m.funcao].toLowerCase()) : null;
  return (
    <div className="p-cartao">
      <div className="p-cab"><h2>Equipe e máquinas</h2><button type="button" className="p-link" onClick={() => navPocos.ir({ aba: 'agenda', subvista: 'EQUIPE' })}>ajustar</button></div>
      {recursos === null && <div className="p-vazio">carregando...</div>}
      {recursos && !recursos.length && <div className="p-vazio">Cadastre a equipe e as máquinas para ver aqui quem está livre e o que está parado.</div>}
      {recursos?.slice(0, 8).map(r => (
        <div className="p-recurso" key={r.chave}>
          <span className="p-ava">{r.sigla}</span>
          <div style={{ minWidth: 0 }}><div className="p-nome">{r.nome}</div><div className="p-det">{r.detalhe}</div></div>
          <span className={`p-selo ${SELO[r.situacao].classe}`}>{SELO[r.situacao].texto}</span>
        </div>
      ))}
      <div className="p-rodape">
        <Btn tipo="peq" icone={<TeamOutlined />} onClick={() => navPocos.ir({ aba: 'agenda' })}>Designar</Btn>
        <Btn tipo="peq" icone={<ToolOutlined />} onClick={() => navPocos.ir({ aba: 'agenda', subvista: 'EQUIPAMENTOS' })}>Máquinas</Btn>
      </div>
    </div>
  );
};

/** Documentos das obras que andam (laudo, termo, adesivo), o kit de visita, as obras por etapa e as fichas a completar. */
const DocumentosEEtapas: React.FC<{ d: Central }> = ({ d }) => {
  const comDocs = d.contratos.filter(c => c.fase === 'EXECUCAO' || c.fase === 'FECHAMENTO').slice(0, 4);
  const porFase = FASES.map(f => {
    const da = d.contratos.filter(c => c.fase === f);
    return { f, qtd: da.length, valor: da.reduce((s, c) => s + (f === 'FECHAMENTO' ? c.aReceber : c.total), 0) };
  });
  const maior = Math.max(1, ...porFase.map(x => x.qtd));
  const incompletos = [
    ...d.completar.clientes.map(c => ({ chave: `c${c.idCliente}`, nome: c.nome, falta: c.faltando, abrir: () => abrirFichaCliente(c.idCliente) })),
    ...d.completar.pocos.map(p => ({ chave: `p${p.idPoco}`, nome: p.identificacao, falta: p.faltando, abrir: () => abrirFichaPoco(p.idPoco) })),
  ];
  return (
    <div className="p-cartao">
      <div className="p-cab"><h2>Documentos</h2><button type="button" className="p-link" onClick={() => navPocos.ir({ aba: 'documentos' })}>todos</button></div>
      {comDocs.map(c => (
        <div className="p-doc" key={c.idObra}>
          <span className="p-ava"><FileTextOutlined /></span>
          <div style={{ minWidth: 0 }}><div className="p-nome">Obra {c.idObra} · {c.cliente}</div>
            <div className="p-det">{c.fase === 'FECHAMENTO' ? 'laudo, recibo e adesivo do quadro' : 'contrato, ordem de serviço e termo aditivo'}</div></div>
          <Btn tipo="peq" onClick={() => documentosDaObra(c.idObra)}>Emitir</Btn>
        </div>
      ))}
      <div className="p-doc">
        <span className="p-ava"><PrinterOutlined /></span>
        <div><div className="p-nome">Kit de visita</div><div className="p-det">ficha, orçamento e contrato em branco</div></div>
        <Btn tipo="peq" onClick={() => navPocos.ir({ aba: 'documentos', subvista: 'KIT' })}>Imprimir</Btn>
      </div>
      <div className="p-cab" style={{ paddingTop: 14, borderTop: '1px solid var(--p-linha)' }}><h2 style={{ fontSize: 13 }}>Obras por etapa</h2>
        <button type="button" className="p-link" onClick={() => navPocos.ir({ aba: 'obras', vista: 'OBRAS' })}>ver obras</button></div>
      <div className="p-funil">
        {porFase.map(x => (
          <Tooltip key={x.f} title={FASES_CONTRATO[x.f].dica} placement="left">
            <div className="p-linha" onClick={() => navPocos.ir({ aba: 'obras', vista: 'OBRAS' })}>
              <span className="p-nome">{FASES_CONTRATO[x.f].texto}</span>
              <span className="p-trilho"><i style={{ width: `${(x.qtd / maior) * 100}%` }} /></span>
              <span className="p-qtd p-num">{x.qtd}{x.valor > 0 && <small>{x.f === 'FECHAMENTO' ? 'a receber ' : ''}{brl0(x.valor)}</small>}</span>
            </div>
          </Tooltip>
        ))}
      </div>
      {incompletos.length > 0 && (
        <>
          <div className="p-cab" style={{ paddingTop: 14, borderTop: '1px solid var(--p-linha)' }}>
            <h2 style={{ fontSize: 13 }}>Fichas a completar</h2>
            <Tooltip title="Média de quanto as fichas de clientes e poços estão preenchidas (telefone, GPS, profundidade, vazão...)">
              <span className="p-extra p-num">{d.completar.pct}% completo</span>
            </Tooltip>
          </div>
          {incompletos.slice(0, 3).map(x => (
            <div className="p-doc" key={x.chave} style={{ cursor: 'pointer' }} onClick={x.abrir}>
              <span className="p-ava">{x.chave[0] === 'c' ? 'CL' : 'PÇ'}</span>
              <div style={{ minWidth: 0 }}><div className="p-nome">{x.nome}</div><div className="p-det">falta {x.falta.join(', ')}</div></div>
              <span />
            </div>
          ))}
          {incompletos.length > 3 && (
            <div className="p-rodape"><button type="button" className="p-link" onClick={() => navPocos.ir({ aba: 'obras', vista: 'CLIENTES' })}>e mais {incompletos.length - 3} em Clientes e poços</button></div>
          )}
        </>
      )}
    </div>
  );
};

export const PlanoMensal: React.FC<{ d: Central['plano']; naTelaDoPlano?: boolean }> = ({ d, naTelaDoPlano }) => {
  const [faixa, setFaixa] = useState<'TODAS' | 'ALTA' | 'MEDIA' | 'BAIXA'>('TODAS');
  const lista = d.clientes.filter(c => faixa === 'TODAS' || c.faixa === faixa);
  const texto = { ALTA: 'alta', MEDIA: 'média', BAIXA: 'baixa' };
  return (
    <Card size="small" title={naTelaDoPlano ? 'Carteira: quem assinaria e quanto entraria por mês' : 'Prévia do plano mensal (manutenção e monitoramento)'}
      extra={<Segmented size="small" value={faixa} onChange={v => setFaixa(v as typeof faixa)}
        options={[{ value: 'TODAS', label: 'Todos' }, { value: 'ALTA', label: `Alta (${d.alta})` }, { value: 'MEDIA', label: `Média (${d.media})` }, { value: 'BAIXA', label: 'Baixa' }]} />}>
      <Row gutter={[10, 10]} style={{ marginBottom: 8 }}>
        <Col xs={12} md={6}><Statistic title="Chance alta" value={d.alta} suffix="cliente(s)" valueStyle={{ color: '#389e0d' }} /></Col>
        <Col xs={12} md={6}><Statistic title="Potencial (chance alta)" value={brl0(d.potencialAlta)} suffix="/mês" /></Col>
        <Col xs={12} md={6}><Statistic title="Potencial (chance média)" value={brl0(d.potencialMedia)} suffix="/mês" /></Col>
        <Col xs={12} md={6}><Statistic title="Visita de manutenção (média)" value={d.visitaEmpresa ? brl0(d.visitaEmpresa) : '—'} /></Col>
      </Row>
      {!naTelaDoPlano && (
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
          O valor é o do plano que mais vale para cada cliente, pelos custos e planos de Mais ferramentas › Plano mensal. A chance de assinar é estimada.{' '}
          <a onClick={() => navPocos.ir({ aba: 'plano' })}>Ajustar o plano</a>
        </Text>
      )}
      <Table<ClientePlano> size="small" rowKey="idCliente" dataSource={lista} pagination={{ pageSize: 20, hideOnSinglePage: true }}
        locale={{ emptyText: 'Nenhum cliente com poço ou obra ainda' }}
        onRow={c => ({ onClick: () => abrirFichaCliente(c.idCliente), style: { cursor: 'pointer' } })}
        columns={[
          {
            title: 'Cliente', render: (_, c) => (
              <div style={{ lineHeight: 1.35 }}>
                <Text strong>{c.nome}</Text>
                <div><Text type="secondary" style={{ fontSize: 11 }}>
                  {[c.cidade, `${c.pocos} poço(s)`, c.profundidadeMaxM ? `até ${c.profundidadeMaxM} m` : null, c.obrasConcluidas ? `${c.obrasConcluidas} obra(s)` : null,
                    c.mesesDesdeUltimaManutencao !== null ? `última manutenção há ${c.mesesDesdeUltimaManutencao} meses` : null].filter(Boolean).join(' · ')}
                </Text></div>
              </div>
            ),
          },
          {
            title: 'Chance', width: 200, render: (_, c) => (
              <Popover title={`${c.pontos} pontos`} content={<Space direction="vertical" size={2}>{c.motivos.map((m, i) => (
                <Text key={i} style={{ fontSize: 12 }}><Text strong style={{ color: m.pontos < 0 ? '#cf1322' : '#389e0d' }}>{m.pontos > 0 ? '+' : ''}{m.pontos}</Text> {m.texto}</Text>
              ))}</Space>}>
                <div>
                  <Progress percent={c.pontos} size="small" strokeColor={c.faixa === 'ALTA' ? '#52c41a' : c.faixa === 'MEDIA' ? '#faad14' : '#d9d9d9'} format={p => `${p}`} />
                  <Text type="secondary" style={{ fontSize: 11 }}>{texto[c.faixa]} · {c.motivos.filter(m => m.pontos > 0).slice(0, 2).map(m => m.texto.toLowerCase()).join(', ')}</Text>
                </div>
              </Popover>
            ),
          },
          {
            title: 'Plano estimado', width: 170, align: 'right', render: (_, c) => (
              <Tooltip title={c.estimativa.base}>
                {c.planoSugerido && <div><Tag color="blue" style={{ margin: 0 }}>{c.planoSugerido}</Tag></div>}
                <Text strong>{brl0(c.estimativa.valorMensal)}/mês</Text>
                <div><Text type="secondary" style={{ fontSize: 11 }}>{brl0(c.estimativa.minimo)} a {brl0(c.estimativa.maximo)}</Text></div>
              </Tooltip>
            ),
          },
          { title: 'Já gastou', width: 120, align: 'right', render: (_, c) => (c.valorGasto ? brl0(c.valorGasto) : '—') },
          {
            title: '', width: 60, render: (_, c) => c.telefone && (
              <Tooltip title={`WhatsApp ${foneBr(c.telefone)}`}>
                <Button size="small" type="text" icon={<WhatsAppOutlined style={{ color: '#25d366' }} />}
                  onClick={e => { e.stopPropagation(); window.open(`https://wa.me/55${c.telefone!.replace(/\D/g, '')}`, '_blank'); }} />
              </Tooltip>
            ),
          },
        ]} />
    </Card>
  );
};

const CentralPocos: React.FC = () => {
  const [d, setD] = useState<Central | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [orcamento, setOrcamento] = useState(false);
  const [equipe, setEquipe] = useState<Membro[] | null>(null);
  const [maquinas, setMaquinas] = useState<Equipamento[] | null>(null);
  const [agenda, setAgenda] = useState<Compromisso[]>([]);
  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setD(await centralApi.carregar()); } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setCarregando(false); }
    // equipe, máquinas e agenda de hoje: se falhar, o quadro fica vazio e o resto da Central funciona
    Promise.all([agendaApi.equipe(), agendaApi.equipamentos(), agendaApi.periodo(hojeIso(), hojeIso())])
      .then(([e, m, a]) => { setEquipe(e); setMaquinas(m); setAgenda(a); })
      .catch(() => { setEquipe([]); setMaquinas([]); });
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const tarefas = d ? tarefasDoDia(d) : [];
  const andamento = d ? d.contratos.filter(c => c.fase !== 'NEGOCIACAO') : [];
  const kpi = (rotulo: string, valor: React.ReactNode, det: string, estado: '' | 'ok' | 'ruim', ir: () => void) => (
    <div className="p-kpi" onClick={ir} role="button">
      <div className="p-rotulo">{rotulo}</div><div className="p-v p-num">{valor}</div><div className={`p-det ${estado}`}>{det}</div>
    </div>
  );
  const rapido = (texto: string, icone: React.ReactNode, ir: () => void) => <Btn tipo="peq fantasma" icone={icone} onClick={ir}>{texto}</Btn>;

  return (
    <>
      <div className="pocos-faixa">
        <div className="p-dentro">
          <div className="p-cabeca">
            <div><h1>{saudacao()}</h1><div className="p-sub">{dataDeHoje()}{d ? ` · ${resumoTarefas(tarefas)}` : ''}</div></div>
            <Space size={8}>
              <Tooltip title="Recarregar"><button type="button" className="p-btn fantasma" onClick={carregar} aria-label="Recarregar"><ReloadOutlined spin={carregando} /></button></Tooltip>
              <Btn tipo="prim" icone={<CalculatorOutlined />} onClick={() => setOrcamento(true)}>Orçamento rápido</Btn>
            </Space>
          </div>
          {d && (
            <div className="p-kpis">
              {kpi('A receber', brl0(d.hoje.aReceber), d.hoje.vencido ? `${brl0(d.hoje.vencido)} vencido` : 'nada vencido', d.hoje.vencido ? 'ruim' : 'ok',
                () => navPocos.ir({ aba: 'obras', vista: 'RECEBER' }))}
              {kpi('Obras em andamento', andamento.length,
                (['SINAL', 'EXECUCAO', 'FECHAMENTO'] as FaseContrato[]).map(f => [f, andamento.filter(c => c.fase === f).length] as const)
                  .filter(([, n]) => n).map(([f, n]) => `${n} ${FASES_CONTRATO[f].texto.toLowerCase()}`).join(' · ') || 'nenhuma obra aberta', '',
                () => navPocos.ir({ aba: 'obras', vista: 'OBRAS' }))}
              {kpi('Contatos sem resposta', d.hoje.contatosSemResposta, d.hoje.contatosSemResposta ? 'esperando resposta' : 'todos respondidos',
                d.hoje.contatosSemResposta ? 'ruim' : 'ok', () => navPocos.ir({ aba: 'atendimento' }))}
              {kpi('Agenda de hoje', d.hoje.agenda, d.hoje.agendaTitulos.join(' · ') || 'nada agendado', '', () => navPocos.ir({ aba: 'agenda' }))}
            </div>
          )}
          <div className="p-rapidos">
            {rapido('Novo contato', <PhoneOutlined />, () => navPocos.ir({ aba: 'atendimento' }))}
            {rapido('Agendar', <CalendarOutlined />, () => navPocos.ir({ aba: 'agenda' }))}
            {rapido('Designar equipe', <TeamOutlined />, () => navPocos.ir({ aba: 'agenda' }))}
            {rapido('Emitir documento', <FileTextOutlined />, () => navPocos.ir({ aba: 'documentos', subvista: 'OBRA' }))}
            {rapido('Kit de visita', <PrinterOutlined />, () => navPocos.ir({ aba: 'documentos', subvista: 'KIT' }))}
            {rapido('Registrar recebimento', <DollarOutlined />, () => navPocos.ir({ aba: 'obras', vista: 'RECEBER' }))}
            {rapido('Lançar material', <InboxOutlined />, () => navPocos.ir({ aba: 'obras', vista: 'MATERIAIS' }))}
            {rapido('Máquinas', <ToolOutlined />, () => navPocos.ir({ aba: 'agenda', subvista: 'EQUIPAMENTOS' }))}
          </div>
        </div>
      </div>
      <OrcamentoRapido aberto={orcamento} onFechar={() => setOrcamento(false)} />
      <div className="pocos-sobe">
        {!d ? <div className="p-largo"><Card loading style={{ borderRadius: 12 }} /></div> : (
          <>
            <OQueFazer tarefas={tarefas} />
            <EquipeEMaquinas equipe={equipe} maquinas={maquinas} agenda={agenda} />
            <DocumentosEEtapas d={d} />
            <div className="p-largo"><PrimeirosPassos onOrcamento={() => setOrcamento(true)} /></div>
          </>
        )}
      </div>
    </>
  );
};

export default CentralPocos;
