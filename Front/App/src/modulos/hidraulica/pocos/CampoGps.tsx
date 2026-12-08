// Campo de localização (GPS) do poço: cola a coordenada do jeito que vier (decimal, graus/minutos/segundos ou link
// do Google Maps) e confere no mapinha, ou clica no mapa no lugar do poço. Grava sempre "-23.139081, -46.557203".
// Serve no Form (value/onChange) e solto.
import React, { Suspense, lazy, useState } from 'react';
import { Flex, Input, Segmented, Typography } from 'antd';
import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { lerGpsTexto, textoGps } from './mapaRegional';

const { Text } = Typography;
const MapaGps = lazy(() => import('./MapaGps'));

export const CampoGps: React.FC<{ value?: string | null; onChange?: (v: string | null) => void; altura?: number }> = ({ value, onChange, altura = 220 }) => {
  const [satelite, setSatelite] = useState(true);
  const texto = value || '';
  const ponto = lerGpsTexto(texto);
  return (
    <div>
      <Input value={texto} allowClear
        placeholder={`Cole do Google Maps: -23.139081, -46.557203 ou 23°08'20.7"S 46°33'25.9"W`}
        onChange={e => onChange?.(e.target.value || null)}
        // ao sair do campo, fica no formato gravado (o que foi entendido)
        onBlur={() => { if (ponto && texto !== textoGps(ponto)) onChange?.(textoGps(ponto)); }} />
      <Flex justify="space-between" align="center" gap={8} style={{ margin: '4px 0 6px' }}>
        {!texto.trim()
          ? <Text type="secondary" style={{ fontSize: 12 }}>Ou clique no mapa no lugar do poço.</Text>
          : ponto
            ? <Text type="success" style={{ fontSize: 12 }}><CheckCircleOutlined /> Entendido: {textoGps(ponto)} (confira o ponto no mapa)</Text>
            : <Text type="danger" style={{ fontSize: 12 }}><WarningOutlined /> Não deu para ler a coordenada. Cole como aparece no Google Maps ou clique no mapa.</Text>}
        <Segmented size="small" value={satelite ? 'SAT' : 'MAPA'} onChange={v => setSatelite(v === 'SAT')}
          options={[{ value: 'SAT', label: 'Satélite' }, { value: 'MAPA', label: 'Mapa' }]} />
      </Flex>
      <Suspense fallback={<div style={{ height: altura, borderRadius: 8, background: '#f2f4f7' }} />}>
        <MapaGps ponto={ponto} satelite={satelite} altura={altura} onPonto={p => onChange?.(textoGps(p))} />
      </Suspense>
    </div>
  );
};
