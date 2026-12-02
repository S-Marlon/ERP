// Datas reais da obra: início e conclusão de verdade (obra já feita lançada depois, ou data errada). A garantia passa
// a contar da conclusão corrigida. Regras no backend (obras.ts › validarDatasObra).
import React, { useEffect, useState } from 'react';
import { Alert, Col, Modal, Row, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { CampoData } from '../../../shared/formularios/CamposNumero';
import { Obra, obrasApi } from './obrasApi';

const { Text } = Typography;

export const DatasObraModal: React.FC<{ obra: Obra | null; onFechar: () => void; onSalvo: (o: Obra) => void }> = ({ obra, onFechar, onSalvo }) => {
  const [inicio, setInicio] = useState<string | null>(null);
  const [termino, setTermino] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (obra) { setInicio(obra.dataInicio); setTermino(obra.dataTermino); } }, [obra]);
  if (!obra) return null;
  const concluida = obra.situacao === 'CONCLUIDA';

  const salvar = async () => {
    setSalvando(true);
    try {
      onSalvo(await obrasApi.salvarDatas(obra.idObra, { dataInicio: inicio, dataTermino: concluida ? termino : null }));
      message.success('Datas da obra salvas.');
      onFechar();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar as datas.'); } finally { setSalvando(false); }
  };
  const campo = (valor: string | null, mudar: (v: string | null) => void) => (
    <CampoData style={{ width: '100%' }} value={valor ? dayjs(valor) : null} disabledDate={d => d.isAfter(dayjs(), 'day')}
      onChange={v => mudar(v && !Array.isArray(v) ? v.format('YYYY-MM-DD') : null)} />
  );

  return (
    <Modal open title="Datas reais da obra" okText="Salvar" cancelText="Voltar" confirmLoading={salvando} onOk={salvar} onCancel={onFechar} destroyOnHidden width={460}>
      <Text type="secondary">
        Para a obra já feita lançada depois (ou data errada): o início e a conclusão de quando o serviço aconteceu.
        {concluida ? ' A garantia passa a contar da conclusão.' : ''}
      </Text>
      <Row gutter={12} style={{ marginTop: 12 }}>
        <Col span={12}><Text>Início</Text>{campo(inicio, setInicio)}</Col>
        {concluida && <Col span={12}><Text>Conclusão</Text>{campo(termino, setTermino)}</Col>}
      </Row>
      {!concluida && <Alert style={{ marginTop: 12 }} type="info" showIcon message="A conclusão entra quando a obra for concluída." />}
    </Modal>
  );
};

export default DatasObraModal;
