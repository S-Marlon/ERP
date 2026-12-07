// Preferências das tabelas (Configurações › Preferências do Sistema): onde fica a paginação, total, troca do número de
// itens por página e tabela compacta. Vale para as telas que usam usePaginacao (shared/core/tabelas); as outras passam
// a usar conforme forem atualizadas (checklist de conformidade: TABELA_PAGINACAO_DO_SISTEMA).
import React from 'react';
import { Card, Col, Form, Radio, Row, Switch, Table, Typography, message } from 'antd';
import { useConfiguracoes } from '../../shared/core/configuracoes/ConfiguracoesContext';
import { PosicaoPaginacao, PreferenciasTabelas as Prefs } from '../../shared/core/configuracoes/configuracoes';
import { POSICOES_PAGINACAO } from '../../shared/core/tabelas/tabelas';
import { usePaginacao, useTamanhoTabela } from '../../shared/core/tabelas/usePaginacao';

const { Text } = Typography;

// Prévia: 25 linhas numeradas, 10 por página, só para ver onde a paginação aparece
const PREVIA = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, linha: `Linha ${i + 1}` }));

export const PreferenciasTabelas: React.FC = () => {
  const { config, salvar } = useConfiguracoes();
  const t = config.tabelas;
  const paginacao = usePaginacao({ itensPorPagina: 10 });
  const tamanho = useTamanhoTabela();
  const mudar = (parte: Partial<Prefs>) => { salvar('tabelas', { ...t, ...parte }); message.success('Preferência das tabelas salva.'); };

  return (
    <Card title="Tabelas" style={{ marginTop: 14 }}>
      <Row gutter={24}>
        <Col xs={24} md={12}>
          <Form layout="vertical">
            <Form.Item label="Paginação">
              <Radio.Group value={t.posicaoPaginacao} onChange={e => mudar({ posicaoPaginacao: e.target.value as PosicaoPaginacao })} optionType="button" buttonStyle="solid"
                options={(Object.keys(POSICOES_PAGINACAO) as PosicaoPaginacao[]).map(p => ({ value: p, label: POSICOES_PAGINACAO[p] }))} />
            </Form.Item>
            <Form.Item label='Mostrar o total ("1–50 de 312")' style={{ marginBottom: 8 }}>
              <Switch checked={t.mostrarTotal} onChange={v => mudar({ mostrarTotal: v })} />
            </Form.Item>
            <Form.Item label="Deixar trocar o número de itens por página na tabela" style={{ marginBottom: 8 }}>
              <Switch checked={t.trocarItensPorPagina} onChange={v => mudar({ trocarItensPorPagina: v })} />
            </Form.Item>
            <Form.Item label="Esconder a paginação quando cabe tudo numa página" style={{ marginBottom: 8 }}>
              <Switch checked={t.esconderComUmaPagina} onChange={v => mudar({ esconderComUmaPagina: v })} />
            </Form.Item>
            <Form.Item label="Tabela compacta (mais linhas na tela)" style={{ marginBottom: 8 }}>
              <Switch checked={t.compacta} onChange={v => mudar({ compacta: v })} />
            </Form.Item>
          </Form>
          <Text type="secondary" style={{ fontSize: 12 }}>
            O número de itens por página é o de cima ("Itens por página nas listas"). Vale para as tabelas que já seguem o padrão;
            as outras passam a seguir conforme forem atualizadas.
          </Text>
        </Col>
        <Col xs={24} md={12}>
          <Text type="secondary" style={{ fontSize: 12 }}>Prévia (10 por página)</Text>
          <Table size={tamanho} rowKey="id" dataSource={PREVIA} pagination={paginacao}
            columns={[{ title: 'Linha', dataIndex: 'linha', sorter: (a, b) => a.id - b.id }]} />
        </Col>
      </Row>
    </Card>
  );
};
