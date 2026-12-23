// Configurações › Backup do banco. O backup roda no computador onde o backend está ligado (hoje o notebook, que não
// fica sempre ligado): "Fazer backup agora" copia o banco inteiro e as fotos novas para a pasta de backups dele. A
// Central de Notificações lembra quando o último backup passar de 7 dias. Guarda 6 meses.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Descriptions, Space, Table, Typography, message } from 'antd';
import { CloudDownloadOutlined, FolderOpenOutlined, ReloadOutlined } from '@ant-design/icons';
import { usePaginacao, useTamanhoTabela } from '../../../shared/core/tabelas/usePaginacao';
import { backupApi, ResultadoBackup, SituacaoBackup } from './backupApi';

const { Text, Paragraph } = Typography;
const erro = (e: unknown) => message.error(e instanceof Error ? e.message : 'Erro.');

const BackupBanco: React.FC = () => {
  const [s, setS] = useState<SituacaoBackup | null>(null);
  const [fazendo, setFazendo] = useState(false);
  const [resultado, setResultado] = useState<ResultadoBackup | null>(null);
  const paginacao = usePaginacao({ itensPorPagina: 10 });
  const tamanho = useTamanhoTabela();
  const carregar = useCallback(() => backupApi.situacao().then(setS).catch(erro), []);
  useEffect(() => { carregar(); }, [carregar]);

  const fazer = async () => {
    setFazendo(true);
    setResultado(null);
    try {
      const r = await backupApi.fazer();
      setResultado(r);
      message.success(`Backup feito em ${r.segundos} s: ${r.arquivo} (${r.tamanho}).`);
      carregar();
    } catch (e) { erro(e); } finally { setFazendo(false); }
  };
  const abrir = () => backupApi.abrirPasta().catch(erro);

  if (!s) return <Card loading />;
  const atrasado = !s.ultimo || s.ultimo.dias >= s.diasAviso;
  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {!s.registroNoBanco && (
        <Alert type="warning" showIcon message="Falta rodar o script da tabela sistema_backups"
          description="O backup funciona, mas sem a tabela o aviso de backup atrasado só enxerga os arquivos deste computador." />
      )}
      <Card size="small" title="Último backup"
        extra={<Button icon={<ReloadOutlined />} onClick={carregar}>Atualizar</Button>}>
        {s.ultimo ? (
          <Descriptions size="small" column={{ xs: 1, md: 2 }} items={[
            { key: 'q', label: 'Quando', children: <Text strong type={atrasado ? 'danger' : undefined}>{s.ultimo.quando} · {s.ultimo.dias === 0 ? 'hoje' : `há ${s.ultimo.dias} dia${s.ultimo.dias === 1 ? '' : 's'}`}</Text> },
            { key: 't', label: 'Tamanho', children: s.ultimo.tamanho },
            { key: 'c', label: 'Computador', children: s.ultimo.computador },
            { key: 'o', label: 'Quem fez', children: s.ultimo.operador || '—' },
          ]} />
        ) : <Text type="danger" strong>Nenhum backup feito ainda.</Text>}
        {atrasado && <Alert style={{ marginTop: 8 }} type={s.ultimo ? 'warning' : 'error'} showIcon
          message={s.ultimo ? `Passou de ${s.diasAviso} dias sem backup.` : 'Faça o primeiro backup.'} />}
      </Card>

      <Card size="small" title={`Fazer backup neste computador (${s.computador})`}>
        <Paragraph style={{ marginBottom: 8 }}>
          Copia o banco inteiro (todas as tabelas, views e triggers) para um arquivo <Text code>.sql.gz</Text> e as fotos novas dos
          itens. Leva poucos segundos. Os arquivos com mais de {Math.round(s.diasGuardados / 30)} meses são apagados sozinhos
          (os 3 mais novos ficam sempre).
        </Paragraph>
        <Space wrap>
          <Button type="primary" size="large" icon={<CloudDownloadOutlined />} loading={fazendo || s.emAndamento} onClick={fazer}>Fazer backup agora</Button>
          <Button icon={<FolderOpenOutlined />} onClick={abrir}>Abrir a pasta</Button>
        </Space>
        <div style={{ marginTop: 8 }}><Text type="secondary">Pasta: </Text><Text copyable>{s.pasta}</Text></div>
        {resultado && (
          <Alert style={{ marginTop: 10 }} type={resultado.avisos.length ? 'warning' : 'success'} showIcon
            message={`${resultado.arquivo} · ${resultado.tamanho} · ${resultado.tabelas} tabelas, ${resultado.linhas.toLocaleString('pt-BR')} linhas, ${resultado.views} views, ${resultado.triggers} triggers · ${resultado.fotosCopiadas} foto(s) nova(s) copiada(s)${resultado.apagados ? ` · ${resultado.apagados} backup(s) antigo(s) apagado(s)` : ''}`}
            description={resultado.avisos.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{resultado.avisos.map(a => <li key={a}>{a}</li>)}</ul> : undefined} />
        )}
      </Card>

      <Card size="small" title={`Backups guardados neste computador (${s.arquivos.length})`}>
        <Table size={tamanho} rowKey="nome" dataSource={s.arquivos} pagination={paginacao}
          locale={{ emptyText: 'Nenhum backup nesta pasta.' }}
          columns={[
            { title: 'Arquivo', dataIndex: 'nome' },
            { title: 'Quando', dataIndex: 'quando', width: 170 },
            { title: 'Tamanho', dataIndex: 'tamanho', width: 110, align: 'right' },
          ]} />
      </Card>

      <Card size="small" title="Como restaurar (e testar o backup)">
        <ol style={{ margin: 0, paddingLeft: 18 }}>
          <li>No cPanel da HostGator, crie um banco <b>novo e vazio</b> para o teste (nunca importe por cima do banco do sistema sem querer voltar tudo).</li>
          <li>No phpMyAdmin, abra esse banco novo › <b>Importar</b> › escolha o arquivo <Text code>.sql.gz</Text> (não precisa descompactar).</li>
          <li>Confira se as tabelas e os dados vieram. Depois, apague o banco de teste.</li>
        </ol>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Para voltar o sistema de verdade, o mesmo arquivo é importado no banco do sistema: ele apaga e recria todas as tabelas
          com os dados do dia do backup. As fotos ficam na pasta <Text code>fotos</Text> dentro da pasta de backups.
        </Text>
      </Card>
    </Space>
  );
};

export default BackupBanco;
