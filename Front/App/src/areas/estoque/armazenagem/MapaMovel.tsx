// Armazenagem › mapa de um móvel: a grade como ela é na loja. Estante: linhas de gavetas lado a lado. Prateleira e
// anexo: cada nível com as torres de gavetinhas (andar 1 em cima). Cada gaveta mostra a forma e a medida; vaga
// reservada tracejada em laranja, livre tracejada em cinza. Na prévia da montagem, as gavetas que mudam ficam marcadas.
// A chave "Fotos" põe a foto do item (ou da família) em cada gaveta; a dica sempre mostra a foto maior.
import React, { useState } from 'react';
import { Flex, Switch, Tooltip, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { Gaveta, LinhaPlano } from './armazenagemApi';
import { colunaDeFuros, endereco, FORMAS, FUROS_BIN_5, FUROS_BINS_8, FUROS_COLUNA, FUROS_LIMPEZA, FUROS_PRATELEIRA, furosDaPrateleira, nivelDeBin5, nivelDeTorreGrande, ehGavetaGrande, montarMapa, nivelDeBins8, TipoFuro } from './armazenagemRegras';
import { dividirFaces } from './plantaRegras';
import { CHAVE_FOTOS_MAPA } from './colaArmazenagem';

const { Text } = Typography;
const TORRE = 100;       // px: largura da torre (mostra o código inteiro da vaga)
const TORRE_FOTO = 136;  // px: com as fotos ligadas (foto + forma + medida)
const FOTO = 34;         // px: foto dentro da gaveta
const CHAVE_FOTOS = CHAVE_FOTOS_MAPA;

/** Foto pequena da gaveta: some se o endereço não abrir (foto de fora que saiu do ar). */
const Foto: React.FC<{ url: string; tamanho: number }> = ({ url, tamanho }) => {
  const [erro, setErro] = useState(false);
  if (erro) return null;
  return <img src={url} alt="" loading="lazy" onError={() => setErro(true)}
    style={{ width: tamanho, height: tamanho, objectFit: 'contain', flex: `0 0 ${tamanho}px`, background: '#fff', borderRadius: 3 }} />;
};
const GAP_TORRE = 4;

const Caixa: React.FC<{ g: Gaveta; empilha: boolean; mudou?: boolean; onClick?: () => void; largura?: number | string; baixa?: boolean; fotos?: boolean }> = ({ g, empilha, mudou, onClick, largura, baixa, fotos }) => {
  const comFoto = !!(fotos && g.situacao === 'ITEM' && g.item?.foto && g.item.tipo !== 'ROLAMENTO');
  const base: React.CSSProperties = {
    width: largura, minWidth: 52, maxWidth: '100%', height: comFoto ? FOTO + 6 : baixa ? 28 : ehGavetaGrande(g.recipiente) ? 44 : 34, borderRadius: 5, padding: '1px 4px', cursor: onClick ? 'pointer' : 'default', overflow: 'hidden',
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
    const texto = <>
      <span style={{ fontWeight: 700, color: f.cor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {f.curto}{g.item.lados ? <span style={{ color: '#334155', fontWeight: 600 }}> {g.item.lados}</span> : null}
      </span>
      <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{medida || '—'}</span>
    </>;
    corpo = <>
      {comFoto ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
          <Foto url={g.item.foto!} tamanho={FOTO} />
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>{texto}</div>
        </div>
      ) : texto}
      {g.item.estoque <= 0 && <span style={{ position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: 4, background: '#dc2626' }} />}
    </>;
    dica = <div>
      {g.item.foto && <div style={{ background: '#fff', borderRadius: 4, marginBottom: 4, textAlign: 'center' }}><Foto url={g.item.foto} tamanho={140} /></div>}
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

/** Cores da coluna de furos (e do nível dos bins nº 8 no desenho). */
const COR_FURO: Record<TipoFuro, { fundo: string; borda: string; rotulo: string }> = {
  TORRE: { fundo: '#60a5fa', borda: '#2563eb', rotulo: 'gaveta de torre' },
  BANDEJA: { fundo: '#475569', borda: '#334155', rotulo: 'bandeja' },
  BIN5: { fundo: '#2dd4bf', borda: '#0d9488', rotulo: 'do bin nº 5' },
  BINS: { fundo: '#fbbf24', borda: '#d97706', rotulo: 'bin nº 8' },
  LIVRE: { fundo: '#fff', borda: '#cbd5e1', rotulo: 'livre' },
  LIMPEZA: { fundo: 'repeating-linear-gradient(45deg, #e2e8f0 0 2px, #fff 2px 4px)', borda: '#94a3b8', rotulo: 'limpeza' },
};
const PLURAL_FURO: Record<TipoFuro, string> = { TORRE: 'gavetas de torre', BIN5: 'do bin nº 5', BANDEJA: 'bandejas', BINS: 'do bin nº 8', LIVRE: 'livres', LIMPEZA: 'de baixo livres para a limpeza' };
const FUNDO_BINS = '#fffbeb';
const FUNDO_BIN5 = '#f0fdfa';

/** Um bin (nº 5 lado a lado ou nº 8 do pé): a caixa inteira com as peças dentro, para não parecer torre de gavetas. */
const CaixaBin: React.FC<{ tipo: 'BIN5' | 'BINS'; numero: number; total: number; gavetas: Gaveta[]; empilha: boolean; mudaram?: Set<string>; onGaveta?: (g: Gaveta) => void; fotos?: boolean }> = ({ tipo, numero, total, gavetas, empilha, mudaram, onGaveta, fotos }) => {
  const largura = (fotos ? TORRE_FOTO : TORRE) + 24;
  const cor = COR_FURO[tipo];
  const formas = [...new Set(gavetas.map(g => (g.item?.forma ?? g.forma) as keyof typeof FORMAS | null).filter(Boolean))].map(f => FORMAS[f!] ?? FORMAS.OUTRO);
  const nome = tipo === 'BIN5' ? 'Bin nº 5' : 'Bin nº 8';
  const onde = tipo === 'BINS' && total > 1 ? (numero === 1 ? ' · a de cima' : ' · a de baixo') : '';
  const pecas = gavetas.filter(g => g.situacao === 'ITEM').length, vagas = gavetas.filter(g => g.situacao === 'RESERVADA').length;
  return (
    <div style={{ width: largura, flex: `0 0 ${largura}px`, border: `2px solid ${cor.borda}`, borderTopWidth: 6, borderRadius: '4px 4px 8px 8px', background: '#fff', padding: '3px 4px 4px', boxSizing: 'border-box' }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: cor.borda, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {nome} · {numero}{onde}
      </div>
      <div style={{ fontSize: 10, color: '#475569', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {formas.map(f => <b key={f.curto} style={{ color: f.cor, marginRight: 4 }}>{f.curto}</b>)}
        {pecas} {pecas === 1 ? 'peça' : 'peças'}{vagas ? ` + ${vagas} vaga${vagas > 1 ? 's' : ''}` : ''}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {gavetas.map(g => (
          <Caixa key={g.andar} g={g} empilha={empilha} baixa fotos={fotos} mudou={mudaram?.has(`${g.linha}.${g.coluna}.${g.andar}`)} onClick={onGaveta ? () => onGaveta(g) : undefined} />
        ))}
      </div>
    </div>
  );
};

/** Resumo dos furos: quantos preenchidos e por quê (torre, bandeja, bins), com a legenda de cores. */
const ResumoFuros: React.FC<{ c: ReturnType<typeof colunaDeFuros> }> = ({ c }) => {
  const chip = (t: TipoFuro, n: number) => (
    <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap' }}>
      <span style={{ width: 12, height: 9, background: COR_FURO[t].fundo, border: `1px ${t === 'LIVRE' ? 'dashed' : 'solid'} ${COR_FURO[t].borda}`, borderRadius: 2 }} />
      {n} {n === 1 ? COR_FURO[t].rotulo : PLURAL_FURO[t]}
    </span>
  );
  return (
    <Flex gap={12} wrap align="center" style={{ marginBottom: 6 }}>
      <Text strong style={{ fontSize: 12 }} type={c.passou ? 'danger' : undefined}>
        {Math.min(c.total, FUROS_PRATELEIRA)} de {FUROS_PRATELEIRA} furos úteis preenchidos{c.passou ? ` · passou ${c.passou}: não cabe na coluna` : ''}
      </Text>
      {chip('TORRE', c.torre)}{c.bin5 > 0 && chip('BIN5', c.bin5)}{chip('BANDEJA', c.bandejas)}{c.bins > 0 && chip('BINS', c.bins)}{chip('LIVRE', c.livres)}{chip('LIMPEZA', FUROS_LIMPEZA)}
    </Flex>
  );
};

/** A coluna da prateleira de aço, furo por furo de cima para baixo (o furo 1 é o de cima). O que passar de 40 fica
 *  com contorno vermelho. */
const ColunaFuros: React.FC<{ c: ReturnType<typeof colunaDeFuros> }> = ({ c }) => {
  let n = 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'flex-start' }}>
    {/* torre do nível de cima: em cima da bandeja que fecha o topo, fora da coluna (não ocupa furo) */}
    {c.acima && (
      <Tooltip title={`Nível ${c.acima.linha}: torre de ${c.acima.gavetas} gaveta(s) em cima da bandeja do topo — fica acima da coluna, não ocupa furo`} placement="left">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, padding: '2px 7px 3px', alignItems: 'center' }}>
          <span style={{ fontSize: 9, color: '#64748b', whiteSpace: 'nowrap' }}>em cima</span>
          {Array.from({ length: c.acima.gavetas }, (_, i) => (
            <div key={i} style={{ width: 22, height: 8, borderRadius: 2, background: COR_FURO.TORRE.fundo, opacity: 0.55, border: `1px dashed ${COR_FURO.TORRE.borda}` }} />
          ))}
        </div>
      </Tooltip>
    )}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1, padding: '2px 3px', borderLeft: '4px solid #64748b', borderRight: '4px solid #64748b', background: '#f1f5f9' }}>
      {c.trechos.map((t, i) => {
        const titulo = t.grande ? `Nível ${t.linha}: torre grande com ${t.grande} gaveta(s) = ${t.furos} furos (3 gavetas em 4 furos, 4 em 5)` : t.tipo === 'BIN5' ? `Nível ${t.linha}: fileira de bins nº 5 lado a lado = ${t.furos} furos` : t.tipo === 'TORRE' ? `Nível ${t.linha}: torre mais alta com ${t.furos} gaveta(s) = ${t.furos} furo(s)`
          : t.tipo === 'BANDEJA' ? (c.acima?.linha === t.linha ? `Nível ${t.linha}: bandeja que fecha o topo (1 furo); a torre fica em cima dela` : `Nível ${t.linha}: bandeja (1 furo)`)
          : t.tipo === 'LIMPEZA' ? `Os ${FUROS_LIMPEZA} furos de baixo ficam livres para a limpeza`
          : t.tipo === 'BINS' ? `Pé da prateleira: ${t.furos === 3 ? '1 bin nº 8 (3 furos)' : `2 bins nº 8, um em cima do outro (${t.furos} furos)`}` : `${t.furos} furo(s) livre(s)`;
        return (
          <Tooltip key={i} title={titulo} placement="left">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {Array.from({ length: t.furos }, () => {
                n++;
                const fora = t.tipo !== 'LIMPEZA' && n > FUROS_PRATELEIRA;
                return (
                  <div key={n} style={{ position: 'relative', width: 22, height: 8, borderRadius: 2, background: COR_FURO[t.tipo].fundo,
                    border: `1px ${t.tipo === 'LIVRE' ? 'dashed' : 'solid'} ${fora ? '#dc2626' : COR_FURO[t.tipo].borda}`, boxShadow: fora ? '0 0 0 1px #dc2626' : undefined }}>
                    {n % 5 === 0 && <span style={{ position: 'absolute', right: 26, top: -4, fontSize: 9, color: fora ? '#dc2626' : '#64748b' }}>{n}</span>}
                  </div>
                );
              })}
            </div>
          </Tooltip>
        );
      })}
    </div>
    </div>
  );
};

export const MapaMovel: React.FC<{
  tipo: string; gavetas: Gaveta[]; linhasPlano?: LinhaPlano[]; mudaram?: Set<string>;
  onGaveta?: (g: Gaveta) => void; onNova?: (g: { linha: number; coluna: number; andar: number; dash: number | null }) => void;
  /** Ilha dupla face (na planta): cada nível mostra a metade das torres na face A e a outra metade na face B. */
  ilha?: boolean;
  /** Prateleira: quantas torres cabem lado a lado em cada face (5 por módulo de 92 cm); o nível que passar é avisado. */
  limiteTorres?: number | null;
  /** Mostra a coluna de 40 furos (prateleira de aço); as torres em cima dos bins não têm. */
  altura?: boolean;
}> = ({ tipo, gavetas, linhasPlano, mudaram, onGaveta, onNova, ilha, limiteTorres, altura = true }) => {
  const [fotos, setFotos] = useState(() => localStorage.getItem(CHAVE_FOTOS) === '1');
  const trocarFotos = (v: boolean) => { setFotos(v); localStorage.setItem(CHAVE_FOTOS, v ? '1' : '0'); };
  const larguraTorre = fotos ? TORRE_FOTO : TORRE;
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
  // prateleira de aço: altura em furos da coluna (bandeja + torre mais alta de cada nível)
  const furos = limiteTorres && altura ? furosDaPrateleira(gavetas) : null;
  const coluna = limiteTorres && altura ? colunaDeFuros(gavetas) : null;
  const furosDoNivel = new Map((furos?.niveis ?? []).map(n => [n.linha, n.furos]));
  const nivelDoTopo = furos?.niveis.find(n => n.acima > 0)?.linha;
  // desenho de estante: colunas de aço nos lados, cada nível uma tábua com as torres em cima. Ilha: duas estantes lado
  // a lado (face A e face B, de costas), com os níveis na mesma altura.
  const faces = ilha ? ['A', 'B'] as const : [null];
  const POSTE = '6px solid #64748b', TABUA = '5px solid #94a3b8';
  const torres = (l: typeof mapa[number], cols: typeof mapa[number]['colunas'], dashLinha: number | null, bin: 'BIN5' | 'BINS' | null) => cols.map(c => bin ? (
    <CaixaBin key={c.coluna} tipo={bin} numero={c.coluna} total={l.colunas.length} gavetas={c.gavetas} empilha={empilha} mudaram={mudaram} onGaveta={onGaveta} fotos={fotos} />
  ) : (
    <div key={c.coluna} style={{ display: 'flex', flexDirection: 'column', gap: 2, width: larguraTorre, flex: `0 0 ${larguraTorre}px`, contain: 'inline-size' }}>
      {c.gavetas.map(g => (
        <Caixa key={`${g.andar}`} g={g} empilha={empilha} fotos={fotos} mudou={mudaram?.has(`${g.linha}.${g.coluna}.${g.andar}`)} onClick={onGaveta ? () => onGaveta(g) : undefined} />
      ))}
      {empilha && onNova && <Mais titulo="Mais um andar nesta torre" onClick={() => onNova({ linha: l.linha, coluna: c.coluna, andar: Math.max(...c.gavetas.map(g => g.andar)) + 1, dash: dashLinha })} />}
    </div>
  ));
  return (
    <div style={{ overflowX: 'auto' }}>
      {gavetas.some(g => g.item?.foto) && (
        <Flex align="center" gap={6} style={{ marginBottom: 6 }}>
          <Switch size="small" checked={fotos} onChange={trocarFotos} aria-label="Mostrar as fotos nas gavetas" />
          <Text style={{ fontSize: 12 }}>Fotos nas gavetas</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>(do produto ou da família; passe o mouse para ver maior)</Text>
        </Flex>
      )}
      {coluna && <ResumoFuros c={coluna} />}
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
      {coluna && (
        <div style={{ flex: '0 0 auto', paddingLeft: 16 }} title={`Coluna da prateleira: ${FUROS_COLUNA} furos, de cima para baixo (os ${FUROS_LIMPEZA} de baixo ficam para a limpeza: ${FUROS_PRATELEIRA} úteis). Cada bandeja ocupa 1, cada gaveta da torre mais alta do nível ocupa 1 (torre grande: 3 gavetas em 4 furos, 4 em 5; a fileira de bins nº 5: ${FUROS_BIN_5}); no pé, 1 bin nº 8 ocupa 3 e 2 (um em cima do outro) ocupam ${FUROS_BINS_8}.`}>
          <ColunaFuros c={coluna} />
        </div>
      )}
      <div style={{ display: 'inline-grid', gridTemplateColumns: `64px ${faces.map(() => 'max-content').join(' ')}`, columnGap: 22, minWidth: 'min-content' }}>
        {ilha && <>
          <div />
          {faces.map(f => (
            <div key={`t${f}`} style={{ paddingBottom: 4 }}>
              <Text strong style={{ color: '#6d28d9' }}>Face {f}</Text>{' '}
              <Text type="secondary" style={{ fontSize: 11 }}>{f === 'A' ? 'um lado do móvel' : 'o outro lado (de costas para a A)'}</Text>
            </div>
          ))}
        </>}
        {mapa.map((l, i) => {
          const r = resumo.get(l.linha);
          const dashLinha = l.colunas.flatMap(c => c.gavetas).find(g => g.dash !== null)?.dash ?? null;
          const partes = ilha ? dividirFaces(l.colunas) : [l.colunas];
          const bins8 = nivelDeBins8(l.colunas.flatMap(c => c.gavetas));
          const bin5 = nivelDeBin5(l.colunas.flatMap(c => c.gavetas));
          const grandeNv = nivelDeTorreGrande(l.colunas.flatMap(c => c.gavetas));
          return (
            <React.Fragment key={l.linha}>
              <div style={{ alignSelf: 'end', paddingBottom: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.2 }}>{bins8 && !r?.rotulo?.startsWith('Bins') ? `Bins nº 8 (pé) · ${l.rotulo}` : r?.rotulo && r.rotulo !== 'livre' ? r.rotulo : l.rotulo}</div>
                {grandeNv && <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>torres grandes · gaveta mais alta, com folga</Text>}
                {bin5 && <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>{l.colunas.length > 1 ? `${l.colunas.length} bins nº 5 lado a lado` : '1 bin nº 5'} · várias peças em cada</Text>}
                {bins8 && <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>{l.colunas.length > 1 ? `${l.colunas.length} caixas, uma em cima da outra (a 1ª é a de cima)` : '1 caixa'} · várias peças em cada</Text>}
                <Text type="secondary" style={{ fontSize: 11 }}>{empilha ? 'nível' : 'linha'} {l.linha}{r?.capacidade ? ` · ${r.usadas}/${r.capacidade}` : ''}{furosDoNivel.has(l.linha) ? (bins8 ? ` · ${furosDoNivel.get(l.linha)} furos` : l.linha === nivelDoTopo ? ' · em cima da bandeja do topo: 1 furo' : ` · 1 bandeja + ${(furosDoNivel.get(l.linha) ?? 1) - 1}${bin5 ? ' (bins nº 5)' : grandeNv ? ' (torre grande)' : ''} = ${furosDoNivel.get(l.linha)} furos`) : ''}</Text>
                {limiteTorres && Math.max(...partes.map(p => p.length)) > limiteTorres && (
                  <div><Text type="danger" style={{ fontSize: 11 }}>{Math.max(...partes.map(p => p.length))} torres: cabem {limiteTorres}</Text></div>
                )}
              </div>
              {partes.map((cols, k) => {
                const ultimaFace = k === partes.length - 1;
                return (
                  <div key={k} style={{
                    display: 'flex', gap: GAP_TORRE, alignItems: 'flex-end', padding: '8px 6px 3px', minHeight: 48,
                    borderLeft: POSTE, borderRight: POSTE, borderBottom: TABUA, borderTop: i === 0 ? TABUA : undefined, background: bins8 ? FUNDO_BINS : bin5 ? FUNDO_BIN5 : '#f8fafc',
                    outline: bins8 || bin5 ? `2px dashed ${COR_FURO[bins8 ? 'BINS' : 'BIN5'].borda}` : undefined, outlineOffset: -4,
                  }}>
                    {cols.length ? torres(l, cols, dashLinha, bins8 ? 'BINS' : bin5 ? 'BIN5' : null) : <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap', width: larguraTorre }}>vazio</Text>}
                    {empilha && onNova && ultimaFace && (
                      <div style={{ flex: '0 0 22px' }}><Mais titulo="Nova torre neste nível" alto={34} onClick={() => onNova({ linha: l.linha, coluna: Math.max(...l.colunas.map(c => c.coluna)) + 1, andar: 1, dash: dashLinha })} /></div>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
        {empilha && onNova && <><div /><div style={{ width: 200, paddingTop: 6 }}><Mais titulo="Novo nível embaixo" onClick={() => onNova({ linha: ultimaLinha + 1, coluna: 1, andar: 1, dash: null })} /></div>{ilha && <div />}</>}
      </div>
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
