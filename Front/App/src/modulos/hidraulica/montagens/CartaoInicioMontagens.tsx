// Cartão das Montagens (OS) na tela Início: OS em andamento por etapa e as com previsão vencida.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Flex } from 'antd';
import { ConteudoCartao, CORES, LinhaCartao, linhasDoTamanho, NumerosCartao, PropsCartaoInicio, useCarga } from '../../../areas/inicio/kitCartaoInicio';
import { osApi } from './montagensApi';
import { dataBr, hojeIso } from '../../../shared/utils/formatar';

const CartaoInicioMontagens: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const navigate = useNavigate();
  const carga = useCarga(() => osApi.listar('ABERTAS'));
  return (
    <ConteudoCartao carga={carga}>{os => {
      const hoje = hojeIso();
      const conta = (s: string) => os.filter(o => o.status === s).length;
      const atrasadas = os.filter(o => o.previsao && o.previsao.slice(0, 10) < hoje && o.status !== 'PRONTA');
      const lista = [...atrasadas, ...os.filter(o => o.status === 'PRONTA')];
      return (
        <Flex vertical gap={10}>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Em andamento', valor: os.length - conta('PRONTA') },
            { rotulo: 'Prontas para entregar', valor: conta('PRONTA'), cor: conta('PRONTA') ? CORES.ok : undefined },
            { rotulo: 'Previsão vencida', valor: atrasadas.length, cor: atrasadas.length ? CORES.perigo : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [{ rotulo: 'Aguardando material', valor: conta('AGUARDANDO_MATERIAL'), cor: conta('AGUARDANDO_MATERIAL') ? CORES.aviso : undefined }]),
          ]} />
          {tamanho !== 'COMPACTO' && !!lista.length && (
            <Flex vertical gap={4}>{lista.slice(0, linhasDoTamanho(tamanho)).map(o => (
              <LinhaCartao key={o.idOs} cor={o.status === 'PRONTA' ? CORES.ok : CORES.perigo} aoClicar={() => navigate('/modulos/hidraulica/montagens')}
                texto={`OS ${o.idOs} · ${o.cliente}`} detalhe={o.status === 'PRONTA' ? 'Pronta: avisar o cliente' : `Previsão ${dataBr(o.previsao)}`} />
            ))}</Flex>
          )}
        </Flex>
      );
    }}</ConteudoCartao>
  );
};

export default CartaoInicioMontagens;
