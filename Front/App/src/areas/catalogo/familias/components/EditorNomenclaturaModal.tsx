// Nomes e SKUs das variações: modelos (nome e SKU) em cima e uma grade com os atributos de cada variação, editáveis,
// com o nome e o SKU novos calculados na hora. Salva pela formalização da família (o servidor monta de novo e grava).
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Col, Divider, Empty, Flex, Input, Modal, Row, Segmented, Select, Space, Spin, Switch, Table, Tag, Tooltip, Typography, message, theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined, EditOutlined, ExclamationCircleOutlined, MergeCellsOutlined, PlusOutlined, SearchOutlined, SettingOutlined, UndoOutlined,
} from '@ant-design/icons';
import type { AtributoConfig, Familia } from '../CatalogManager.types';
import { adicionarOpcaoAtributo, definirSiglaMarca, formalizarItensDaFamilia, getDiagnosticoFormalizacao } from '../FamilyManager.api';
import {
  atributosNosTemplates, AvaliacaoVariacao, avaliarVariacao, CHAVE_MARCA, conferirGradeParaJuntar, FamiliaNomenclatura, manterEdicoes, marcaEfetiva,
  baseDoToken, normalizarToken, opcoesDoAtributo, PapelMarca, siglaDaMarca, skusRepetidos, SUFIXO_CODIGO, usaSiglaDaMarca, valoresMudaram, VariacaoEditavel,
} from '../nomenclaturaVariacoes';
import { CodigosAtributoModal } from './CodigosAtributoModal';
import { JuntarItensModal } from '../../duplicados/juntarItens';

const { Text } = Typography;
const porTexto = (a: unknown, b: unknown) => String(a || '').localeCompare(String(b || ''), 'pt-BR', { numeric: true, sensitivity: 'base' });

interface Props {
  open: boolean;
  onClose: () => void;
  familia?: Familia;
  /** A família tem alterações não salvas (modelos, sigla...): o servidor monta com o que está salvo */
  temAlteracoes?: boolean;
  onSalvarFamilia?: () => Promise<unknown> | void;
  onAtualizarTemplateComercial: (v: string) => void;
  onAtualizarTemplateSku: (v: string) => void;
  onAtualizarSiglaSku: (v: string) => void;
  onAtualizarSeparadorSku?: (v: string) => void;
  /** Variações gravadas: recarregar os itens da família */
  onSalvo?: () => void;
}

type Filtro = 'TODAS' | 'PENDENTES' | 'MUDAM' | 'EDITADAS';
interface Linha extends VariacaoEditavel { original: Record<string, unknown> }

export const EditorNomenclaturaModal: React.FC<Props> = ({
  open, onClose, familia, temAlteracoes, onSalvarFamilia, onAtualizarTemplateComercial, onAtualizarTemplateSku, onAtualizarSiglaSku,
  onAtualizarSeparadorSku, onSalvo,
}) => {
  const { token } = theme.useToken();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [marcasCadastro, setMarcasCadastro] = useState<Array<{ id: number; nome: string; codigo?: string | null }>>([]);
  const marcas = marcasCadastro.map(m => m.nome);
  // Sigla da marca criada aqui ({MARCA:cod}) e códigos das opções de um atributo
  const [novaSigla, setNovaSigla] = useState<{ id: number; nome: string; codigo: string } | null>(null);
  const [salvandoSigla, setSalvandoSigla] = useState(false);
  const [codigosDe, setCodigosDe] = useState<{ id: string; nome: string } | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('TODAS');
  const [busca, setBusca] = useState('');
  const [comFicha, setComFicha] = useState(false);
  const [marcadas, setMarcadas] = useState<React.Key[]>([]);
  const [lote, setLote] = useState<{ atributo?: string; valor?: string }>({});
  const [focoModelo, setFocoModelo] = useState<'nome' | 'sku'>('nome');
  // Juntar variações que são o mesmo produto (componente da tela de Itens duplicados)
  const [paraJuntar, setParaJuntar] = useState<number[] | null>(null);
  const [inativos, setInativos] = useState(0);
  // Opções criadas aqui (ex.: bitola 5/8" que faltava): valem na hora, antes de recarregar a família
  const [opcoesExtras, setOpcoesExtras] = useState<Record<string, Array<{ valor: string; codigo?: string }>>>({});
  const [buscaOpcao, setBuscaOpcao] = useState('');
  const [novaOpcao, setNovaOpcao] = useState<{ atributo: AtributoConfig; idItem: string | null; valor: string; codigo: string } | null>(null);
  const [salvandoOpcao, setSalvandoOpcao] = useState(false);

  // manter: recarrega sem perder o que foi digitado e ainda não gravado (depois de juntar ou de gravar parte)
  const carregar = async (manter = false) => {
    if (!familia?.id) return;
    setCarregando(true);
    try {
      const d = await getDiagnosticoFormalizacao(String(familia.id));
      setMarcasCadastro((d.marcas || []).map((m: { id: number; nome: string; codigo?: string | null }) => ({ id: Number(m.id), nome: m.nome, codigo: m.codigo || null })));
      // Inativos (ex.: já juntados em outro item) ficam fora da grade
      const todos = d.itens || [];
      setInativos(todos.filter((i: any) => String(i.status || '').toUpperCase() === 'INATIVO').length);
      const novas: Linha[] = todos.filter((i: any) => String(i.status || '').toUpperCase() !== 'INATIVO').map((i: any) => {
        const valores = { ...(i.valoresAtributos || {}) };
        return {
          idItem: String(i.idItem || i.id), skuAtual: i.sku || '', nomeAtual: i.nomeComercial || i.nome || '', variacao: i.variacao,
          valores, original: { ...valores },
        };
      }).sort((a: Linha, b: Linha) => porTexto(a.skuAtual, b.skuAtual));
      setLinhas(atuais => (manter ? manterEdicoes(novas, atuais) : novas));
      setMarcadas([]);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao carregar as variações.');
    } finally {
      setCarregando(false);
    }
  };
  useEffect(() => { if (open) carregar(); }, [open, familia?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Modelos e atributos da tela (com o que ainda não foi salvo na família)
  const atributos: AtributoConfig[] = useMemo(
    () => (familia?.atributos || []).filter(a => !(a as any).isMarcaSistema && a.id !== CHAVE_MARCA).map(a => {
      const extras = opcoesExtras[a.id];
      if (!extras?.length) return a;
      // A resposta do servidor traz a lista inteira (com códigos): ela vale no lugar da antiga
      return { ...a, opcoesValidas: extras.map(o => (o.codigo ? { valor: o.valor, codigo: o.codigo } : o.valor)) } as AtributoConfig;
    }),
    [familia?.atributos, opcoesExtras],
  );
  const fam: FamiliaNomenclatura = {
    nome: familia?.nome || '', siglaSku: familia?.siglaSku, separadorSku: familia?.separadorSku ?? '-',
    templateSku: familia?.templateSku, templateNomeComercial: familia?.templateNomeComercial,
    papelMarca: (familia?.marcaComportamento as PapelMarca) || 'ficha', marca: familia?.nomeMarca || '', marcas: marcasCadastro,
  };
  const usados = atributosNosTemplates(fam, atributos);
  const colunasAtributos = atributos
    .filter(a => comFicha || usados.has(a.id) || a.classificacao === 'dna' || a.classificacao === 'grade' || a.obrigatorio)
    .sort((a, b) => Number(usados.has(b.id)) - Number(usados.has(a.id)) || (a.classificacao === 'grade' ? -1 : 1));
  const usaMarca = fam.papelMarca === 'grade' || /[{[]\s*marca\s*(:[^}\]]*)?[}\]]/i.test(`${fam.templateSku} ${fam.templateNomeComercial}`);
  const usaSigla = usaSiglaDaMarca(fam.templateSku, fam.templateNomeComercial);
  // Marcas das variações sem sigla, quando o SKU usa {MARCA:cod}
  const marcasSemSigla = usaSigla
    ? [...new Set(linhas.map(l => marcaEfetiva(fam.papelMarca, fam.marca, l.valores[CHAVE_MARCA])).filter(m => m && !siglaDaMarca(fam, m)))]
    : [];
  const abrirSigla = (nome: string) => {
    const m = marcasCadastro.find(x => x.nome.toUpperCase() === nome.toUpperCase());
    if (!m) { message.warning(`A marca ${nome} não está no cadastro de marcas.`); return; }
    setNovaSigla({ id: m.id, nome: m.nome, codigo: m.codigo || m.nome.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() });
  };
  // Atributos que o modelo usa com o código ({Atributo:cod}): atalho para editar os códigos
  const tokensComCodigo = new Set(((`${fam.templateSku} ${fam.templateNomeComercial}`).match(/\{([^}]+)\}|\[([^\]]+)\]/g) || [])
    .map(t => t.slice(1, -1)).filter(t => SUFIXO_CODIGO.test(t)).map(t => normalizarToken(baseDoToken(t))));
  const atributosComCodigo = atributos.filter(a => [a.id, a.nome, a.codigo].some(x => x && tokensComCodigo.has(normalizarToken(x))));

  const avaliacoes = useMemo(() => new Map(linhas.map(l => [l.idItem, avaliarVariacao(l, fam, atributos)])),
    [linhas, fam.templateSku, fam.templateNomeComercial, fam.siglaSku, fam.separadorSku, fam.papelMarca, fam.marca, fam.nome, atributos]); // eslint-disable-line react-hooks/exhaustive-deps
  const repetidos = useMemo(() => skusRepetidos([...avaliacoes.values()]), [avaliacoes]);
  const av = (l: Linha) => avaliacoes.get(l.idItem) as AvaliacaoVariacao;
  const editada = (l: Linha) => valoresMudaram(l.original, l.valores);
  const repetido = (l: Linha) => repetidos.has(av(l).skuNovo.toUpperCase());
  // Grupos de SKU repetido: grade igual = o mesmo produto (juntar); grade diferente = falta o atributo no SKU
  const gruposRepetidos = useMemo(() => {
    const porSku = new Map<string, Linha[]>();
    for (const l of linhas) {
      const sku = av(l).skuNovo.toUpperCase();
      if (!repetidos.has(sku)) continue;
      if (!porSku.has(sku)) porSku.set(sku, []);
      porSku.get(sku)!.push(l);
    }
    return [...porSku.entries()].map(([sku, g]) => ({ sku, linhas: g, ...conferirGradeParaJuntar(g, fam, atributos) }));
  }, [linhas, repetidos, avaliacoes]); // eslint-disable-line react-hooks/exhaustive-deps
  const juntaveis = new Set(gruposRepetidos.filter(g => g.pode).map(g => g.sku));
  const tokenNoSku = (nome: string) => {
    const a = atributos.find(x => x.nome === nome);
    const temCodigo = (a?.opcoesValidas || []).some(o => typeof o !== 'string' && o.codigo);
    return `{${nome}${temCodigo ? ':cod' : ''}}`;
  };
  const noModeloSku = (nome: string) => usados.has(atributos.find(x => x.nome === nome)?.id || '')
    && new RegExp(`\\{${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(:cod)?\\}`, 'i').test(fam.templateSku || '');
  const paraSalvar = linhas.filter(l => av(l).pronta && !repetido(l) && (editada(l) || av(l).mudaNome || av(l).mudaSku));
  // Editadas que ainda têm pendência (ex.: grade sem valor): gravam o que já foi preenchido e ficam pendentes
  const paraPendente = linhas.filter(l => !av(l).pronta && editada(l));

  const visiveis = linhas.filter(l => {
    const a = av(l);
    if (filtro === 'PENDENTES' && a.pronta && !repetido(l)) return false;
    if (filtro === 'MUDAM' && !(a.pronta && (a.mudaNome || a.mudaSku))) return false;
    if (filtro === 'EDITADAS' && !editada(l)) return false;
    const t = busca.trim().toLowerCase();
    return !t || [l.skuAtual, l.nomeAtual, a.skuNovo, a.nomeNovo, ...Object.values(l.valores).map(String)].some(x => String(x).toLowerCase().includes(t));
  });

  // Juntar só variações com a grade igual (valores da tela, já com o que foi editado)
  const tentarJuntar = (escolhidas: Linha[]) => {
    const r = conferirGradeParaJuntar(escolhidas, fam, atributos);
    if (r.pode) { setParaJuntar(escolhidas.map(l => Number(l.idItem))); return; }
    Modal.warning({
      title: escolhidas.length < 2 ? 'Marque 2 ou mais variações' : 'A grade é diferente: não são o mesmo produto',
      content: escolhidas.length < 2 ? null : (
        <div>
          <p>Só dá para juntar variações com os atributos de grade iguais. Diferenças:</p>
          <ul style={{ paddingLeft: 18 }}>
            {r.diferencas.map(d => <li key={d.atributo}><b>{d.atributo}</b>: {d.valores.join(' × ')}</li>)}
          </ul>
          <p style={{ marginBottom: 0 }}>Se for o mesmo produto, corrija a grade (e grave) antes de juntar.</p>
        </div>
      ),
    });
  };

  const definir = (ids: string[], chave: string, valor: unknown) =>
    setLinhas(ls => ls.map(l => (ids.includes(l.idItem) ? { ...l, valores: { ...l.valores, [chave]: valor ?? '' } } : l)));

  // ---------------------------------------------------------------- célula editável de cada atributo
  const editor = (a: AtributoConfig | 'MARCA', l: Linha) => {
    const chave = a === 'MARCA' ? CHAVE_MARCA : a.id;
    const valor = l.valores[chave];
    const mudou = String(valor ?? '') !== String(l.original[chave] ?? '');
    const estilo = { width: '100%', background: mudou ? token.colorWarningBg : undefined };
    if (a === 'MARCA') {
      const efetiva = marcaEfetiva(fam.papelMarca, fam.marca, valor);
      const sigla = efetiva ? siglaDaMarca(fam, efetiva) : '';
      return (
        <Flex gap={4} align="center">
          <Select size="small" showSearch allowClear style={estilo} value={(valor as string) || undefined} placeholder={fam.marca || 'marca'}
            options={marcas.map(m => ({ value: m, label: m }))} onChange={v => definir([l.idItem], chave, v)} />
          {usaSigla && efetiva && (sigla
            ? <Tooltip title="Sigla da marca no SKU (clique para mudar)"><Tag style={{ margin: 0, cursor: 'pointer', fontFamily: 'monospace' }} onClick={() => abrirSigla(efetiva)}>{sigla}</Tag></Tooltip>
            : <Tooltip title={`${efetiva} não tem sigla: crie aqui`}><Button size="small" danger type="dashed" onClick={() => abrirSigla(efetiva)}>+ sigla</Button></Tooltip>)}
        </Flex>
      );
    }
    const opcoes = opcoesDoAtributo(a);
    const padrao = a.valorPadraoFamilia ? `padrão: ${a.valorPadraoFamilia}` : a.nome;
    if (a.tipoDado === 'lista' && opcoes.length) {
      const foraDaLista = valor !== undefined && valor !== '' && !opcoes.includes(String(valor));
      return (
        <Select size="small" showSearch allowClear style={estilo} status={foraDaLista ? 'error' : undefined} placeholder={padrao}
          value={(valor as string) || undefined} popupMatchSelectWidth={false}
          options={[...(foraDaLista ? [{ value: String(valor), label: `${valor} (fora da lista)` }] : []), ...opcoes.map(o => ({ value: o, label: o }))]}
          onSearch={setBuscaOpcao} onOpenChange={aberto => { if (!aberto) setBuscaOpcao(''); }}
          popupRender={menu => (
            <>
              {menu}
              <Divider style={{ margin: '4px 0' }} />
              <Button type="link" size="small" icon={<PlusOutlined />} style={{ width: '100%', textAlign: 'left' }}
                onMouseDown={e => e.preventDefault()}
                onClick={() => setNovaOpcao({ atributo: a, idItem: l.idItem, valor: buscaOpcao.trim() || (foraDaLista ? String(valor) : ''), codigo: '' })}>
                {buscaOpcao.trim() ? `Adicionar "${buscaOpcao.trim()}" à lista de ${a.nome}` : `Nova opção em ${a.nome}…`}
              </Button>
            </>
          )}
          onChange={v => definir([l.idItem], chave, v)} />
      );
    }
    if (a.tipoDado === 'boolean') {
      return <Select size="small" allowClear style={estilo} value={valor === undefined || valor === '' ? undefined : String(valor)} placeholder={padrao}
        options={[{ value: '1', label: 'Sim' }, { value: '0', label: 'Não' }]} onChange={v => definir([l.idItem], chave, v)} />;
    }
    return <Input size="small" style={estilo} value={String(valor ?? '')} placeholder={padrao} type={a.tipoDado === 'data' ? 'date' : 'text'}
      inputMode={a.tipoDado === 'numero' || a.tipoDado === 'decimal' ? 'decimal' : undefined}
      onChange={e => definir([l.idItem], chave, e.target.value)} />;
  };

  const corPapel: Record<string, string> = { dna: 'purple', grade: 'cyan', ficha: 'default' };
  const colunas: ColumnsType<Linha> = [
    {
      title: 'Variação atual', key: 'atual', width: 220, fixed: 'left',
      sorter: (a, b) => porTexto(a.skuAtual, b.skuAtual), defaultSortOrder: 'ascend',
      render: (_, l) => (
        <div style={{ lineHeight: 1.25 }}>
          <Text code style={{ fontSize: 11 }}>{l.skuAtual || '—'}</Text>
          <div style={{ fontSize: 11, color: token.colorTextSecondary }}>{l.nomeAtual}</div>
        </div>
      ),
    },
    ...(usaMarca ? [{
      title: <Tooltip title={fam.papelMarca === 'grade' ? 'A marca diferencia as variações' : 'Marca do item'}><span>Marca <Tag color="gold" style={{ fontSize: 9, margin: 0 }}>{fam.papelMarca}</Tag></span></Tooltip>,
      key: 'marca', width: usaSigla ? 210 : 150,
      render: (_: unknown, l: Linha) => editor('MARCA', l),
    }] : []),
    ...colunasAtributos.map(a => ({
      title: (
        <Tooltip title={`${a.classificacao.toUpperCase()}${usados.has(a.id) ? ' · usado no nome/SKU' : ''}${a.obrigatorio ? ' · obrigatório' : ''}`}>
          <span>{a.nome}{usados.has(a.id) && <span style={{ color: token.colorPrimary }}> •</span>} <Tag color={corPapel[a.classificacao]} style={{ fontSize: 9, margin: 0 }}>{a.classificacao}</Tag></span>
        </Tooltip>
      ),
      key: `a${a.id}`, width: 160,
      sorter: (x: Linha, y: Linha) => porTexto(x.valores[a.id], y.valores[a.id]),
      render: (_: unknown, l: Linha) => editor(a, l),
    })),
    {
      title: 'Como fica', key: 'novo', width: 340,
      render: (_, l) => {
        const a = av(l);
        const rep = repetido(l);
        const cor = !a.pronta || rep ? token.colorError : a.mudaNome || a.mudaSku ? token.colorSuccess : token.colorTextTertiary;
        return (
          <div style={{ lineHeight: 1.3 }}>
            <Flex gap={4} align="center" wrap>
              <Text code style={{ fontSize: 11, color: cor }}>{a.skuNovo || '—'}</Text>
              {rep && <Tag color="red" style={{ fontSize: 10, margin: 0 }}>SKU repetido</Tag>}
              {rep && juntaveis.has(a.skuNovo.toUpperCase()) && (
                <Tooltip title="São o mesmo produto? Junte as variações com este SKU numa só (só com a grade igual; estoque, fornecedores e códigos de barras vão junto)">
                  <Tag color="volcano" icon={<MergeCellsOutlined />} style={{ fontSize: 10, margin: 0, cursor: 'pointer' }}
                    onClick={() => tentarJuntar(linhas.filter(x => av(x).skuNovo.toUpperCase() === a.skuNovo.toUpperCase()))}>
                    juntar
                  </Tag>
                </Tooltip>
              )}
              {a.pronta && !rep && !a.mudaNome && !a.mudaSku && <Tag style={{ fontSize: 10, margin: 0 }}>sem mudança</Tag>}
              {!a.pronta && (
                <Tooltip title={a.pendencias.join(' · ') || 'Falta valor no nome/SKU'}>
                  <Tag color="red" icon={<ExclamationCircleOutlined />} style={{ fontSize: 10, margin: 0 }}>{a.pendencias.length || 1} pendência(s)</Tag>
                </Tooltip>
              )}
            </Flex>
            <div style={{ fontSize: 11, color: a.mudaNome && a.pronta ? token.colorText : token.colorTextSecondary }}>{a.nomeNovo}</div>
          </div>
        );
      },
    },
    {
      title: '', key: 'desfazer', width: 40, fixed: 'right',
      render: (_, l) => editada(l) && (
        <Tooltip title="Desfazer as edições desta variação">
          <Button size="small" type="text" icon={<UndoOutlined />} onClick={() => setLinhas(ls => ls.map(x => (x.idItem === l.idItem ? { ...x, valores: { ...x.original } } : x)))} />
        </Tooltip>
      ),
    },
  ];

  // ---------------------------------------------------------------- modelos (nome e SKU)
  const inserirToken = (t: string) => {
    if (focoModelo === 'sku') onAtualizarTemplateSku(`${familia?.templateSku || ''}${t}`);
    else onAtualizarTemplateComercial(`${familia?.templateNomeComercial || ''}${t}`);
  };
  const exemplo = linhas.find(l => av(l).pronta) || linhas[0];

  // ---------------------------------------------------------------- salvar
  const gravar = async () => {
    if (!familia?.id || !(paraSalvar.length + paraPendente.length)) return;
    setSalvando(true);
    try {
      // Família não salva: o servidor montaria com os modelos antigos
      if (temAlteracoes && onSalvarFamilia && (await onSalvarFamilia()) === false) return;
      for (let i = 0; i < paraSalvar.length; i += 50) {
        await formalizarItensDaFamilia(String(familia.id), paraSalvar.slice(i, i + 50).map(l => ({ idItem: l.idItem, atributos: l.valores })));
      }
      for (let i = 0; i < paraPendente.length; i += 50) {
        await formalizarItensDaFamilia(String(familia.id), paraPendente.slice(i, i + 50).map(l => ({ idItem: l.idItem, atributos: l.valores })), 1, true);
      }
      message.success(`${paraSalvar.length} variação(ões) com nome e SKU novos${paraPendente.length ? ` · ${paraPendente.length} pendente(s) com os atributos guardados` : ''}.`);
      onSalvo?.();
      await carregar(true);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao gravar as variações.');
    } finally {
      setSalvando(false);
    }
  };
  const confirmarGravar = () => {
    const deFora = linhas.filter(l => repetido(l) || (!av(l).pronta && !editada(l))).length;
    Modal.confirm({
      title: `Gravar ${paraSalvar.length + paraPendente.length} variação(ões)?`,
      content: (
        <div>
          {temAlteracoes && <p>Os modelos da família mudaram: a família é salva antes, para o servidor montar com os modelos novos.</p>}
          {paraSalvar.length > 0 && <p>{paraSalvar.length} ficam com os atributos, o nome e o SKU novos. O SKU raiz (interno) não muda.</p>}
          {paraPendente.length > 0 && (
            <p style={{ color: token.colorWarning }}>
              {paraPendente.length} ainda com pendência: guardam os atributos já preenchidos e mantêm o nome e o SKU atuais até completar.
            </p>
          )}
          {deFora > 0 && <p style={{ color: token.colorTextSecondary }}>{deFora} com SKU repetido ou sem edição ficam de fora.</p>}
        </div>
      ),
      okText: 'Gravar', cancelText: 'Voltar', onOk: gravar,
    });
  };

  const fechar = () => {
    const editadas = linhas.filter(editada).length;
    if (!editadas) { onClose(); return; }
    Modal.confirm({
      title: `Sair sem gravar ${editadas} variação(ões) editada(s)?`, okText: 'Sair sem gravar', okButtonProps: { danger: true }, cancelText: 'Continuar editando',
      onOk: onClose,
    });
  };

  const contagem = {
    pendentes: linhas.filter(l => !av(l).pronta || repetido(l)).length,
    mudam: linhas.filter(l => av(l).pronta && (av(l).mudaNome || av(l).mudaSku)).length,
    editadas: linhas.filter(editada).length,
  };
  const atributoLote = atributos.find(a => a.id === lote.atributo);

  return (
    <Modal open={open} onCancel={fechar} width="96vw" style={{ top: 16, maxWidth: 1700 }} destroyOnHidden
      title={<Space><SettingOutlined /> Nomes e SKUs das variações · {familia?.nome}</Space>}
      styles={{ body: { maxHeight: 'calc(100vh - 170px)', overflowY: 'auto' } }}
      footer={(
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {linhas.length} variação(ões) · {contagem.mudam} mudam · {contagem.pendentes} com pendência · {contagem.editadas} editada(s)
            {inativos > 0 && ` · ${inativos} inativa(s) fora da grade`}
          </Text>
          <Space>
            <Button onClick={fechar}>Fechar</Button>
            <Button type="primary" icon={<CheckCircleOutlined />} disabled={!(paraSalvar.length + paraPendente.length)} loading={salvando} onClick={confirmarGravar}>
              Gravar {paraSalvar.length + paraPendente.length} variação(ões){paraPendente.length ? ` (${paraPendente.length} pendente)` : ''}
            </Button>
          </Space>
        </Flex>
      )}>
      <Flex vertical gap={12}>
        {/* Modelos */}
        <Card size="small" title="Modelos" extra={temAlteracoes && <Tag color="gold">família com alterações não salvas</Tag>}>
          <Row gutter={[12, 8]}>
            <Col xs={24} lg={13}>
              <Text style={{ fontSize: 12 }}>Nome comercial</Text>
              <Input value={familia?.templateNomeComercial || ''} onFocus={() => setFocoModelo('nome')}
                onChange={e => onAtualizarTemplateComercial(e.target.value)} placeholder="{FAMILIA} - {Rosca} - {Mangueira}"
                style={{ borderColor: focoModelo === 'nome' ? token.colorPrimary : undefined }} />
            </Col>
            <Col xs={12} lg={4}>
              <Text style={{ fontSize: 12 }}>Sigla</Text>
              <Input value={familia?.siglaSku || ''} onChange={e => onAtualizarSiglaSku(e.target.value.replace(/[^A-Za-z0-9._-]/g, ''))} placeholder="190FJ" />
            </Col>
            <Col xs={12} lg={2}>
              <Tooltip title="{S} no modelo do SKU"><Text style={{ fontSize: 12 }}>Separador</Text></Tooltip>
              <Input value={familia?.separadorSku ?? '-'} maxLength={2} disabled={!onAtualizarSeparadorSku} onChange={e => onAtualizarSeparadorSku?.(e.target.value)} />
            </Col>
            <Col xs={24} lg={5}>
              <Text style={{ fontSize: 12 }}>SKU</Text>
              <Input value={familia?.templateSku || ''} onFocus={() => setFocoModelo('sku')} style={{ fontFamily: 'monospace', borderColor: focoModelo === 'sku' ? token.colorPrimary : undefined }}
                onChange={e => onAtualizarTemplateSku(e.target.value.replace(/[ºª¢¬?<>\\|'*+^~`´]/g, ''))} placeholder="{SIGLA}{S}{Rosca}" />
            </Col>
          </Row>
          <Flex gap={4} wrap align="center" style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 11 }}>Clique para pôr no modelo {focoModelo === 'sku' ? 'do SKU' : 'do nome'}:</Text>
            {['{FAMILIA}', '{SIGLA}', '{S}', '{MARCA}'].map(t => <Tag key={t} color="blue" style={{ cursor: 'pointer', margin: 0 }} onClick={() => inserirToken(t)}>{t}</Tag>)}
            <Tooltip title="Sigla da marca (ex.: BRASFORT = BRF), em vez do nome: ideal para o SKU. Marca sem sigla: crie na coluna Marca.">
              <Tag color="blue" style={{ cursor: 'pointer', margin: 0, borderStyle: 'dashed' }} onClick={() => inserirToken('{MARCA:cod}')}>{'{MARCA:cod}'}</Tag>
            </Tooltip>
            {atributos.map(a => (
              <React.Fragment key={a.id}>
                <Tag color={corPapel[a.classificacao]} style={{ cursor: 'pointer', margin: 0 }} onClick={() => inserirToken(`{${a.nome}}`)}>{`{${a.nome}}`}</Tag>
                {(a.opcoesValidas || []).some(o => typeof o !== 'string' && o.codigo) && (
                  <Tooltip title="Código da opção (ex.: a bitola), em vez do texto: ideal para o SKU">
                    <Tag color={corPapel[a.classificacao]} style={{ cursor: 'pointer', margin: 0, borderStyle: 'dashed' }} onClick={() => inserirToken(`{${a.nome}:cod}`)}>{`{${a.nome}:cod}`}</Tag>
                  </Tooltip>
                )}
              </React.Fragment>
            ))}
          </Flex>
          <Flex gap={4} wrap align="center" style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 11 }}>Códigos no SKU:</Text>
            {atributos.filter(a => a.tipoDado === 'lista').map(a => (
              <Tooltip key={a.id} title={`Ver e mudar os códigos das opções de ${a.nome} (ex.: 3/4" = 25)`}>
                <Button size="small" type={atributosComCodigo.some(x => x.id === a.id) ? 'primary' : 'default'} ghost={atributosComCodigo.some(x => x.id === a.id)}
                  icon={<EditOutlined />} onClick={() => setCodigosDe({ id: a.id, nome: a.nome })}>{a.nome}</Button>
              </Tooltip>
            ))}
          </Flex>
          {exemplo && (
            <div style={{ marginTop: 8, padding: '6px 10px', borderRadius: 6, background: token.colorFillQuaternary }}>
              <Text type="secondary" style={{ fontSize: 11 }}>Exemplo ({exemplo.skuAtual}): </Text>
              <Text code>{av(exemplo).skuNovo}</Text> <Text strong>{av(exemplo).nomeNovo}</Text>
            </div>
          )}
        </Card>

        {marcasSemSigla.length > 0 && (
          <Alert type="warning" showIcon title="O SKU usa a sigla da marca ({MARCA:cod}), mas estas marcas não têm sigla"
            description={(
              <Flex gap={6} wrap>
                {marcasSemSigla.map(m => <Button key={m} size="small" icon={<PlusOutlined />} onClick={() => abrirSigla(m)}>Criar sigla de {m}</Button>)}
              </Flex>
            )} />
        )}

        {gruposRepetidos.length > 0 && (
          <Alert type="error" showIcon title={`${gruposRepetidos.length} SKU(s) repetido(s) na família`}
            description={(
              <Flex vertical gap={6}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Grade igual = o mesmo produto (ex.: comprado de dois fornecedores): junte. Grade diferente = o SKU não usa o atributo que diferencia: ponha no modelo do SKU.
                </Text>
                {gruposRepetidos.map(g => (
                  <Flex key={g.sku} gap={6} wrap align="center">
                    <Text code style={{ fontSize: 11 }}>{g.sku}</Text>
                    <Text style={{ fontSize: 12 }}>{g.linhas.length} variações</Text>
                    {g.pode ? (
                      <Button size="small" type="primary" danger icon={<MergeCellsOutlined />} onClick={() => tentarJuntar(g.linhas)}>Juntar ({g.linhas.length})</Button>
                    ) : g.diferencas.map(d => (
                      <Flex key={d.atributo} gap={4} align="center">
                        <Tag style={{ margin: 0, fontSize: 11 }}>{d.atributo}: {d.valores.join(' × ')}</Tag>
                        {d.atributo !== 'Marca' && !noModeloSku(d.atributo) && familia?.templateSku && (
                          <Tooltip title={`Acrescenta ${tokenNoSku(d.atributo)} no fim do modelo do SKU (revise antes de gravar)`}>
                            <Button size="small" onClick={() => onAtualizarTemplateSku(`${familia?.templateSku || ''}{S}${tokenNoSku(d.atributo)}`)}>
                              Pôr {d.atributo} no SKU
                            </Button>
                          </Tooltip>
                        )}
                      </Flex>
                    ))}
                    <Button size="small" type="link" onClick={() => { setFiltro('TODAS'); setBusca(g.sku); }}>Ver</Button>
                  </Flex>
                ))}
              </Flex>
            )} />
        )}

        {/* Variações */}
        <Flex gap={8} wrap align="center">
          <Input size="small" allowClear prefix={<SearchOutlined />} placeholder="Buscar SKU, nome ou valor" style={{ width: 240 }} value={busca} onChange={e => setBusca(e.target.value)} />
          <Segmented size="small" value={filtro} onChange={v => setFiltro(v as Filtro)} options={[
            { value: 'TODAS', label: `Todas (${linhas.length})` },
            { value: 'PENDENTES', label: `Pendentes (${contagem.pendentes})` },
            { value: 'MUDAM', label: `Vão mudar (${contagem.mudam})` },
            { value: 'EDITADAS', label: `Editadas (${contagem.editadas})` },
          ]} />
          <Space size={4}><Switch size="small" checked={comFicha} onChange={setComFicha} /> <Text style={{ fontSize: 12 }}>Ficha técnica</Text></Space>
          {marcadas.length > 0 && (
            <Flex gap={6} wrap align="center" style={{ marginLeft: 'auto', padding: '4px 8px', borderRadius: 6, background: token.colorPrimaryBg }}>
              <Text strong style={{ fontSize: 12 }}>{marcadas.length} marcada(s):</Text>
              <Select size="small" placeholder="Atributo" style={{ width: 160 }} value={lote.atributo}
                options={atributos.map(a => ({ value: a.id, label: a.nome }))} onChange={v => setLote({ atributo: v })} />
              {atributoLote && (opcoesDoAtributo(atributoLote).length
                ? <Select size="small" showSearch placeholder="Valor" style={{ width: 160 }} value={lote.valor} popupMatchSelectWidth={false}
                    options={opcoesDoAtributo(atributoLote).map(o => ({ value: o, label: o }))} onChange={v => setLote(l => ({ ...l, valor: v }))} />
                : <Input size="small" placeholder="Valor" style={{ width: 140 }} value={lote.valor} onChange={e => setLote(l => ({ ...l, valor: e.target.value }))} />)}
              <Button size="small" type="primary" disabled={!lote.atributo || lote.valor === undefined}
                onClick={() => { definir(marcadas.map(String), lote.atributo!, lote.valor); message.success(`${atributoLote?.nome} preenchido em ${marcadas.length}.`); }}>
                Preencher
              </Button>
              <Tooltip title={marcadas.length < 2 ? 'Marque 2 ou mais variações que são o mesmo produto' : 'Juntar as marcadas numa só (a grade precisa ser igual)'}>
                <Button size="small" icon={<MergeCellsOutlined />} disabled={marcadas.length < 2} onClick={() => tentarJuntar(linhas.filter(l => marcadas.includes(l.idItem)))}>
                  Juntar duplicados
                </Button>
              </Tooltip>
              <Button size="small" type="text" onClick={() => setMarcadas([])}>Limpar</Button>
            </Flex>
          )}
        </Flex>

        {carregando ? <Flex justify="center" style={{ padding: 40 }}><Spin /></Flex> : linhas.length === 0
          ? <Empty description="Nenhuma variação nesta família ainda. Inclua itens pela lista de itens da família." />
          : (
            <Table<Linha>
              size="small"
              rowKey="idItem"
              columns={colunas}
              dataSource={visiveis}
              rowSelection={{ selectedRowKeys: marcadas, onChange: setMarcadas, preserveSelectedRowKeys: true }}
              pagination={{ pageSize: 25, size: 'small', hideOnSinglePage: true, showSizeChanger: true, pageSizeOptions: [25, 50, 100] }}
              scroll={{ x: 'max-content' }}
            />
          )}
      </Flex>
      <Modal
        open={!!novaOpcao}
        title={`Nova opção em ${novaOpcao?.atributo.nome || ''}`}
        okText="Adicionar à lista"
        cancelText="Cancelar"
        confirmLoading={salvandoOpcao}
        onCancel={() => setNovaOpcao(null)}
        onOk={async () => {
          if (!novaOpcao || !novaOpcao.valor.trim()) { message.warning('Informe o valor.'); return; }
          setSalvandoOpcao(true);
          try {
            const r = await adicionarOpcaoAtributo(novaOpcao.atributo.id, novaOpcao.valor.trim(), novaOpcao.codigo.trim() || undefined);
            setOpcoesExtras(x => ({ ...x, [novaOpcao.atributo.id]: r.opcoes }));
            if (novaOpcao.idItem) definir([novaOpcao.idItem], novaOpcao.atributo.id, novaOpcao.valor.trim());
            message.success(`"${novaOpcao.valor.trim()}" entrou na lista de ${novaOpcao.atributo.nome} (vale para todas as famílias).`);
            setNovaOpcao(null);
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro ao acrescentar a opção.');
          } finally {
            setSalvandoOpcao(false);
          }
        }}
        destroyOnHidden
      >
        {novaOpcao && (
          <Flex vertical gap={8}>
            <div>
              <Text style={{ fontSize: 12 }}>Valor</Text>
              <Input autoFocus value={novaOpcao.valor} placeholder='ex.: 5/8"' onChange={e => setNovaOpcao(o => (o ? { ...o, valor: e.target.value } : o))} />
            </div>
            <div>
              <Tooltip title={`Usado no SKU quando o modelo tem {${novaOpcao.atributo.nome}:cod} (ex.: 5/8" = 10). Vazio: gerado automaticamente.`}>
                <Text style={{ fontSize: 12 }}>Código (opcional)</Text>
              </Tooltip>
              <Input value={novaOpcao.codigo} placeholder="ex.: 10" maxLength={20} onChange={e => setNovaOpcao(o => (o ? { ...o, codigo: e.target.value.replace(/[^A-Za-z0-9._-]/g, '') } : o))} />
            </div>
            <Text type="secondary" style={{ fontSize: 12 }}>A opção entra na lista do atributo (vale para todas as famílias que usam {novaOpcao.atributo.nome}).</Text>
          </Flex>
        )}
      </Modal>
      <Modal open={!!novaSigla} title={`Sigla da marca ${novaSigla?.nome || ''}`} okText="Gravar sigla" cancelText="Cancelar" destroyOnHidden
        confirmLoading={salvandoSigla} onCancel={() => setNovaSigla(null)}
        onOk={async () => {
          if (!novaSigla?.codigo.trim()) { message.warning('Informe a sigla.'); return; }
          setSalvandoSigla(true);
          try {
            const r = await definirSiglaMarca(novaSigla.id, novaSigla.codigo.trim());
            setMarcasCadastro(ms => ms.map(m => (m.id === novaSigla.id ? { ...m, codigo: r.codigo } : m)));
            message.success(`Sigla ${r.codigo} gravada na marca ${novaSigla.nome} (vale para todas as famílias).`);
            setNovaSigla(null);
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Erro ao salvar a sigla.');
          } finally {
            setSalvandoSigla(false);
          }
        }}>
        {novaSigla && (
          <Flex vertical gap={6}>
            <Input autoFocus value={novaSigla.codigo} maxLength={10} placeholder="ex.: BRF" style={{ fontFamily: 'monospace' }}
              onChange={e => setNovaSigla(s => (s ? { ...s, codigo: e.target.value.toUpperCase().replace(/[^A-Z0-9._-]/g, '') } : s))} />
            <Text type="secondary" style={{ fontSize: 12 }}>Até 10 letras ou números. Fica no cadastro da marca e entra no SKU onde o modelo tiver {'{MARCA:cod}'}.</Text>
          </Flex>
        )}
      </Modal>
      <CodigosAtributoModal atributo={codigosDe} onFechar={() => setCodigosDe(null)}
        onSalvo={opcoes => { if (codigosDe) setOpcoesExtras(x => ({ ...x, [codigosDe.id]: opcoes })); }} />
      <JuntarItensModal
        ids={paraJuntar}
        titulo={`Juntar variações iguais · ${familia?.nome || ''}`}
        onFechar={() => setParaJuntar(null)}
        onConcluido={() => { setMarcadas([]); carregar(true); onSalvo?.(); }}
      />
    </Modal>
  );
};

export default EditorNomenclaturaModal;
