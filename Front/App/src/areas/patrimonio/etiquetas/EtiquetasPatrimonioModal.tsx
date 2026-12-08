// Etiquetas de patrimônio na térmica: escolhe os bens, confere a prévia (os pontos que a impressora vai imprimir) e baixa
// o PRN. O rolo (medidas, colunas, vão) e os ajustes da impressora ficam guardados neste navegador.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Col, Collapse, Empty, Input, Modal, Row, Segmented, Space, Switch, Table, Tooltip, Typography, message } from 'antd';
import { DownloadOutlined, UndoOutlined } from '@ant-design/icons';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import { useConfiguracoes } from '../../../shared/core/configuracoes/ConfiguracoesContext';
import { montarPrnBitmap, PONTOS_POR_MM } from '../../../shared/core/impressao/prnBitmap';
import { previaTermica } from '../../../shared/core/impressao/etiquetaCanvas';
import { baixarBinario } from '../../../shared/core/impressao/saida';
import { ordenarNumero, ordenarTexto } from '../../../shared/core/tabelas/tabelas';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import type { Ativo } from '../patrimonioApi';
import {
  CHAVE_OPCOES, CHAVE_ROLO, etiquetasDosBens, larguraDaLinha, lerOpcoes, lerRolo, limitarNome, MAX_NOME_ETIQUETA, montarLinhas, OpcoesEtiquetas,
  perfilDoRolo, ROLO_PADRAO, RoloEtiqueta, unidadesDoBem,
} from './etiquetaPatrimonio';
import { renderizarLinha, renderizarLinhaTeste } from './etiquetaPatrimonioCanvas';

const { Text } = Typography;

const lerRoloGuardado = () => {
  try { return lerRolo(JSON.parse(localStorage.getItem(CHAVE_ROLO) || 'null')); } catch { return ROLO_PADRAO; }
};

const lerOpcoesGuardadas = () => {
  try { return lerOpcoes(JSON.parse(localStorage.getItem(CHAVE_OPCOES) || 'null')); } catch { return lerOpcoes(null); }
};

const prnDe = (canvases: HTMLCanvasElement[], r: RoloEtiqueta) => montarPrnBitmap(
  canvases.map(c => ({ rgba: c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, largura: c.width, altura: c.height, copias: 1 })),
  perfilDoRolo(r),
);

const Ajuste: React.FC<{ rotulo: string; dica?: string; children: React.ReactNode }> = ({ rotulo, dica, children }) => (
  <Col xs={12} md={6}>
    <Tooltip title={dica}><div style={{ fontSize: 12 }}>{rotulo}</div></Tooltip>
    {children}
  </Col>
);

export const EtiquetasPatrimonioModal: React.FC<{ open: boolean; ativos: Ativo[]; onFechar: () => void }> = ({ open, ativos, onFechar }) => {
  const { config } = useConfiguracoes();
  const loja = config.empresa.nomeFantasia || config.empresa.razaoSocial || '';
  const [rolo, setRolo] = useState<RoloEtiqueta>(lerRoloGuardado);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [pular, setPular] = useState(0);
  const [copias, setCopias] = useState(1);
  const [opcoes, setOpcoes] = useState<OpcoesEtiquetas>(lerOpcoesGuardadas);
  const paginacao = usePaginacao();
  const tamanho = useTamanhoTabela();

  useEffect(() => { if (open) { setMarcados(ativos.map(a => a.idAtivo)); setPular(0); setCopias(1); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(CHAVE_ROLO, JSON.stringify(rolo)); } catch { /* sem armazenamento */ } }, [rolo]);
  const ajustar = (parte: Partial<RoloEtiqueta>) => setRolo(r => lerRolo({ ...r, ...parte }));
  useEffect(() => { try { localStorage.setItem(CHAVE_OPCOES, JSON.stringify(opcoes)); } catch { /* sem armazenamento */ } }, [opcoes]);
  // Nome editado fica guardado por bem; voltar ao da ficha apaga a edição
  const editarNome = (a: Ativo, nome: string) => setOpcoes(o => {
    const nomes = { ...(o.nomes || {}) };
    if (nome === limitarNome(a.descricao)) delete nomes[a.idAtivo]; else nomes[a.idAtivo] = nome.slice(0, MAX_NOME_ETIQUETA);
    return { ...o, nomes };
  });

  const escolhidos = useMemo(() => ativos.filter(a => marcados.includes(a.idAtivo)), [ativos, marcados]);
  const etiquetas = useMemo(() => etiquetasDosBens(escolhidos, loja, opcoes), [escolhidos, loja, opcoes]);
  const linhas = useMemo(() => montarLinhas(etiquetas, rolo.colunas, { pular, copias }), [etiquetas, rolo.colunas, pular, copias]);
  const totalEtiquetas = etiquetas.length * copias;

  // Prévia: os pontos exatos que a impressora vai imprimir (até 4 linhas)
  const previas = useMemo(() => (open ? linhas.slice(0, 4).map(l => previaTermica(renderizarLinha(l, rolo, PONTOS_POR_MM), rolo.limiar)) : []),
    [open, linhas, rolo]);

  const baixar = () => {
    if (!linhas.length) { message.warning('Marque pelo menos um bem.'); return; }
    baixarBinario(prnDe(linhas.map(l => renderizarLinha(l, rolo, PONTOS_POR_MM)), rolo), `PATRIMONIO_${Date.now()}.prn`);
    message.success(`Arquivo .PRN gerado: ${totalEtiquetas} etiqueta(s) em ${linhas.length} linha(s). Envie para a térmica.`);
  };
  const baixarTeste = () => {
    baixarBinario(prnDe([renderizarLinhaTeste(rolo, PONTOS_POR_MM)], rolo), 'TESTE_PATRIMONIO.prn');
    message.info('Linha de teste gerada: cada coluna deve sair com a moldura inteira, a 1 mm da borda.');
  };

  const larguraPrevia = `${larguraDaLinha(rolo) * 1.6}mm`;

  return (
    <Modal open={open} onCancel={onFechar} destroyOnHidden width={1120} title="Etiquetas de patrimônio (térmica)"
      footer={<Space>
        <Tooltip title="Imprime uma linha com a moldura de cada coluna, para acertar posição e vão antes de gastar etiquetas">
          <Button onClick={baixarTeste}>Linha de teste</Button>
        </Tooltip>
        <Button onClick={onFechar}>Fechar</Button>
        <Button type="primary" icon={<DownloadOutlined />} disabled={!linhas.length} onClick={baixar}>
          Baixar PRN · {totalEtiquetas} etiqueta(s)
        </Button>
      </Space>}>
      <Row gutter={16}>
        <Col xs={24} md={14}>
          <Table<Ativo> size={tamanho} rowKey="idAtivo" dataSource={ativos} pagination={paginacao}
            rowSelection={{ selectedRowKeys: marcados, onChange: k => setMarcados(k as number[]) }}
            locale={{ emptyText: <Empty description="Nenhum bem na lista (os baixados não entram)." /> }}
            columns={[
              { title: 'Nº', dataIndex: 'numero', width: 95, sorter: ordenarTexto<Ativo>(a => a.numero), defaultSortOrder: 'ascend' },
              { title: 'Bem', dataIndex: 'descricao', ellipsis: true, sorter: ordenarTexto<Ativo>(a => a.descricao) },
              ...(opcoes.mostrarNome ? [{
                title: <Tooltip title={`Nome que sai na etiqueta (até ${MAX_NOME_ETIQUETA} letras). Vem do nome do bem; apague tudo para sair sem nome.`}>Nome na etiqueta</Tooltip>,
                width: 210,
                render: (_: unknown, a: Ativo) => (
                  <Input size="small" maxLength={MAX_NOME_ETIQUETA} showCount value={opcoes.nomes?.[a.idAtivo] ?? limitarNome(a.descricao)}
                    onChange={e => editarNome(a, e.target.value)} />
                ),
              }] : []),
              {
                title: <Tooltip title="Quantidade do bem: com &quot;uma etiqueta por unidade&quot;, sai uma etiqueta para cada (1/N)">Qtd</Tooltip>,
                width: 60, align: 'right' as const, sorter: ordenarNumero<Ativo>(a => a.quantidade), render: (_: unknown, a: Ativo) => unidadesDoBem(a),
              },
              { title: 'Proprietário', width: 110, ellipsis: true, sorter: ordenarTexto<Ativo>(a => a.proprietario), render: (_: unknown, a: Ativo) => a.proprietario || '—' },
            ]} />
        </Col>
        <Col xs={24} md={10}>
          <Space wrap style={{ marginBottom: 8 }}>
            <span><Switch size="small" checked={opcoes.mostrarNome} onChange={v => setOpcoes(o => ({ ...o, mostrarNome: v }))} />
              <Text style={{ fontSize: 12 }}> Nome do bem</Text></span>
            <Tooltip title="Bem com quantidade (ex.: 30 caixas bin) sai em uma etiqueta para cada, numeradas 1/30, 2/30…">
              <span><Switch size="small" checked={opcoes.porUnidade} onChange={v => setOpcoes(o => ({ ...o, porUnidade: v }))} />
                <Text style={{ fontSize: 12 }}> Uma etiqueta por unidade</Text></span>
            </Tooltip>
          </Space>
          <Space wrap style={{ marginBottom: 10 }}>
            <Tooltip title="Se a primeira linha do rolo já foi usada pela metade, comece na coluna 2">
              <span><Text style={{ fontSize: 12 }}>Começar na </Text>
                <Segmented size="small" value={pular} onChange={v => setPular(Number(v))}
                  options={Array.from({ length: rolo.colunas }, (_, i) => ({ value: i, label: `coluna ${i + 1}` }))} /></span>
            </Tooltip>
            <span><Text style={{ fontSize: 12 }}>Cópias de cada </Text>
              <CampoNumero size="small" min={1} max={10} step={1} value={copias} onChange={v => setCopias(Math.max(1, Math.round(Number(v) || 1)))} style={{ width: 60 }} /></span>
          </Space>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            Prévia da térmica{linhas.length > 4 ? ` (4 de ${linhas.length} linhas)` : ''}
          </Text>
          <div style={{ background: '#e9e4d8', padding: 8, borderRadius: 6, minHeight: 60 }}>
            {previas.length
              ? previas.map((src, i) => <img key={i} src={src} alt={`Linha ${i + 1}`}
                style={{ display: 'block', width: larguraPrevia, maxWidth: '100%', marginBottom: 6, imageRendering: 'pixelated', background: '#fff' }} />)
              : <Text type="secondary">Marque os bens na lista.</Text>}
          </div>
          {!loja && <Alert type="info" showIcon style={{ marginTop: 8 }}
            message="Bem sem proprietário sai sem o nome embaixo: cadastre o nome da loja em Configurações › Empresa." />}
        </Col>
      </Row>
      <Collapse size="small" style={{ marginTop: 12 }} items={[{
        key: 'rolo',
        label: `Rolo e impressora · ${rolo.colunas} coluna(s) de ${rolo.larguraMm} × ${rolo.alturaMm} mm, vão de ${rolo.vaoColunasMm} mm`,
        children: <>
          <Row gutter={[12, 8]}>
            <Ajuste rotulo="Largura da etiqueta (mm)">
              <CampoNumero size="small" min={10} max={104} step={0.5} value={rolo.larguraMm} onChange={v => ajustar({ larguraMm: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Altura da etiqueta (mm)">
              <CampoNumero size="small" min={8} max={100} step={0.5} value={rolo.alturaMm} onChange={v => ajustar({ alturaMm: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Colunas no rolo">
              <CampoNumero size="small" min={1} max={4} step={1} value={rolo.colunas} onChange={v => { ajustar({ colunas: Number(v) }); setPular(0); }} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Vão entre colunas (mm)" dica="Espaço entre uma etiqueta e a do lado">
              <CampoNumero size="small" min={0} max={20} step={0.1} value={rolo.vaoColunasMm} onChange={v => ajustar({ vaoColunasMm: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Espaço entre linhas (mm)" dica="Vão entre uma fileira de etiquetas e a próxima (o sensor da impressora lê esse vão)">
              <CampoNumero size="small" min={0} max={10} step={0.5} value={rolo.espacoMm} onChange={v => ajustar({ espacoMm: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Posição horizontal (mm)" dica="+ direita / − esquerda">
              <CampoNumero size="small" min={-20} max={20} step={0.5} value={rolo.deslocXmm} onChange={v => ajustar({ deslocXmm: Number(v) || 0 })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Posição vertical (mm)" dica="+ para baixo / − para cima">
              <CampoNumero size="small" min={-20} max={20} step={0.5} value={rolo.deslocYmm} onChange={v => ajustar({ deslocYmm: Number(v) || 0 })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Escurecimento (0 a 15)">
              <CampoNumero size="small" min={0} max={15} step={1} value={rolo.escurecimento} onChange={v => ajustar({ escurecimento: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Velocidade (1 a 6)" dica="Mais devagar = código de barras mais nítido">
              <CampoNumero size="small" min={1} max={6} step={1} value={rolo.velocidade} onChange={v => ajustar({ velocidade: Number(v) })} style={{ width: '100%' }} /></Ajuste>
            <Ajuste rotulo="Girar 180°" dica="Depende de como o rolo sai da impressora">
              <Switch size="small" checked={rolo.girar180} onChange={v => ajustar({ girar180: v })} /></Ajuste>
          </Row>
          <Button size="small" icon={<UndoOutlined />} style={{ marginTop: 10 }} onClick={() => setRolo(ROLO_PADRAO)}>Voltar ao padrão (2 × 39 × 19,5 mm)</Button>
        </>,
      }]} />
    </Modal>
  );
};
