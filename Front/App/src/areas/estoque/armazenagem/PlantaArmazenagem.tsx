// Estoque › Armazenagem › Planta: esquema 2D (vista de cima) para planejar onde fica cada móvel na sala. Cada móvel ocupa
// módulos de estante de aço de 92 × 30 cm; arrasta para mudar de lugar e gira de 90 em 90°. A linha grossa marca a frente
// (onde o operador fica). Sobreposto ou fora da sala fica vermelho. Por enquanto a planta fica salva neste navegador.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Flex, Popconfirm, Row, Segmented, Space, Tag, Typography } from 'antd';
import { PrinterOutlined, RedoOutlined, ReloadOutlined } from '@ant-design/icons';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import { esc } from '../../../shared/utils/formatar';
import type { MovelResumo } from './armazenagemApi';
import {
  arrumacaoInicial, BlocoPlanta, dentroDaSala, encaixar, juntarComMoveis, ladoDaFrente, lerPlanta, MODULO, problemasDaPlanta, proximaRotacao,
  retanguloDo, Sala, SALA_PADRAO, TipoModulo, TIPOS_MODULO,
} from './plantaRegras';

const { Text } = Typography;
const CHAVE = 'armazenagem.planta.v1';
const COR: Record<string, string> = { TERMINAIS: '#dbeafe', ADAPTADORES: '#ffedd5', MISTO: '#ede9fe', ROLAMENTOS: '#e5e7eb' };
const ROTULO_CONTEUDO: Record<string, string> = { TERMINAIS: 'Terminais', ADAPTADORES: 'Adaptadores', MISTO: 'Misto (terminais + adaptadores)', ROLAMENTOS: 'Rolamentos' };

/** O desenho (também vai para a impressão). */
const Desenho = React.forwardRef<SVGSVGElement, {
  sala: Sala; blocos: BlocoPlanta[]; moveis: Map<number, MovelResumo>; problemas: Map<number, string[]>; selecionado: number | null;
  onPegar?: (id: number, e: React.PointerEvent) => void; onMover?: (e: React.PointerEvent) => void; onSoltar?: () => void;
}>(({ sala, blocos, moveis, problemas, selecionado, onPegar, onMover, onSoltar }, ref) => {
  const grade = [];
  for (let x = 50; x < sala.largura; x += 50) grade.push(<line key={`x${x}`} x1={x} y1={0} x2={x} y2={sala.profundidade} stroke={x % 100 ? '#f1f5f9' : '#e2e8f0'} />);
  for (let y = 50; y < sala.profundidade; y += 50) grade.push(<line key={`y${y}`} x1={0} y1={y} x2={sala.largura} y2={y} stroke={y % 100 ? '#f1f5f9' : '#e2e8f0'} />);
  return (
    <svg ref={ref} viewBox={`-30 -30 ${sala.largura + 60} ${sala.profundidade + 70}`} style={{ width: '100%', maxHeight: '70vh', background: '#fff', touchAction: 'none', userSelect: 'none' }}
      onPointerMove={onMover} onPointerUp={onSoltar} onPointerLeave={onSoltar} fontFamily="Arial, sans-serif">
      <rect x={0} y={0} width={sala.largura} height={sala.profundidade} fill="#fafafa" stroke="#334155" strokeWidth={3} />
      {grade}
      <text x={sala.largura / 2} y={-10} fontSize={12} textAnchor="middle" fill="#475569">{sala.largura} cm</text>
      <text x={-12} y={sala.profundidade / 2} fontSize={12} textAnchor="middle" fill="#475569" transform={`rotate(-90 -12 ${sala.profundidade / 2})`}>{sala.profundidade} cm</text>
      {/* escala de 1 m */}
      <g transform={`translate(0 ${sala.profundidade + 22})`}>
        <line x1={0} y1={0} x2={100} y2={0} stroke="#334155" strokeWidth={2} /><line x1={0} y1={-4} x2={0} y2={4} stroke="#334155" /><line x1={100} y1={-4} x2={100} y2={4} stroke="#334155" />
        <text x={50} y={14} fontSize={10} textAnchor="middle" fill="#334155">1 m</text>
      </g>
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
        const cabe = Math.floor((deitado ? r.w : r.h) / 5.2);
        return (
          <g key={b.idMovel} onPointerDown={onPegar ? e => onPegar(b.idMovel, e) : undefined} style={{ cursor: onPegar ? 'move' : undefined }}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={COR[m?.conteudo ?? ''] ?? '#f1f5f9'} stroke={erro ? '#dc2626' : sel ? '#1677ff' : '#64748b'} strokeWidth={sel || erro ? 2.5 : 1} />
            {divisoes.map(d => (deitado
              ? <line key={d} x1={r.x + d} y1={r.y} x2={r.x + d} y2={r.y + r.h} stroke="#94a3b8" strokeDasharray="3 2" />
              : <line key={d} x1={r.x} y1={r.y + d} x2={r.x + r.w} y2={r.y + d} stroke="#94a3b8" strokeDasharray="3 2" />))}
            {frentes.map((f, i) => <line key={i} x1={f[0]} y1={f[1]} x2={f[2]} y2={f[3]} stroke="#0f172a" strokeWidth={4} />)}
            <text x={cx} y={cy} fontSize={8} textAnchor="middle" dominantBaseline="middle" fill="#0f172a" transform={deitado ? undefined : `rotate(-90 ${cx} ${cy})`}>
              {`#${b.idMovel} ${nome.length > cabe ? `${nome.slice(0, Math.max(4, cabe - 1))}…` : nome}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
});

export const PlantaArmazenagem: React.FC<{ moveis: MovelResumo[] }> = ({ moveis }) => {
  const ativos = useMemo(() => moveis.filter(m => m.situacao !== 'DESATIVADO'), [moveis]);
  const porId = useMemo(() => new Map(ativos.map(m => [m.idMovel, m])), [ativos]);
  const ids = useMemo(() => ativos.map(m => m.idMovel), [ativos]);
  const [sala, setSala] = useState<Sala>(() => lerPlanta(localStorage.getItem(CHAVE))?.sala ?? SALA_PADRAO);
  const [blocos, setBlocos] = useState<BlocoPlanta[]>(() => juntarComMoveis(lerPlanta(localStorage.getItem(CHAVE))?.blocos ?? [], ids, sala));
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const arrasto = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  // móvel criado ou desativado depois: entra (ou sai) sem mexer nos outros
  useEffect(() => { setBlocos(b => juntarComMoveis(b, ids, sala)); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { localStorage.setItem(CHAVE, JSON.stringify({ sala, blocos })); }, [sala, blocos]);

  const problemas = useMemo(() => problemasDaPlanta(blocos, sala), [blocos, sala]);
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
  const mover = (e: React.PointerEvent) => {
    const a = arrasto.current;
    if (!a) return;
    const p = ponto(e);
    mudar(a.id, b => ({ ...b, x: encaixar(p.x - a.dx), y: encaixar(p.y - a.dy) }));
  };
  const soltar = () => { arrasto.current = null; };

  const sel = blocos.find(b => b.idMovel === selecionado) || null;
  const movelSel = sel ? porId.get(sel.idMovel) : undefined;
  const imprimir = () => {
    const desenho = svg.current?.outerHTML ?? '';
    const linhas = blocos.map(b => {
      const m = porId.get(b.idMovel), r = retanguloDo(b);
      const frente = b.tipo === 'ILHA' ? 'dois lados' : ladoDaFrente(b.rotacao);
      return `<tr><td>#${b.idMovel}</td><td>${esc(m?.nome ?? '')}</td><td>${b.modulos} × 92 × ${r.w < r.h ? r.w : r.h} cm</td><td>${r.x} cm</td><td>${r.y} cm</td><td>${frente}</td></tr>`;
    }).join('');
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
          <Desenho ref={svg} sala={sala} blocos={blocos} moveis={porId} problemas={problemas} selecionado={selecionado} onPegar={pegar} onMover={mover} onSoltar={soltar} />
          <Flex gap={6} wrap style={{ marginTop: 6 }}>
            {Object.entries(ROTULO_CONTEUDO).map(([k, v]) => <Tag key={k} color={COR[k]} style={{ color: '#0f172a' }}>{v}</Tag>)}
            <Text type="secondary" style={{ fontSize: 12 }}>Linha grossa = frente (lado do corredor; a ilha de 40 tem frente dos dois lados). Tracejado = divisão entre os módulos de 92 cm. Grade de 50 cm.</Text>
          </Flex>
        </Card>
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
          <Card size="small" title={sel ? `#${sel.idMovel} ${movelSel?.nome ?? ''}` : 'Móvel'}>
            {sel ? (
              <Space direction="vertical" style={{ width: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {ROTULO_CONTEUDO[movelSel?.conteudo ?? ''] ?? ''} · {movelSel?.linhas ?? 0} linha(s)/nível(is) · {movelSel?.gavetas ?? 0} gaveta(s)
                </Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Módulos de 92 cm lado a lado</Text>
                  <CampoNumero min={1} max={20} value={sel.modulos} onChange={v => mudar(sel.idMovel, b => ({ ...b, modulos: Math.max(1, Math.trunc(Number(v) || 1)) }))} style={{ width: '100%' }} /></div>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Tipo de módulo</Text>
                  <Segmented block size="small" value={sel.tipo ?? 'PAREDE'} onChange={v => mudar(sel.idMovel, b => ({ ...b, tipo: v as TipoModulo }))}
                    options={(Object.keys(TIPOS_MODULO) as TipoModulo[]).map(t => ({ value: t, label: { PAREDE: 'Parede 30', ILHA: 'Ilha 40', MEIA_ILHA: 'Meia ilha 20' }[t], title: TIPOS_MODULO[t].rotulo }))} />
                  <Text type="secondary" style={{ fontSize: 11 }}>{TIPOS_MODULO[sel.tipo ?? 'PAREDE'].rotulo}{sel.tipo === 'MEIA_ILHA' ? ': encoste outro móvel de meia ilha de costas para formar a ilha.' : ''}</Text></div>
                <Button icon={<RedoOutlined />} block onClick={() => mudar(sel.idMovel, b => ({ ...b, rotacao: proximaRotacao(b.rotacao) }))}>Girar 90°</Button>
                <Text style={{ fontSize: 12 }}>{retanguloDo(sel).x} cm da parede esquerda · {retanguloDo(sel).y} cm da parede de cima · {sel.tipo === 'ILHA' ? 'frente dos dois lados' : `frente para ${ladoDaFrente(sel.rotacao)}`}</Text>
                {problemas.get(sel.idMovel)?.map(p => <Alert key={p} type="error" showIcon message={p} />)}
              </Space>
            ) : <Text type="secondary">Clique num móvel para escolher os módulos e girar; arraste para mudar de lugar.</Text>}
          </Card>
          {problemas.size > 0 && <Alert type="warning" showIcon message={`${problemas.size} móvel(is) sobreposto(s) ou fora da sala`} />}
          <Space wrap>
            <Button icon={<PrinterOutlined />} onClick={imprimir}>Imprimir</Button>
            <Popconfirm title="Arrumar todos de novo em fileiras?" description="As posições, os módulos e as rotações voltam ao começo." onConfirm={() => { setBlocos(arrumacaoInicial(ids, sala)); setSelecionado(null); }}>
              <Button icon={<ReloadOutlined />}>Arrumar de novo</Button>
            </Popconfirm>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>A planta fica salva neste navegador. Quando estiver do seu jeito, dá para gravar no sistema (precisa de um script no banco).</Text>
        </Space>
      </Col>
    </Row>
  );
};
