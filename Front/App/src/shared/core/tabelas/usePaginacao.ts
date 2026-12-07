// Paginação e tamanho das tabelas pela preferência do sistema (Configurações › Preferências do Sistema › Tabelas).
// Uso: const paginacao = usePaginacao(); <Table pagination={paginacao} size={tamanhoTabela} ... />
import { useMemo } from 'react';
import { useConfiguracoes } from '../configuracoes/ConfiguracoesContext';
import { paginacaoDaTabela } from './tabelas';

export const usePaginacao = (opcoes: { itensPorPagina?: number } = {}) => {
  const { config } = useConfiguracoes();
  return useMemo(
    () => paginacaoDaTabela(config.tabelas, config.preferencias.itensPorPagina, opcoes),
    [config.tabelas, config.preferencias.itensPorPagina, opcoes.itensPorPagina], // eslint-disable-line react-hooks/exhaustive-deps
  );
};

/** small (compacta, padrão) ou middle, pela preferência. */
export const useTamanhoTabela = (): 'small' | 'middle' => (useConfiguracoes().config.tabelas.compacta ? 'small' : 'middle');
