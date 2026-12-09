// Armazenagem › mapa de um móvel: a grade como ela é na loja. Estante: linhas de gavetas lado a lado. Prateleira e
// anexo: cada nível com as torres de gavetinhas (andar 1 em cima). Cada gaveta mostra a forma e a medida; vaga
// reservada tracejada em laranja, livre tracejada em cinza. Na prévia da montagem, as gavetas que mudam ficam marcadas.
import React from 'react';
import { Flex, Tooltip, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { Gaveta, LinhaPlano } from './armazenagemApi';
import { endereco, FORMAS, montarMapa } from './armazenagemRegras';
import { dividirFaces } from './plantaRegras';

const { Text } = Typography;
const TORRE = 100;       // px: largura da torre (mostra o código inteiro da vaga)
const GAP_TORRE = 4;

const Caixa: React.FC<{ g: Gaveta; empilha: boolean; mudou?: boolean; onClick?: () => void; largura?: number | string }> = ({ g, empilha, mudou, onClick, largura }) => {
  const base: React.CSSProperties = {
    width: largura, minWidth: 52, maxWidth: '100%', height: 34, borderRadius: 5, padding: '1px 4px', cursor: onClick ? 'pointer' : 'default', overflow: 'hidden',
    display: 'flex', flexDirection: 'column', justifyContent: 'center', fontSize: 10.5, lineHeight: 1.15, position: 'relative', boxSizing: 'border-box',
  };
  let corpo: React.ReactNode, estilo: React.CSSProperties, dica: React.ReactNode;
  if (g.situacao === 'ITEM' && g.item && g.item.tipo === 'ROLAMENTO') {
    // caixa por código: o código grande e quantas versões (marcas, vedações) estão nela
    const versoes = g.item.versoes || [];
    estilo = { background: '#fff', border: '1px solid #cbd5e1', borderLeft: '4px solid #475569' };
    corpo = <>
      <span style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.item.rotulo}</span>
      <span style={{ color: '#64748b' }}>{versoes.length} {versoes.length === 1 ? 'versão' : 'versões'}</span>
      {g.item.estoque <= 0 && <span style={{ position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: 4, background: '#dc2626' }} />}
    </>;
    dica = <div>
      <div><b>{g.item.nome}</b> · {endereco(g, empilha)}</div>
      {versoes.map(v => <div key={v.idItem}>{v.sku}: {v.estoque.toLocaleString('pt-BR')} un.</div>)}
      {g.recipiente && <div>{g.recipiente}</div>}
      {g.item.estoque <= 0 && <div style={{ color: '#fca5a5' }}>Sem estoque.</div>}
    </div>;
  } else if (g.situacao === 'ITEM' && g.item) {
    const f = FORMAS[g.item.forma] || FORMAS.OUTRO;
    const medida = g.item.rotulo.replace(/^\S+\s*/, '');
    const cheia = g.capacidade !== null && g.capacidade !== undefined && g.item.estoque > g.capacidade;
    estilo = { background: '#fff', border: `1px solid ${cheia ? '#f97316' : '#cbd5e1'}`, borderLeft: `4px solid ${f.cor}` };
    corpo = <>
      <span style={{ fontWeight: 700, color: f.cor }}>{f.curto}</span>
      <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{medida || '—'}</span>
      {g.item.estoque <= 0 && <span style={{ position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: 4, background: '#dc2626' }} />}
    </>;
    dica = <div>
      <div><b>{g.item.nome}</b></div><div>{g.item.sku} · {endereco(g, empilha)}</div>
      <div>Estoque: {g.item.estoque.toLocaleString('pt-BR')}{g.capacidade !== null && g.capacidade !== undefined ? ` · cabem ${g.capacidade}` : ''}{g.recipiente ? ` · ${g.recipiente}` : ''}</div>
      {cheia && <div style={{ color: '#fdba74' }}>O estoque passou do que cabe na gaveta.</div>}
      {g.item.estoque <= 0 && <div style={{ color: '#fca5a5' }}>Sem estoque.</div>}
    </div>;
  } else if (g.situacao === 'RESERVADA') {
    estilo = { background: '#fff7ed', border: '1.5px dashed #f97316', color: '#9a3412' };
    corpo = <><span style={{ fontWeight: 700 }}>{g.forma ? FORMAS[g.forma].curto : 'vaga'}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{String(g.vagaDescricao ?? '').replace(/^Hylik\s+/, '')}</span></>;
    dica = <div><b>Vaga reservada</b><div>{g.vagaDescricao}</div><div>{endereco(g, empilha)}</div></div>;
  } else if (g.situacao === 'BLOQUEADA') {
    estilo = { background: 'repeating-linear-gradient(45deg, #e2e8f0, #e2e8f0 4px, #f1f5f9 4px, #f1f5f9 8px)', border: '1px solid #cbd5e1', color: '#64748b', alignItems: 'center' };
    corpo = <span>bloqueada</span>;
    dica = `Bloqueada · ${endereco(g, empilha)}`;
  } else {
    estilo = { background: '#f8fafc', border: '1px dashed #cbd5e1', color: '#94a3b8', alignItems: 'center' };
    corpo = <span>livre</span>;
    dica = `Livre · ${endereco(g, empilha)}${g.recipiente ? ` · ${g.recipiente}` : ''}`;
  }
  if (mudou) estilo = { ...estilo, boxShadow: '0 0 0 2px #0ea5e9' };
  return <Tooltip title={dica} mouseEnterDelay={0.25}><div style={{ ...base, ...estilo }} onClick={onClick}>{corpo}</div></Tooltip>;
};

const Mais: React.FC<{ titulo: string; onClick: () => void; alto?: number; largo?: number | string }> = ({ titulo, onClick, alto = 16, largo = '100%' }) => (
  <Tooltip title={titulo}>
    <div onClick={onClick} style={{ height: alto, width: largo, minWidth: 20, border: '1px dashed #94a3b8', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', cursor: 'pointer' }}>
      <PlusOutlined style={{ fontSize: 10 }} />
    </div>
  </Tooltip>
);

export const MapaMovel: React.FC<{
  tipo: string; gavetas: Gaveta[]; linhasPlano?: LinhaPlano[]; mudaram?: Set<string>;
  onGaveta?: (g: Gaveta) => void; onNova?: (g: { linha: number; coluna: number; andar: number; dash: number | null }) => void;
  /** Ilha dupla face (na planta): cada nível mostra a metade das torres na face A e a outra metade na face B. */
  ilha?: boolean;
}> = ({ tipo, gavetas, linhasPlano, mudaram, onGaveta, onNova, ilha }) => {
  const empilha = tipo !== 'ESTANTE';
  const mapa = montarMapa(gavetas);
  const resumo = new Map((linhasPlano || []).map(l => [l.linha, l]));
  if (!mapa.length) {
    return (
      <Flex vertical align="center" gap={8} style={{ padding: 30, background: '#f8fafc', borderRadius: 8 }}>
        <Text type="secondary">{empilha ? 'Ainda sem gavetas: use "Montar pela regra" para o sistema arrumar os itens, ou crie a primeira gaveta.' : 'A estante não tem gavetas: edite o móvel e acrescente as linhas.'}</Text>
        {empilha && onNova && <div style={{ width: 160 }}><Mais titulo="Primeira gaveta (nível 1, torre 1)" onClick={() => onNova({ linha: 1, coluna: 1, andar: 1, dash: null })} /></div>}
      </Flex>
    );
  }
  const ultimaLinha = mapa[mapa.length - 1].linha;
  // ilha: a face A tem a mesma largura em todos os níveis, para as costas ficarem numa reta e a face B alinhada
  const torresFaceA = ilha ? Math.max(1, ...mapa.map(l => dividirFaces(l.colunas)[0].length)) : 0;
  const larguraFaceA = torresFaceA * TORRE + (torresFaceA - 1) * GAP_TORRE;
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: empilha ? GAP_TORRE : 3, minWidth: 'min-content' }}>
        {mapa.map(l => {
          const r = resumo.get(l.linha);
          const dashLinha = l.colunas.flatMap(c => c.gavetas).find(g => g.dash !== null)?.dash ?? null;
          return (
            <div key={l.linha} style={{ display: 'flex', gap: 6, alignItems: empilha ? 'flex-start' : 'center', padding: empilha ? '5px 6px' : 0, background: empilha ? '#f1f5f9' : undefined, borderRadius: 8 }}>
              <div style={{ width: 64, flexShrink: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.2 }}>{r?.rotulo && r.rotulo !== 'livre' ? r.rotulo : l.rotulo}</div>
                <Text type="secondary" style={{ fontSize: 11 }}>{empilha ? 'nível' : 'linha'} {l.linha}{r?.capacidade ? ` · ${r.usadas}/${r.capacidade}` : ''}</Text>
              </div>
              {(() => {
                const torres = (cols: typeof l.colunas) => cols.map(c => (
                  <div key={c.coluna} style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: empilha ? `0 0 ${TORRE}px` : '1 1 0', width: empilha ? TORRE : undefined, minWidth: empilha ? TORRE : 52, contain: 'inline-size' }}>
                    {c.gavetas.map(g => (
                      <Caixa key={`${g.andar}`} g={g} empilha={empilha} mudou={mudaram?.has(`${g.linha}.${g.coluna}.${g.andar}`)} onClick={onGaveta ? () => onGaveta(g) : undefined} />
                    ))}
                    {empilha && onNova && <Mais titulo="Mais um andar nesta torre" onClick={() => onNova({ linha: l.linha, coluna: c.coluna, andar: Math.max(...c.gavetas.map(g => g.andar)) + 1, dash: dashLinha })} />}
                  </div>
                ));
                const novaTorre = empilha && onNova && (
                  <div style={{ flex: '0 0 22px' }}><Mais titulo="Nova torre neste nível" alto={34} onClick={() => onNova({ linha: l.linha, coluna: Math.max(...l.colunas.map(c => c.coluna)) + 1, andar: 1, dash: dashLinha })} /></div>
                );
                if (!ilha) return <div style={{ display: 'flex', gap: empilha ? GAP_TORRE : 3, flex: 1, minWidth: 0 }}>{torres(l.colunas)}{novaTorre}</div>;
                const [a, b] = dividirFaces(l.colunas);
                const face = (nome: string, cols: typeof l.colunas, largura?: number, fim?: React.ReactNode) => (
                  <div style={{ flex: largura ? `0 0 ${largura}px` : '1 1 0', minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9', marginBottom: 2 }}>{nome} · nível {l.linha}</div>
                    <div style={{ display: 'flex', gap: empilha ? GAP_TORRE : 3 }}>{cols.length ? torres(cols) : <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>vazia</Text>}{fim}</div>
                  </div>
                );
                return (
                  <div style={{ display: 'flex', gap: 6, flex: 1, minWidth: 0, alignItems: 'stretch' }}>
                    {face('Face A', a, empilha ? larguraFaceA : undefined)}
                    <Tooltip title="Costas da ilha: a face A fica de um lado do móvel e a face B do outro.">
                      <div style={{ flex: 'none', width: 0, borderLeft: '2px dashed #8b5cf6' }} />
                    </Tooltip>
                    {face('Face B', b, undefined, novaTorre)}
                  </div>
                );
              })()}
            </div>
          );
        })}
        {empilha && onNova && <div style={{ width: 200 }}><Mais titulo="Novo nível embaixo" onClick={() => onNova({ linha: ultimaLinha + 1, coluna: 1, andar: 1, dash: null })} /></div>}
      </div>
    </div>
  );
};

/** Legenda das formas do móvel, na ordem dele. */
export const LegendaFormas: React.FC<{ formas: string[] }> = ({ formas }) => (
  <Flex gap={12} wrap>
    {formas.filter(f => f in FORMAS && f !== 'OUTRO').map(f => {
      const x = FORMAS[f as keyof typeof FORMAS];
      return <span key={f} style={{ fontSize: 12 }}><b style={{ color: x.cor }}>{x.curto}</b> <Text type="secondary" style={{ fontSize: 12 }}>{x.rotulo}</Text></span>;
    })}
    <span style={{ fontSize: 12 }}><span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 4, background: '#dc2626' }} /> <Text type="secondary" style={{ fontSize: 12 }}>sem estoque</Text></span>
  </Flex>
);
