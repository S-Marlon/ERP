// Fila de notas da Entrada de NF: as notas escolhidas/arrastadas juntas, a situação de cada uma na Staging e os
// atalhos (abrir, próxima, registrar todas como rascunho). Regras em filaNotas.ts.
import React from 'react';
import { Button, Card, Popconfirm, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { CloseOutlined, ReloadOutlined, RightOutlined, SaveOutlined, SettingOutlined } from '@ant-design/icons';
import { finalizada, NotaNaFila, SituacaoFila } from './filaNotas';
import { PredefinicoesFila, resumoPredefinicoes } from './predefinicoes';
import { ordenarData, ordenarNumero, ordenarTexto } from '../../../../shared/core/tabelas/tabelas';

const { Text } = Typography;

const SITUACAO: Record<SituacaoFila, { rotulo: string; cor: string; ajuda: string }> = {
  NOVA: { rotulo: 'Não aberta', cor: 'default', ajuda: 'Ainda não foi aberta: não está na Staging.' },
  EM_CONFERENCIA: { rotulo: 'Rascunho', cor: 'blue', ajuda: 'Salva na Staging: dá para continuar depois por aqui ou em Notas de entrada.' },
  IMPORTADO: { rotulo: 'Aprovada', cor: 'green', ajuda: 'Entrada aprovada: estoque lançado.' },
  DESCARTADO: { rotulo: 'Descartada', cor: 'red', ajuda: 'Nota descartada na Staging.' },
};
const brl = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const dataBr = (s: string | null) => (s ? s.split('-').reverse().join('/') : '—');

export const ListaFilaNotas: React.FC<{
  fila: NotaNaFila[]; chaveAtual: string | null; ocupado: boolean;
  onAbrir: (chave: string) => void; onTirar: (chave: string) => void; onProxima: () => void;
  onRegistrarTodas: () => void; onLimparConcluidas: () => void; onLimpar: () => void; onAtualizar: () => void;
  predefinicoes: PredefinicoesFila; onPredefinicoes: () => void;
}> = ({ fila, chaveAtual, ocupado, onAbrir, onTirar, onProxima, onRegistrarTodas, onLimparConcluidas, onLimpar, onAtualizar, predefinicoes, onPredefinicoes }) => {
  const feitas = fila.filter(finalizada).length;
  const naoAbertas = fila.filter(n => n.situacao === 'NOVA').length;
  const pendentes = fila.filter(n => !finalizada(n) && n.chave !== chaveAtual).length;
  return (
    <Card size="small" style={{ marginBottom: 6 }} styles={{ body: { padding: 0 } }}
      title={<Space wrap>
        <Text strong>Fila de notas</Text>
        <Tag>{fila.length} nota(s)</Tag>
        <Tag color="green">{feitas} aprovada(s)/descartada(s)</Tag>
        {naoAbertas > 0 && <Tag color="orange">{naoAbertas} não aberta(s)</Tag>}
        {resumoPredefinicoes(predefinicoes).map(t => <Tag key={t} color="purple">{t}</Tag>)}
      </Space>}
      extra={<Space wrap size={4}>
        <Tooltip title="Definir para toda a fila: itens para o patrimônio ou almoxarifado (entrada rápida) e como cadastrar fornecedor novo (ex.: e-commerce)">
          <Button size="small" icon={<SettingOutlined />} disabled={ocupado} onClick={onPredefinicoes}>Pré-definições</Button>
        </Tooltip>
        <Button size="small" type="primary" icon={<RightOutlined />} disabled={ocupado || !pendentes} onClick={onProxima}>Próxima nota</Button>
        <Tooltip title="Abre e salva como rascunho na Staging as notas ainda não abertas (com o reconhecimento automático dos itens). Depois é só conferir cada uma.">
          <Button size="small" icon={<SaveOutlined />} disabled={ocupado || !naoAbertas} onClick={onRegistrarTodas}>Registrar todas como rascunho</Button>
        </Tooltip>
        <Tooltip title="Conferir de novo a situação de cada nota na Staging"><Button size="small" icon={<ReloadOutlined />} disabled={ocupado} onClick={onAtualizar} /></Tooltip>
        {feitas > 0 && <Button size="small" disabled={ocupado} onClick={onLimparConcluidas}>Tirar as concluídas</Button>}
        <Popconfirm title="Tirar todas as notas da fila?" description="As que já foram abertas continuam salvas na Staging (Notas de entrada)." okText="Tirar" cancelText="Voltar" onConfirm={onLimpar}>
          <Button size="small" type="text" danger disabled={ocupado}>Limpar fila</Button>
        </Popconfirm>
      </Space>}>
      <Table<NotaNaFila> size="small" rowKey="chave" dataSource={fila} pagination={false} scroll={{ y: 220 }}
        rowClassName={n => (n.chave === chaveAtual ? 'ant-table-row-selected' : '')}
        columns={[
          { title: 'NF', width: 90, sorter: ordenarNumero<NotaNaFila>(n => n.numero), render: (_, n) => <Text strong={n.chave === chaveAtual}>{n.numero || '—'}</Text> },
          { title: 'Fornecedor', ellipsis: true, sorter: ordenarTexto<NotaNaFila>(n => n.fornecedor || n.arquivo), render: (_, n) => <Tooltip title={n.arquivo}>{n.fornecedor || n.arquivo}</Tooltip> },
          { title: 'Emissão', width: 105, sorter: ordenarData<NotaNaFila>(n => n.emissao), render: (_, n) => dataBr(n.emissao) },
          { title: 'Valor', width: 115, align: 'right', sorter: ordenarNumero<NotaNaFila>(n => n.valor), render: (_, n) => brl(n.valor) },
          {
            title: 'Situação', width: 125, sorter: ordenarTexto<NotaNaFila>(n => (n.chave === chaveAtual ? '0' : SITUACAO[n.situacao].rotulo)), render: (_, n) => n.chave === chaveAtual
              ? <Tag color="processing">Aberta agora</Tag>
              : <Tooltip title={SITUACAO[n.situacao].ajuda}><Tag color={SITUACAO[n.situacao].cor}>{SITUACAO[n.situacao].rotulo}</Tag></Tooltip>,
          },
          {
            title: '', width: 110, render: (_, n) => (
              <Space size={2}>
                {n.chave !== chaveAtual && <Button size="small" type="link" disabled={ocupado} onClick={() => onAbrir(n.chave)}>{finalizada(n) ? 'Ver' : 'Abrir'}</Button>}
                <Tooltip title="Tirar da fila (o que já foi salvo continua na Staging)">
                  <Button size="small" type="text" icon={<CloseOutlined />} disabled={ocupado} onClick={() => onTirar(n.chave)} />
                </Tooltip>
              </Space>
            ),
          },
        ]} />
    </Card>
  );
};

export default ListaFilaNotas;
