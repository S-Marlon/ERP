// Armazenagem › janela das etiquetas das gavetas (folha A4 de adesivo). Escolhe a folha (modelo Pimaco ou
// personalizada), as linhas do móvel, quantas etiquetas pular da folha começada e o ajuste fino de posição; a folha
// e o ajuste ficam guardados neste computador. "Imprimir teste" sai só com os contornos para conferir a posição.
import React, { useMemo, useState } from 'react';
import { Alert, Button, Col, Modal, Row, Select, Space, Typography } from 'antd';
import { BorderOutlined, PrinterOutlined } from '@ant-design/icons';
import { CampoNumero } from '../../../shared/formularios/CamposNumero';
import { imprimirHtml } from '../../../shared/core/impressao/saida';
import type { Gaveta } from './armazenagemApi';
import {
  etiquetasDasGavetas, FOLHA_PERSONALIZADA, FolhaEtiquetas, folhasNecessarias, htmlEtiquetasGavetas, htmlTesteFolha, MODELOS_FOLHA, problemaDaFolha,
} from './etiquetasGavetas';

const { Text } = Typography;
const CHAVE = 'armazenagem.etiquetas.folha';

interface Preferencias { modelo: string; personalizada: FolhaEtiquetas; deslocXmm: number; deslocYmm: number }
const PADRAO: Preferencias = { modelo: MODELOS_FOLHA[0].id, personalizada: { ...MODELOS_FOLHA[0] }, deslocXmm: 0, deslocYmm: 0 };
const lerPreferencias = (): Preferencias => {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { return PADRAO; }
};

const CAMPOS_FOLHA: Array<{ chave: keyof FolhaEtiquetas; rotulo: string; inteiro?: boolean }> = [
  { chave: 'larguraMm', rotulo: 'Largura (mm)' }, { chave: 'alturaMm', rotulo: 'Altura (mm)' },
  { chave: 'colunas', rotulo: 'Colunas', inteiro: true }, { chave: 'linhas', rotulo: 'Linhas', inteiro: true },
  { chave: 'margemTopoMm', rotulo: 'Margem de cima (mm)' }, { chave: 'margemEsquerdaMm', rotulo: 'Margem da esquerda (mm)' },
  { chave: 'passoHorizontalMm', rotulo: 'Passo na linha (mm)' }, { chave: 'passoVerticalMm', rotulo: 'Passo na coluna (mm)' },
];

const Rotulo: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ fontSize: 12, marginBottom: 2 }}>{children}</div>;

export const EtiquetasGavetasModal: React.FC<{ aberto: boolean; onFechar: () => void; nomeMovel: string; tipoMovel: string; gavetas: Gaveta[] }> = ({ aberto, onFechar, nomeMovel, tipoMovel, gavetas }) => {
  const [pref, setPref] = useState<Preferencias>(lerPreferencias);
  const [linhas, setLinhas] = useState<number[]>([]);
  const [pular, setPular] = useState(0);
  const mudar = (p: Partial<Preferencias>) => setPref(atual => {
    const nova = { ...atual, ...p };
    localStorage.setItem(CHAVE, JSON.stringify(nova));
    return nova;
  });
  const folha: FolhaEtiquetas = pref.modelo === FOLHA_PERSONALIZADA ? pref.personalizada : (MODELOS_FOLHA.find(m => m.id === pref.modelo) ?? MODELOS_FOLHA[0]);
  const problema = problemaDaFolha(folha);
  const porFolha = folha.colunas * folha.linhas;
  const linhasDoMovel = useMemo(() => [...new Set(gavetas.filter(g => g.situacao === 'ITEM').map(g => g.linha))].sort((a, b) => a - b), [gavetas]);
  const etiquetas = useMemo(() => etiquetasDasGavetas(linhas.length ? gavetas.filter(g => linhas.includes(g.linha)) : gavetas, tipoMovel), [gavetas, linhas, tipoMovel]);
  const pularValido = Math.max(0, Math.min(porFolha - 1, pular || 0));
  const folhas = folhasNecessarias(etiquetas.length, folha, pularValido);
  const desloc = { deslocXmm: pref.deslocXmm, deslocYmm: pref.deslocYmm };
  const nivel = tipoMovel === 'ESTANTE' ? 'Linha' : 'Nível';

  return (
    <Modal open={aberto} onCancel={onFechar} destroyOnHidden width={620} title={`Etiquetas das gavetas — ${nomeMovel}`}
      footer={<Space>
        <Button icon={<BorderOutlined />} disabled={!!problema} onClick={() => void imprimirHtml(htmlTesteFolha(folha, desloc))}>Imprimir teste</Button>
        <Button type="primary" icon={<PrinterOutlined />} disabled={!!problema || !etiquetas.length}
          onClick={() => void imprimirHtml(htmlEtiquetasGavetas(etiquetas, folha, { ...desloc, pular: pularValido, titulo: `Etiquetas — ${nomeMovel}` }))}>
          Imprimir {etiquetas.length} etiqueta{etiquetas.length === 1 ? '' : 's'}
        </Button>
      </Space>}>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <div>
          <Rotulo>Folha de etiquetas</Rotulo>
          <Select style={{ width: '100%' }} value={pref.modelo} onChange={v => mudar({ modelo: v })}
            options={[...MODELOS_FOLHA.map(m => ({ value: m.id, label: m.nome })), { value: FOLHA_PERSONALIZADA, label: 'Personalizada (medir a folha)' }]} />
        </div>
        {pref.modelo === FOLHA_PERSONALIZADA && (
          <Row gutter={[8, 8]}>
            {CAMPOS_FOLHA.map(c => (
              <Col span={6} key={c.chave}>
                <Rotulo>{c.rotulo}</Rotulo>
                <CampoNumero style={{ width: '100%' }} min={0} max={300} precision={c.inteiro ? 0 : 2} value={pref.personalizada[c.chave]}
                  onChange={v => mudar({ personalizada: { ...pref.personalizada, [c.chave]: Number(v) || 0 } })} />
              </Col>
            ))}
            <Col span={24}><Text type="secondary" style={{ fontSize: 12 }}>Passo = da borda de uma etiqueta até a mesma borda da vizinha (a etiqueta mais o espaço entre elas).</Text></Col>
          </Row>
        )}
        {problema && <Alert type="error" showIcon message={problema} />}
        <div>
          <Rotulo>{nivel}s do móvel</Rotulo>
          <Select mode="multiple" allowClear style={{ width: '100%' }} placeholder={`Todas (${linhasDoMovel.length})`} value={linhas} onChange={setLinhas}
            options={linhasDoMovel.map(l => ({ value: l, label: `${nivel} ${l}` }))} />
        </div>
        <Row gutter={8}>
          <Col span={8}>
            <Rotulo>Pular (já usadas na folha)</Rotulo>
            <CampoNumero style={{ width: '100%' }} min={0} max={porFolha - 1} precision={0} value={pular} onChange={v => setPular(Number(v) || 0)} />
          </Col>
          <Col span={8}>
            <Rotulo>Ajuste → direita (mm)</Rotulo>
            <CampoNumero style={{ width: '100%' }} min={-15} max={15} step={0.5} precision={1} value={pref.deslocXmm} onChange={v => mudar({ deslocXmm: Number(v) || 0 })} />
          </Col>
          <Col span={8}>
            <Rotulo>Ajuste ↓ para baixo (mm)</Rotulo>
            <CampoNumero style={{ width: '100%' }} min={-15} max={15} step={0.5} precision={1} value={pref.deslocYmm} onChange={v => mudar({ deslocYmm: Number(v) || 0 })} />
          </Col>
        </Row>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {etiquetas.length ? `${etiquetas.length} etiqueta(s) em ${folhas} folha(s) de ${porFolha}` : 'Nenhuma gaveta com item nas linhas escolhidas.'}
          {pularValido ? ` · começa na ${pularValido + 1}ª posição da primeira folha (da esquerda para a direita, de cima para baixo)` : ''}.
          {' '}Cada etiqueta: medida, SKU e endereço; as vagas a comprar ficam de fora. Na janela de impressão, use escala 100% (tamanho real) e sem margens.
          {' '}Primeira vez com a folha: imprima o teste em papel comum, ponha por cima da folha de adesivo contra a luz e acerte o ajuste.
        </Text>
      </Space>
    </Modal>
  );
};
