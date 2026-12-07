// Envolve um botão de função que depende do certificado A1: sem certificado (ou com a função ainda por fazer) o botão
// fica desligado com cadeado e o tooltip explica o motivo, com link para o plano em Configurações › Certificado digital.
import React from 'react';
import { Tooltip } from 'antd';
import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useCertificado } from './certificadoStore';
import { bloqueioDoRecurso, CodigoRecurso } from './recursosCertificado';

export const ExigeCertificado: React.FC<{ recurso: CodigoRecurso; children: React.ReactElement<any> }> = ({ recurso, children }) => {
  const cert = useCertificado();
  const navigate = useNavigate();
  const bloqueio = bloqueioDoRecurso(recurso, cert.configurado);
  if (!bloqueio) return children;
  const titulo = (
    <div style={{ maxWidth: 280 }}>
      <div style={{ fontWeight: 600 }}><SafetyCertificateOutlined /> {bloqueio.titulo}</div>
      <div style={{ fontSize: 12, marginTop: 2 }}>{bloqueio.detalhe}</div>
      <a style={{ fontSize: 12 }} onClick={() => navigate('/configuracoes/certificado')}>Ver o plano do certificado</a>
    </div>
  );
  return (
    <Tooltip title={titulo}>
      <span style={{ display: 'inline-block', cursor: 'not-allowed' }}>
        {React.cloneElement(children, {
          disabled: true, onClick: undefined, href: undefined,
          icon: <LockOutlined />,
          style: { ...(children.props.style || {}), pointerEvents: 'none' },
        })}
      </span>
    </Tooltip>
  );
};

export default ExigeCertificado;
