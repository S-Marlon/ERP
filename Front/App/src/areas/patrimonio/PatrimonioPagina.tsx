// Financeiro › Patrimônio: os bens da empresa (um por linha ou lote igual), de quem veio cada um e quanto vale. Feito
// para a junção das empresas: levantamento rápido andando pela loja, avaliação com sugestão (novo × estado × idade),
// totais por proprietário e a relação para imprimir (anexo). Regras em patrimonioRegras.ts.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AutoComplete, Button, Card, Col, Drawer, Empty, Flex, Input, Modal, Popconfirm, Radio, Row, Select, Space, Switch, Table, Tag, Tooltip, Typography, message,
} from 'antd';
import type { InputRef } from 'antd';
import { useNavigate } from 'react-router-dom';
import ExigeCertificado from '../../shared/core/certificado/ExigeCertificado';
import { CalculatorOutlined, CheckSquareOutlined, DeleteOutlined, FileAddOutlined, FileTextOutlined, ImportOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, TagsOutlined, ThunderboltOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { CampoData, CampoDinheiro, CampoNumero } from '../../shared/formularios/CamposNumero';
import { Ativo, AtivoForm, Avaliacao, AvaliacaoForm, Categoria, Criterio, Estado, ItemImportar, ItemSemFicha, PainelPatrimonio, patrimonioApi, Situacao } from './patrimonioApi';
import { brl, CATEGORIAS, CRITERIOS, dataBr, ESTADOS, filtrarPorColunas, FiltrosColuna, htmlFolhaConferencia, htmlFolhaLevantamento, htmlRelacao, ORIGENS, SITUACOES, sugerirValor, totalDaLista } from './patrimonioRegras';
import { ordenarData, ordenarNumero, ordenarTexto } from '../../shared/core/tabelas/tabelas';
import { usePaginacao, useTamanhoTabela } from '../../shared/core/tabelas/usePaginacao';
import { EtiquetasPatrimonioModal } from './etiquetas/EtiquetasPatrimonioModal';

const { Text, Title } = Typography;
const erro = (e: unknown) => message.error(e instanceof Error ? e.message : 'Erro.');
const hoje = () => dayjs().format('YYYY-MM-DD');
const opcoes = <K extends string>(r: Record<K, { rotulo: string } | string>) =>
  (Object.keys(r) as K[]).map(k => ({ value: k, label: typeof r[k] === 'string' ? (r[k] as string) : (r[k] as { rotulo: string }).rotulo }));

const Campo: React.FC<{ rotulo: string; ajuda?: React.ReactNode; children: React.ReactNode }> = ({ rotulo, ajuda, children }) => (
  <div style={{ marginBottom: 10 }}>
    <Text strong style={{ fontSize: 13 }}>{rotulo}</Text>
    <div style={{ marginTop: 3 }}>{children}</div>
    {ajuda && <Text type="secondary" style={{ fontSize: 12 }}>{ajuda}</Text>}
  </div>
);
const Data: React.FC<{ valor: string | null | undefined; onChange: (v: string | null) => void }> = ({ valor, onChange }) => (
  <CampoData style={{ width: '100%' }} value={valor ? dayjs(valor) : null} onChange={d => { const x = Array.isArray(d) ? d[0] : d; onChange(x ? x.format('YYYY-MM-DD') : null); }} />
);

const imprimir = (html: string) => {
  const w = window.open('', '_blank');
  if (!w) { message.warning('O navegador bloqueou a janela: libere os pop-ups para este endereço.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
};

// ---------- levantamento rápido ----------

/** Andando pela loja: um bem atrás do outro. Local, proprietário e categoria ficam de um para o próximo. */
const Levantamento: React.FC<{ aberto: boolean; painel: PainelPatrimonio; onFechar: () => void; onMudou: () => void }> = ({ aberto, painel, onFechar, onMudou }) => {
  const fixo = useRef({ local: '', proprietario: '', categoria: 'OUTROS' as Categoria });
  const [f, setF] = useState({ descricao: '', quantidade: 1, estado: 'BOM' as Estado, valor: null as number | null, marcaModelo: '' });
  const [comum, setComum] = useState(fixo.current);
  const [feitos, setFeitos] = useState<Array<{ numero: string; descricao: string; valor: number | null }>>([]);
  const [salvando, setSalvando] = useState(false);
  const descricaoRef = useRef<InputRef>(null);
  useEffect(() => { if (aberto) { setFeitos([]); setTimeout(() => descricaoRef.current?.focus(), 50); } }, [aberto]);
  const salvar = async () => {
    if (!f.descricao.trim()) { message.warning('Diga o que é o bem.'); return; }
    setSalvando(true);
    try {
      const r = await patrimonioApi.criar({
        descricao: f.descricao, quantidade: f.quantidade, estado: f.estado, marcaModelo: f.marcaModelo || null, categoria: comum.categoria,
        local: comum.local || null, proprietario: comum.proprietario || null, situacao: 'A_CONFERIR', origem: 'LEVANTAMENTO',
        avaliacao: f.valor !== null ? { valor: f.valor, criterio: 'INFORMADO', motivo: 'Levantamento' } : undefined,
      });
      fixo.current = comum;
      setFeitos(l => [{ numero: r.numero, descricao: f.descricao, valor: f.valor }, ...l]);
      setF({ descricao: '', quantidade: 1, estado: f.estado, valor: null, marcaModelo: '' });
      onMudou();
      setTimeout(() => descricaoRef.current?.focus(), 30);
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } };
  return (
    <Modal open={aberto} onCancel={onFechar} width={760} destroyOnHidden title="Levantamento rápido" footer={<Button onClick={onFechar}>Terminar</Button>}>
      <Text type="secondary">Um bem atrás do outro (Enter grava). Entra como "a conferir": depois você completa e avalia na ficha. Local, proprietário e categoria ficam para o próximo.</Text>
      <Row gutter={10} style={{ marginTop: 10 }}>
        <Col span={8}><Campo rotulo="Proprietário"><AutoComplete style={{ width: '100%' }} value={comum.proprietario} placeholder="De quem veio"
          options={painel.proprietarios.map(p => ({ value: p }))} onChange={v => setComum(c => ({ ...c, proprietario: v }))} filterOption /></Campo></Col>
        <Col span={8}><Campo rotulo="Local"><AutoComplete style={{ width: '100%' }} value={comum.local} placeholder="Ex.: oficina"
          options={painel.locais.map(p => ({ value: p }))} onChange={v => setComum(c => ({ ...c, local: v }))} filterOption /></Campo></Col>
        <Col span={8}><Campo rotulo="Categoria"><Select style={{ width: '100%' }} value={comum.categoria} options={opcoes(CATEGORIAS)} onChange={v => setComum(c => ({ ...c, categoria: v }))} /></Campo></Col>
      </Row>
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
        <Row gutter={10}>
          <Col span={16}><Campo rotulo="O que é"><Input ref={descricaoRef} maxLength={150} value={f.descricao} onKeyDown={enter} placeholder='Ex.: Prensa de mangueira até 2"' onChange={e => setF({ ...f, descricao: e.target.value })} /></Campo></Col>
          <Col span={8}><Campo rotulo="Quantidade"><CampoNumero min={1} precision={0} style={{ width: '100%' }} value={f.quantidade} onKeyDown={enter} onChange={v => setF({ ...f, quantidade: Number(v) || 1 })} /></Campo></Col>
        </Row>
        <Row gutter={10}>
          <Col span={10}><Campo rotulo="Marca / modelo"><Input maxLength={100} value={f.marcaModelo} onKeyDown={enter} onChange={e => setF({ ...f, marcaModelo: e.target.value })} /></Campo></Col>
          <Col span={14}><Campo rotulo="Estado"><Radio.Group optionType="button" value={f.estado} onChange={e => setF({ ...f, estado: e.target.value })} options={opcoes(ESTADOS)} /></Campo></Col>
        </Row>
        <Flex gap={10} align="flex-end">
          <div style={{ flex: 1 }}><Campo rotulo="Valor estimado (opcional)" ajuda={f.quantidade > 1 ? `Do lote inteiro (${f.quantidade} unidades).` : 'Se já souber; dá para avaliar com calma depois.'}>
            <CampoDinheiro style={{ width: '100%' }} min={0} value={f.valor ?? undefined} onKeyDown={enter} onChange={v => setF({ ...f, valor: v === null || v === undefined ? null : Number(v) })} />
          </Campo></div>
          <Button type="primary" icon={<PlusOutlined />} loading={salvando} onClick={salvar} style={{ marginBottom: 10 }}>Gravar e próximo</Button>
        </Flex>
      </div>
      {feitos.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <Text type="secondary">Gravados agora ({feitos.length}):</Text>
          {feitos.map(x => <div key={x.numero}><Tag>{x.numero}</Tag>{x.descricao} <Text type="secondary">{x.valor !== null ? brl(x.valor) : 'sem valor'}</Text></div>)}
        </div>
      )}
    </Modal>
  );
};

// ---------- ficha ----------

const NovaAvaliacao: React.FC<{ ativo: AtivoForm & { quantidade?: number }; onGravar: (a: AvaliacaoForm) => Promise<void> }> = ({ ativo, onGravar }) => {
  const [a, setA] = useState<AvaliacaoForm>({ dataAvaliacao: hoje(), criterio: 'NOVO_DEPRECIADO', motivo: 'Junção das empresas' });
  const [gravando, setGravando] = useState(false);
  const sug = a.valorNovo ? sugerirValor({
    valorNovo: a.valorNovo, quantidade: ativo.quantidade || 1, estado: (ativo.estado || 'BOM') as Estado, categoria: (ativo.categoria || 'OUTROS') as Categoria,
    dataAquisicao: ativo.dataAquisicao || null, dataAvaliacao: a.dataAvaliacao || hoje(),
  }) : null;
  const gravar = async () => {
    setGravando(true);
    try {
      await onGravar({ ...a, valorSugerido: sug?.valor ?? null, fatorEstado: sug?.fatorEstado ?? null, fatorIdade: sug?.fatorIdade ?? null });
      setA({ dataAvaliacao: a.dataAvaliacao, criterio: a.criterio, motivo: a.motivo });
    } finally { setGravando(false); }
  };
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', background: '#f8fafc' }}>
      <Text strong>Nova avaliação</Text>
      <Row gutter={10} style={{ marginTop: 6 }}>
        <Col span={8}><Campo rotulo="Data"><Data valor={a.dataAvaliacao} onChange={v => setA({ ...a, dataAvaliacao: v || hoje() })} /></Campo></Col>
        <Col span={16}><Campo rotulo="Critério" ajuda={CRITERIOS[(a.criterio || 'INFORMADO') as Criterio].ajuda}>
          <Select style={{ width: '100%' }} value={a.criterio} onChange={(criterio: Criterio) => setA({ ...a, criterio })} options={opcoes(CRITERIOS)} />
        </Campo></Col>
      </Row>
      {a.criterio === 'NOVO_DEPRECIADO' && (
        <Campo rotulo={`Preço de um novo hoje${(ativo.quantidade || 1) > 1 ? ' (por unidade)' : ''}`}
          ajuda={sug ? <>Sugestão: {brl(a.valorNovo)}{(ativo.quantidade || 1) > 1 ? ` × ${ativo.quantidade}` : ''} × estado {sug.fatorEstado.toLocaleString('pt-BR')} ({ESTADOS[(ativo.estado || 'BOM') as Estado].rotulo.toLowerCase()})
            × idade {sug.fatorIdade.toLocaleString('pt-BR')}{ativo.dataAquisicao ? ` (${sug.anos.toLocaleString('pt-BR')} de ${CATEGORIAS[(ativo.categoria || 'OUTROS') as Categoria].vidaUtilAnos} anos)` : ' (sem data de compra: só o estado)'} = <b>{brl(sug.valor)}</b></> : 'Pesquise o preço de um igual novo; o sistema desconta o estado e a idade.'}>
          <Flex gap={8}>
            <CampoDinheiro style={{ flex: 1 }} min={0} value={a.valorNovo ?? undefined} onChange={v => setA({ ...a, valorNovo: v === null || v === undefined ? null : Number(v) })} />
            <Button icon={<CalculatorOutlined />} disabled={!sug} onClick={() => sug && setA({ ...a, valor: sug.valor })}>Usar a sugestão</Button>
          </Flex>
        </Campo>
      )}
      <Row gutter={10}>
        <Col span={10}><Campo rotulo={`Valor${(ativo.quantidade || 1) > 1 ? ' do lote' : ''}`}><CampoDinheiro style={{ width: '100%' }} min={0} value={a.valor ?? undefined}
          onChange={v => setA({ ...a, valor: v === null || v === undefined ? undefined : Number(v) })} /></Campo></Col>
        <Col span={14}><Campo rotulo="Motivo"><Input maxLength={60} value={a.motivo || ''} onChange={e => setA({ ...a, motivo: e.target.value })} /></Campo></Col>
      </Row>
      <Campo rotulo="De onde veio o preço"><Input maxLength={255} value={a.fonte || ''} placeholder="Ex.: anúncio no Mercado Livre, orçamento da loja X" onChange={e => setA({ ...a, fonte: e.target.value })} /></Campo>
      <Flex justify="flex-end"><Button type="primary" loading={gravando} disabled={a.valor === undefined || a.valor === null} onClick={gravar}>Gravar avaliação</Button></Flex>
    </div>
  );
};

const FichaAtivo: React.FC<{ id: number | 'NOVO' | null; painel: PainelPatrimonio; onFechar: () => void; onMudou: () => void }> = ({ id, painel, onFechar, onMudou }) => {
  const [a, setA] = useState<(AtivoForm & { numero?: string; historico?: Avaliacao[]; itemSku?: string | null }) | null>(null);
  const [salvando, setSalvando] = useState(false);
  const carregar = useCallback(() => {
    if (id === 'NOVO') { setA({ categoria: 'OUTROS', estado: 'BOM', situacao: 'EM_USO', origem: 'LEVANTAMENTO', quantidade: 1 }); return; }
    if (id) patrimonioApi.ativo(id).then(setA).catch(erro);
  }, [id]);
  useEffect(() => { setA(null); carregar(); }, [carregar]);
  const mudar = (x: AtivoForm) => setA(v => ({ ...v!, ...x }));
  const salvar = async () => {
    if (!a) return;
    setSalvando(true);
    try {
      if (id === 'NOVO') { await patrimonioApi.criar(a); message.success('Bem cadastrado.'); onMudou(); onFechar(); }
      else if (id) { await patrimonioApi.salvar(id, a); message.success('Bem salvo.'); onMudou(); carregar(); }
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  const avaliar = async (av: AvaliacaoForm) => {
    if (typeof id !== 'number') return;
    try { await patrimonioApi.avaliar(id, av); message.success('Avaliação gravada.'); carregar(); onMudou(); } catch (e) { erro(e); throw e; }
  };
  const excluir = async () => {
    if (typeof id !== 'number') return;
    try { await patrimonioApi.excluir(id); message.success('Bem excluído.'); onMudou(); onFechar(); } catch (e) { erro(e); }
  };
  return (
    <Drawer open={id !== null} onClose={onFechar} width="min(980px, 100vw)" destroyOnHidden loading={!a}
      title={id === 'NOVO' ? 'Novo bem' : <Space>{a?.numero}<Text type="secondary" style={{ fontWeight: 400 }}>{a?.descricao}</Text></Space>}
      extra={<Space>
        {typeof id === 'number' && <Popconfirm title="Excluir o bem?" description="Só para cadastro errado. Bem que saiu da empresa leva baixa (situação Baixado)." onConfirm={excluir}>
          <Button danger icon={<DeleteOutlined />} /></Popconfirm>}
        <Button type="primary" loading={salvando} onClick={salvar}>Salvar</Button>
      </Space>}>
      {a && (
        <Row gutter={16}>
          <Col xs={24} lg={13}>
            <Campo rotulo="O que é"><Input maxLength={150} value={a.descricao || ''} onChange={e => mudar({ descricao: e.target.value })} /></Campo>
            <Row gutter={10}>
              <Col span={12}><Campo rotulo="Marca / modelo"><Input maxLength={100} value={a.marcaModelo || ''} onChange={e => mudar({ marcaModelo: e.target.value })} /></Campo></Col>
              <Col span={12}><Campo rotulo="Nº de série"><Input maxLength={60} value={a.numeroSerie || ''} onChange={e => mudar({ numeroSerie: e.target.value })} /></Campo></Col>
            </Row>
            <Row gutter={10}>
              <Col span={12}><Campo rotulo="Categoria"><Select style={{ width: '100%' }} value={a.categoria} options={opcoes(CATEGORIAS)} onChange={categoria => mudar({ categoria })} /></Campo></Col>
              <Col span={6}><Campo rotulo="Quantidade"><CampoNumero min={1} precision={0} style={{ width: '100%' }} value={a.quantidade} onChange={v => mudar({ quantidade: Number(v) || 1 })} /></Campo></Col>
              <Col span={6}><Campo rotulo="Estado"><Select style={{ width: '100%' }} value={a.estado} options={opcoes(ESTADOS)} onChange={estado => mudar({ estado })} /></Campo></Col>
            </Row>
            <Row gutter={10}>
              <Col span={12}><Campo rotulo="Proprietário" ajuda="De qual empresa ou sócio o bem veio (para separar no futuro).">
                <AutoComplete style={{ width: '100%' }} value={a.proprietario || ''} options={painel.proprietarios.map(p => ({ value: p }))} filterOption onChange={v => mudar({ proprietario: v })} />
              </Campo></Col>
              <Col span={12}><Campo rotulo="Local"><AutoComplete style={{ width: '100%' }} value={a.local || ''} options={painel.locais.map(p => ({ value: p }))} filterOption onChange={v => mudar({ local: v })} /></Campo></Col>
            </Row>
            <Row gutter={10}>
              <Col span={12}><Campo rotulo="Situação"><Select style={{ width: '100%' }} value={a.situacao} options={opcoes(SITUACOES)} onChange={(situacao: Situacao) => mudar({ situacao, ...(situacao === 'BAIXADO' && !a.baixaEm ? { baixaEm: hoje() } : {}) })} /></Campo></Col>
              <Col span={12}><Campo rotulo="Origem"><Select style={{ width: '100%' }} value={a.origem} options={opcoes(ORIGENS)} onChange={origem => mudar({ origem })} /></Campo></Col>
            </Row>
            {a.situacao === 'BAIXADO' && (
              <Row gutter={10}>
                <Col span={9}><Campo rotulo="Baixa em"><Data valor={a.baixaEm} onChange={v => mudar({ baixaEm: v })} /></Campo></Col>
                <Col span={15}><Campo rotulo="Motivo da baixa"><Input maxLength={120} value={a.baixaMotivo || ''} placeholder="Vendido, descartado, devolvido ao sócio..." onChange={e => mudar({ baixaMotivo: e.target.value })} /></Campo></Col>
              </Row>
            )}
            <Row gutter={10}>
              <Col span={9}><Campo rotulo="Comprado em"><Data valor={a.dataAquisicao} onChange={v => mudar({ dataAquisicao: v })} /></Campo></Col>
              <Col span={6}><Campo rotulo="Data"><Switch checked={!!a.dataAquisicaoEstimada} checkedChildren="aprox." unCheckedChildren="exata" onChange={v => mudar({ dataAquisicaoEstimada: v })} /></Campo></Col>
              <Col span={9}><Campo rotulo="Valor pago"><CampoDinheiro style={{ width: '100%' }} min={0} value={a.valorAquisicao ?? undefined} onChange={v => mudar({ valorAquisicao: v === null || v === undefined ? null : Number(v) })} /></Campo></Col>
            </Row>
            <Campo rotulo="Observação"><Input.TextArea rows={2} maxLength={255} value={a.observacao || ''} onChange={e => mudar({ observacao: e.target.value })} /></Campo>
            {a.itemSku && <Text type="secondary" style={{ fontSize: 12 }}>Veio de nota fiscal: item {a.itemSku} (depósito Patrimônio).</Text>}
          </Col>
          <Col xs={24} lg={11}>
            {id === 'NOVO' ? <Text type="secondary">Salve o bem para lançar a avaliação.</Text> : (
              <Space direction="vertical" style={{ width: '100%' }} size={10}>
                <NovaAvaliacao ativo={a} onGravar={avaliar} />
                <Text strong>Avaliações ({a.historico?.length || 0})</Text>
                {!a.historico?.length && <Text type="secondary">Ainda sem valor.</Text>}
                {a.historico?.map((h, i) => (
                  <Card key={h.idAvaliacao} size="small" style={{ borderColor: i === 0 ? '#91caff' : undefined }}>
                    <Flex justify="space-between" align="start">
                      <div>
                        <Text strong style={{ fontSize: 15 }}>{brl(h.valor)}</Text> {i === 0 && <Tag color="blue">atual</Tag>}
                        <div><Text type="secondary" style={{ fontSize: 12 }}>{dataBr(h.dataAvaliacao)} · {CRITERIOS[h.criterio]?.rotulo || h.criterio}{h.motivo ? ` · ${h.motivo}` : ''} · {h.operador}</Text></div>
                        {h.valorNovo !== null && <div><Text type="secondary" style={{ fontSize: 12 }}>Novo {brl(h.valorNovo)}{h.fatorEstado !== null ? ` × estado ${h.fatorEstado.toLocaleString('pt-BR')}` : ''}{h.fatorIdade !== null ? ` × idade ${h.fatorIdade.toLocaleString('pt-BR')}` : ''}{h.valorSugerido !== null ? ` → sugestão ${brl(h.valorSugerido)}` : ''}</Text></div>}
                        {h.fonte && <div><Text type="secondary" style={{ fontSize: 12 }}>Fonte: {h.fonte}</Text></div>}
                      </div>
                      <Popconfirm title="Excluir esta avaliação?" onConfirm={() => patrimonioApi.excluirAvaliacao(h.idAvaliacao).then(() => { carregar(); onMudou(); }).catch(erro)}>
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Flex>
                  </Card>
                ))}
              </Space>
            )}
          </Col>
        </Row>
      )}
    </Drawer>
  );
};

// ---------- trazer da nota ----------

type LinhaImportar = ItemImportar & { item: ItemSemFicha };

/** Itens que entraram por nota como ativo (depósito Patrimônio): cada um com a nota de onde veio, e o operador escolhe
 *  descrição, categoria (sugerida pelo NCM), estado, proprietário e local antes de criar as fichas. */
const ImportarNotas: React.FC<{ aberto: boolean; painel: PainelPatrimonio; onFechar: () => void; onMudou: () => void }> = ({ aberto, painel, onFechar, onMudou }) => {
  const [linhas, setLinhas] = useState<LinhaImportar[]>([]);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [todos, setTodos] = useState({ proprietario: '', local: '', categoria: null as Categoria | null });
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setLinhas(painel.itensSemFicha.map(i => ({
      item: i, idItem: i.idItem, descricao: i.nome, categoria: i.categoriaSugerida, estado: 'NOVO', proprietario: painel.proprietarios[0] || null, local: null,
    })));
    setMarcados(painel.itensSemFicha.map(i => i.idItem));
    setTodos({ proprietario: '', local: '', categoria: null });
  }, [aberto, painel]);
  const mudar = (id: number, m: Partial<ItemImportar>) => setLinhas(l => l.map(x => (x.idItem === id ? { ...x, ...m } : x)));
  const aplicarTodos = () => {
    setLinhas(l => l.map(x => !marcados.includes(x.idItem) ? x : {
      ...x, ...(todos.proprietario.trim() ? { proprietario: todos.proprietario.trim() } : {}), ...(todos.local.trim() ? { local: todos.local.trim() } : {}),
      ...(todos.categoria ? { categoria: todos.categoria } : {}),
    }));
  };
  const escolhidos = linhas.filter(x => marcados.includes(x.idItem));
  const total = escolhidos.reduce((s, x) => s + Math.round(x.item.custoMedio * Math.max(1, Math.round(x.item.quantidade)) * 100) / 100, 0);
  const trazer = async () => {
    if (escolhidos.some(x => !x.descricao.trim())) { message.warning('Todo item precisa de uma descrição.'); return; }
    setSalvando(true);
    try {
      const r = await patrimonioApi.importarDeposito(escolhidos.map(({ item: _i, ...x }) => ({ ...x, descricao: x.descricao.trim() })));
      message.success(`Fichas criadas: ${r.criados.join(', ')}.`);
      onMudou(); onFechar();
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  const donos = painel.proprietarios.map(x => ({ value: x }));
  const locais = painel.locais.map(x => ({ value: x }));
  return (
    <Modal open={aberto} onCancel={onFechar} width={1240} destroyOnHidden title="Trazer os bens que entraram por nota"
      okText={`Criar ${escolhidos.length} ficha(s) · ${brl(total)}`} cancelText="Cancelar" onOk={trazer} okButtonProps={{ disabled: !escolhidos.length, loading: salvando }}>
      <Text type="secondary">
        Cada item vira uma ficha "A conferir" com a data da nota como data de aquisição, o custo da nota como primeira avaliação e
        número, fornecedor e chave na observação. A categoria vem sugerida pelo NCM: confira. O estoque não muda.
      </Text>
      <Flex gap={8} wrap align="center" style={{ margin: '10px 0' }}>
        <Text strong>Para os marcados:</Text>
        <AutoComplete style={{ width: 200 }} value={todos.proprietario} options={donos} onChange={v => setTodos(t => ({ ...t, proprietario: v }))} placeholder="Proprietário" allowClear />
        <AutoComplete style={{ width: 180 }} value={todos.local} options={locais} onChange={v => setTodos(t => ({ ...t, local: v }))} placeholder="Local" allowClear />
        <Select style={{ width: 200 }} value={todos.categoria} options={opcoes(CATEGORIAS)} onChange={v => setTodos(t => ({ ...t, categoria: v }))} placeholder="Categoria" allowClear />
        <Button onClick={aplicarTodos} disabled={!marcados.length || (!todos.proprietario.trim() && !todos.local.trim() && !todos.categoria)}>Aplicar</Button>
      </Flex>
      <Table<LinhaImportar> size="small" rowKey="idItem" dataSource={linhas} pagination={false} scroll={{ y: 460 }}
        rowSelection={{ selectedRowKeys: marcados, onChange: k => setMarcados(k as number[]) }}
        columns={[
          {
            title: 'Bem', sorter: ordenarTexto<LinhaImportar>(x => x.descricao), render: (_, x) => <>
              <Input size="small" value={x.descricao} maxLength={150} onChange={e => mudar(x.idItem, { descricao: e.target.value })} />
              <Text type="secondary" style={{ fontSize: 11 }}>{x.item.sku}{x.item.nomeNaNota && x.item.nomeNaNota !== x.descricao ? ` · na nota: ${x.item.nomeNaNota}` : ''}</Text>
            </>,
          },
          {
            title: 'Nota', width: 200, sorter: ordenarData<LinhaImportar>(x => x.item.nf?.dataEmissao), render: (_, x) => x.item.nf
              ? <Tooltip title={x.item.nf.chave ? `Chave ${x.item.nf.chave}` : undefined}><div style={{ fontSize: 12, lineHeight: 1.3 }}>
                  <b>NF {x.item.nf.numero || '—'}</b> · {dataBr(x.item.nf.dataEmissao)}<br /><Text type="secondary" style={{ fontSize: 11 }}>{x.item.nf.fornecedor || ''}</Text>
                </div></Tooltip>
              : <Text type="secondary" style={{ fontSize: 12 }}>sem nota encontrada</Text>,
          },
          { title: 'Qtd', width: 65, align: 'right', sorter: ordenarNumero<LinhaImportar>(x => x.item.quantidade), render: (_, x) => Math.max(1, Math.round(x.item.quantidade)) },
          { title: 'Valor', width: 110, align: 'right', sorter: ordenarNumero<LinhaImportar>(x => x.item.custoMedio * Math.max(1, Math.round(x.item.quantidade))), render: (_, x) => brl(Math.round(x.item.custoMedio * Math.max(1, Math.round(x.item.quantidade)) * 100) / 100) },
          { title: 'Categoria', width: 175, sorter: ordenarTexto<LinhaImportar>(x => CATEGORIAS[x.categoria]?.rotulo), render: (_, x) => <Select size="small" style={{ width: '100%' }} value={x.categoria} options={opcoes(CATEGORIAS)} onChange={v => mudar(x.idItem, { categoria: v })} /> },
          { title: 'Estado', width: 100, render: (_, x) => <Select size="small" style={{ width: '100%' }} value={x.estado} options={opcoes(ESTADOS)} onChange={v => mudar(x.idItem, { estado: v })} /> },
          {
            title: 'Proprietário', width: 150, render: (_, x) => <AutoComplete size="small" style={{ width: '100%' }} value={x.proprietario || ''} options={donos}
              onChange={v => mudar(x.idItem, { proprietario: v || null })} placeholder="—" />,
          },
          {
            title: 'Local', width: 130, render: (_, x) => <AutoComplete size="small" style={{ width: '100%' }} value={x.local || ''} options={locais}
              onChange={v => mudar(x.idItem, { local: v || null })} placeholder="—" />,
          },
        ]} />
    </Modal>
  );
};

// ---------- página ----------

const PatrimonioPagina: React.FC = () => {
  const [p, setP] = useState<PainelPatrimonio | null>(null);
  const [aberto, setAberto] = useState<number | 'NOVO' | null>(null);
  const [levantando, setLevantando] = useState(false);
  const [etiquetando, setEtiquetando] = useState(false);
  const [importando, setImportando] = useState(false);
  const navigate = useNavigate();
  const [busca, setBusca] = useState('');
  const [dono, setDono] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [situacao, setSituacao] = useState<Situacao | null>(null);
  const [baixados, setBaixados] = useState(false);
  const paginacao = usePaginacao();
  // Filtros do título das colunas: o total do rodapé soma a lista filtrada inteira (todas as páginas)
  const [filtrosColuna, setFiltrosColuna] = useState<FiltrosColuna>({});
  const tamanhoTabela = useTamanhoTabela();
  const carregar = useCallback(() => patrimonioApi.painel().then(setP).catch(erro), []);
  useEffect(() => { carregar(); }, [carregar]);
  const lista = useMemo(() => (p?.ativos || []).filter(a => {
    if (!baixados && a.situacao === 'BAIXADO' && situacao !== 'BAIXADO') return false;
    if (dono !== null && (a.proprietario?.trim() || 'Sem proprietário') !== dono) return false;
    if (categoria && a.categoria !== categoria) return false;
    if (situacao && a.situacao !== situacao) return false;
    const t = busca.trim().toLowerCase();
    return !t || `${a.numero} ${a.descricao} ${a.marcaModelo || ''} ${a.numeroSerie || ''} ${a.local || ''}`.toLowerCase().includes(t);
  }), [p, busca, dono, categoria, situacao, baixados]);
  const visiveis = useMemo(() => filtrarPorColunas(lista, filtrosColuna), [lista, filtrosColuna]);
  const total = useMemo(() => totalDaLista(visiveis), [visiveis]);
  const paraEtiquetas = useMemo(() => visiveis.filter(a => a.situacao !== 'BAIXADO'), [visiveis]);
  if (!p) return <div style={{ padding: 16 }}><Card loading /></div>;
  const aConferir = p.ativos.filter(a => a.situacao === 'A_CONFERIR').length;
  return (
    <div style={{ padding: 16 }}>
      <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Patrimônio</Title>
          <Text type="secondary">Os bens da empresa, de quem veio cada um e quanto vale. Os produtos à venda ficam no estoque (inventário), não aqui.</Text>
        </div>
        <Space wrap>
          <Tooltip title="Atualizar"><Button icon={<ReloadOutlined />} onClick={carregar} /></Tooltip>
          <Tooltip title={<>Abre a Entrada de NF. Carregue o XML e confira que o tipo dos itens está como <b>Ativo / Imobilizado</b>
            (é o que leva ao depósito Patrimônio). Depois de aprovar a nota, volte aqui e use "Trazer das notas".</>}>
            <Button icon={<FileAddOutlined />} onClick={() => navigate('/compras/entrada-nfe')}>Dar entrada de NF</Button>
          </Tooltip>
          <ExigeCertificado recurso="XML_PELA_CHAVE"><Button icon={<FileAddOutlined />}>Buscar NF pela chave</Button></ExigeCertificado>
          {p.itensSemFicha.length > 0 && <Tooltip title="Itens que entraram por nota como ativo e ainda não têm ficha"><Button icon={<ImportOutlined />} onClick={() => setImportando(true)}>Trazer das notas ({p.itensSemFicha.length})</Button></Tooltip>}
          <Button icon={<PrinterOutlined />} disabled={!p.ativos.length} onClick={() => imprimir(htmlRelacao(dono !== null ? lista : p.ativos, dono !== null ? `Relação de bens · ${dono}` : 'Relação de bens', hoje()))}>Imprimir relação</Button>
          <Tooltip title="Etiquetas adesivas na térmica para os bens da lista (os filtros valem; baixados não entram)">
            <Button icon={<TagsOutlined />} disabled={!p.ativos.length} onClick={() => setEtiquetando(true)}>Etiquetas</Button>
          </Tooltip>
          <Tooltip title="Folha em branco (A4 em pé, para a prancheta) para anotar andando pela loja, na ordem do Levantamento rápido">
            <Button icon={<FileTextOutlined />} onClick={() => imprimir(htmlFolhaLevantamento())}>Folha para o levantamento</Button>
          </Tooltip>
          <Tooltip title="Bens da lista (os filtros valem) agrupados por local, para conferir andando pela loja: achei, estado mudou, não achei">
            <Button icon={<CheckSquareOutlined />} disabled={!paraEtiquetas.length}
              onClick={() => imprimir(htmlFolhaConferencia(paraEtiquetas, dono !== null ? `Conferência de patrimônio · ${dono}` : 'Conferência de patrimônio', hoje()))}>Folha de conferência</Button>
          </Tooltip>
          <Button icon={<PlusOutlined />} onClick={() => setAberto('NOVO')}>Novo bem</Button>
          <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => setLevantando(true)}>Levantamento rápido</Button>
        </Space>
      </Flex>

      <Row gutter={[10, 10]} style={{ marginBottom: 12 }}>
        <Col xs={24} md={6}>
          <Card size="small" hoverable onClick={() => setDono(null)} style={{ height: '100%', borderColor: dono === null ? '#1677ff' : undefined }}>
            <Text type="secondary">Total</Text>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{brl(p.totais.valor)}</div>
            <Text type="secondary" style={{ fontSize: 12 }}>{p.totais.bens} bem(ns){p.totais.semValor ? ` · ${p.totais.semValor} sem avaliação` : ''}{aConferir ? ` · ${aConferir} a conferir` : ''}</Text>
          </Card>
        </Col>
        {p.totais.porProprietario.map(d => (
          <Col xs={12} md={6} key={d.proprietario}>
            <Card size="small" hoverable onClick={() => setDono(dono === d.proprietario ? null : d.proprietario)} style={{ height: '100%', borderColor: dono === d.proprietario ? '#1677ff' : undefined }}>
              <Text type="secondary">{d.proprietario}</Text>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{brl(d.valor)}</div>
              <Text type="secondary" style={{ fontSize: 12 }}>{d.bens} bem(ns){d.semValor ? ` · ${d.semValor} sem avaliação` : ''}{p.totais.valor ? ` · ${Math.round((d.valor / p.totais.valor) * 100)}%` : ''}</Text>
            </Card>
          </Col>
        ))}
      </Row>

      <Card size="small">
        <Flex gap={8} wrap style={{ marginBottom: 10 }}>
          <Input.Search allowClear placeholder="Buscar (nº, nome, série, local)" style={{ width: 280 }} onChange={e => setBusca(e.target.value)} />
          <Select allowClear placeholder="Categoria" style={{ width: 210 }} value={categoria ?? undefined} onChange={v => setCategoria(v ?? null)} options={opcoes(CATEGORIAS)} />
          <Select allowClear placeholder="Situação" style={{ width: 170 }} value={situacao ?? undefined} onChange={v => setSituacao(v ?? null)} options={opcoes(SITUACOES)} />
          {dono !== null && <Tag closable onClose={() => setDono(null)} color="blue" style={{ alignSelf: 'center' }}>{dono}</Tag>}
          <Flex align="center" gap={6}><Switch size="small" checked={baixados} onChange={setBaixados} /><Text type="secondary">mostrar baixados</Text></Flex>
        </Flex>
        <Table<Ativo> size={tamanhoTabela} rowKey="idAtivo" dataSource={lista} pagination={paginacao}
          onRow={a => ({ onClick: () => setAberto(a.idAtivo), style: { cursor: 'pointer' } })}
          onChange={(_, f) => setFiltrosColuna({ estado: (f.estado as string[] | null) ?? null, proprietario: (f.proprietario as string[] | null) ?? null })}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={p.ativos.length ? 'Nenhum bem com esse filtro.' : 'Nenhum bem ainda. Comece pelo Levantamento rápido, andando pela loja.'} /> }}
          summary={() => (total.bens ? <Table.Summary.Row>
            <Table.Summary.Cell index={0} colSpan={7}>
              <Text type="secondary">{total.bens} bem(ns) na lista{total.semValor ? ` · ${total.semValor} sem avaliação` : ''}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="right">
              <Tooltip title="Soma do valor atual de todos os bens filtrados (todas as páginas). Baixados não entram.">
                <Text strong>{brl(total.valor)}</Text>
              </Tooltip>
            </Table.Summary.Cell>
          </Table.Summary.Row> : null)}
          columns={[
            { title: 'Nº', dataIndex: 'numero', width: 92, sorter: ordenarTexto<Ativo>(a => a.numero) },
            { title: 'Bem', key: 'b', sorter: ordenarTexto<Ativo>(a => a.descricao), render: (_, a) => <>{a.descricao}{a.quantidade > 1 && <Tag style={{ marginInlineStart: 6 }}>{a.quantidade} un.</Tag>}{a.marcaModelo && <div><Text type="secondary" style={{ fontSize: 12 }}>{a.marcaModelo}</Text></div>}</> },
            { title: 'Categoria', dataIndex: 'categoria', width: 170, sorter: ordenarTexto<Ativo>(a => CATEGORIAS[a.categoria]?.rotulo), render: (c: Categoria) => CATEGORIAS[c]?.rotulo || c },
            { title: 'Local', dataIndex: 'local', width: 120, sorter: ordenarTexto<Ativo>(a => a.local), render: (v: string | null) => v || <Text type="secondary">—</Text> },
            {
              title: 'Estado', dataIndex: 'estado', width: 100, sorter: ordenarTexto<Ativo>(a => ESTADOS[a.estado]?.rotulo),
              filters: opcoes(ESTADOS).map(o => ({ text: o.label, value: o.value })), onFilter: (v, a) => a.estado === v,
              render: (e: Estado) => <Tag color={ESTADOS[e]?.cor}>{ESTADOS[e]?.rotulo}</Tag> },
            { title: 'Situação', dataIndex: 'situacao', width: 120, sorter: ordenarTexto<Ativo>(a => SITUACOES[a.situacao]?.rotulo), render: (s: Situacao) => <Tag color={SITUACOES[s]?.cor}>{SITUACOES[s]?.rotulo}</Tag> },
            {
              title: 'Proprietário', dataIndex: 'proprietario', width: 150, sorter: ordenarTexto<Ativo>(a => a.proprietario),
              filters: [...new Set(p.ativos.map(a => a.proprietario?.trim() || ''))].sort().map(d => ({ text: d || 'Sem proprietário', value: d })),
              onFilter: (v, a) => (a.proprietario?.trim() || '') === v,
              render: (v: string | null) => v || <Text type="warning">sem dono</Text> },
            {
              title: 'Valor', key: 'v', width: 150, align: 'right' as const, sorter: ordenarNumero<Ativo>(a => a.valorAtual),
              render: (_, a) => (a.valorAtual === null ? <Text type="warning">sem avaliação</Text> : <><Text strong>{brl(a.valorAtual)}</Text>
                <div><Text type="secondary" style={{ fontSize: 11 }}>{dataBr(a.avaliadoEm)}{a.criterioAtual ? ` · ${CRITERIOS[a.criterioAtual]?.rotulo.toLowerCase()}` : ''}</Text></div></>),
            },
          ]} />
      </Card>
      <EtiquetasPatrimonioModal open={etiquetando} ativos={paraEtiquetas} onFechar={() => setEtiquetando(false)} />
      <Levantamento aberto={levantando} painel={p} onFechar={() => setLevantando(false)} onMudou={carregar} />
      <ImportarNotas aberto={importando} painel={p} onFechar={() => setImportando(false)} onMudou={carregar} />
      <FichaAtivo id={aberto} painel={p} onFechar={() => setAberto(null)} onMudou={carregar} />
    </div>
  );
};

export default PatrimonioPagina;
