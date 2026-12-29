// Cartão do módulo Obras de poços na tela Início: o que resolver hoje (a mesma lista da Central do módulo) e os números do dia.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Empty, Flex, Typography } from 'antd';
import { ConteudoCartao, CORES, LinhaCartao, linhasDoTamanho, NumerosCartao, PropsCartaoInicio, useCarga } from '../../../areas/inicio/kitCartaoInicio';
import { centralApi } from './obrasApi';
import { resumoTarefas, tarefasDoDia } from './centralHoje';
import { brl0 } from '../../../shared/utils/formatar';

const { Text } = Typography;
const COR = { ALTA: CORES.perigo, MEDIA: CORES.aviso, BAIXA: CORES.info };

const CartaoInicioPocos: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const navigate = useNavigate();
  const carga = useCarga(centralApi.carregar);
  return (
    <ConteudoCartao carga={carga}>{c => {
      const tarefas = tarefasDoDia(c);
      const h = c.hoje;
      return (
        <Flex vertical gap={10}>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Agenda de hoje', valor: h.agenda, dica: h.agendaTitulos.join(' · ') || undefined },
            { rotulo: 'Para resolver', valor: tarefas.length, cor: tarefas.some(t => t.gravidade === 'ALTA') ? CORES.perigo : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [
              { rotulo: 'Contatos sem resposta', valor: h.contatosSemResposta, cor: h.contatosSemResposta ? CORES.aviso : undefined },
              { rotulo: 'A receber', valor: brl0(h.aReceber) },
              { rotulo: 'Vencido', valor: brl0(h.vencido), cor: h.vencido > 0 ? CORES.perigo : undefined },
              ...(h.alertasIot ? [{ rotulo: 'Alertas dos sensores', valor: h.alertasIot, cor: CORES.perigo }] : []),
            ]),
          ]} />
          {tamanho !== 'COMPACTO' && (tarefas.length
            ? <Flex vertical gap={4}>{tarefas.slice(0, linhasDoTamanho(tamanho)).map(t => (
                <LinhaCartao key={t.chave} cor={COR[t.gravidade]} texto={t.texto} detalhe={t.onde} aoClicar={() => navigate('/modulos/hidraulica/pocos')} />
              ))}</Flex>
            : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada pendente: tudo em dia." style={{ margin: 0 }} />)}
          {tamanho === 'COMPACTO' && <Text type="secondary" style={{ fontSize: 12 }}>{resumoTarefas(tarefas)}</Text>}
        </Flex>
      );
    }}</ConteudoCartao>
  );
};

export default CartaoInicioPocos;
