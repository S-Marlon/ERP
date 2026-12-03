// Obras de poços › topo escuro do visual novo: a marca (volta para a Central), o menu de todas as telas do módulo e a
// busca geral. Por enquanto só a Central usa; as outras telas passam para ele depois de aprovado.
import React from 'react';
import { ConfigProvider, Menu, theme } from 'antd';
import type { MenuProps } from 'antd';
import { AimOutlined } from '@ant-design/icons';
import BuscaPocos from './BuscaPocos';

export const COR_POCOS = '#0e7490';

const CabecalhoPocos: React.FC<{
  itens: MenuProps['items']; selecionados: string[]; onEscolher: (chave: string) => void; onInicio: () => void;
}> = ({ itens, selecionados, onEscolher, onInicio }) => (
  <div className="pocos-topo">
    <div className="p-dentro">
      <div className="p-marca" onClick={onInicio}><span className="p-logo"><AimOutlined /></span>Poços artesianos</div>
      <ConfigProvider theme={{
        algorithm: theme.darkAlgorithm,
        token: { colorPrimary: COR_POCOS },
        components: { Menu: { darkItemBg: 'transparent', darkPopupBg: '#1e293b', darkItemSelectedBg: 'transparent', darkItemColor: '#cbd5e1', darkItemSelectedColor: '#fff', darkItemHoverColor: '#fff' } },
      }}>
        <div className="p-menu">
          <Menu mode="horizontal" theme="dark" items={itens} selectedKeys={selecionados} onClick={({ key }) => onEscolher(String(key))} />
        </div>
      </ConfigProvider>
      <div className="p-busca"><BuscaPocos /></div>
    </div>
  </div>
);

export default CabecalhoPocos;
