// Aplica o tema da empresa aberta: cor principal no antd (ConfigProvider) e degradê do menu lateral (useTema).
import React from 'react';
import { ConfigProvider } from 'antd';
import { useConfiguracoes } from '../configuracoes/ConfiguracoesContext';
import { empresaAtual } from '../empresa/empresaAtual';
import { Tema, temaDaEmpresa } from './temas';

export const useTema = (): Tema => {
  const { config } = useConfiguracoes();
  return temaDaEmpresa(config.empresa.tema, empresaAtual().id);
};

export const TemaDaEmpresa: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const tema = useTema();
  return <ConfigProvider theme={{ token: { colorPrimary: tema.primaria, colorLink: tema.primaria } }}>{children}</ConfigProvider>;
};
