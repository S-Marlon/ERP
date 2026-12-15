// Estoque › Armazenagem › Planta: esquema 2D (vista de cima) para planejar onde fica cada móvel na sala. Cada móvel ocupa
// módulos de estante de aço de 92 × 30 cm; arrasta para mudar de lugar e gira de 90 em 90°. A linha grossa marca a frente
// (onde o operador fica). Sobreposto ou fora da sala fica vermelho. Objetos da sala (máquina, balcão, porta) entram como
// blocos cinza; o corredor enfileira os móveis escolhidos numa parede. Por enquanto a planta fica salva neste navegador.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Flex, Input, Popconfirm, Row, Segmented, Select, Space, Spin, Tag, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined, PrinterOutlined, RedoOutlined, ReloadOutlined } from '@ant-design/icons';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import { esc } from '../../../shared/utils/formatar';
import { armazenagemApi, DetalheMovel, MovelResumo } from './armazenagemApi';
import { LegendaFormas, MapaMovel } from './MapaMovel';
import {
  aoLadoDoObjeto, arrumacaoInicial, BlocoPlanta, CHAVE_PLANTA, corredorNaParede, novoObjeto, objetoDentroDaSala, ObjetoPlanta, Parede, TipoObjeto, TIPOS_OBJETO, modulosDasTorres, dentroDaSala, EVENTO_PLANTA, encaixar, IlhaDeMeias, ilhasDeMeias, juntarComMoveis, ladoDaFrente, lerPlanta, MODULO, problemasDaPlanta, proximaRotacao,
  retanguloDo, Sala, SALA_PADRAO, TipoModulo, TIPOS_MODULO,
} from './plantaRegras';

const { Text } = Typography;
const CHAVE = CHAVE_PLANTA;
const COR: Record<string, string> = { TERMINAIS: '#dbeafe', ADAPTADORES: '#ffedd5', MISTO: '#ede9fe', ROLAMENTOS: '#e5e7eb' };
const COR_BINS = '#0f766e';   // estante de bins (12×9): contorno, grade e número em verde-escuro
const COR_OBJETO = '#94a3b8';  // máquina, balcão, porta: cinza hachurado
const ROTULO_CONTEUDO: Record<string, string> = { TERMINAIS: 'Terminais', ADAPTADORES: 'Adaptadores', MISTO: 'Misto (terminais + adaptadores)', ROLAMENTOS: 'Rolamentos' };

/** Número da estante de bins no "Onde fica" ("Perto da máquina · bins 1" e "... em cima dos bins 1"): liga a estante às
 *  torres que ficam em cima dela. */
const binsDo = (lugar: string | null) => Number((lugar || '').match(/\bbins\s+(\d+)/i)?.[1] ?? 0);

/** Disposição do móvel clicado na planta: o mesmo mapa do cartão do móvel, só para ver (estante de bins: com as torres
 *  que ficam em cima dela). */
const DisposicaoMovel: React.FC<{ id: number; numero: number | undefined; moveis: MovelResumo[]; ilha: boolean }> = ({ id, numero, moveis, ilha }) => {
  const [detalhes, setDetalhes] = useState<Map<number, DetalheMovel>>(new Map());
  const [erro, setErro] = useState<string | null>(null);
  const resumo = moveis.find(m => m.idMovel === id);
  const nBins = resumo?.tipo === 'ESTANTE' ? binsDo(resumo.lugar) : 0;
  const emCima = nBins ? moveis.filter(m => m.situacao !== 'DESATIVADO' && /^\s*torres\b/i.test(m.nome) && binsDo(m.lugar) === nBins) : [];
  const ids = [...emCima.map(m => m.idMovel), id];
  useEffect(() => {
    setErro(null);
    const faltam = ids.filter(x => !detalhes.has(x));
    if (!faltam.length) return;
    Promise.all(faltam.map(x => armazenagemApi.movel(x)))
      .then(ds => setDetalhes(prev => { const n = new Map(prev); ds.forEach(d => n.set(d.movel.idMovel, d)); return n; }))
      .catch(e => setErro(e instanceof Error ? e.message : 'Não foi possível carregar a disposição do móvel.'));
  }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapa = (d: DetalheMovel, ehIlha: boolean) => (
    <MapaMovel tipo={d.movel.tipo} altura={!/^\s*torres\b/i.test(d.movel.nome)} ilha={ehIlha} gavetas={d.posicoes} linhasPlano={d.linhas}
      limiteTorres={d.movel.tipo === 'PRATELEIRA' && d.movel.conteudo !== 'ROLAMENTOS' ? d.movel.porLinha : null} />
  );
  const principal = detalhes.get(id);
  return (
    <Card size="small" style={{ marginTop: 12 }} title={`${numero ?? ''} · ${resumo?.nome ?? ''} — disposição das gavetas`}
      extra={resumo && <Text type="secondary" style={{ fontSize: 12 }}>{resumo.comItem} com peça · {resumo.reservadas} vaga(s) · {resumo.livres} livre(s){resumo.lugar ? ` · ${resumo.lugar}` : ''}</Text>}>
      {erro ? <Alert type="error" showIcon message={erro} />
        : !principal || emCima.some(m => !detalhes.has(m.idMovel)) ? <Flex justify="center" style={{ padding: 24 }}><Spin /></Flex>
        : (
          <Space direction="vertical" style={{ width: '100%' }} size={10}>
            {emCima.map(m => (
              <div key={m.idMovel}>
                <Text strong style={{ fontSize: 12 }}>Em cima: {m.nome}</Text>
                <div style={{ overflowX: 'auto' }}>{mapa(detalhes.get(m.idMovel)!, false)}</div>
              </div>
            ))}
            {emCima.length > 0 && <Text strong style={{ fontSize: 12 }}>A estante de bins</Text>}
            <div style={{ overflowX: 'auto' }}>{mapa(principal, ilha)}</div>
            <LegendaFormas formas={principal.movel.formas} />
            <Text type="secondary" style={{ fontSize: 11 }}>Para mudar uma gaveta ou montar de novo, abra o móvel na aba Móveis.</Text>
          </Space>
        )}
    </Card>
  );
};

/** Móveis com "Onde fica" começando por "Corredor", na ordem do primeiro número do texto. */
const noCorredor = (moveis: MovelResumo[]) => moveis
  .filter(m => /^corredor/i.test(m.lugar || ''))
  .map(m => ({ id: m.idMovel, n: Number((m.lugar || '').match(/\d+/)?.[0] ?? 999) }))
  .sort((a, b) => a.n - b.n).map(x => x.id);

/** O desenho (também vai para a impressão). */
const Desenho = React.forwardRef<SVGSVGElement, {
  sala: Sala; blocos: BlocoPlanta[]; moveis: Map<number, MovelResumo>; problemas: Map<number, string[]>; selecionado: number | null; ilhas: IlhaDeMeias[];
  /** número curto de cada móvel (o mesmo da lista ao lado) */
  numeros: Map<number, number>;
  objetos: ObjetoPlanta[]; objetoSel: number | null;
  onPegar?: (id: number, e: React.PointerEvent) => void; onPegarObjeto?: (id: number, e: React.PointerEvent) => void;
  onMover?: (e: React.PointerEvent) => void; onSoltar?: () => void;
}>(({ sala, blocos, moveis, problemas, selecionado, ilhas, numeros, objetos, objetoSel, onPegar, onPegarObjeto, onMover, onSoltar }, ref) => {
  const grade = [];
  for (let x = 50; x < sala.largura; x += 50) grade.push(<line key={`x${x}`} x1={x} y1={0} x2={x} y2={sala.profundidade} stroke={x % 100 ? '#f1f5f9' : '#e2e8f0'} />);
  for (let y = 50; y < sala.profundidade; y += 50) grade.push(<line key={`y${y}`} x1={0} y1={y} x2={sala.largura} y2={y} stroke={y % 100 ? '#f1f5f9' : '#e2e8f0'} />);
  return (
    <svg ref={ref} viewBox={`-30 -30 ${sala.largura + 60} ${sala.profundidade + 70}`} style={{ width: '100%', maxHeight: '70vh', background: '#fff', touchAction: 'none', userSelect: 'none' }}
      onPointerMove={onMover} onPointerUp={onSoltar} onPointerLeave={onSoltar} fontFamily="Arial, sans-serif">
      <defs>
        {/* estante de bins: a grade das caixinhas (9 cm) por cima da cor do conteúdo */}
        <pattern id="bins" width={9} height={9} patternUnits="userSpaceOnUse"><rect width={9} height={9} fill="none" stroke={COR_BINS} strokeWidth={0.8} /></pattern>
        {/* objeto da sala: hachura diagonal */}
        <pattern id="objeto" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={8} stroke={COR_OBJETO} strokeWidth={2} /></pattern>
      </defs>
      <rect x={0} y={0} width={sala.largura} height={sala.profundidade} fill="#fafafa" stroke="#334155" strokeWidth={3} />
      {grade}
      <text x={sala.largura / 2} y={-10} fontSize={12} textAnchor="middle" fill="#475569">{sala.largura} cm</text>
      <text x={-12} y={sala.profundidade / 2} fontSize={12} textAnchor="middle" fill="#475569" transform={`rotate(-90 -12 ${sala.profundidade / 2})`}>{sala.profundidade} cm</text>
      {/* escala de 1 m */}
      <g transform={`translate(0 ${sala.profundidade + 22})`}>
        <line x1={0} y1={0} x2={100} y2={0} stroke="#334155" strokeWidth={2} /><line x1={0} y1={-4} x2={0} y2={4} stroke="#334155" /><line x1={100} y1={-4} x2={100} y2={4} stroke="#334155" />
        <text x={50} y={14} fontSize={10} textAnchor="middle" fill="#334155">1 m</text>
      </g>
      {objetos.map(o => {
        const sel = o.id === objetoSel, deitado = o.w >= o.h, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
        return (
          <g key={`o${o.id}`} onPointerDown={onPegarObjeto ? e => onPegarObjeto(o.id, e) : undefined} style={{ cursor: onPegarObjeto ? 'move' : undefined }}>
            <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="#f8fafc" stroke={sel ? '#1677ff' : '#475569'} strokeWidth={sel ? 2.5 : 1.5} />
            <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="url(#objeto)" pointerEvents="none" />
            <text x={cx} y={cy} fontSize={Math.min(11, Math.max(7, Math.min(o.w, o.h) / 3))} fontWeight="bold" textAnchor="middle" dominantBaseline="central" fill="#334155"
              transform={deitado ? undefined : `rotate(-90 ${cx} ${cy})`} pointerEvents="none" style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={3}>{o.nome}</text>
          </g>
        );
      })}
      {blocos.map(b => {
        const r = retanguloDo(b), m = moveis.get(b.idMovel), erro = problemas.has(b.idMovel), sel = b.idMovel === selecionado;
        const lado = ladoDaFrente(b.rotacao), deitado = r.w >= r.h;
        const lados = { baixo: [r.x, r.y + r.h, r.x + r.w, r.y + r.h], cima: [r.x, r.y, r.x + r.w, r.y], esquerda: [r.x, r.y, r.x, r.y + r.h], direita: [r.x + r.w, r.y, r.x + r.w, r.y + r.h] };
        const oposto = { baixo: 'cima', cima: 'baixo', esquerda: 'direita', direita: 'esquerda' } as const;
        // ilha dupla face: frente dos dois lados
        const frentes = b.tipo === 'ILHA' ? [lados[lado], lados[oposto[lado]]] : [lados[lado]];
        const divisoes = Array.from({ length: b.modulos - 1 }, (_, i) => (i + 1) * MODULO.largura);
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        const nome = m ? m.nome : `Móvel ${b.idMovel}`;
        const ilha = b.tipo === 'ILHA';
        // ilha dupla face: as costas no meio e cada metade com a sua face (A do lado da frente, B do outro)
        const sentido = lado === 'baixo' || lado === 'direita' ? 1 : -1, q = (deitado ? r.h : r.w) / 4;
        const curto = (t: string, n: number) => (t.length > n ? `${t.slice(0, Math.max(4, n - 1))}…` : t);
        // número grande num círculo no começo do móvel e o nome logo depois (deitado) ou embaixo (em pé)
        const num = numeros.get(b.idMovel) ?? b.idMovel, raio = Math.min(12, Math.min(r.w, r.h) / 2 - 1);
        const centro = deitado ? { x: r.x + raio + 3, y: cy } : { x: cx, y: r.y + raio + 3 };
        const longo = (deitado ? r.w : r.h) - 2 * raio - 10;
        const nomeEm = deitado ? { x: r.x + 2 * raio + 7, y: cy } : { x: cx, y: r.y + 2 * raio + 7 };
        const faceEm = (s: number) => (deitado ? { x: r.x + r.w - 6, y: cy + s * q } : { x: cx + s * q, y: r.y + r.h - 6 });
        const apagado = selecionado !== null && !sel;
        const bins = m?.tipo === 'ESTANTE';
        return (
          <g key={b.idMovel} onPointerDown={onPegar ? e => onPegar(b.idMovel, e) : undefined} style={{ cursor: onPegar ? 'move' : undefined }} opacity={apagado ? 0.35 : 1}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={COR[m?.conteudo ?? ''] ?? '#f1f5f9'} stroke={erro ? '#dc2626' : sel ? '#1677ff' : bins ? COR_BINS : '#64748b'} strokeWidth={sel || erro || bins ? 2.5 : 1} />
            {bins && <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="url(#bins)" pointerEvents="none" />}
            {divisoes.map(d => (deitado
              ? <line key={d} x1={r.x + d} y1={r.y} x2={r.x + d} y2={r.y + r.h} stroke="#94a3b8" strokeDasharray="3 2" />
              : <line key={d} x1={r.x} y1={r.y + d} x2={r.x + r.w} y2={r.y + d} stroke="#94a3b8" strokeDasharray="3 2" />))}
            {frentes.map((f, i) => <line key={i} x1={f[0]} y1={f[1]} x2={f[2]} y2={f[3]} stroke="#0f172a" strokeWidth={4} />)}
            {ilha ? (<>
              {deitado
                ? <line x1={r.x} y1={cy} x2={r.x + r.w} y2={cy} stroke="#475569" strokeWidth={1.5} strokeDasharray="6 3" />
                : <line x1={cx} y1={r.y} x2={cx} y2={r.y + r.h} stroke="#475569" strokeWidth={1.5} strokeDasharray="6 3" />}
              {(['A', 'B'] as const).map((f, i) => { const p = faceEm(i ? -sentido : sentido); return (
                <text key={f} x={p.x} y={p.y} fontSize={9} fontWeight="bold" textAnchor="end" dominantBaseline="middle" fill="#6d28d9" transform={deitado ? undefined : `rotate(-90 ${p.x} ${p.y})`}>{f}</text>); })}
            </>) : null}
            {bins
              ? <rect x={centro.x - raio} y={centro.y - raio} width={2 * raio} height={2 * raio} rx={3} fill={sel ? '#1677ff' : COR_BINS} />
              : <circle cx={centro.x} cy={centro.y} r={raio} fill={sel ? '#1677ff' : '#0f172a'} />}
            <text x={centro.x} y={centro.y} fontSize={raio * 1.1} fontWeight="bold" textAnchor="middle" dominantBaseline="central" fill="#fff">{num}</text>
            {longo > 20 && (
              <text x={nomeEm.x} y={nomeEm.y} fontSize={9} textAnchor="start" dominantBaseline="middle" fill="#0f172a" transform={deitado ? undefined : `rotate(90 ${nomeEm.x} ${nomeEm.y})`}>
                {curto(`${bins ? 'Bins · ' : ''}${nome.replace(/^(Prateleira|Estante)\s+/i, '')}`, Math.floor(longo / 5) - (ilha ? 2 : 0))}{b.tipo === 'MEIA_ILHA' ? ' · meia' : ''}
              </text>
            )}
          </g>
        );
      })}
      {/* duas meias ilhas de costas: a ilha de 40 cm que elas formam */}
      {ilhas.map(i => {
        const deitada = i.ret.w >= i.ret.h, r = i.ret;
        const lx = deitada ? r.x + r.w / 2 : r.x - 7, ly = deitada ? r.y - 7 : r.y + r.h / 2;
        return (
          <g key={`${i.a}-${i.b}`} pointerEvents="none">
            <rect x={r.x - 3} y={r.y - 3} width={r.w + 6} height={r.h + 6} fill="none" stroke="#7c3aed" strokeWidth={1.5} strokeDasharray="5 3" rx={3} />
            {deitada
              ? <line x1={r.x} y1={r.y + r.h / 2} x2={r.x + r.w} y2={r.y + r.h / 2} stroke="#7c3aed" strokeWidth={2} />
              : <line x1={r.x + r.w / 2} y1={r.y} x2={r.x + r.w / 2} y2={r.y + r.h} stroke="#7c3aed" strokeWidth={2} />}
            <text x={lx} y={ly} fontSize={8} fontWeight="bold" textAnchor="middle" fill="#7c3aed" transform={deitada ? undefined : `rotate(-90 ${lx} ${ly})`}>
              {`ilha 40 cm = junção de ${numeros.get(i.a) ?? i.a} + ${numeros.get(i.b) ?? i.b} (de costas)`}
            </text>
          </g>
        );
      })}
    </svg>
  );
});

export const PlantaArmazenagem: React.FC<{ moveis: MovelResumo[] }> = ({ moveis }) => {
  // as torres em cima das estantes de bins (nome começando com "Torres") não ocupam chão: ficam fora da planta
  const ativos = useMemo(() => moveis.filter(m => m.situacao !== 'DESATIVADO' && !/^\s*torres\b/i.test(m.nome)), [moveis]);
  const porId = useMemo(() => new Map(ativos.map(m => [m.idMovel, m])), [ativos]);
  const ids = useMemo(() => ativos.map(m => m.idMovel), [ativos]);
  // número curto de cada móvel na planta e na lista (1, 2, 3… na ordem dos móveis)
  const numeros = useMemo(() => new Map(ativos.map((m, i) => [m.idMovel, i + 1])), [ativos]);
  // prateleira com mais torres por nível que um módulo comporta ocupa mais módulos (10 torres = 2 módulos)
  // estante de bins tem uma face só: fica sempre de parede (mesmo se foi marcada antes)
  const soParede = (bs: BlocoPlanta[]) => bs.map(b => (porId.get(b.idMovel)?.tipo === 'ESTANTE' && b.tipo && b.tipo !== 'PAREDE' ? { ...b, tipo: 'PAREDE' as TipoModulo } : b));
  const modulosDe = (id: number) => (porId.get(id)?.tipo === 'PRATELEIRA' && porId.get(id)?.conteudo !== 'ROLAMENTOS' ? modulosDasTorres(porId.get(id)?.porLinha) : 1);
  const [sala, setSala] = useState<Sala>(() => lerPlanta(localStorage.getItem(CHAVE))?.sala ?? SALA_PADRAO);
  const [blocos, setBlocos] = useState<BlocoPlanta[]>(() => soParede(juntarComMoveis(lerPlanta(localStorage.getItem(CHAVE))?.blocos ?? [], ids, sala, modulosDe)));
  const [objetos, setObjetos] = useState<ObjetoPlanta[]>(() => lerPlanta(localStorage.getItem(CHAVE))?.objetos ?? []);
  const [selecionado, setSelecionadoMovel] = useState<number | null>(null);
  const [objetoSel, setObjetoSel] = useState<number | null>(null);
  // um selecionado por vez: móvel ou objeto da sala
  const setSelecionado = (id: number | null) => { setSelecionadoMovel(id); if (id !== null) setObjetoSel(null); };
  const selecionarObjeto = (id: number | null) => { setObjetoSel(id); if (id !== null) setSelecionadoMovel(null); };
  // corredor: os móveis na ordem em que foram escolhidos, a parede e o começo (cm do canto)
  // começa com os móveis cujo "Onde fica" diz Corredor, na ordem do número (Corredor · módulo 1, 2…)
  const [corredor, setCorredor] = useState<{ ids: number[]; parede: Parede; inicio: number }>(() => ({ ids: noCorredor(ativos), parede: 'cima', inicio: 0 }));
  const arrasto = useRef<{ id: number; dx: number; dy: number; objeto?: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  // móvel criado ou desativado depois: entra (ou sai) sem mexer nos outros
  useEffect(() => { setBlocos(b => soParede(juntarComMoveis(b, ids, sala, modulosDe))); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { localStorage.setItem(CHAVE, JSON.stringify({ sala, blocos, objetos })); }, [sala, blocos, objetos]);
  // o tipo (parede, ilha, meia ilha) também muda pelo cartão do móvel: relê o que foi salvo
  useEffect(() => {
    const reler = () => { const p = lerPlanta(localStorage.getItem(CHAVE)); if (p) { setSala(p.sala); setBlocos(soParede(juntarComMoveis(p.blocos, ids, p.sala, modulosDe))); setObjetos(p.objetos); } };
    window.addEventListener(EVENTO_PLANTA, reler);
    return () => window.removeEventListener(EVENTO_PLANTA, reler);
  }, [ids]);

  const problemas = useMemo(() => problemasDaPlanta(blocos, sala, objetos), [blocos, sala, objetos]);
  const ilhas = useMemo(() => ilhasDeMeias(blocos), [blocos]);
  const parDe = (id: number) => { const i = ilhas.find(x => x.a === id || x.b === id); return i ? (i.a === id ? i.b : i.a) : null; };
  const meiasSemPar = blocos.filter(b => b.tipo === 'MEIA_ILHA' && parDe(b.idMovel) === null);
  const oposto = { baixo: 'cima', cima: 'baixo', esquerda: 'direita', direita: 'esquerda' } as const;
  const descreverTipo = (b: BlocoPlanta) => (b.tipo === 'ILHA'
    ? `Ilha dupla face: face A para ${ladoDaFrente(b.rotacao)}, face B para ${oposto[ladoDaFrente(b.rotacao)]} (o mesmo móvel nos dois lados)`
    : b.tipo === 'MEIA_ILHA'
      ? (parDe(b.idMovel) ? `Meia ilha: junção com #${parDe(b.idMovel)} de costas, formando uma ilha de 40 cm` : 'Meia ilha sem par: encoste outra meia ilha de costas (frente para o outro lado)')
      : 'Parede: uma frente');
  const ponto = (e: React.PointerEvent) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const mudar = (id: number, f: (b: BlocoPlanta) => BlocoPlanta) => setBlocos(bs => bs.map(b => (b.idMovel === id ? dentroDaSala(f(b), sala) : b)));
  const pegar = (id: number, e: React.PointerEvent) => {
    const b = blocos.find(x => x.idMovel === id);
    if (!b) return;
    const p = ponto(e);
    arrasto.current = { id, dx: p.x - b.x, dy: p.y - b.y };
    setSelecionado(id);
  };
  const mudarObjeto = (id: number, f: (o: ObjetoPlanta) => ObjetoPlanta) => setObjetos(os => os.map(o => (o.id === id ? objetoDentroDaSala(f(o), sala) : o)));
  const pegarObjeto = (id: number, e: React.PointerEvent) => {
    const o = objetos.find(x => x.id === id);
    if (!o) return;
    const p = ponto(e);
    arrasto.current = { id, dx: p.x - o.x, dy: p.y - o.y, objeto: true };
    selecionarObjeto(id);
  };
  const mover = (e: React.PointerEvent) => {
    const a = arrasto.current;
    if (!a) return;
    const p = ponto(e);
    if (a.objeto) mudarObjeto(a.id, o => ({ ...o, x: encaixar(p.x - a.dx), y: encaixar(p.y - a.dy) }));
    else mudar(a.id, b => ({ ...b, x: encaixar(p.x - a.dx), y: encaixar(p.y - a.dy) }));
  };
  const objSel = objetos.find(o => o.id === objetoSel) || null;
  const estantesDeBins = ativos.filter(m => m.tipo === 'ESTANTE').map(m => m.idMovel);
  const montarCorredor = () => { setBlocos(bs => corredorNaParede(bs, corredor.ids, sala, corredor.parede, corredor.inicio)); setSelecionado(null); };
  const binsAoLado = (o: ObjetoPlanta) => setBlocos(bs => soParede(aoLadoDoObjeto(bs, estantesDeBins, o, sala)));
  const soltar = () => { arrasto.current = null; };

  const sel = blocos.find(b => b.idMovel === selecionado) || null;
  const movelSel = sel ? porId.get(sel.idMovel) : undefined;
  const imprimir = () => {
    const desenho = svg.current?.outerHTML ?? '';
    const linhas = blocos.map(b => {
      const m = porId.get(b.idMovel), r = retanguloDo(b);
      const frente = `${b.tipo === 'ILHA' ? 'dois lados' : ladoDaFrente(b.rotacao)} · ${esc(descreverTipo(b))}`;
      return `<tr><td>${numeros.get(b.idMovel) ?? ''}</td><td>${esc(m?.nome ?? '')}</td><td>${b.modulos} × 92 × ${r.w < r.h ? r.w : r.h} cm</td><td>${r.x} cm</td><td>${r.y} cm</td><td>${frente}</td></tr>`;
    }).join('') + objetos.map(o => `<tr><td></td><td>${esc(o.nome)} (objeto da sala)</td><td>${o.w} × ${o.h} cm</td><td>${o.x} cm</td><td>${o.y} cm</td><td></td></tr>`).join('');
    void imprimirHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Planta da armazenagem</title><style>
      body{font-family:Arial,sans-serif;margin:10mm} h1{font-size:16px} svg{width:100%;max-height:150mm}
      table{border-collapse:separate;border-spacing:0;font-size:11px;margin-top:6mm} td,th{border:0.2mm solid #555;padding:1mm 2mm}
    </style></head><body><h1>Planta da armazenagem — sala ${sala.largura} × ${sala.profundidade} cm (módulo de 92 cm; parede 30, ilha 40, meia ilha 20)</h1>${desenho}
    <table><tr><th>Nº</th><th>Móvel</th><th>Tamanho</th><th>Da parede esquerda</th><th>Da parede de cima</th><th>Frente</th></tr>${linhas}</table></body></html>`);
  };

  if (!ativos.length) return <Card><Empty description="Nenhum móvel ativo para pôr na planta." /></Card>;
  return (
    <Row gutter={12}>
      <Col xs={24} lg={17}>
        <Card size="small" styles={{ body: { padding: 8 } }}>
          <Desenho ref={svg} sala={sala} blocos={blocos} moveis={porId} problemas={problemas} selecionado={selecionado} ilhas={ilhas} numeros={numeros}
            objetos={objetos} objetoSel={objetoSel} onPegarObjeto={pegarObjeto} onPegar={pegar} onMover={mover} onSoltar={soltar} />
          <Flex gap={6} wrap style={{ marginTop: 6 }}>
            {Object.entries(ROTULO_CONTEUDO).map(([k, v]) => <Tag key={k} color={COR[k]} style={{ color: '#0f172a' }}>{v}</Tag>)}
            <Tag style={{ color: COR_BINS, borderColor: COR_BINS, borderWidth: 2, background: `repeating-linear-gradient(90deg, transparent 0 6px, ${COR_BINS}33 6px 7px)` }}>▦ Estante de bins (12×9) · número no quadrado</Tag>
            <Tag>● Prateleira de gavetinhas · número no círculo</Tag>
            <Tag style={{ color: '#334155', borderColor: '#475569', background: `repeating-linear-gradient(45deg, #fff 0 4px, ${COR_OBJETO}55 4px 6px)` }}>Objeto da sala (máquina, balcão, porta)</Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>Linha grossa = frente (lado do corredor). Ilha de 40: face A e face B separadas pelas costas (tracejado). Contorno roxo = duas meias ilhas de costas formando uma ilha. Tracejado = divisão entre os módulos de 92 cm. Grade de 50 cm. Clique num móvel para ver a disposição das gavetas.</Text>
          </Flex>
        </Card>
        {sel && <DisposicaoMovel key={sel.idMovel} id={sel.idMovel} numero={numeros.get(sel.idMovel)} moveis={moveis} ilha={sel.tipo === 'ILHA' && movelSel?.tipo !== 'ESTANTE'} />}
      </Col>
      <Col xs={24} lg={7}>
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Card size="small" title="Sala (cm)">
            <Flex gap={8}>
              <div><Text type="secondary" style={{ fontSize: 12 }}>Largura</Text>
                <CampoNumero min={100} max={5000} value={sala.largura} onChange={v => setSala(s => ({ ...s, largura: Number(v) || s.largura }))} style={{ width: '100%' }} /></div>
              <div><Text type="secondary" style={{ fontSize: 12 }}>Profundidade</Text>
                <CampoNumero min={100} max={5000} value={sala.profundidade} onChange={v => setSala(s => ({ ...s, profundidade: Number(v) || s.profundidade }))} style={{ width: '100%' }} /></div>
            </Flex>
          </Card>
          <Card size="small" title="Onde está cada móvel" styles={{ body: { padding: 6, maxHeight: 300, overflowY: 'auto' } }}>
            {ativos.map(m => {
              const ativo = m.idMovel === selecionado;
              return (
                <div key={m.idMovel} onClick={() => setSelecionado(ativo ? null : m.idMovel)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 6px', borderRadius: 6, cursor: 'pointer', background: ativo ? '#e6f4ff' : undefined }}>
                  <span style={{ flex: '0 0 22px', height: 22, borderRadius: m.tipo === 'ESTANTE' ? 4 : 11, background: ativo ? '#1677ff' : m.tipo === 'ESTANTE' ? COR_BINS : '#0f172a', color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{numeros.get(m.idMovel)}</span>
                  <span style={{ flex: '0 0 10px', height: 10, borderRadius: 2, background: COR[m.conteudo] ?? '#f1f5f9', border: '1px solid #94a3b8' }} />
                  <Text style={{ fontSize: 12 }} ellipsis>{m.nome}</Text>
                  {m.tipo === 'ESTANTE' && <Tag style={{ margin: 0, marginLeft: 'auto', color: COR_BINS, borderColor: COR_BINS }}>bins</Tag>}
                </div>
              );
            })}
            <Text type="secondary" style={{ fontSize: 11, display: 'block', padding: '4px 6px 0' }}>Clique para destacar na planta (os outros ficam apagados); clique de novo para ver todos.</Text>
          </Card>
          <Card size="small" title={sel ? `${numeros.get(sel.idMovel)} · ${movelSel?.nome ?? ''}` : 'Móvel'}>
            {sel ? (
              <Space direction="vertical" style={{ width: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {ROTULO_CONTEUDO[movelSel?.conteudo ?? ''] ?? ''} · {movelSel?.linhas ?? 0} linha(s)/nível(is) · {movelSel?.gavetas ?? 0} gaveta(s)
                </Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Módulos de 92 cm lado a lado</Text>
                  <CampoNumero min={1} max={20} value={sel.modulos} onChange={v => mudar(sel.idMovel, b => ({ ...b, modulos: Math.max(1, Math.trunc(Number(v) || 1)) }))} style={{ width: '100%' }} /></div>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Tipo de módulo</Text>
                  <Segmented block size="small" value={sel.tipo ?? 'PAREDE'} onChange={v => mudar(sel.idMovel, b => ({ ...b, tipo: v as TipoModulo }))}
                    options={(Object.keys(TIPOS_MODULO) as TipoModulo[]).map(t => ({ value: t, label: { PAREDE: 'Parede 30', ILHA: 'Ilha 40', MEIA_ILHA: 'Meia ilha 20' }[t], title: TIPOS_MODULO[t].rotulo,
                      disabled: movelSel?.tipo === 'ESTANTE' && t !== 'PAREDE' }))} />
                  {movelSel?.tipo === 'ESTANTE' && <Text type="secondary" style={{ fontSize: 11 }}>Estante de bins tem uma face só: fica de parede.</Text>}
                  <Alert style={{ marginTop: 6 }} type={sel.tipo === 'MEIA_ILHA' && !parDe(sel.idMovel) ? 'warning' : 'info'} showIcon message={descreverTipo(sel)} /></div>
                <Button icon={<RedoOutlined />} block onClick={() => mudar(sel.idMovel, b => ({ ...b, rotacao: proximaRotacao(b.rotacao) }))}>Girar 90°</Button>
                <Text style={{ fontSize: 12 }}>{retanguloDo(sel).x} cm da parede esquerda · {retanguloDo(sel).y} cm da parede de cima</Text>
                {problemas.get(sel.idMovel)?.map(p => <Alert key={p} type="error" showIcon message={p} />)}
              </Space>
            ) : <Text type="secondary">Clique num móvel para escolher os módulos e girar; arraste para mudar de lugar.</Text>}
          </Card>
          <Card size="small" title="Corredor (móveis em fila numa parede)">
            <Space direction="vertical" style={{ width: '100%' }} size={6}>
              <Select mode="multiple" allowClear style={{ width: '100%' }} placeholder="Escolha os móveis na ordem do corredor" value={corredor.ids}
                onChange={v => setCorredor(c => ({ ...c, ids: v }))} optionFilterProp="label"
                options={ativos.map(m => ({ value: m.idMovel, label: `${numeros.get(m.idMovel)} · ${m.nome}` }))} />
              <div><Text type="secondary" style={{ fontSize: 12 }}>Parede (os móveis ficam de costas para ela)</Text>
                <Segmented block size="small" value={corredor.parede} onChange={v => setCorredor(c => ({ ...c, parede: v as Parede }))}
                  options={[{ value: 'cima', label: 'Cima' }, { value: 'baixo', label: 'Baixo' }, { value: 'esquerda', label: 'Esquerda' }, { value: 'direita', label: 'Direita' }]} /></div>
              <div><Text type="secondary" style={{ fontSize: 12 }}>Começa a quantos cm do canto ({corredor.parede === 'cima' || corredor.parede === 'baixo' ? 'da esquerda' : 'de cima'})</Text>
                <CampoNumero min={0} max={5000} value={corredor.inicio} onChange={v => setCorredor(c => ({ ...c, inicio: Math.max(0, Number(v) || 0) }))} style={{ width: '100%' }} /></div>
              <Button block disabled={!corredor.ids.length} onClick={montarCorredor}>Pôr em fila na parede ({corredor.ids.length} móvel(is))</Button>
              <Text type="secondary" style={{ fontSize: 11 }}>O primeiro escolhido fica no começo; os outros seguem encostados. Os móveis que não foram escolhidos não mudam.</Text>
            </Space>
          </Card>
          <Card size="small" title="Objetos da sala">
            <Space direction="vertical" style={{ width: '100%' }} size={6}>
              <Space wrap size={4}>
                {(Object.keys(TIPOS_OBJETO) as TipoObjeto[]).map(t => (
                  <Button key={t} size="small" icon={<PlusOutlined />} onClick={() => { const o = novoObjeto(t, objetos, sala); setObjetos(os => [...os, o]); selecionarObjeto(o.id); }}>{TIPOS_OBJETO[t].rotulo}</Button>
                ))}
              </Space>
              {objSel ? (<>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Nome</Text>
                  <Input maxLength={40} value={objSel.nome} onChange={e => mudarObjeto(objSel.id, o => ({ ...o, nome: e.target.value }))} /></div>
                <Flex gap={8}>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>Largura (cm)</Text>
                    <CampoNumero min={5} max={2000} value={objSel.w} onChange={v => mudarObjeto(objSel.id, o => ({ ...o, w: Math.max(5, Number(v) || o.w) }))} style={{ width: '100%' }} /></div>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>Profundidade (cm)</Text>
                    <CampoNumero min={5} max={2000} value={objSel.h} onChange={v => mudarObjeto(objSel.id, o => ({ ...o, h: Math.max(5, Number(v) || o.h) }))} style={{ width: '100%' }} /></div>
                </Flex>
                <Text style={{ fontSize: 12 }}>{objSel.x} cm da parede esquerda · {objSel.y} cm da parede de cima</Text>
                <Space wrap size={4}>
                  <Button size="small" icon={<RedoOutlined />} onClick={() => mudarObjeto(objSel.id, o => ({ ...o, w: o.h, h: o.w }))}>Girar 90°</Button>
                  {estantesDeBins.length > 0 && <Button size="small" onClick={() => binsAoLado(objSel)}>Pôr as {estantesDeBins.length} estantes de bins ao lado</Button>}
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={() => { setObjetos(os => os.filter(o => o.id !== objSel.id)); setObjetoSel(null); }}>Tirar</Button>
                </Space>
              </>) : <Text type="secondary" style={{ fontSize: 12 }}>{objetos.length ? 'Clique num objeto (cinza) para mudar nome e tamanho; arraste para mudar de lugar.' : 'Acrescente a máquina, o balcão e a porta para planejar os móveis em volta deles.'}</Text>}
            </Space>
          </Card>
          {meiasSemPar.length > 0 && <Alert type="warning" showIcon message={`Meia ilha sem par: ${meiasSemPar.map(b => `#${b.idMovel}`).join(', ')}`} description="Encoste outra meia ilha de costas, com a frente para o outro lado, para formar a ilha de 40 cm." />}
          {problemas.size > 0 && <Alert type="warning" showIcon message={`${problemas.size} móvel(is) sobreposto(s) ou fora da sala`} />}
          <Space wrap>
            <Button icon={<PrinterOutlined />} onClick={imprimir}>Imprimir</Button>
            <Popconfirm title="Arrumar todos de novo em fileiras?" description="As posições, os módulos e as rotações voltam ao começo." onConfirm={() => { setBlocos(arrumacaoInicial(ids, sala, modulosDe)); setSelecionado(null); }}>
              <Button icon={<ReloadOutlined />}>Arrumar de novo</Button>
            </Popconfirm>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>A planta fica salva neste navegador. Quando estiver do seu jeito, dá para gravar no sistema (precisa de um script no banco).</Text>
        </Space>
      </Col>
    </Row>
  );
};
