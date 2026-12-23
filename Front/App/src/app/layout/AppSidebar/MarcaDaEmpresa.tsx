// Logo e nome da empresa aberta no alto do menu lateral. O logotipo e o nome fantasia vêm de Configurações › Dados da
// Empresa (cada empresa tem os seus); com mais de uma empresa, clicar abre a troca de empresa.
import React, { useState } from 'react';
import { Flex, Typography } from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import { useConfiguracoes } from '../../../shared/core/configuracoes/ConfiguracoesContext';
import { empresaAtual } from '../../../shared/core/empresa/empresaAtual';
import { SeletorEmpresa } from '../../../shared/core/usuarios/TrocarUsuario';
import { useUsuarios } from '../../../shared/core/usuarios/usuarioStore';

const { Text } = Typography;

const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'E';

export const MarcaDaEmpresa: React.FC = () => {
  const { config } = useConfiguracoes();
  const { empresas } = useUsuarios();
  const [logoQuebrado, setLogoQuebrado] = useState(false);
  const varias = empresas.filter(e => e.situacao !== 'INATIVA').length > 1;
  const nome = (empresas.length ? empresaAtual().nome : '') || config.empresa.nomeFantasia || 'ERP';
  const logo = config.empresa.logoUrl && !logoQuebrado ? config.empresa.logoUrl : '';

  const marca = (
    <Flex align="center" gap={8} style={{ minWidth: 0, cursor: varias ? 'pointer' : undefined }}>
      {logo
        ? <img src={logo} alt="" onError={() => setLogoQuebrado(true)}
            style={{ height: 30, maxWidth: 60, objectFit: 'contain', background: '#fff', borderRadius: 4, padding: 2 }} />
        : <div style={{ background: '#1677ff', color: '#fff', fontWeight: 'bold', padding: '2px 8px', borderRadius: 4 }}>{iniciais(nome)}</div>}
      <Flex vertical style={{ minWidth: 0, lineHeight: 1.2 }}>
        <Text strong ellipsis style={{ color: '#fff', maxWidth: 150 }} title={nome}>{nome}</Text>
        {varias && <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11 }}><SwapOutlined /> Trocar de empresa</Text>}
      </Flex>
    </Flex>
  );
  return varias ? <SeletorEmpresa>{marca}</SeletorEmpresa> : marca;
};
