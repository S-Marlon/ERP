// Kit dos cartões da tela Início (núcleo e módulos usam daqui). Cada cartão diz o padrão dele (ordem, tamanho e em que
// pacote aparece) e o conteúdo; a moldura (título, abrir a tela, personalizar) é da página Início.
// Módulo entra pelo registro (modulos/registroModulos.tsx, campo inicio), nunca importado pelo núcleo.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Flex, Skeleton, Tooltip, Typography, theme } from 'antd';
import type { PadraoCartao, Tamanho } from './layoutInicio';

const { Text } = Typography;

export interface PropsCartaoInicio {
  tamanho: Tamanho;
  /** Atalhos escolhidos pelo usuário (só o cartão de atalhos usa). */
  atalhos: string[];
}

export interface CartaoInicio extends PadraoCartao {
  /** Só aparece quando a condição vale (ex.: empresa parceira de consignação). */
  condicao?: (c: { consignado: boolean }) => boolean;
  titulo: string;
  /** O que o cartão mostra (aparece no Personalizar). */
  descricao: string;
  icone: React.ReactNode;
  /** Tela que o cartão abre no "Abrir". */
  rota?: string;
  Componente: React.ComponentType<PropsCartaoInicio>;
}

/** Busca os dados do cartão (de novo ao voltar para a janela). */
export interface Carga<T> { dados: T | null; erro: string | null; carregando: boolean; carregar: () => Promise<void> }

export function useCarga<T>(buscar: () => Promise<T>): Carga<T> {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const carregar = useCallback(async () => {
    setCarregando(true);
    try { setDados(await buscar()); setErro(null); } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível carregar.'); } finally { setCarregando(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    carregar();
    window.addEventListener('focus', carregar);
    return () => window.removeEventListener('focus', carregar);
  }, [carregar]);
  return { dados, erro, carregando, carregar };
}

/** Esqueleto enquanto carrega, aviso no erro e o conteúdo quando chegar. */
export function ConteudoCartao<T>({ carga, children }: { carga: Carga<T>; children: (d: T) => React.ReactNode }) {
  if (carga.erro && !carga.dados) {
    return <Alert type="warning" showIcon message={carga.erro} action={<Button size="small" onClick={carga.carregar}>Tentar de novo</Button>} />;
  }
  if (!carga.dados) return <Skeleton active paragraph={{ rows: 2 }} title={false} />;
  return <>{children(carga.dados)}</>;
}

export interface NumeroCartao { rotulo: string; valor: React.ReactNode; cor?: string; dica?: string; aoClicar?: () => void }

/** Números do cartão lado a lado (no compacto, um embaixo do outro). */
export const NumerosCartao: React.FC<{ itens: NumeroCartao[]; tamanho: Tamanho }> = ({ itens, tamanho }) => {
  const { token } = theme.useToken();
  return (
    <Flex gap={tamanho === 'COMPACTO' ? 6 : 16} wrap vertical={tamanho === 'COMPACTO'}>
      {itens.map(n => {
        const dentro = (
          <div key={n.rotulo} onClick={n.aoClicar} style={{ cursor: n.aoClicar ? 'pointer' : undefined, minWidth: 110,
            display: tamanho === 'COMPACTO' ? 'flex' : 'block', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>{n.rotulo}</Text>
            <span style={{ fontSize: tamanho === 'DESTAQUE' ? 22 : tamanho === 'NORMAL' ? 18 : 15, fontWeight: 600, color: n.cor || token.colorText }}>{n.valor}</span>
          </div>
        );
        return n.dica ? <Tooltip key={n.rotulo} title={n.dica}>{dentro}</Tooltip> : dentro;
      })}
    </Flex>
  );
};

/** Linha de lista do cartão (texto e detalhe, com cor de aviso à esquerda). */
export const LinhaCartao: React.FC<{ cor?: string; texto: React.ReactNode; detalhe?: React.ReactNode; aoClicar?: () => void }> = ({ cor, texto, detalhe, aoClicar }) => {
  const { token } = theme.useToken();
  return (
    <div onClick={aoClicar} style={{ padding: '5px 8px', borderLeft: `3px solid ${cor || token.colorBorder}`, background: token.colorFillQuaternary,
      borderRadius: token.borderRadiusSM, cursor: aoClicar ? 'pointer' : undefined }}>
      <Text style={{ display: 'block', lineHeight: 1.3 }} ellipsis={{ tooltip: true }}>{texto}</Text>
      {detalhe && <Text type="secondary" style={{ fontSize: 12, display: 'block' }} ellipsis={{ tooltip: true }}>{detalhe}</Text>}
    </div>
  );
};

/** Quantas linhas de lista cabem em cada tamanho. */
export const linhasDoTamanho = (t: Tamanho) => (t === 'DESTAQUE' ? 8 : t === 'NORMAL' ? 4 : 2);

export const CORES = { perigo: '#cf1322', aviso: '#d48806', ok: '#389e0d', info: '#1677ff' };
