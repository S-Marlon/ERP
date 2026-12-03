// Obras de poços › clientes de poço: cadastro próprio do módulo (separado do cadastro geral do ERP). A escolha do
// cliente na obra (com cadastro rápido), a lista com busca e filtros, e a ficha completa: dados com a qualificação para o
// contrato (PF/PJ, RG, estado civil, representante), contratos, poços, financeiro, linha do tempo e a prévia do plano mensal.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Card, Col, Empty, Input, List, Modal, Row, Segmented, Select, Space, Table, Tag, Timeline, Typography, message,
} from 'antd';
import { CalculatorOutlined, EnvironmentOutlined, PlusOutlined, SaveOutlined, UserAddOutlined, WhatsAppOutlined } from '@ant-design/icons';
import {
  ClienteCompleto, ClientePoco, ClientePocoForm, dataBr, ESTADOS_CIVIS, foneBr, obrasApi, SERVICOS, SITUACOES_OBRA,
} from './obrasApi';
import { abrirFichaPoco, abrirObra, novaObraPara, verClienteNoMapa } from './navPocos';
import { CampoCep, CampoCpfCnpj, CampoTelefone, CampoUf } from '../../../shared/formularios/Campos';
import { formatarDocumento } from '../../../shared/formularios/documentos';
import { OrcamentoRapido } from './OrcamentoContrato';
import { CaixaAvisos, CampoForm, ItemLista, QuadroValores } from './uiPocos';
import { COR_CONTA, FichaVisual } from './FichaVisual';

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
    <FichaVisual aberta={!!idCliente} carregando={!!idCliente && idCliente !== 'novo' && !d} onFechar={onFechar}
      sobre={<><span>Cliente de poço</span>{f.tipoPessoa === 'PJ' && <span className="p-chip">empresa</span>}</>}
      titulo={idCliente === 'novo' ? 'Novo cliente de poço' : d?.cliente.nome || 'Cliente'}
      linhas={d ? [
        <>{[foneBr(f.telefone) || 'sem telefone', f.documento && docBr(f.documento)].filter(Boolean).join(' · ')}</>,
        <><EnvironmentOutlined /> {local || 'sem endereço'}</>,
      ] : []}
      acoes={<>
        {whats && <button type="button" className="p-btn fantasma" onClick={() => window.open(whats, '_blank')}><WhatsAppOutlined />WhatsApp</button>}
        {d && d.pocos.some(p => p.latitude !== null) && (
          <button type="button" className="p-btn fantasma" onClick={() => ir(() => verClienteNoMapa(d.cliente.idCliente))}><EnvironmentOutlined />Mapa</button>
        )}
        {d && <button type="button" className="p-btn fantasma" onClick={() => setOrcamento(true)}><CalculatorOutlined />Novo orçamento</button>}
        <button type="button" className="p-btn prim" disabled={salvando} onClick={salvar}><SaveOutlined />{salvando ? 'Salvando...' : 'Salvar dados'}</button>
      </>}
      numeros={r ? [
        { chave: 'ct', rotulo: 'Contratos', valor: r.contratos, det: r.abertos ? `${r.abertos} em aberto` : 'nenhum em aberto', onClick: () => setSecao('CONTRATOS') },
        { chave: 'vt', rotulo: 'Contratado', valor: brl(r.valorTotal), det: `${brl(r.recebido)} recebido`, onClick: () => setSecao('FINANCEIRO') },
        {
          chave: 'ar', rotulo: 'A receber', valor: brl(r.aReceber), det: r.vencido ? 'tem parcela vencida' : r.aReceber ? 'nada vencido' : 'tudo pago',
          estado: r.vencido ? 'ruim' : 'ok', onClick: () => setSecao('FINANCEIRO'),
        },
        { chave: 'pc', rotulo: 'Poços', valor: r.pocos, det: d?.plano ? `plano: chance ${FAIXA[d.plano.faixa]}` : 'sem plano estimado', onClick: () => setSecao('POCOS') },
      ] : []}
      abas={itens.map(i => ({
        chave: i.chave, titulo: i.titulo, dica: typeof i.resumo === 'string' ? i.resumo : undefined,
        conta: i.contagem ? { n: i.contagem.n, cor: COR_CONTA.vermelho } : i.estado === 'erro' ? { n: 1, cor: COR_CONTA.vermelho } : undefined,
      }))}
      atual={secao} onAba={k => setSecao(k as SecaoCliente)}
      avisos={d && semTelefone && (
        <CaixaAvisos titulo="Falta o telefone" itens={[{
          chave: 'fone', gravidade: 'ALTA', texto: 'É o mínimo para registrar o contrato, mesmo o informal.',
          acao: { rotulo: 'Preencher', onClick: () => setSecao('DADOS') },
        }]} />
      )}
      tituloParte={INFO_SECAO_CLIENTE[secao].titulo} ajudaParte={INFO_SECAO_CLIENTE[secao].ajuda}
      extraParte={secao === 'CONTRATOS' && d
        ? <Button size="small" icon={<PlusOutlined />} onClick={() => ir(() => novaObraPara({ idCliente: d.cliente.idCliente, cliente: d.cliente.nome }))}>Nova obra</Button>
        : undefined}>
      {conteudo()}
      {d && (
        <OrcamentoRapido aberto={orcamento} cliente={{ idCliente: d.cliente.idCliente, nome: d.cliente.nome }} onFechar={() => setOrcamento(false)}
          onCriado={id => { onFechar(); abrirObra(id, 'ORCAMENTO'); }} />
      )}
    </FichaVisual>
  );
};
