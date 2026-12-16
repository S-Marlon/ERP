// PDV · modo offline: o aviso no topo quando o servidor (ou o banco) não responde.
import React from 'react';
import { Alert } from 'antd';
import { useConexao } from './conexaoStore';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const FaixaOffline: React.FC = () => {
  const c = useConexao();
  if (c.online !== false) return null;
  return c.copiaEm ? (
    <Alert type="warning" showIcon banner
      message={`Sem conexão com o servidor · modo offline: a busca usa a cópia de ${quando(c.copiaEm)} (${c.itensNaCopia.toLocaleString('pt-BR')} itens).`}
      description="Preço e estoque são os daquela hora. Por enquanto a venda ainda não fecha sem conexão; o sistema volta sozinho quando a conexão voltar." />
  ) : (
    <Alert type="error" showIcon banner
      message="Sem conexão com o servidor e sem cópia do catálogo neste computador."
      description="A cópia é baixada quando o PDV abre com conexão. Confira a internet e se o backend está ligado." />
  );
};
