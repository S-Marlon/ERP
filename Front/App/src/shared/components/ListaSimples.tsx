// Lista com borda, uma linha por item (título, descrição e ações à direita). Substitui o `List` do antd, que ficou
// obsoleto no antd 6 (avisa no console). Para listas longas com paginação, use Table.
import type { Key, ReactNode } from 'react';
import { Flex, theme } from 'antd';

export interface LinhaLista { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }

interface Props<T> {
  itens: T[];
  chave: (item: T) => Key;
  linha: (item: T) => LinhaLista;
}

export default function ListaSimples<T>({ itens, chave, linha }: Props<T>) {
  const { token } = theme.useToken();
  return (
    <div style={{ border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadiusLG }}>
      {itens.map((item, i) => {
        const l = linha(item);
        return (
          <Flex key={chave(item)} align="flex-start" justify="space-between" gap={12}
            style={{ padding: '8px 16px', borderTop: i ? `1px solid ${token.colorBorderSecondary}` : undefined }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 500 }}>{l.titulo}</div>
              {l.descricao && <div style={{ color: token.colorTextSecondary }}>{l.descricao}</div>}
            </div>
            {l.acoes && <div style={{ flexShrink: 0 }}>{l.acoes}</div>}
          </Flex>
        );
      })}
    </div>
  );
}
