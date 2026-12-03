// Obras de poços › moldura das fichas (cliente e poço) no visual do módulo: a gaveta abre com uma faixa escura (o que é,
// o nome, o lugar e o contato, os botões, quatro números e as partes da ficha como abas) e, embaixo, a parte escolhida
// num cartão branco na largura toda, como a obra aberta.
import React from 'react';
import { Drawer, Tooltip } from 'antd';
import { CloseOutlined } from '@ant-design/icons';

export interface NumeroFicha { chave: string; rotulo: string; valor: React.ReactNode; det?: React.ReactNode; estado?: '' | 'ok' | 'ruim'; onClick?: () => void }
export interface AbaFicha { chave: string; titulo: React.ReactNode; dica?: string; conta?: { n: number; cor: string }; apagada?: boolean }

export const FichaVisual: React.FC<{
  aberta: boolean; carregando?: boolean; onFechar: () => void;
  sobre: React.ReactNode; titulo: React.ReactNode; linhas?: React.ReactNode[]; acoes?: React.ReactNode;
  numeros?: NumeroFicha[]; abas?: AbaFicha[]; atual?: string; onAba?: (chave: string) => void;
  /** Avisos entre a faixa e a parte (sobem por cima da faixa junto com o cartão) */
  avisos?: React.ReactNode;
  tituloParte?: React.ReactNode; ajudaParte?: React.ReactNode; extraParte?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ aberta, carregando, onFechar, sobre, titulo, linhas, acoes, numeros, abas, atual, onAba, avisos, tituloParte, ajudaParte, extraParte, children }) => (
  <Drawer open={aberta} onClose={onFechar} width={1120} destroyOnHidden loading={carregando} closable={false}
    styles={{ body: { padding: 0, background: '#eef1f5' } }}>
    <div className="pocos-tema">
      <div className="pocos-faixa p-ficha">
        <div className="p-dentro">
          <div className="p-obra-topo">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="p-sobre">{sobre}</div>
              <h1>{titulo}</h1>
              {linhas?.filter(Boolean).map((l, i) => <div key={i} className="p-sub">{l}</div>)}
            </div>
            <div className="p-ficha-acoes">
              {acoes}
              <Tooltip title="Fechar (Esc)"><button type="button" className="p-btn fantasma" onClick={onFechar} aria-label="Fechar"><CloseOutlined /></button></Tooltip>
            </div>
          </div>
          {!!numeros?.length && (
            <div className="p-kpis">
              {numeros.map(n => (
                <div key={n.chave} className="p-kpi" onClick={n.onClick} role={n.onClick ? 'button' : undefined} style={n.onClick ? undefined : { cursor: 'default' }}>
                  <div className="p-rotulo">{n.rotulo}</div><div className="p-v p-num">{n.valor}</div>{n.det && <div className={`p-det ${n.estado || ''}`}>{n.det}</div>}
                </div>
              ))}
            </div>
          )}
          {!!abas?.length && (
            <div className="p-partes"><div className="p-fase-abas">
              {abas.map(a => (
                <Tooltip key={a.chave} title={a.dica} mouseEnterDelay={0.5}>
                  <button type="button" onClick={() => onAba?.(a.chave)} className={`p-parte${a.chave === atual ? ' ativa' : ''}${a.apagada ? ' depois' : ''}`}>
                    {a.titulo}{a.conta && a.conta.n > 0 && <span className="p-conta" style={{ background: a.conta.cor }}>{a.conta.n}</span>}
                  </button>
                </Tooltip>
              ))}
            </div></div>
          )}
        </div>
      </div>
      <div className="p-ficha-corpo">
        {avisos && <div className="p-ficha-avisos">{avisos}</div>}
        <div className="p-cartao">
          {(tituloParte || extraParte) && (
            <div className="p-cab">
              <div><h2>{tituloParte}</h2>{ajudaParte && <div className="p-ajuda">{ajudaParte}</div>}</div>
              {extraParte}
            </div>
          )}
          <div className="p-ficha-parte">{children}</div>
        </div>
      </div>
    </div>
  </Drawer>
);

/** Cor da contagem nas abas (mesma régua das pendências). */
export const COR_CONTA = { vermelho: '#dc2626', laranja: '#d97706', cinza: '#94a3b8' };
