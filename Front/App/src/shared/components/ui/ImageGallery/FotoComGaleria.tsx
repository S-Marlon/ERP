// Miniatura de foto que, ao clicar, abre todas as fotos do produto (as do item, das outras variações e as da
// família), com setas, zoom e giro, começando pela foto clicada. As fotos são lidas só no clique.
import React, { useState } from 'react';
import { Image, Spin } from 'antd';
import { PictureOutlined } from '@ant-design/icons';
import { API_URL } from '../../../api/config';
import { montarGaleria, FotoNaGaleria, ImagemDaGaleria } from './galeriaFotos';

interface Props {
  /** Foto mostrada na miniatura */
  src?: string | null;
  /** Itens cujas fotos entram no visualizador (a variação, ou todas as variações de uma família) */
  idsItens: number[];
  size?: number;
  radius?: number;
  alt?: string;
  /** Dica da miniatura (ex.: "Foto da família") */
  title?: string;
  fit?: 'cover' | 'contain';
  style?: React.CSSProperties;
}

const lerFotos = async (ids: number[]): Promise<Array<{ imagens: ImagemDaGaleria[] }>> => {
  const r = await fetch(`${API_URL}/api/catalogo/anexos/imagens?tenant_id=1&familias=1&ids=${ids.join(',')}`);
  if (!r.ok) throw new Error('Erro ao ler as fotos.');
  return (await r.json()).itens || [];
};

export const FotoComGaleria: React.FC<Props> = ({ src, idsItens, size = 40, radius = 6, alt, title, fit = 'cover', style }) => {
  const [fotos, setFotos] = useState<FotoNaGaleria[]>([]);
  const [atual, setAtual] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [quebrada, setQuebrada] = useState(false);

  const caixa: React.CSSProperties = {
    width: size, height: size, borderRadius: radius, overflow: 'hidden', flex: 'none',
    border: '1px solid #e2e8f0', background: '#f1f5f9', display: 'grid', placeItems: 'center', ...style,
  };
  if (!src || quebrada) {
    return <div style={caixa}><PictureOutlined style={{ color: '#bfbfbf', fontSize: Math.max(14, size / 3) }} /></div>;
  }

  const abrir = async (e: React.MouseEvent) => {
    // A foto fica dentro de linhas/cartões clicáveis (PDV inclui o item): o clique aqui é só da foto
    e.stopPropagation();
    setLendo(true);
    let lista: Array<{ imagens: ImagemDaGaleria[] }> = [];
    try {
      const ids = [...new Set(idsItens.filter(n => Number(n) > 0))];
      if (ids.length) lista = await lerFotos(ids);
    } catch {
      // Sem conexão com o catálogo: mostra ao menos a foto clicada
    } finally {
      setLendo(false);
    }
    const g = montarGaleria(src, lista);
    setFotos(g.fotos);
    setAtual(g.inicio);
    setAberto(true);
  };

  return (
    <>
      <div style={{ ...caixa, cursor: 'zoom-in', position: 'relative' }} title={title || 'Clique para ver as fotos'}
        onClick={abrir} onDoubleClick={e => e.stopPropagation()}>
        <img src={src} alt={alt || ''} onError={() => setQuebrada(true)}
          style={{ width: '100%', height: '100%', objectFit: fit }} />
        {lendo && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,.6)' }}>
            <Spin size="small" />
          </div>
        )}
      </div>
      {aberto && (
        <Image.PreviewGroup
          items={fotos.map(f => ({ src: f.url, alt: alt || '' }))}
          preview={{
            open: aberto,
            current: atual,
            onChange: c => setAtual(c),
            onOpenChange: v => setAberto(v),
            countRender: (n, total) => `${n} / ${total}${fotos[n - 1]?.daFamilia ? ' · foto da família' : ''}`,
          }}
        />
      )}
    </>
  );
};

export default FotoComGaleria;
