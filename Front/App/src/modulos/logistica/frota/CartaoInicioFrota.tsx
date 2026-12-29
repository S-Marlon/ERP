// Cartão do Gestor de frotas na tela Início: veículos por situação e os que estão em manutenção.
import React from 'react';
import { Flex } from 'antd';
import { ConteudoCartao, CORES, LinhaCartao, linhasDoTamanho, NumerosCartao, PropsCartaoInicio, useCarga } from '../../../areas/inicio/kitCartaoInicio';
import { frotaApi, resumoFrota } from './frotaApi';

const CartaoInicioFrota: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const carga = useCarga(() => frotaApi.veiculos());
  return (
    <ConteudoCartao carga={carga}>{v => {
      const r = resumoFrota(v);
      const parados = v.filter(x => x.situacao === 'MANUTENCAO' || x.situacao === 'PARADO');
      return (
        <Flex vertical gap={10}>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Veículos', valor: r.total },
            { rotulo: 'Em uso', valor: r.emUso, cor: CORES.ok },
            { rotulo: 'Em manutenção', valor: r.manutencao, cor: r.manutencao ? CORES.aviso : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [{ rotulo: 'Parados', valor: r.parados }]),
          ]} />
          {tamanho !== 'COMPACTO' && !!parados.length && (
            <Flex vertical gap={4}>{parados.slice(0, linhasDoTamanho(tamanho)).map(x => (
              <LinhaCartao key={x.idVeiculo} cor={x.situacao === 'MANUTENCAO' ? CORES.aviso : undefined}
                texto={`${x.placaFormatada}${x.apelido ? ` · ${x.apelido}` : ''}`} detalhe={x.situacao === 'MANUTENCAO' ? 'Em manutenção' : 'Parado'} />
            ))}</Flex>
          )}
        </Flex>
      );
    }}</ConteudoCartao>
  );
};

export default CartaoInicioFrota;
