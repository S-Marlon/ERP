// Campo de localização (GPS) do poço: cola a coordenada do jeito que vier (decimal, graus/minutos/segundos ou link
// do Google Maps) e confere no mapinha, ou clica no mapa no lugar do poço. Grava sempre "-23.139081, -46.557203".
// Com onEndereco, mostra o endereço perto do ponto ("Perto de: …") e o botão "usar", que preenche o que está vazio.
// Serve no Form (value/onChange) e solto.
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Button, Flex, Input, Segmented, Typography } from 'antd';
import { CheckCircleOutlined, EnvironmentOutlined, LoadingOutlined, WarningOutlined } from '@ant-design/icons';
import { lerGpsTexto, textoGps } from './mapaRegional';
import { EnderecoGps, gpsApi } from './obrasApi';

const { Text } = Typography;
const MapaGps = lazy(() => import('./MapaGps'));

export const CampoGps: React.FC<{
  value?: string | null; onChange?: (v: string | null) => void; altura?: number;
  /** Recebe o endereço achado pelo ponto quando o operador clica em "usar" (preencher só o que está vazio). */
  onEndereco?: (e: EnderecoGps) => void;
}> = ({ value, onChange, altura = 220, onEndereco }) => {
  const [satelite, setSatelite] = useState(true);
  const texto = value || '';
  const ponto = lerGpsTexto(texto);
  // endereço perto do ponto: consulta um pouco depois de parar de mexer (o servidor guarda as respostas)
  const chave = ponto ? textoGps(ponto) : '';
  const [perto, setPerto] = useState<{ chave: string; estado: 'BUSCANDO' | 'ACHOU' | 'NADA' | 'ERRO'; e?: EnderecoGps; erro?: string } | null>(null);
  useEffect(() => {
    if (!onEndereco || !ponto) { setPerto(null); return; }
    let vale = true;
    setPerto({ chave, estado: 'BUSCANDO' });
    const t = setTimeout(() => {
      gpsApi.endereco(ponto.latitude, ponto.longitude)
        .then(r => { if (vale) setPerto(r.endereco ? { chave, estado: 'ACHOU', e: r.endereco } : { chave, estado: 'NADA' }); })
        .catch(e => { if (vale) setPerto({ chave, estado: 'ERRO', erro: e instanceof Error ? e.message : 'Erro ao buscar o endereço pelo GPS.' }); });
    }, 700);
    return () => { vale = false; clearTimeout(t); };
  }, [chave, !!onEndereco]); // eslint-disable-line react-hooks/exhaustive-deps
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
      {perto && perto.chave === chave && (
        <div style={{ fontSize: 12, margin: '0 0 6px' }}>
          {perto.estado === 'BUSCANDO' && <Text type="secondary"><LoadingOutlined /> procurando o endereço deste ponto…</Text>}
          {perto.estado === 'NADA' && <Text type="secondary">Sem endereço conhecido neste ponto: preencha à mão.</Text>}
          {perto.estado === 'ERRO' && <Text type="secondary">{perto.erro}</Text>}
          {perto.estado === 'ACHOU' && perto.e && (
            <Flex align="center" gap={6} wrap>
              <Text><EnvironmentOutlined /> Perto de: <b>{perto.e.descricao}</b></Text>
              {perto.e.cepAproximado && <Text type="warning">(CEP pela rua: confira)</Text>}
              <Button size="small" type="link" style={{ padding: 0 }} onClick={() => onEndereco?.(perto.e!)}>usar (preenche o que está vazio)</Button>
            </Flex>
          )}
        </div>
      )}
      <Suspense fallback={<div style={{ height: altura, borderRadius: 8, background: '#f2f4f7' }} />}>
        <MapaGps ponto={ponto} satelite={satelite} altura={altura} onPonto={p => onChange?.(textoGps(p))} />
      </Suspense>
    </div>
  );
};
