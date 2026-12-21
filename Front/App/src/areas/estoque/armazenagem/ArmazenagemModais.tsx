// Armazenagem: janelas do móvel (criar/editar, com a grade da estante), da gaveta (item, vaga reservada, livre,
// bloqueada) e dos modelos de gaveta.
import React, { useEffect, useMemo, useState } from 'react';
import { Button, Col, Flex, Input, Modal, Popconfirm, Radio, Row, Select, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined, VerticalAlignTopOutlined } from '@ant-design/icons';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import {
  Arranjo, armazenagemApi, Candidato, Conteudo, Forma, Gaveta, LinhaGrade, ModeloAdaptador, Movel, Recipiente, SituacaoGaveta, SituacaoMovel, TipoMovel,
} from './armazenagemApi';
import { ARRANJOS, CONTEUDOS, endereco, FORMAS, formasDoMovel, gradeEf82, moverNaLista, ROSCAS, ROSCAS_DE_ADAPTADOR, rotuloDash, rotuloRosca, TIPOS } from './armazenagemRegras';

const { Text } = Typography;
const erro = (e: unknown) => message.error(e instanceof Error ? e.message : 'Erro.');

const Campo: React.FC<{ rotulo: string; ajuda?: React.ReactNode; children: React.ReactNode }> = ({ rotulo, ajuda, children }) => (
  <div style={{ marginBottom: 10 }}>
    <Text strong style={{ fontSize: 13 }}>{rotulo}</Text>
    <div style={{ marginTop: 3 }}>{children}</div>
    {ajuda && <Text type="secondary" style={{ fontSize: 12 }}>{ajuda}</Text>}
  </div>
);

/** Linhas da estante: quantas gavetas e de que modelo (com o atalho da EF82). */
const EditorGrade: React.FC<{ valor: LinhaGrade[]; onChange: (g: LinhaGrade[]) => void; recipientes: Recipiente[]; atalhoEf82?: boolean }> = ({ valor, onChange, recipientes, atalhoEf82 }) => (
  <Space direction="vertical" style={{ width: '100%' }} size={6}>
    {valor.map((l, i) => (
      <Flex key={i} gap={8} align="center">
        <Text type="secondary" style={{ width: 60 }}>Linha {i + 1}</Text>
        <CampoNumero min={1} max={60} precision={0} value={l.quantidade} style={{ width: 110 }} addonAfter="gav."
          onChange={v => onChange(valor.map((x, j) => (j === i ? { ...x, quantidade: Number(v) || 1 } : x)))} />
        <Select allowClear placeholder="Modelo de gaveta" style={{ flex: 1 }} value={l.idRecipiente ?? undefined}
          options={recipientes.filter(r => r.ativo).map(r => ({ value: r.idRecipiente, label: r.nome }))}
          onChange={v => onChange(valor.map((x, j) => (j === i ? { ...x, idRecipiente: v ?? null } : x)))} />
        <Button type="text" danger icon={<DeleteOutlined />} onClick={() => onChange(valor.filter((_, j) => j !== i))} />
      </Flex>
    ))}
    <Space wrap>
      <Button size="small" icon={<PlusOutlined />} onClick={() => onChange([...valor, { quantidade: valor[valor.length - 1]?.quantidade || 10, idRecipiente: valor[valor.length - 1]?.idRecipiente ?? null }])}>Linha</Button>
      {atalhoEf82 && <Button size="small" onClick={() => onChange(gradeEf82(recipientes))}>Usar a EF82 (3×15, 3×10, 1×7)</Button>}
      <Text type="secondary" style={{ fontSize: 12 }}>{valor.reduce((s, l) => s + l.quantidade, 0)} gavetas</Text>
    </Space>
  </Space>
);

const VAZIO: Partial<Movel> = { nome: '', tipo: 'PRATELEIRA', situacao: 'PLANEJADO', rosca: 'JIC', conteudo: 'TERMINAIS', exclusivo: true, ordemFormas: null, lugar: '', ordem: 0, observacao: '',
  arranjo: null, series: null, porLinha: null, porTorre: null };

/** Criar ou editar um móvel. Estante nova pede a grade; estante existente pode ganhar linhas embaixo. */
export const MovelModal: React.FC<{ aberto: boolean; movel: Movel | null; recipientes: Recipiente[]; onFechar: () => void; onSalvo: (id: number) => void }> = ({ aberto, movel, recipientes, onFechar, onSalvo }) => {
  const [m, setM] = useState<Partial<Movel>>(VAZIO);
  const [formas, setFormas] = useState<Forma[]>([]);
  const [grade, setGrade] = useState<LinhaGrade[]>([]);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const base = movel || VAZIO;
    setM(base); setFormas(formasDoMovel(base.ordemFormas, base.conteudo || 'TERMINAIS')); setGrade([]);
  }, [aberto, movel]);
  const mudar = (x: Partial<Movel>) => setM(v => ({ ...v, ...x }));
  const padrao = formasDoMovel(null, m.conteudo || 'TERMINAIS');
  const rolamentos = m.conteudo === 'ROLAMENTOS';
  const salvar = async () => {
    setSalvando(true);
    try {
      const ordemFormas = rolamentos || formas.join(',') === padrao.join(',') ? null : formas.join(',');
      if (movel) { await armazenagemApi.salvarMovel(movel.idMovel, { ...m, ordemFormas, acrescentarLinhas: grade }); onSalvo(movel.idMovel); }
      else { const r = await armazenagemApi.criarMovel({ ...m, ordemFormas, grade: m.tipo === 'ESTANTE' ? grade : [] }); onSalvo(r.idMovel); }
      message.success('Móvel salvo.');
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  return (
    <Modal open={aberto} onCancel={onFechar} width={720} destroyOnHidden title={movel ? `Móvel: ${movel.nome}` : 'Novo móvel'}
      okText="Salvar" onOk={salvar} confirmLoading={salvando} okButtonProps={{ disabled: !m.nome?.trim() }}>
      <Row gutter={12}>
        <Col span={14}><Campo rotulo="Nome" ajuda="Como você chama o móvel na loja (vai na etiqueta e no endereço do PDV)."><Input maxLength={60} value={m.nome} placeholder="Ex.: Prateleira JIC" onChange={e => mudar({ nome: e.target.value })} /></Campo></Col>
        <Col span={10}><Campo rotulo="Onde fica"><Input maxLength={60} value={m.lugar || ''} placeholder="Ex.: frente da loja" onChange={e => mudar({ lugar: e.target.value })} /></Campo></Col>
      </Row>
      <Campo rotulo="Tipo" ajuda={TIPOS[m.tipo as TipoMovel]?.ajuda}>
        <Radio.Group value={m.tipo} onChange={e => mudar({ tipo: e.target.value })} disabled={!!movel && movel.tipo === 'ESTANTE'}
          options={(Object.keys(TIPOS) as TipoMovel[]).map(t => ({ value: t, label: TIPOS[t].rotulo }))} />
      </Campo>
      <Row gutter={12}>
        {!rolamentos && <Col span={8}>
          <Campo rotulo="Roscas" ajuda={m.tipo === 'PRATELEIRA'
            ? 'Em geral uma linha. Com mais de uma (ex.: flange 61 + 62), cada torre traz uma linha depois da outra. Com o conteúdo "Misto", terminais e adaptadores da linha ficam juntos.'
            : 'A estante pode juntar roscas (ex.: ORFS + ORB). Adaptador de duas roscas fica na estante da principal (JIC × NPT na JIC). Estantes com as mesmas roscas formam uma sequência pela ordem: a seguinte continua de onde a outra parou, e o anexo fica com o que não coube.'}>
            <Select mode="multiple" allowClear placeholder="Misto" style={{ width: '100%' }} value={m.rosca ? m.rosca.split(',') : []}
              onChange={(v: string[]) => mudar({ rosca: v.length ? v.join(',') : null })}
              options={ROSCAS.filter(r => m.tipo === 'PRATELEIRA' || r !== 'DIVERSOS').map(r => ({ value: r, label: rotuloRosca(r) }))} />
          </Campo>
        </Col>}
        <Col span={8}>
          <Campo rotulo="Conteúdo">
            <Select style={{ width: '100%' }} value={m.conteudo} onChange={(v: Conteudo) => { mudar(v === 'ROLAMENTOS' ? { conteudo: v, rosca: null, exclusivo: false, arranjo: m.arranjo || 'SERIE' } : { conteudo: v }); setFormas(formasDoMovel(null, v)); }}
              options={CONTEUDOS} />
          </Campo>
        </Col>
        <Col span={8}>
          <Campo rotulo="Situação">
            <Select style={{ width: '100%' }} value={m.situacao} onChange={(v: SituacaoMovel) => mudar({ situacao: v })}
              options={[{ value: 'PLANEJADO', label: 'Planejado (simulação)' }, { value: 'MONTADO', label: 'Montado (na loja)' }, { value: 'DESATIVADO', label: 'Desativado' }]} />
          </Campo>
        </Col>
      </Row>
      {rolamentos ? <>
        <Campo rotulo="Como os níveis se dividem" ajuda={`${ARRANJOS[(m.arranjo || 'SERIE') as Arranjo].ajuda} Cada código é uma caixa só, com todas as versões (marcas, vedações). Dá para trocar e montar de novo.`}>
          <Radio.Group value={m.arranjo || 'SERIE'} onChange={e => mudar({ arranjo: e.target.value })} optionType="button"
            options={(Object.keys(ARRANJOS) as Arranjo[]).map(a => ({ value: a, label: ARRANJOS[a].rotulo }))} />
        </Campo>
        <Campo rotulo="Séries deste móvel" ajuda={<>Vazio = todas. A vírgula separa os níveis e o <b>+</b> junta no mesmo: <code>MINI, 60, 68+69</code>. Ex.: as séries pequenas nas gavetinhas e <code>62, 63, 302, UC2</code> na prateleira com as caixas originais.</>}>
          <Input maxLength={255} value={m.series || ''} placeholder="Todas (miniaturas, 60, 62, 63, 68, 69, 160, 302, UC2, HK…)" onChange={e => mudar({ series: e.target.value || null })} />
        </Campo>
        <Row gutter={12}>
          <Col span={12}><Campo rotulo="Caixas por nível" ajuda="Quando o nível enche, continua no de baixo. Vazio = sem limite (o código corrido usa 12).">
            <CampoNumero min={1} max={99} precision={0} style={{ width: '100%' }} value={m.porLinha ?? undefined} onChange={v => mudar({ porLinha: v === null || v === undefined ? null : Number(v) })} />
          </Campo></Col>
          {m.tipo !== 'ESTANTE' && <Col span={12}><Campo rotulo="Gavetinhas por torre" ajuda="Gavetinhas empilhadas: quantas em cada torre. Vazio = 1 (caixa original lado a lado).">
            <CampoNumero min={1} max={20} precision={0} style={{ width: '100%' }} value={m.porTorre ?? undefined} onChange={v => mudar({ porTorre: v === null || v === undefined ? null : Number(v) })} />
          </Campo></Col>}
        </Row>
      </> : <>
      <Campo rotulo="Exclusivo da rosca" ajuda="Ligado: recusa item de outra rosca (prateleira de terminais). Desligado: a estante pode misturar.">
        <Switch checked={!!m.exclusivo} onChange={v => mudar({ exclusivo: v })} />
      </Campo>
      {m.tipo === 'PRATELEIRA' && (
        <Row gutter={12}>
          <Col span={12}><Campo rotulo="Gavetinhas por torre" ajuda="Quantas gavetas cabem empilhadas. A torre que passar disso continua na torre ao lado. Vazio = sem limite.">
            <CampoNumero min={1} max={20} precision={0} style={{ width: '100%' }} value={m.porTorre ?? undefined} onChange={v => mudar({ porTorre: v === null || v === undefined ? null : Number(v) })} />
          </Campo></Col>
          <Col span={12}><Campo rotulo="Torres por nível" ajuda="Quantas torres cabem lado a lado: 5 por módulo de 92 cm (10 = dois módulos). O mapa avisa o nível que passar; a planta desenha os módulos.">
            <CampoNumero min={1} max={99} precision={0} style={{ width: '100%' }} value={m.porLinha ?? undefined} onChange={v => mudar({ porLinha: v === null || v === undefined ? null : Number(v) })} />
          </Campo></Col>
        </Row>
      )}
      <Campo rotulo="Ordem das formas" ajuda="A mesma em todos os móveis do mesmo conteúdo ajuda a lembrar. Na prateleira é a ordem das torres; na estante, a das gavetas da linha.">
        <Select mode="multiple" style={{ width: '100%' }} value={formas} onChange={setFormas}
          options={(Object.keys(FORMAS) as Forma[]).filter(f => f !== 'OUTRO').map(f => ({ value: f, label: FORMAS[f].rotulo }))} />
        {formas.join(',') !== padrao.join(',') && <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setFormas(padrao)}>Voltar à padrão</Button>}
      </Campo>
      </>}
      {m.situacao === 'PLANEJADO' && <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>Planejado não grava o endereço no estoque: serve para simular antes de comprar ou montar.</Text>}
      {(m.tipo === 'ESTANTE' || (movel && movel.tipo !== 'PRATELEIRA')) && (
        <Campo rotulo={movel ? 'Acrescentar linhas embaixo' : 'Gavetas da estante'} ajuda={!movel && !recipientes.length ? 'Cadastre os modelos de gaveta (botão "Modelos de gaveta") para escolher aqui.' : undefined}>
          <EditorGrade valor={grade} onChange={setGrade} recipientes={recipientes} atalhoEf82={!movel} />
        </Campo>
      )}
      <Campo rotulo="Observação"><Input maxLength={255} value={m.observacao || ''} onChange={e => mudar({ observacao: e.target.value })} /></Campo>
    </Modal>
  );
};

/** Uma gaveta: põe item, reserva para item que ainda não está no cadastro, libera ou bloqueia. */
export const GavetaModal: React.FC<{
  aberta: boolean; idMovel: number; empilha: boolean; rolamentos?: boolean; gaveta: Gaveta | null; candidatos: Candidato[]; formas: Forma[]; recipientes: Recipiente[];
  onFechar: () => void; onSalvo: () => void;
}> = ({ aberta, idMovel, empilha, rolamentos, gaveta, candidatos, formas, recipientes, onFechar, onSalvo }) => {
  const [situacao, setSituacao] = useState<SituacaoGaveta>('LIVRE');
  const [idItem, setIdItem] = useState<number | null>(null);
  const [vaga, setVaga] = useState('');
  const [forma, setForma] = useState<Forma | null>(null);
  const [dash, setDash] = useState<number | null>(null);
  const [capacidade, setCapacidade] = useState<number | null>(null);
  const [idRecipiente, setIdRecipiente] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberta || !gaveta) return;
    setSituacao(gaveta.situacao); setIdItem((rolamentos ? gaveta.item?.idFamilia : gaveta.item?.idItem) ?? null); setVaga(gaveta.vagaDescricao || '');
    setForma(gaveta.forma); setDash(gaveta.dash); setCapacidade(gaveta.capacidade ?? null); setIdRecipiente(gaveta.idRecipiente);
  }, [aberta, gaveta]);
  // itens da mesma bitola primeiro
  const opcoes = useMemo(() => [...candidatos].sort((a, b) => Number(a.dash !== gaveta?.dash) - Number(b.dash !== gaveta?.dash) || a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(c => ({
      value: (rolamentos ? c.idFamilia : c.idItem) ?? c.idItem, busca: `${c.sku} ${c.nome}`,
      label: <Flex justify="space-between" gap={8}><span><Tag style={{ marginInlineEnd: 6 }}>{c.rotulo}</Tag>{c.nome}</span>
        <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{rolamentos ? `${c.versoes?.length ?? 1} versão(ões)` : rotuloDash(c.dash)}{c.outroLugar ? ` · em ${c.outroLugar}` : ''}</Text></Flex>,
    })), [candidatos, gaveta, rolamentos]);
  if (!gaveta) return null;
  const salvar = async () => {
    setSalvando(true);
    try {
      await armazenagemApi.salvarGaveta(idMovel, { linha: gaveta.linha, coluna: gaveta.coluna, andar: gaveta.andar, situacao, ...(rolamentos ? { idFamilia: idItem } : { idItem }), vagaDescricao: vaga, forma, dash, capacidade, idRecipiente });
      message.success('Gaveta salva.'); onSalvo();
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  const excluir = async () => {
    if (!gaveta.idPosicao) return;
    try { await armazenagemApi.excluirGaveta(gaveta.idPosicao); message.success('Gaveta retirada.'); onSalvo(); } catch (e) { erro(e); }
  };
  const escolhido = candidatos.find(c => (rolamentos ? c.idFamilia : c.idItem) === idItem);
  return (
    <Modal open={aberta} onCancel={onFechar} width={760} destroyOnHidden title={`${rolamentos ? 'Caixa' : 'Gaveta'} ${endereco(gaveta, empilha)}${gaveta.dash !== null ? ` · ${rotuloDash(gaveta.dash)}` : ''}`}
      footer={<Flex justify="space-between">
        {gaveta.idPosicao ? <Popconfirm title="Tirar esta gaveta do móvel?" onConfirm={excluir}><Button danger icon={<DeleteOutlined />}>Tirar a gaveta</Button></Popconfirm> : <span />}
        <Space><Button onClick={onFechar}>Cancelar</Button><Button type="primary" loading={salvando} onClick={salvar}>Salvar</Button></Space>
      </Flex>}>
      <Campo rotulo="O que tem nesta gaveta">
        <Radio.Group value={situacao} onChange={e => setSituacao(e.target.value)} optionType="button"
          options={[{ value: 'ITEM', label: rolamentos ? 'Um código' : 'Um item' }, { value: 'RESERVADA', label: 'Vaga reservada' }, { value: 'LIVRE', label: 'Livre' }, { value: 'BLOQUEADA', label: 'Bloqueada' }]} />
      </Campo>
      {situacao === 'ITEM' && (
        <Campo rotulo={rolamentos ? 'Rolamento (todas as versões do código juntas)' : 'Item'} ajuda={escolhido?.outroLugar ? `Hoje ele está em ${escolhido.outroLugar}.`
          : rolamentos ? (escolhido?.versoes?.length ? `Versões: ${escolhido.versoes.map(v => v.sku).join(' · ')}` : 'Só aparecem os códigos das séries deste móvel.')
          : 'Só aparecem os itens que este móvel aceita (rosca e conteúdo); os da mesma bitola vêm primeiro.'}>
          <Select showSearch style={{ width: '100%' }} value={idItem ?? undefined} onChange={setIdItem} placeholder="Busque pelo nome ou código"
            options={opcoes} filterOption={(t, o) => String((o as { busca?: string })?.busca || '').toLowerCase().includes(t.toLowerCase())} popupMatchSelectWidth={false} />
        </Campo>
      )}
      {situacao === 'RESERVADA' && (
        <>
          <Campo rotulo="O que vai aqui" ajuda="Item que você sabe que existe e vai comprar: a gaveta fica guardada e aparece em Vagas a preencher.">
            <Input maxLength={120} value={vaga} onChange={e => setVaga(e.target.value)} placeholder={rolamentos ? 'Ex.: 6007 - a comprar' : 'Ex.: Terminal reto M/M NPT 2" x 1.1/2" - a comprar'} />
          </Campo>
          {!rolamentos && <Row gutter={12}>
            <Col span={12}><Campo rotulo="Forma"><Select allowClear style={{ width: '100%' }} value={forma ?? undefined} onChange={v => setForma(v ?? null)} options={formas.map(f => ({ value: f, label: FORMAS[f].rotulo }))} /></Campo></Col>
            <Col span={12}><Campo rotulo="Bitola (dash)" ajuda="−6 = 3/8&quot;, −8 = 1/2&quot;, −16 = 1&quot;"><CampoNumero min={1} max={64} precision={0} prefix="−" style={{ width: '100%' }} value={dash ?? undefined} onChange={v => setDash(v === null || v === undefined ? null : Number(v))} /></Campo></Col>
          </Row>}
        </>
      )}
      <Row gutter={12}>
        <Col span={12}>
          <Campo rotulo="Modelo da gaveta">
            <Select allowClear style={{ width: '100%' }} value={idRecipiente ?? undefined} onChange={v => setIdRecipiente(v ?? null)} options={recipientes.filter(r => r.ativo).map(r => ({ value: r.idRecipiente, label: r.nome }))} />
          </Campo>
        </Col>
        <Col span={12}>
          <Campo rotulo="Cabem (un.)" ajuda='Quando já sabe (ex.: "aqui cabem 2"); avisa quando o estoque passar disso.'>
            <CampoNumero min={0} precision={0} style={{ width: '100%' }} value={capacidade ?? undefined} onChange={v => setCapacidade(v === null || v === undefined ? null : Number(v))} />
          </Campo>
        </Col>
      </Row>
    </Modal>
  );
};

/** Modelos de gaveta/bin (Marcon nº 3, Vonder nº 7, gavetinha empilhável...). */
export const RecipientesModal: React.FC<{ aberto: boolean; recipientes: Recipiente[]; onFechar: () => void; onMudou: () => void }> = ({ aberto, recipientes, onFechar, onMudou }) => {
  const [edicao, setEdicao] = useState<Partial<Recipiente> | null>(null);
  const salvar = async () => {
    if (!edicao) return;
    try { await armazenagemApi.salvarRecipiente(edicao); setEdicao(null); onMudou(); message.success('Modelo salvo.'); } catch (e) { erro(e); }
  };
  const mm = (campo: 'larguraMm' | 'profundidadeMm' | 'alturaMm', rotulo: string) => (
    <Col span={8}><Campo rotulo={rotulo}><CampoNumero min={1} max={3000} precision={0} addonAfter="mm" style={{ width: '100%' }} value={edicao?.[campo] ?? undefined}
      onChange={v => setEdicao(e => ({ ...e, [campo]: v === null || v === undefined ? null : Number(v) }))} /></Campo></Col>
  );
  return (
    <Modal open={aberto} onCancel={() => { setEdicao(null); onFechar(); }} footer={null} width={760} destroyOnHidden title="Modelos de gaveta">
      {edicao ? (
        <>
          <Row gutter={12}>
            <Col span={14}><Campo rotulo="Nome"><Input maxLength={60} value={edicao.nome || ''} placeholder="Ex.: Marcon nº 3" onChange={e => setEdicao({ ...edicao, nome: e.target.value })} /></Campo></Col>
            <Col span={10}><Campo rotulo="Tipo"><Select style={{ width: '100%' }} value={edicao.tipo || 'BIN'} onChange={tipo => setEdicao({ ...edicao, tipo })}
              options={[{ value: 'BIN', label: 'Bin' }, { value: 'GAVETA', label: 'Gavetinha' }, { value: 'CAIXA', label: 'Caixa' }]} /></Campo></Col>
          </Row>
          <Text type="secondary" style={{ fontSize: 12 }}>Medidas internas (opcionais; servem para o aviso "não cabe").</Text>
          <Row gutter={12} style={{ marginTop: 4 }}>{mm('larguraMm', 'Largura')}{mm('profundidadeMm', 'Profundidade')}{mm('alturaMm', 'Altura')}</Row>
          <Campo rotulo="Observação"><Input maxLength={255} value={edicao.observacao || ''} onChange={e => setEdicao({ ...edicao, observacao: e.target.value })} /></Campo>
          <Flex justify="space-between">
            <Switch checked={edicao.ativo !== false} checkedChildren="ativo" unCheckedChildren="fora de uso" onChange={ativo => setEdicao({ ...edicao, ativo })} />
            <Space><Button onClick={() => setEdicao(null)}>Voltar</Button><Button type="primary" disabled={!edicao.nome?.trim()} onClick={salvar}>Salvar</Button></Space>
          </Flex>
        </>
      ) : (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdicao({ tipo: 'BIN', ativo: true })}>Novo modelo</Button>
          <Table<Recipiente> size="small" rowKey="idRecipiente" dataSource={recipientes} pagination={false}
            onRow={r => ({ onClick: () => setEdicao(r), style: { cursor: 'pointer' } })}
            locale={{ emptyText: 'Nenhum modelo: cadastre os que você usa (Vonder nº 3, Marcon nº 5, gavetinha empilhável...).' }}
            columns={[
              { title: 'Modelo', dataIndex: 'nome', render: (v: string, r) => <>{v} {!r.ativo && <Tag>fora de uso</Tag>}</> },
              { title: 'Tipo', dataIndex: 'tipo', width: 90 },
              { title: 'Medida interna (L × P × A)', key: 'm', render: (_, r) => (r.larguraMm || r.profundidadeMm || r.alturaMm ? `${r.larguraMm ?? '?'} × ${r.profundidadeMm ?? '?'} × ${r.alturaMm ?? '?'} mm` : <Text type="secondary">sem medida</Text>) },
              { title: 'Observação', dataIndex: 'observacao', ellipsis: true },
            ]} />
        </Space>
      )}
    </Modal>
  );
};


/** Ordem dos modelos de adaptador de uma linha (2026-12-21, o dono: "um modelo que eu defina a prioridade"): a estante de
 *  bins e a prateleira da linha arrumam modelo por modelo nessa ordem (todos os niples, depois os retos macho × fêmea…)
 *  e, dentro do modelo, pela bitola. Vale na próxima montagem ("Montar pela regra"). */
export const OrdemModelosModal: React.FC<{ aberto: boolean; roscaInicial?: string | null; onFechar: () => void }> = ({ aberto, roscaInicial, onFechar }) => {
  const [rosca, setRosca] = useState('JIC');
  const [lista, setLista] = useState<ModeloAdaptador[]>([]);
  const [definida, setDefinida] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [mudou, setMudou] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const inicial = (roscaInicial || '').split(',')[0];
    setRosca(ROSCAS_DE_ADAPTADOR.includes(inicial) ? inicial : 'JIC');
  }, [aberto, roscaInicial]);
  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setCarregando(true);
    armazenagemApi.modelos(rosca)
      .then(r => { if (vivo) { setLista(r.modelos); setDefinida(r.definida); setMudou(false); } })
      .catch(erro).finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [aberto, rosca]);
  const mover = (de: number, para: number) => { setLista(l => moverNaLista(l, de, para)); setMudou(true); };
  const salvar = async () => {
    setSalvando(true);
    try {
      await armazenagemApi.salvarModelos(rosca, lista.map(m => m.modelo));
      setMudou(false); setDefinida(true);
      message.success(`Ordem da ${rotuloRosca(rosca)} gravada. Monte de novo a estante e a prateleira da linha para arrumar.`);
    } catch (e) { erro(e); } finally { setSalvando(false); }
  };
  const trocarRosca = (r: string) => {
    if (!mudou) { setRosca(r); return; }
    Modal.confirm({ title: 'Trocar de linha sem gravar?', content: 'A ordem que você mudou nesta linha se perde.', okText: 'Trocar', cancelText: 'Continuar aqui', onOk: () => setRosca(r) });
  };
  return (
    <Modal open={aberto} onCancel={onFechar} width={760} destroyOnHidden title="Ordem dos modelos de adaptador"
      footer={<Space><Button onClick={onFechar}>Fechar</Button><Button type="primary" loading={salvando} disabled={!mudou || !lista.length} onClick={salvar}>Gravar a ordem</Button></Space>}>
      <Flex vertical gap={8}>
        <Flex gap={8} align="center" wrap>
          <Text>Linha</Text>
          <Select style={{ width: 200 }} value={rosca} onChange={trocarRosca} options={ROSCAS_DE_ADAPTADOR.map(r => ({ value: r, label: rotuloRosca(r) }))} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {definida ? 'Ordem definida por você.' : 'Ainda sem ordem: mostrando a padrão (pela forma e pelo nome).'}
          </Text>
        </Flex>
        <Text type="secondary" style={{ fontSize: 12 }}>
          A estante de bins e a prateleira da linha guardam todos os itens de um modelo (da menor à maior bitola) antes de passar
          para o seguinte. Vale na próxima vez que você usar "Montar pela regra".
        </Text>
        <Table<ModeloAdaptador & { pos: number }> size="small" rowKey="modelo" loading={carregando} pagination={false} scroll={{ y: 460 }}
          dataSource={lista.map((m, pos) => ({ ...m, pos }))}
          locale={{ emptyText: 'Nenhum adaptador desta linha na loja nem no catálogo.' }}
          columns={[
            { title: '#', dataIndex: 'pos', width: 48, render: (p: number) => p + 1 },
            { title: 'Modelo', dataIndex: 'modelo' },
            { title: 'Na loja', dataIndex: 'itens', width: 80, align: 'right' },
            { title: 'Vagas', dataIndex: 'vagas', width: 70, align: 'right', render: (v: number) => (v ? <Tooltip title="Medidas do catálogo que a loja ainda não tem"><span>{v}</span></Tooltip> : '—') },
            {
              title: '', key: 'mover', width: 120, render: (_, r) => (
                <Space size={2}>
                  <Tooltip title="Para o topo"><Button size="small" type="text" icon={<VerticalAlignTopOutlined />} disabled={r.pos === 0} onClick={() => mover(r.pos, 0)} aria-label="Para o topo" /></Tooltip>
                  <Tooltip title="Subir"><Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={r.pos === 0} onClick={() => mover(r.pos, r.pos - 1)} aria-label="Subir" /></Tooltip>
                  <Tooltip title="Descer"><Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={r.pos === lista.length - 1} onClick={() => mover(r.pos, r.pos + 1)} aria-label="Descer" /></Tooltip>
                </Space>
              ),
            },
          ]} />
      </Flex>
    </Modal>
  );
};
