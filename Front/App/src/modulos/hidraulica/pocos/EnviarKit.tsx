// Kit de visita: enviar os documentos em PDF (WhatsApp, e-mail...). Quando o navegador sabe compartilhar arquivos
// (celular, Windows com o WhatsApp instalado) o PDF vai direto pelo compartilhar do sistema; senão baixa o PDF e abre
// a conversa do WhatsApp com a mensagem pronta (o link do WhatsApp não leva arquivo), como no orçamento de vendas.
import React, { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Space, Spin, Typography, message } from 'antd';
import { CopyOutlined, DownloadOutlined, MailOutlined, ShareAltOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { formatarTelefone, linkWhatsapp } from '../../../shared/utils/whatsapp';
import { baixarArquivo, gerarPdfKit, podeCompartilhar } from './pdfKit';
import { mensagemKit, nomeArquivoKit } from './pdfKitRegras';

const { Text } = Typography;

export interface PedidoEnvioKit {
  htmls: string[];
  titulos: string[];
  cliente: string | null;
  telefone: string | null;
  empresa: string | null;
}

/** Gera o PDF e baixa (botão "Baixar PDF"). */
export const baixarPdfKit = async (htmls: string[], titulos: string[], cliente: string | null) => {
  const fim = message.loading('Gerando o PDF...', 0);
  try {
    baixarArquivo(await gerarPdfKit(htmls), nomeArquivoKit(titulos, cliente, new Date()));
  } catch (e) {
    message.error(e instanceof Error ? `Erro ao gerar o PDF: ${e.message}` : 'Erro ao gerar o PDF.');
  } finally {
    fim();
  }
};

export const EnviarKit: React.FC<{ pedido: PedidoEnvioKit | null; onFechar: () => void }> = ({ pedido, onFechar }) => {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [telefone, setTelefone] = useState('');
  const [texto, setTexto] = useState('');

  useEffect(() => {
    setArquivo(null);
    if (!pedido) return;
    setTelefone(formatarTelefone(pedido.telefone || ''));
    setTexto(mensagemKit(pedido.titulos, pedido.cliente, pedido.empresa));
    let ativo = true;
    gerarPdfKit(pedido.htmls)
      .then(b => { if (ativo) setArquivo(new File([b], nomeArquivoKit(pedido.titulos, pedido.cliente, new Date()), { type: 'application/pdf' })); })
      .catch(e => { message.error(e instanceof Error ? `Erro ao gerar o PDF: ${e.message}` : 'Erro ao gerar o PDF.'); onFechar(); });
    return () => { ativo = false; };
  }, [pedido]); // eslint-disable-line react-hooks/exhaustive-deps

  const compartilha = !!arquivo && podeCompartilhar(arquivo);
  const digitos = telefone.replace(/\D/g, '');
  const telefoneOk = digitos.length >= 10;

  const compartilhar = async () => {
    if (!arquivo) return;
    try {
      await navigator.share({ files: [arquivo], text: texto, title: arquivo.name });
      onFechar();
    } catch (e: any) {
      if (e?.name !== 'AbortError') message.error('Não deu para compartilhar. Use "Baixar PDF e abrir conversa".');
    }
  };
  const abrirConversa = () => {
    if (!arquivo) return;
    baixarArquivo(arquivo, arquivo.name);
    window.open(linkWhatsapp(digitos, texto), '_blank');
    message.info(`PDF baixado (${arquivo.name}). Na conversa, anexe pelo clipe › Documento ou arraste o arquivo.`, 8);
  };
  const porEmail = () => {
    if (!arquivo) return;
    baixarArquivo(arquivo, arquivo.name);
    window.location.href = `mailto:?subject=${encodeURIComponent(arquivo.name.replace(/\.pdf$/, ''))}&body=${encodeURIComponent(texto)}`;
    message.info(`PDF baixado (${arquivo.name}). Anexe o arquivo no e-mail que abriu.`, 8);
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); message.success('Mensagem copiada.'); } catch { message.error('O navegador não deixou copiar.'); }
  };

  return (
    <Modal open={!!pedido} onCancel={onFechar} footer={null} destroyOnHidden width={580}
      title={<span><ShareAltOutlined /> Enviar {pedido && pedido.titulos.length === 1 ? pedido.titulos[0].toLowerCase() : 'os documentos'} em PDF</span>}>
      {pedido && (
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <div>
            <Text type="secondary">Arquivo</Text>
            <div>{arquivo ? <b>{arquivo.name}</b> : <Space><Spin size="small" /><Text type="secondary">Gerando o PDF...</Text></Space>}</div>
          </div>
          <div>
            <Text type="secondary">WhatsApp do cliente</Text>
            <Input value={telefone} onChange={e => setTelefone(e.target.value)} onBlur={() => setTelefone(formatarTelefone(telefone))}
              placeholder="(11) 98888-7777" status={telefone && !telefoneOk ? 'warning' : undefined} allowClear />
            {!telefone && <Text type="secondary" style={{ fontSize: 12 }}>Sem número: o WhatsApp abre para você escolher o contato.</Text>}
          </div>
          <div>
            <Text type="secondary">Mensagem</Text>
            <Input.TextArea value={texto} onChange={e => setTexto(e.target.value)} autoSize={{ minRows: 3, maxRows: 6 }} />
          </div>
          <Alert type="info" showIcon message={compartilha
            ? 'Compartilhar manda o PDF direto: escolha o WhatsApp (ou o e-mail) na janela que abrir.'
            : 'O link do WhatsApp não leva arquivo: o PDF é baixado e a conversa abre com a mensagem. É só anexar o PDF (clipe › Documento) ou arrastar para a conversa.'} />
          <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button icon={<CopyOutlined />} onClick={copiar}>Copiar mensagem</Button>
            <Button icon={<DownloadOutlined />} disabled={!arquivo} onClick={() => arquivo && baixarArquivo(arquivo, arquivo.name)}>Só baixar</Button>
            <Button icon={<MailOutlined />} disabled={!arquivo} onClick={porEmail}>E-mail</Button>
            {compartilha && <Button icon={<ShareAltOutlined />} onClick={compartilhar}>Compartilhar PDF</Button>}
            <Button type="primary" icon={<WhatsAppOutlined />} disabled={!arquivo} style={{ background: '#25d366', borderColor: '#25d366' }} onClick={abrirConversa}>
              Baixar PDF e abrir conversa
            </Button>
          </Space>
        </Space>
      )}
    </Modal>
  );
};

export default EnviarKit;
