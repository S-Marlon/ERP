// Kit de tela do núcleo: o esqueleto das telas (faixa escura com o grupo, o título, a explicação, as ações, as abas e os
// números principais; o conteúdo sobe por cima da faixa, em cartões). A cor principal é a do tema da empresa.
// Uso:
//   <Tela titulo="Contas a pagar" subtitulo="..." acoes={<Button .../>} numeros={[...]} abas={{ valor, opcoes, onChange }}>
//     <Card size="small" title="...">...</Card>
//   </Tela>
// Regras puras em regrasTela.ts. Linha tirada do padrão das telas de poços (docs/padrao-telas-pocos.md).
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Tooltip, theme } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { itemDaRota } from '../../../app/layout/menuRotas';
import { useTema } from '../../core/tema/TemaDaEmpresa';
import { colunasDosNumeros, grupoDaTela, NumeroTela } from './regrasTela';
import './tela.css';

export type { NumeroTela, EstadoNumero } from './regrasTela';
export { estadoPeloSinal } from './regrasTela';

export interface AbaTela<T extends string | number> { valor: T; rotulo: React.ReactNode; conta?: number; dica?: string }

export interface TelaProps<T extends string | number = string> {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  /** Botões e filtros à direita do título (sobre a faixa escura: Segmented, Button, Select e Input já ficam no tom dela). */
  acoes?: React.ReactNode;
  /** Vistas internas da tela, como abas na faixa. */
  abas?: { valor: T; opcoes: AbaTela<T>[]; onChange: (v: T) => void };
  /** Os números principais da tela (até 5 por linha). */
  numeros?: NumeroTela[];
  /** Esconde o grupo do menu em cima do título (ex.: tela fora do menu). */
  semGrupo?: boolean;
  children?: React.ReactNode;
}

/** Os números principais na faixa (o que filtra a tela é um botão e fica marcado quando escolhido). */
export const NumerosDaTela: React.FC<{ numeros: NumeroTela[] }> = ({ numeros }) => (
  <div className="erp-numeros" style={{ '--erp-colunas': colunasDosNumeros(numeros.length) } as React.CSSProperties}>
    {numeros.map(n => {
      const dentro = (
        <>
          <div className="erp-rotulo">{n.rotulo}</div>
          <div className="erp-valor">{n.valor}</div>
          {n.det && <div className={`erp-det ${n.estado || ''}`}>{n.det}</div>}
        </>
      );
      const caixa = n.onClick
        ? <button key={n.chave} type="button" className={`erp-numero${n.ativo ? ' ativo' : ''}`} onClick={n.onClick}>{dentro}</button>
        : <div key={n.chave} className="erp-numero">{dentro}</div>;
      return n.dica ? <Tooltip key={n.chave} title={n.dica}>{caixa}</Tooltip> : caixa;
    })}
  </div>
);

export function Tela<T extends string | number = string>({ titulo, subtitulo, acoes, abas, numeros, semGrupo, children }: TelaProps<T>) {
  const tema = useTema();
  const { token } = theme.useToken();
  const location = useLocation();
  const navigate = useNavigate();
  const grupo = semGrupo ? null : grupoDaTela(itemDaRota(location.pathname));
  const vars = {
    '--erp-cor': tema.primaria, '--erp-fundo': token.colorBgLayout, '--erp-linha': token.colorBorderSecondary, '--erp-texto2': token.colorTextSecondary,
  } as React.CSSProperties;
  return (
    <div className="erp-tela" style={vars}>
      <div className="erp-faixa">
        <div className="erp-cabeca">
          <div style={{ minWidth: 0 }}>
            {grupo && (
              <div className="erp-grupo">
                {grupo.rota && grupo.rota !== location.pathname ? <a onClick={() => navigate(grupo.rota!)}>{grupo.titulo}</a> : grupo.titulo}
              </div>
            )}
            <h1>{titulo}</h1>
            {subtitulo && <div className="erp-sub">{subtitulo}</div>}
          </div>
          {acoes && <div className="erp-acoes">{acoes}</div>}
        </div>
        {abas && (
          <div className="erp-abas">
            {abas.opcoes.map(o => (
              <button key={String(o.valor)} type="button" title={o.dica} className={`erp-aba${o.valor === abas.valor ? ' ativa' : ''}`} onClick={() => abas.onChange(o.valor)}>
                {o.rotulo}{!!o.conta && <span className="erp-conta">{o.conta}</span>}
              </button>
            ))}
          </div>
        )}
        {numeros && numeros.length > 0 && <NumerosDaTela numeros={numeros} />}
      </div>
      <div className="erp-conteudo">{children}</div>
    </div>
  );
}

/** Explicação sem ação (no lugar do Alert azul): texto cinza com filete na cor da empresa. Vale também em modal e gaveta. */
export const Nota: React.FC<{ children: React.ReactNode; titulo?: React.ReactNode; style?: React.CSSProperties }> = ({ children, titulo, style }) => (
  <div className="erp-nota" style={style}>
    <InfoCircleOutlined />
    <div>{titulo && <b>{titulo}{children ? ' · ' : ''}</b>}{children}</div>
  </div>
);

export default Tela;
