// Arrastar XML para qualquer ponto da tela da Entrada de NF: mostra o aviso "Solte aqui" e entrega os arquivos .xml.
// Enquanto a tela está aberta, soltar um arquivo nunca faz o navegador abrir o arquivo no lugar do sistema.
import React, { useEffect, useRef, useState } from 'react';
import { message } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { ehArquivoXml } from './filaNotas';

const temArquivos = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');

export const SoltarXml: React.FC<{ onArquivos: (arquivos: File[]) => void; desligado?: boolean }> = ({ onArquivos, desligado }) => {
  const [arrastando, setArrastando] = useState(false);
  const contador = useRef(0);
  const receber = useRef(onArquivos);
  receber.current = onArquivos;

  useEffect(() => {
    const entrar = (e: DragEvent) => { if (!temArquivos(e)) return; e.preventDefault(); contador.current++; setArrastando(true); };
    const sair = (e: DragEvent) => { if (!temArquivos(e)) return; contador.current = Math.max(0, contador.current - 1); if (!contador.current) setArrastando(false); };
    const sobre = (e: DragEvent) => { if (!temArquivos(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = desligado ? 'none' : 'copy'; };
    const soltar = (e: DragEvent) => {
      if (!temArquivos(e)) return;
      e.preventDefault();
      contador.current = 0;
      setArrastando(false);
      if (desligado) { message.warning('Aguarde terminar de carregar a nota atual.'); return; }
      const arquivos = Array.from(e.dataTransfer?.files || []);
      const xmls = arquivos.filter(f => ehArquivoXml(f.name, f.type));
      if (arquivos.length > xmls.length) message.warning(`${arquivos.length - xmls.length} arquivo(s) ignorado(s): só arquivos .xml de NF-e.`);
      if (xmls.length) receber.current(xmls);
    };
    window.addEventListener('dragenter', entrar);
    window.addEventListener('dragleave', sair);
    window.addEventListener('dragover', sobre);
    window.addEventListener('drop', soltar);
    return () => {
      window.removeEventListener('dragenter', entrar);
      window.removeEventListener('dragleave', sair);
      window.removeEventListener('dragover', sobre);
      window.removeEventListener('drop', soltar);
    };
  }, [desligado]);

  if (!arrastando) return null;
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(15, 23, 42, 0.45)', pointerEvents: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{ background: '#fff', border: '3px dashed #1677ff', borderRadius: 16, padding: '36px 56px', textAlign: 'center' }}>
        <InboxOutlined style={{ fontSize: 56, color: '#1677ff' }} />
        <div style={{ fontSize: 20, fontWeight: 600, marginTop: 8 }}>{desligado ? 'Aguarde a nota atual carregar' : 'Solte os XML aqui'}</div>
        <div style={{ color: '#64748b' }}>Um ou vários arquivos .xml de NF-e: com mais de um, eles entram na fila de notas.</div>
      </div>
    </div>
  );
};

export default SoltarXml;
