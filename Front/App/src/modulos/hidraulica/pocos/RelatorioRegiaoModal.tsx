// Mapa dos poços › relatório da análise do raio para mandar por WhatsApp. O texto é montado em textoRelatorioRegiao
// (mapaRegional.ts) com o bairro/cidade do ponto (endereço pelo GPS, sem a rua) e o nome da empresa; dá para mexer no
// texto antes de copiar ou abrir o WhatsApp (que pergunta para quem mandar).
import React, { useEffect, useState } from 'react';
import { Button, Input, Modal, Space, Typography, message } from 'antd';
import { CopyOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { AnaliseRegiao, gpsApi, processoApi } from './obrasApi';
import { localDoEndereco, textoRelatorioRegiao } from './mapaRegional';
import { linkWhatsapp } from '../../../shared/utils/whatsapp';

const { Text } = Typography;

const RelatorioRegiaoModal: React.FC<{ analise: AnaliseRegiao | null; open: boolean; onFechar: () => void }> = ({ analise, open, onFechar }) => {
  const [texto, setTexto] = useState('');
  const [montando, setMontando] = useState(false);

  useEffect(() => {
    if (!open || !analise) return;
    let vivo = true;
    setMontando(true);
    // o nome do lugar e o da empresa são enfeite: se não vierem, o relatório sai com a coordenada e sem assinatura
    Promise.all([
      gpsApi.endereco(analise.latitude, analise.longitude).then(r => localDoEndereco(r.endereco)).catch(() => null),
      processoApi.config().then(c => c.empresaNome || null).catch(() => null),
    ]).then(([local, empresa]) => { if (vivo) setTexto(textoRelatorioRegiao({ analise, local, empresa })); })
      .finally(() => { if (vivo) setMontando(false); });
    return () => { vivo = false; };
  }, [open, analise]);

  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); message.success('Relatório copiado: é só colar na conversa.'); }
    catch { message.error('Não deu para copiar: selecione o texto e copie com Ctrl+C.'); }
  };

  return (
    <Modal open={open} onCancel={onFechar} title="Relatório da região" width={560} destroyOnHidden
      footer={<Space>
        <Button icon={<CopyOutlined />} disabled={!texto || montando} onClick={copiar}>Copiar</Button>
        <Button type="primary" icon={<WhatsAppOutlined />} disabled={!texto || montando} href={linkWhatsapp('', texto)} target="_blank" rel="noreferrer">WhatsApp</Button>
        <Button onClick={onFechar}>Fechar</Button>
      </Space>}>
      <Space direction="vertical" size={6} style={{ width: '100%' }}>
        <Text type="secondary">Confira e ajuste o texto antes de mandar. No WhatsApp, *texto* sai em negrito e _texto_ em itálico.</Text>
        <Input.TextArea value={montando ? 'Montando o relatório…' : texto} onChange={e => setTexto(e.target.value)} disabled={montando}
          autoSize={{ minRows: 12, maxRows: 22 }} style={{ fontFamily: 'inherit' }} />
      </Space>
    </Modal>
  );
};

export default RelatorioRegiaoModal;
