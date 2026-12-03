// Kit de peças do módulo de poços: a linha de design de todas as telas (ver docs/padrao-telas-pocos.md). Lista à esquerda
// e trabalho à direita; título de seção com nível e ajuda; campo com rótulo em cima e explicação embaixo; números num
// quadro de uma coluna; avisos só com a ação que resolve; um botão principal por tela. Compacto: até 1520 px.
import React from 'react';
import { Button, Card, Col, Descriptions, Flex, Row, Space, Steps, Tag, Typography } from 'antd';
import { CheckCircleOutlined, InfoCircleOutlined, WarningOutlined } from '@ant-design/icons';

const { Text, Paragraph } = Typography;

/** Largura máxima das telas do módulo (em monitor largo o resto vira margem dos dois lados). */
export const LARGURA_MAXIMA_POCOS = 1760;

export type Nivel = 'obrigatório' | 'recomendado' | 'opcional';
export const COR_NIVEL: Record<Nivel, string> = { 'obrigatório': 'red', recomendado: 'blue', opcional: 'default' };

/** Área da tela: largura máxima centralizada, com margem dos dois lados. */
export const AreaPocos: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ maxWidth: LARGURA_MAXIMA_POCOS, margin: '0 auto', padding: 0 }}>{children}</div>
);

/** Campo: o rótulo em cima (* quando obrigatório), o campo e, embaixo, a explicação curta. */
export const CampoForm: React.FC<{ rotulo: React.ReactNode; obrigatorio?: boolean; ajuda?: React.ReactNode; children: React.ReactNode }> = ({ rotulo, obrigatorio, ajuda, children }) => (
  <div>
    <div style={{ marginBottom: 4 }}><Text strong style={{ fontSize: 13 }}>{rotulo}</Text>{obrigatorio && <Text type="danger"> *</Text>}</div>
    {children}
    {ajuda && <div style={{ marginTop: 4 }}><Text type="secondary" style={{ fontSize: 12 }}>{ajuda}</Text></div>}
  </div>
);

/** Título de seção: nome (16 px), etiqueta de nível, a frase de ajuda e, à direita, o que a seção oferece (ex.: chave "no relatório"). */
export const TituloSecao: React.FC<{ titulo: React.ReactNode; nivel?: Nivel; ajuda?: React.ReactNode; extra?: React.ReactNode; numero?: number }> = ({ titulo, nivel, ajuda, extra, numero }) => (
  <div style={{ marginBottom: 14 }}>
    <Flex justify="space-between" align="center" gap={8} wrap>
      <Flex align="center" gap={8}>
        <Text strong style={{ fontSize: 16 }}>{numero ? `${numero}. ` : ''}{titulo}</Text>
        {nivel && <Tag color={COR_NIVEL[nivel]} style={{ margin: 0 }}>{nivel}</Tag>}
      </Flex>
      {extra}
    </Flex>
    {ajuda && <Paragraph type="secondary" style={{ marginTop: 4, marginBottom: 0 }}>{ajuda}</Paragraph>}
  </div>
);

export type EstadoItem = 'concluido' | 'pendente' | 'erro' | 'normal' | 'depois';
export interface ItemLista {
  chave: string;
  titulo: React.ReactNode;
  nivel?: Nivel;
  /** Uma linha do que já tem (ex.: "60 m · R$ 18.000") */
  resumo?: React.ReactNode;
  estado?: EstadoItem;
  /** Pendências (o número aparece ao lado do título) */
  contagem?: { n: number; cor: string; dica?: string };
  /** É o trabalho da etapa atual (seta azul) */
  destaque?: boolean;
}

/**
 * Lista de etapas/seções à esquerda (passos verticais): a escolhida em azul, ✓ nas completas, vermelho no que falta
 * do obrigatório, apagado no que é para depois. Em grupos (ex.: Venda, Execução, Fechamento), com a numeração seguida.
 */
export const ListaEtapas: React.FC<{
  grupos: { titulo?: string; itens: ItemLista[] }[];
  atual: string;
  onEscolher: (chave: string) => void;
}> = ({ grupos, atual, onEscolher }) => {
  let inicio = 0;
  return (
    <div>
      {grupos.map((g, gi) => {
        const inicial = inicio;
        inicio += g.itens.length;
        return (
          <div key={gi} style={{ marginTop: gi ? 10 : 0 }}>
            {g.titulo && <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', marginBottom: 6 }}>{g.titulo}</Text>}
            <Steps orientation="vertical" size="small" initial={inicial} current={g.itens.findIndex(i => i.chave === atual) + inicial}
              onChange={n => onEscolher(g.itens[n - inicial].chave)}
              items={g.itens.map(i => ({
                status: i.chave === atual ? 'process' : i.estado === 'concluido' ? 'finish' : i.estado === 'erro' ? 'error' : 'wait',
                title: (
                  <Flex align="center" gap={6} wrap>
                    <Text strong={i.chave === atual} type={i.estado === 'depois' && i.chave !== atual ? 'secondary' : undefined}>{i.titulo}</Text>
                    {i.contagem && i.contagem.n > 0 && (
                      <Tag color={i.contagem.cor} style={{ margin: 0, fontSize: 11, lineHeight: '16px' }} title={i.contagem.dica}>{i.contagem.n}</Tag>
                    )}
                  </Flex>
                ),
                description: (i.nivel || i.resumo || i.destaque || i.estado === 'depois') ? (
                  <div style={{ paddingBottom: 4 }}>
                    <Space size={4} wrap>
                      {i.destaque && <Tag color="processing" style={{ margin: 0, fontSize: 11 }}>desta etapa</Tag>}
                      {i.nivel && <Tag color={COR_NIVEL[i.nivel]} style={{ margin: 0, fontSize: 11 }}>{i.nivel}</Tag>}
                      {i.estado === 'depois' && !i.destaque && <Text type="secondary" style={{ fontSize: 11 }}>para depois</Text>}
                    </Space>
                    {i.resumo && <div><Text type="secondary" style={{ fontSize: 12 }}>{i.resumo}</Text></div>}
                  </div>
                ) : undefined,
              }))} />
          </div>
        );
      })}
    </div>
  );
};

/**
 * Esqueleto "lista à esquerda, trabalho à direita": a lista num cartão fixo ao rolar (com os números embaixo, se houver)
 * e a parte escolhida num cartão à direita. Usado nas fichas (cliente, poço) e onde houver várias partes.
 */
export const ListaETrabalho: React.FC<{ tituloLista: React.ReactNode; lista: React.ReactNode; abaixo?: React.ReactNode; children: React.ReactNode }> = ({ tituloLista, lista, abaixo, children }) => (
  <Row gutter={[12, 12]} align="top">
    <Col xs={24} md={8} xl={7}>
      <div style={{ position: 'sticky', top: 0 }}>
        <Card size="small" title={tituloLista}>{lista}</Card>
        {abaixo && <div style={{ marginTop: 12 }}>{abaixo}</div>}
      </div>
    </Col>
    <Col xs={24} md={16} xl={17}><Card size="small">{children}</Card></Col>
  </Row>
);

/** Quadro de valores de uma coluna (rótulo cinza à esquerda, valor à direita), como "Valores e datas". */
export const QuadroValores: React.FC<{
  titulo?: React.ReactNode; extra?: React.ReactNode; itens: { chave: string; rotulo: React.ReactNode; valor: React.ReactNode }[]; altura100?: boolean;
  /** Sem o cartão em volta (quando já está dentro de um cartão) */
  semCartao?: boolean;
}> = ({ titulo, extra, itens, altura100, semCartao }) => {
  const quadro = (
    <Descriptions size="small" column={1} colon={false} styles={{ label: { width: 120, color: '#8c8c8c' } }}
      items={itens.map(i => ({ key: i.chave, label: i.rotulo, children: i.valor }))} />
  );
  if (semCartao) return quadro;
  return <Card size="small" title={titulo} extra={extra} style={altura100 ? { height: '100%' } : undefined}>{quadro}</Card>;
};

export type Gravidade = 'ALTA' | 'MEDIA' | 'BAIXA';
const ROTULO_GRAVIDADE: Record<Gravidade, { texto: string; cor: string }> = {
  ALTA: { texto: 'importante', cor: 'red' }, MEDIA: { texto: 'corrigir', cor: 'orange' }, BAIXA: { texto: 'conferir', cor: 'default' },
};

/** Avisos que pedem ação: cada um com a gravidade e o botão que resolve (caixa laranja). Sem avisos, nada (ou a linha "ok"). */
export const CaixaAvisos: React.FC<{
  titulo: React.ReactNode;
  itens: { chave: string; gravidade: Gravidade; texto: React.ReactNode; acao?: { rotulo: string; onClick: () => void; carregando?: boolean } }[];
  ok?: React.ReactNode;
}> = ({ titulo, itens, ok }) => {
  if (!itens.length) return ok ? <Text type="secondary" style={{ fontSize: 12 }}><CheckCircleOutlined style={{ color: '#52c41a' }} /> {ok}</Text> : null;
  return (
    <div style={{ border: '1px solid #ffd591', background: '#fff7e6', borderRadius: 6, padding: '8px 12px' }}>
      <Text strong><WarningOutlined style={{ color: '#fa8c16' }} /> {titulo}</Text>
      <Space direction="vertical" size={6} style={{ width: '100%', marginTop: 6 }}>
        {itens.map(i => (
          <Flex key={i.chave} justify="space-between" align="center" gap={8} wrap>
            <span><Tag color={ROTULO_GRAVIDADE[i.gravidade].cor} style={{ marginInlineEnd: 6 }}>{ROTULO_GRAVIDADE[i.gravidade].texto}</Tag>{i.texto}</span>
            {i.acao && <Button size="small" type={i.gravidade === 'BAIXA' ? 'default' : 'primary'} loading={i.acao.carregando} onClick={i.acao.onClick}>{i.acao.rotulo}</Button>}
          </Flex>
        ))}
      </Space>
    </div>
  );
};

/** Barra de filtros das listas: busca e filtros à esquerda, ações à direita (um só botão principal). */
export const BarraFiltros: React.FC<{ filtros: React.ReactNode; acoes?: React.ReactNode }> = ({ filtros, acoes }) => (
  <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
    <Flex justify="space-between" align="center" gap={8} wrap>
      <Space wrap size={8}>{filtros}</Space>
      {acoes && <Space wrap size={6}>{acoes}</Space>}
    </Flex>
  </Card>
);

/** Barra de ações compacta: o estado à esquerda (ex.: "salvo às 10:32") e os botões à direita (um só principal). */
export const BarraAcoes: React.FC<{ estado?: React.ReactNode; children: React.ReactNode }> = ({ estado, children }) => (
  <Flex justify="space-between" align="center" gap={8} wrap style={{ marginBottom: 12 }}>
    <Text type="secondary" style={{ fontSize: 12 }}>{estado}</Text>
    <Space wrap size={6}>{children}</Space>
  </Flex>
);

/** Uma linha de conta montada (rótulo à esquerda, valor à direita), como na "Conta do saldo". */
export const LinhaConta: React.FC<{ rotulo: React.ReactNode; valor: React.ReactNode; total?: boolean }> = ({ rotulo, valor, total }) => (
  <Flex justify="space-between" gap={12} style={{ padding: '3px 0', ...(total ? { borderTop: '1px solid #f0f0f0', marginTop: 2 } : {}) }}>
    <span>{rotulo}</span><span style={{ whiteSpace: 'nowrap' }}>{valor}</span>
  </Flex>
);

/** Nota de explicação (no lugar do Alert azul): texto cinza com o ícone de informação. Funciona fora da página também
 *  (modal, gaveta). */
export const Nota: React.FC<{ children: React.ReactNode; titulo?: React.ReactNode; style?: React.CSSProperties }> = ({ children, titulo, style }) => (
  <div className="p-nota" style={style}>
    <InfoCircleOutlined style={{ color: '#0e7490', marginTop: 3 }} />
    <div>{titulo && <b>{titulo}{children ? ' · ' : ''}</b>}{children}</div>
  </div>
);

export interface BlocoNumero { chave: string; rotulo: React.ReactNode; valor: React.ReactNode; det?: React.ReactNode; tipo?: 'forte' | 'alerta' }
/** Números de uma parte em blocos (no lugar do Statistic): rótulo cinza, valor forte e um detalhe embaixo. Leva a própria
 *  classe do tema, para valer também dentro de modal e gaveta. */
export const Blocos: React.FC<{ itens: BlocoNumero[]; min?: number }> = ({ itens, min }) => (
  <div className="pocos-tema p-solto">
    <div className="p-blocos" style={{ marginTop: 0, ...(min ? { gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` } : {}) }}>
      {itens.map(b => (
        <div key={b.chave} className={`p-bloco${b.tipo ? ` ${b.tipo}` : ''}`}>
          <div className="p-chave">{b.rotulo}</div>
          <div className="p-valor p-num">{b.valor}</div>
          {b.det && <div className="p-chave" style={{ fontSize: 12 }}>{b.det}</div>}
        </div>
      ))}
    </div>
  </div>
);
