// Cartão do Mercado Livre na tela Início: pedidos que pedem atenção e o resultado dos últimos 7 dias.
import React from 'react';
import { Flex } from 'antd';
import { ConteudoCartao, CORES, LinhaCartao, linhasDoTamanho, NumerosCartao, PropsCartaoInicio, useCarga } from '../../../areas/inicio/kitCartaoInicio';
import { PedidoMl, pedidosApi } from './mercadoLivreApi';
import { brl0 } from '../../../shared/utils/formatar';

const atencao = (p: PedidoMl) => p.situacao === 'PENDENTE' || p.situacao === 'CANCELADO_NO_ML' || (p.situacao === 'VENDA' && p.exigeNota);
const MOTIVO = (p: PedidoMl) => (p.situacao === 'PENDENTE' ? 'Não virou venda no ERP' : p.situacao === 'CANCELADO_NO_ML' ? 'Cancelado no ML' : 'Precisa de nota fiscal');

const CartaoInicioMercadoLivre: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const carga = useCarga(async () => {
    const [pedidos, resultado] = await Promise.all([pedidosApi.listar(), pedidosApi.resultado(7)]);
    return { pedidos, resultado };
  });
  return (
    <ConteudoCartao carga={carga}>{({ pedidos, resultado }) => {
      const pendentes = pedidos.filter(atencao);
      return (
        <Flex vertical gap={10}>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Pedidos (7 dias)', valor: resultado.pedidos },
            { rotulo: 'Pedem atenção', valor: pendentes.length, cor: pendentes.length ? CORES.perigo : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [
              { rotulo: 'Recebido (7 dias)', valor: brl0(resultado.total.recebido) },
              { rotulo: 'Lucro (7 dias)', valor: brl0(resultado.total.lucro), cor: resultado.total.lucro < 0 ? CORES.perigo : CORES.ok },
            ]),
          ]} />
          {tamanho !== 'COMPACTO' && !!pendentes.length && (
            <Flex vertical gap={4}>{pendentes.slice(0, linhasDoTamanho(tamanho)).map(p => (
              <LinhaCartao key={p.id} cor={CORES.perigo} texto={`${p.comprador} · ${brl0(p.total)}`} detalhe={MOTIVO(p)} />
            ))}</Flex>
          )}
        </Flex>
      );
    }}</ConteudoCartao>
  );
};

export default CartaoInicioMercadoLivre;
