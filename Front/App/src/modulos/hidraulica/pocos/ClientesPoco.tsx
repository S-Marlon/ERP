// Obras de poços › clientes de poço: cadastro próprio do módulo (separado do cadastro geral do ERP). A escolha do
// cliente na obra (com cadastro rápido), a lista com busca e filtros, e a ficha completa: dados com a qualificação para o
// contrato (PF/PJ, RG, estado civil, representante), contratos, poços, financeiro, linha do tempo e a prévia do plano mensal.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Button, Card, Col, Drawer, Empty, Flex, Input, List, Modal, Row, Segmented, Select, Space, Table, Tag, Timeline, Tooltip, Typography, message,
} from 'antd';
import { CalculatorOutlined, EnvironmentOutlined, PlusOutlined, ReloadOutlined, UserAddOutlined, WhatsAppOutlined } from '@ant-design/icons';
import {
  ClienteCompleto, ClientePoco, ClientePocoForm, dataBr, ESTADOS_CIVIS, FiltroClientes, foneBr, obrasApi, SERVICOS, SITUACOES_OBRA,
} from './obrasApi';
import { abrirFichaPoco, abrirObra, novaObraPara, verClienteNoMapa } from './navPocos';
import { CampoCep, CampoCpfCnpj, CampoTelefone, CampoUf } from '../../../shared/formularios/Campos';
import { formatarDocumento } from '../../../shared/formularios/documentos';
import { OrcamentoRapido } from './OrcamentoContrato';
import { CaixaAvisos, CampoForm, ItemLista, ListaEtapas, ListaETrabalho, QuadroValores, TituloSecao } from './uiPocos';

const { Text } = Typography;

const vazio = (): ClientePocoForm => ({
  nome: '', tipoPessoa: 'PF', telefone: null, telefone2: null, documento: null, rgIe: null, estadoCivil: null, profissao: null, email: null, endereco: null,
  bairro: null, cidade: null, uf: null, cep: null, representante: null, representanteDocumento: null, observacao: null,
});
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const docBr = formatarDocumento;

/** Escolher o cliente da obra (ou do poço): busca por nome, telefone, documento ou cidade, e cadastro rápido. */
export const ClientePocoModal: React.FC<{ open: boolean; onSelecionar: (c: ClientePoco) => void; onFechar: () => void }> = ({ open, onSelecionar, onFechar }) => {
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<ClientePoco[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [novo, setNovo] = useState<{ nome: string; telefone: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (open) { setBusca(''); setNovo(null); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setCarregando(true);
      obrasApi.clientes(busca).then(setLista).catch(e => message.error(e.message)).finally(() => setCarregando(false));
    }, 250);
    return () => clearTimeout(t);
  }, [open, busca]);
  const cadastrar = async () => {
    if (!novo) return;
    setSalvando(true);
    try { onSelecionar(await obrasApi.criarCliente({ nome: novo.nome, telefone: novo.telefone || null })); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setSalvando(false); }
  };
  const comecarNovo = () => {
    const soDigitos = busca.replace(/\D/g, '');
    setNovo(soDigitos.length >= 8 && soDigitos.length === busca.replace(/[\s()-]/g, '').length ? { nome: '', telefone: busca } : { nome: busca, telefone: '' });
  };
  return (
    <Modal open={open} title="Cliente de poço" footer={null} onCancel={onFechar} width={620} destroyOnHidden>
      <Space direction="vertical" style={{ width: '100%' }} size={10}>
        <Input autoFocus allowClear placeholder="Nome, telefone, CPF/CNPJ ou cidade" value={busca} onChange={e => setBusca(e.target.value)} />
        <List size="small" loading={carregando} dataSource={lista} style={{ maxHeight: 320, overflow: 'auto' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={busca ? 'Ninguém com essa busca' : 'Nenhum cliente de poço ainda'} /> }}
          renderItem={c => (
            <List.Item style={{ cursor: 'pointer' }} onClick={() => onSelecionar(c)} extra={<Text type="secondary" style={{ fontSize: 12 }}>{c.pocos} poço(s) · {c.obras} obra(s)</Text>}>
              <List.Item.Meta title={c.nome} description={[foneBr(c.telefone), c.cidade].filter(Boolean).join(' · ') || '—'} />
            </List.Item>
          )} />
        {!novo
          ? <Button block icon={<UserAddOutlined />} onClick={comecarNovo}>Cadastrar cliente novo{busca ? ` "${busca}"` : ''}</Button>
          : (
            <Card size="small" title="Cliente novo (o resto da ficha dá para completar depois)">
              <Row gutter={8} align="bottom">
                <Col span={12}><Text>Nome</Text><Input autoFocus value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} /></Col>
                <Col span={7}><Text>Telefone</Text><CampoTelefone value={novo.telefone} onChange={telefone => setNovo({ ...novo, telefone })} /></Col>
                <Col span={5}><Button type="primary" block loading={salvando} disabled={!novo.nome.trim()} onClick={cadastrar}>Cadastrar</Button></Col>
              </Row>
            </Card>
          )}
      </Space>
    </Modal>
  );
};

/** Dados do cliente (editáveis), com o que o contrato precisa. */
const DadosCliente: React.FC<{ f: ClientePocoForm; mudar: (x: Partial<ClientePocoForm>) => void }> = ({ f, mudar }) => {
  const campo = (k: keyof ClientePocoForm, rotulo: string, span: number, props: object = {}) => (
    <Col xs={24} md={span}><CampoForm rotulo={rotulo} obrigatorio={k === 'nome'}><Input value={(f[k] as string) || ''} onChange={e => mudar({ [k]: e.target.value || null } as Partial<ClientePocoForm>)} {...props} /></CampoForm></Col>
  );
  const pj = f.tipoPessoa === 'PJ';
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} md={5}><CampoForm rotulo="Tipo">
        <Segmented block value={f.tipoPessoa} onChange={v => mudar({ tipoPessoa: v as 'PF' | 'PJ' })} options={[{ value: 'PF', label: 'Pessoa' }, { value: 'PJ', label: 'Empresa' }]} />
      </CampoForm></Col>
      {campo('nome', pj ? 'Razão social' : 'Nome completo', 12, { maxLength: 120 })}
      <Col xs={24} md={7}><CampoForm rotulo={pj ? 'CNPJ' : 'CPF'}><CampoCpfCnpj tipo={pj ? 'CNPJ' : 'CPF'} value={f.documento} onChange={documento => mudar({ documento: documento || null })} /></CampoForm></Col>
      {campo('rgIe', pj ? 'Inscrição estadual' : 'RG', 6, { maxLength: 20 })}
      {!pj && (
        <Col xs={24} md={6}><CampoForm rotulo="Estado civil">
          <Select allowClear style={{ width: '100%' }} value={f.estadoCivil || undefined} onChange={v => mudar({ estadoCivil: v || null })}
            options={ESTADOS_CIVIS.map(e => ({ value: e, label: e }))} />
        </CampoForm></Col>
      )}
      {!pj && campo('profissao', 'Profissão', 12, { maxLength: 60 })}
      {pj && campo('representante', 'Representante (quem assina)', 11, { maxLength: 120 })}
      {pj && (
        <Col xs={24} md={7}><CampoForm rotulo="CPF do representante">
          <CampoCpfCnpj tipo="CPF" value={f.representanteDocumento} onChange={d => mudar({ representanteDocumento: d || null })} />
        </CampoForm></Col>
      )}
      <Col xs={12} md={6}><CampoForm rotulo="Telefone (WhatsApp)" obrigatorio><CampoTelefone value={f.telefone} onChange={t => mudar({ telefone: t || null })} /></CampoForm></Col>
      <Col xs={12} md={6}><CampoForm rotulo="Outro telefone"><CampoTelefone value={f.telefone2} onChange={t => mudar({ telefone2: t || null })} /></CampoForm></Col>
      {campo('email', 'E-mail', 12, { maxLength: 120 })}
      {campo('endereco', 'Endereço', 24, { maxLength: 150 })}
      {campo('bairro', 'Bairro', 7, { maxLength: 60 })}
      {campo('cidade', 'Cidade', 8, { maxLength: 60 })}
      <Col xs={8} md={3}><CampoForm rotulo="UF"><CampoUf style={{ width: '100%' }} value={f.uf || undefined} onChange={v => mudar({ uf: v || null })} /></CampoForm></Col>
      <Col xs={16} md={6}><CampoForm rotulo="CEP">
        <CampoCep value={f.cep} onChange={cep => mudar({ cep: cep || null })}
          onEndereco={e => mudar({ endereco: f.endereco || e.logradouro || null, bairro: e.bairro || f.bairro, cidade: e.cidade || f.cidade, uf: e.uf || f.uf })} />
      </CampoForm></Col>
      {campo('observacao', 'Observação', 24, { maxLength: 255 })}
    </Row>
  );
};

type SecaoCliente = 'DADOS' | 'CONTRATOS' | 'POCOS' | 'FINANCEIRO' | 'TEMPO' | 'PLANO';
/** Partes da ficha do cliente na lista da esquerda: nome e para que servem (padrão das telas do módulo). */
const INFO_SECAO_CLIENTE: Record<SecaoCliente, { titulo: string; ajuda: string }> = {
  DADOS: { titulo: 'Dados', ajuda: 'Nome e telefone bastam para o contrato informal. Para o contrato escrito, também o CPF/CNPJ, o RG e o endereço.' },
  CONTRATOS: { titulo: 'Contratos', ajuda: 'Os orçamentos e as obras do cliente. Clique numa linha para abrir a obra.' },
  POCOS: { titulo: 'Poços', ajuda: 'Os poços do cliente, com as medidas. Clique num poço para abrir a ficha dele.' },
  FINANCEIRO: { titulo: 'Financeiro', ajuda: 'O que ele ainda deve (clique para abrir a cobrança da obra) e o que já pagou.' },
  TEMPO: { titulo: 'Linha do tempo', ajuda: 'Contatos, obras e alertas, do mais novo para o mais antigo.' },
  PLANO: { titulo: 'Plano mensal', ajuda: 'A chance de ele assinar um plano de manutenção e quanto pagaria por mês.' },
};

const COR_TEMPO: Record<ClienteCompleto['linhaDoTempo'][number]['tipo'], string> = { CONTATO: 'blue', OBRA: 'green', PROCESSO: 'gray', ALERTA: 'red' };
const FAIXA: Record<string, string> = { ALTA: 'alta', MEDIA: 'média', BAIXA: 'baixa' };

/** Ficha completa do cliente de poço. */
export const ClienteFicha: React.FC<{ idCliente: number | 'novo' | null; onFechar: () => void; onSalvo: () => void }> = ({ idCliente, onFechar, onSalvo }) => {
  const [f, setF] = useState(vazio());
  const [d, setD] = useState<ClienteCompleto | null>(null);
  const [secao, setSecao] = useState<SecaoCliente>('DADOS');
  const [salvando, setSalvando] = useState(false);
  const [orcamento, setOrcamento] = useState(false);
  const carregar = useCallback(() => {
    if (!idCliente || idCliente === 'novo') return;
    obrasApi.clienteCompleto(idCliente).then(r => { setD(r); setF({ ...r.cliente }); }).catch(e => message.error(e.message));
  }, [idCliente]);
  useEffect(() => {
    setD(null); setSecao('DADOS');
    if (idCliente === 'novo') setF(vazio()); else carregar();
  }, [idCliente, carregar]);
  const mudar = (x: Partial<ClientePocoForm>) => setF(a => ({ ...a, ...x }));
  const salvar = async () => {
    setSalvando(true);
    try {
      if (idCliente === 'novo') await obrasApi.criarCliente(f); else if (idCliente) await obrasApi.salvarCliente(idCliente, f);
      message.success('Cliente salvo.');
      carregar();
      onSalvo();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };
  const ir = (fn: () => void) => { onFechar(); fn(); };
  const r = d?.resumo;
  const digitos = String(f.telefone || '').replace(/\D/g, '');
  const whats = digitos.length >= 10 ? `https://wa.me/55${digitos}` : null;
  const conteudo = (): React.ReactNode => {
    if (secao === 'DADOS' || !d) return <DadosCliente f={f} mudar={mudar} />;
    if (secao === 'CONTRATOS') return (
      <Table size="small" rowKey="idObra" pagination={false} dataSource={d.contratos} locale={{ emptyText: 'Nenhum orçamento ou obra.' }}
        onRow={o => ({ onClick: () => ir(() => abrirObra(o.idObra, 'ORCAMENTO')), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Nº', dataIndex: 'idObra', width: 55 },
          {
            title: 'Obra', render: (_, o) => (
              <>{o.titulo}<div><Text type="secondary" style={{ fontSize: 12 }}>{o.servicos.map(s => SERVICOS[s]).join(' + ')}{o.poco ? ` · ${o.poco}` : ''} · {dataBr(o.criadaEm)}</Text></div></>
            ),
          },
          {
            title: 'Situação', width: 150, render: (_, o) => (
              <Space size={2} wrap><Tag color={SITUACOES_OBRA[o.situacao].cor}>{SITUACOES_OBRA[o.situacao].texto}</Tag>{o.contratoAssinado && <Tag color="green">assinado</Tag>}{o.aditivos > 0 && <Tag>{o.aditivos} aditivo(s)</Tag>}</Space>
            ),
          },
          { title: 'Total', width: 110, align: 'right', render: (_, o) => brl(o.total) },
          { title: 'A receber', width: 105, align: 'right', render: (_, o) => (o.aReceber ? <Text type={o.vencido ? 'danger' : undefined}>{brl(o.aReceber)}</Text> : '—') },
          { title: 'Garantia até', width: 95, render: (_, o) => dataBr(o.garantiaAte) },
        ]} />
    );
    if (secao === 'POCOS') return (
      <List size="small" dataSource={d.pocos} locale={{ emptyText: 'Nenhum poço.' }} renderItem={p => (
        <List.Item style={{ cursor: 'pointer' }} onClick={() => ir(() => abrirFichaPoco(p.idPoco))}
          extra={<Space size={4}>{p.iot && <Tag color="purple">sensores</Tag>}{p.planos > 0 && <Tag color="cyan">plano de manutenção</Tag>}<Tag>{p.situacao.toLowerCase()}</Tag></Space>}>
          <List.Item.Meta title={p.identificacao} description={[
            p.profundidadeM && `${p.profundidadeM} m`, p.vazaoLh && `${p.vazaoLh.toLocaleString('pt-BR')} L/h`, p.nivelEstaticoM !== null && `NE ${p.nivelEstaticoM} m`,
            p.nivelDinamicoM !== null && `ND ${p.nivelDinamicoM} m`, p.diametro, p.dataPerfuracao && `perfurado em ${dataBr(p.dataPerfuracao)}`, p.cidade,
            p.latitude === null && 'sem GPS', `${p.obras} obra(s)`,
          ].filter(Boolean).join(' · ')} />
        </List.Item>
      )} />
    );
    if (secao === 'FINANCEIRO') return (
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <div>
          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Parcelas em aberto</Text>
          <Table size="small" rowKey="idParcela" pagination={false} dataSource={d.parcelas} locale={{ emptyText: 'Nada a receber.' }} style={{ marginTop: 4 }}
            onRow={p => ({ onClick: () => ir(() => abrirObra(p.idObra, 'COBRANCA')), style: { cursor: 'pointer' } })}
            columns={[
              { title: 'Obra', dataIndex: 'idObra', width: 60 }, { title: 'Parcela', dataIndex: 'descricao' },
              { title: 'Vencimento', width: 110, render: (_, p) => <Text type={p.vencida ? 'danger' : undefined}>{dataBr(p.vencimento)}</Text> },
              { title: 'Saldo', width: 110, align: 'right', render: (_, p) => brl(p.saldo) },
            ]} />
        </div>
        <div>
          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Recebimentos</Text>
          <Table size="small" rowKey={x => `${x.em}-${x.idObra}-${x.valor}-${x.descricao}`} pagination={{ pageSize: 10, hideOnSinglePage: true }} dataSource={d.recebimentos}
            locale={{ emptyText: 'Nenhum recebimento.' }} style={{ marginTop: 4 }}
            columns={[
              { title: 'Quando', width: 140, render: (_, x) => `${dataBr(x.em)} ${x.em.slice(11)}` }, { title: 'Obra', dataIndex: 'idObra', width: 60 },
              { title: 'Parcela', dataIndex: 'descricao' }, { title: 'Forma', dataIndex: 'forma', width: 120 },
              { title: 'Valor', width: 110, align: 'right', render: (_, x) => brl(x.valor) },
            ]} />
        </div>
      </Space>
    );
    if (secao === 'TEMPO') return d.linhaDoTempo.length ? (
      <Timeline style={{ marginTop: 8 }} items={d.linhaDoTempo.map(e => ({
        color: COR_TEMPO[e.tipo],
        children: (
          <div style={{ cursor: e.idObra ? 'pointer' : undefined }} onClick={() => { if (e.idObra) ir(() => abrirObra(e.idObra!)); }}>
            <Text type="secondary" style={{ fontSize: 12 }}>{dataBr(e.data)}</Text> <Text strong>{e.titulo}</Text>
            {e.detalhe && <div><Text type="secondary" style={{ fontSize: 12 }}>{e.detalhe}</Text></div>}
          </div>
        ),
      }))} />
    ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada registrado ainda." />;
    return d.plano ? (
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <QuadroValores semCartao itens={[
          { chave: 'ch', rotulo: 'Chance de assinar', valor: <><Text strong>{FAIXA[d.plano.faixa]}</Text> <Text type="secondary">· {d.plano.pontos} pts</Text></> },
          { chave: 'es', rotulo: 'Estimativa', valor: <Text strong>{brl(d.plano.estimativa.valorMensal)}/mês</Text> },
          { chave: 'fx', rotulo: 'Faixa', valor: `${brl(d.plano.estimativa.minimo)} a ${brl(d.plano.estimativa.maximo)}` },
        ]} />
        <Text type="secondary" style={{ fontSize: 12 }}>{d.plano.estimativa.base}</Text>
        <List size="small" header={<Text strong>Por quê</Text>} dataSource={d.plano.motivos} renderItem={m => (
          <List.Item><Text>{m.texto}</Text><Tag color={m.pontos >= 0 ? 'green' : 'red'}>{m.pontos > 0 ? '+' : ''}{m.pontos}</Tag></List.Item>
        )} />
      </Space>
    ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sem poço cadastrado: ainda não entra na prévia do plano." />;
  };

  // o que falta nos dados: o telefone é o mínimo; documento e endereço só para o contrato escrito
  const faltaEscrito = [!f.documento && (f.tipoPessoa === 'PJ' ? 'CNPJ' : 'CPF'), !f.endereco && 'endereço'].filter(Boolean) as string[];
  const semTelefone = !f.telefone && !f.telefone2;
  const itens: ItemLista[] = [
    {
      chave: 'DADOS', titulo: INFO_SECAO_CLIENTE.DADOS.titulo,
      estado: semTelefone ? (d ? 'erro' : 'normal') : faltaEscrito.length ? 'normal' : 'concluido',
      resumo: semTelefone ? 'falta o telefone' : faltaEscrito.length ? `para contrato escrito falta ${faltaEscrito.join(' e ')}` : 'completo para contrato escrito',
    },
    ...(d && r ? [
      { chave: 'CONTRATOS', titulo: INFO_SECAO_CLIENTE.CONTRATOS.titulo, resumo: d.contratos.length ? `${d.contratos.length} no total${r.abertos ? ` · ${r.abertos} em aberto` : ''}` : 'nenhum ainda' },
      { chave: 'POCOS', titulo: INFO_SECAO_CLIENTE.POCOS.titulo, resumo: d.pocos.length ? `${d.pocos.length} poço(s)` : 'nenhum poço' },
      {
        chave: 'FINANCEIRO', titulo: INFO_SECAO_CLIENTE.FINANCEIRO.titulo, resumo: r.aReceber ? `${brl(r.aReceber)} a receber${r.vencido ? ' · com vencido' : ''}` : 'nada a receber',
        contagem: r.vencido ? { n: d.parcelas.filter(p => p.vencida).length, cor: 'red', dica: 'Parcelas vencidas' } : undefined,
      },
      { chave: 'TEMPO', titulo: INFO_SECAO_CLIENTE.TEMPO.titulo, resumo: d.linhaDoTempo.length ? `${d.linhaDoTempo.length} registro(s)` : undefined },
      { chave: 'PLANO', titulo: INFO_SECAO_CLIENTE.PLANO.titulo, resumo: d.plano ? `chance ${FAIXA[d.plano.faixa]} · ${brl(d.plano.estimativa.valorMensal)}/mês` : 'sem poço' },
    ] as ItemLista[] : []),
  ];
  const local = [f.endereco, f.bairro, f.cidade && `${f.cidade}${f.uf ? `/${f.uf}` : ''}`].filter(Boolean).join(' · ');

  return (
    <Drawer open={!!idCliente} onClose={onFechar} width={1100} destroyOnHidden loading={!!idCliente && idCliente !== 'novo' && !d}
      title={idCliente === 'novo' ? 'Novo cliente de poço' : <Space size={6}>{d?.cliente.nome || 'Cliente'}{f.tipoPessoa === 'PJ' && <Tag style={{ margin: 0 }}>empresa</Tag>}</Space>}
      extra={<Space wrap size={6}>
        {whats && <Button icon={<WhatsAppOutlined />} onClick={() => window.open(whats, '_blank')}>WhatsApp</Button>}
        {d && <Button icon={<EnvironmentOutlined />} disabled={!d.pocos.some(p => p.latitude !== null)} onClick={() => ir(() => verClienteNoMapa(d.cliente.idCliente))}>Mapa</Button>}
        {d && <Button icon={<CalculatorOutlined />} onClick={() => setOrcamento(true)}>Novo orçamento</Button>}
        <Button type="primary" loading={salvando} onClick={salvar}>Salvar dados</Button>
      </Space>}>
      {/* cabeçalho: o telefone e o lugar do cliente */}
      {d && (
        <Flex vertical gap={4} style={{ marginBottom: 12 }}>
          <Text type="secondary">
            {[foneBr(f.telefone) || 'sem telefone', f.documento && docBr(f.documento)].filter(Boolean).join(' · ')}
          </Text>
          <Text type="secondary"><EnvironmentOutlined /> {local || 'sem endereço'}</Text>
        </Flex>
      )}
      {d && semTelefone && (
        <div style={{ marginBottom: 12 }}>
          <CaixaAvisos titulo="Falta o telefone" itens={[{
            chave: 'fone', gravidade: 'ALTA', texto: 'É o mínimo para registrar o contrato, mesmo o informal.',
            acao: { rotulo: 'Preencher', onClick: () => setSecao('DADOS') },
          }]} />
        </div>
      )}
      <ListaETrabalho tituloLista="Ficha do cliente"
        lista={<ListaEtapas grupos={[{ itens }]} atual={secao} onEscolher={k => setSecao(k as SecaoCliente)} />}
        abaixo={r && <QuadroValores titulo="O cliente em números" itens={[
          { chave: 'ct', rotulo: 'Contratos', valor: <>{r.contratos}{r.abertos ? <Text type="secondary"> · {r.abertos} em aberto</Text> : null}</> },
          { chave: 'vt', rotulo: 'Contratado', valor: brl(r.valorTotal) },
          { chave: 'rc', rotulo: 'Recebido', valor: <Text style={{ color: '#389e0d' }}>{brl(r.recebido)}</Text> },
          { chave: 'ar', rotulo: 'A receber', valor: r.aReceber ? <Text type={r.vencido ? 'danger' : 'warning'}>{brl(r.aReceber)}</Text> : '—' },
          { chave: 'pc', rotulo: 'Poços', valor: r.pocos },
        ]} />}>
        <TituloSecao titulo={INFO_SECAO_CLIENTE[secao].titulo} ajuda={INFO_SECAO_CLIENTE[secao].ajuda}
          extra={secao === 'CONTRATOS' && d
            ? <Button size="small" icon={<PlusOutlined />} onClick={() => ir(() => novaObraPara({ idCliente: d.cliente.idCliente, cliente: d.cliente.nome }))}>Nova obra</Button>
            : undefined} />
        {conteudo()}
      </ListaETrabalho>
      {d && (
        <OrcamentoRapido aberto={orcamento} cliente={{ idCliente: d.cliente.idCliente, nome: d.cliente.nome }} onFechar={() => setOrcamento(false)}
          onCriado={id => { onFechar(); abrirObra(id, 'ORCAMENTO'); }} />
      )}
    </Drawer>
  );
};

const FILTROS: { value: FiltroClientes | 'TODOS'; label: string }[] = [
  { value: 'TODOS', label: 'Todos' }, { value: 'ABERTA', label: 'Com obra aberta' }, { value: 'VENCIDO', label: 'Com vencido' }, { value: 'SEM_TELEFONE', label: 'Sem telefone' },
];

export const ListaClientes: React.FC<{ abrir?: number; pedido?: number }> = ({ abrir, pedido }) => {
  const [lista, setLista] = useState<ClientePoco[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState('');
  const [cidade, setCidade] = useState('');
  const [filtro, setFiltro] = useState<FiltroClientes | 'TODOS'>('TODOS');
  const [aberto, setAberto] = useState<number | 'novo' | null>(null);
  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setLista(await obrasApi.clientes(busca, { cidade, filtro: filtro === 'TODOS' ? null : filtro })); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); }
    finally { setCarregando(false); }
  }, [busca, cidade, filtro]);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);
  useEffect(() => { if (abrir) setAberto(abrir); }, [abrir, pedido]);
  return (
    <Card size="small"
      title={<Space wrap>
        <Input allowClear placeholder="Nome, telefone, CPF/CNPJ ou representante" style={{ width: 280 }} value={busca} onChange={e => setBusca(e.target.value)} />
        <Input allowClear placeholder="Cidade" style={{ width: 140 }} value={cidade} onChange={e => setCidade(e.target.value)} />
        <Segmented size="small" value={filtro} onChange={v => setFiltro(v as typeof filtro)} options={FILTROS} />
      </Space>}
      extra={<Space>
        <Tooltip title="Recarregar"><Button icon={<ReloadOutlined />} loading={carregando} onClick={carregar} /></Tooltip>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setAberto('novo')}>Novo cliente</Button>
      </Space>}>
      <Alert type="info" showIcon style={{ marginBottom: 8 }}
        message="Os clientes de poço têm cadastro próprio, separado dos clientes da loja. Clique num cliente para ver contratos, poços, financeiro e a linha do tempo." />
      <Table<ClientePoco>
        size="small" rowKey="idCliente" loading={carregando} dataSource={lista} pagination={{ pageSize: 50, hideOnSinglePage: true }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum cliente de poço com esse filtro" /> }}
        onRow={c => ({ onClick: () => setAberto(c.idCliente), style: { cursor: 'pointer' } })}
        columns={[
          {
            title: 'Cliente', render: (_, c) => (
              <><Text strong>{c.nome}</Text>{c.tipoPessoa === 'PJ' && <Tag style={{ marginLeft: 6 }}>empresa</Tag>}
                {c.documento ? <Text type="secondary" style={{ fontSize: 12 }}> · {docBr(c.documento)}</Text> : null}</>
            ),
          },
          { title: 'Telefone', width: 150, render: (_, c) => foneBr(c.telefone) || '—' },
          { title: 'Cidade', width: 160, render: (_, c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ''}` : '—') },
          { title: 'Poços', dataIndex: 'pocos', width: 70, align: 'center' },
          { title: 'Obras', width: 110, align: 'center', render: (_, c) => <>{c.obras}{c.obrasAbertas ? <Tag color="processing" style={{ marginLeft: 6 }}>{c.obrasAbertas} aberta(s)</Tag> : null}</> },
          { title: 'A receber', width: 120, align: 'right', render: (_, c) => (c.aReceber ? <Text type={c.vencido ? 'danger' : undefined}>{brl(c.aReceber)}</Text> : '—') },
          {
            title: '', width: 60, align: 'center', render: (_, c) => (
              <Tooltip title={c.pocosComGps ? 'Ver os poços no mapa' : 'Nenhum poço com GPS'}>
                <Button size="small" type="text" icon={<EnvironmentOutlined />} disabled={!c.pocosComGps}
                  onClick={e => { e.stopPropagation(); verClienteNoMapa(c.idCliente); }} />
              </Tooltip>
            ),
          },
        ]}
      />
      <ClienteFicha idCliente={aberto} onFechar={() => setAberto(null)} onSalvo={() => { carregar(); if (aberto === 'novo') setAberto(null); }} />
    </Card>
  );
};
