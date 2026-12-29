// Cartões do núcleo na tela Início: tarefas do dia (loja), vendas e caixa de hoje (loja), financeiro, produtos
// consignados (empresa parceira) e atalhos. Os módulos trazem os deles pelo registro.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Empty, Flex, Tag, Typography } from 'antd';
import { CheckSquareOutlined, DollarOutlined, RocketOutlined, ShopOutlined, ShoppingOutlined } from '@ant-design/icons';
import { buscarTarefas, NIVEIS, Nivel } from './inicioApi';
import { CartaoInicio, ConteudoCartao, CORES, LinhaCartao, linhasDoTamanho, NumerosCartao, PropsCartaoInicio, useCarga } from './kitCartaoInicio';
import { painelVendas } from '../vendas/painel/painelVendasApi';
import { receberApi } from '../financeiro/receber/receberApi';
import { pagarApi } from '../financeiro/pagar/pagarApi';
import { portalApi } from '../estoque/consignacao/portal/portalApi';
import { resumoDosProdutos } from '../estoque/consignacao/portal/regrasMeusProdutos';
import { tituloDaRota } from '../../app/layout/menuRotas';
import { ROTA_DO_PARCEIRO } from '../../shared/core/usuarios/usuarios';
import { brl, brl0 } from '../../shared/utils/formatar';

const { Text } = Typography;
const ORDEM_NIVEL: Nivel[] = ['URGENTE', 'HOJE', 'SEMANA', 'SUGESTAO'];

const Tarefas: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const navigate = useNavigate();
  const carga = useCarga(buscarTarefas);
  return (
    <ConteudoCartao carga={carga}>{d => {
      const conta = (n: Nivel) => d.tarefas.filter(t => t.nivel === n).length;
      const lista = [...d.tarefas].sort((a, b) => ORDEM_NIVEL.indexOf(a.nivel) - ORDEM_NIVEL.indexOf(b.nivel)).slice(0, linhasDoTamanho(tamanho));
      return (
        <Flex vertical gap={10}>
          <NumerosCartao tamanho={tamanho} itens={ORDEM_NIVEL.filter(n => tamanho !== 'COMPACTO' || n !== 'SUGESTAO').map(n => ({
            rotulo: NIVEIS[n].titulo, valor: conta(n), cor: conta(n) ? NIVEIS[n].cor : undefined,
          }))} />
          {tamanho !== 'COMPACTO' && (lista.length
            ? <Flex vertical gap={4}>{lista.map(t => (
                <LinhaCartao key={t.chave} cor={NIVEIS[t.nivel].cor} texto={t.titulo} detalhe={t.detalhe} aoClicar={() => navigate(t.rota)} />
              ))}</Flex>
            : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nada pendente: tudo em dia." style={{ margin: 0 }} />)}
          {!!d.fontesComErro.length && <Text type="warning" style={{ fontSize: 12 }}>Não foi possível verificar: {d.fontesComErro.join(', ')}.</Text>}
        </Flex>
      );
    }}</ConteudoCartao>
  );
};

const VendasCaixa: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const carga = useCarga(() => painelVendas(new URLSearchParams({ periodo: 'hoje' })));
  return (
    <ConteudoCartao carga={carga}>{p => (
      <Flex vertical gap={10}>
        <NumerosCartao tamanho={tamanho} itens={[
          { rotulo: 'Vendido hoje', valor: brl(p.totais.faturamento) },
          { rotulo: 'Vendas', valor: p.totais.qtd },
          ...(tamanho === 'COMPACTO' ? [] : [
            { rotulo: 'Ticket médio', valor: brl(p.totais.ticketMedio) },
            { rotulo: 'Lucro líquido', valor: brl(p.totais.lucroLiquido), cor: p.totais.lucroLiquido < 0 ? CORES.perigo : CORES.ok },
          ]),
        ]} />
        {p.caixa
          ? <Text type="secondary" style={{ fontSize: 12 }}><Tag color="green">Caixa aberto</Tag>{p.caixa.operador} · dinheiro esperado {brl(p.caixa.dinheiroEsperado)}</Text>
          : <Text type="secondary" style={{ fontSize: 12 }}><Tag>Caixa fechado</Tag>abra no PDV para vender.</Text>}
      </Flex>
    )}</ConteudoCartao>
  );
};

const Financeiro: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const navigate = useNavigate();
  const carga = useCarga(async () => {
    const [receber, pagar] = await Promise.all([receberApi.resumo(), pagarApi.listar('ABERTOS', '')]);
    return { receber, pagar: pagar.resumo };
  });
  return (
    <ConteudoCartao carga={carga}>{({ receber, pagar }) => (
      <Flex vertical gap={10}>
        <div>
          <Text strong style={{ fontSize: 12 }}>A receber</Text>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Vencido', valor: brl0(receber.vencido), cor: receber.vencido > 0 ? CORES.perigo : undefined,
              dica: `${receber.qtdVencidos} título(s) vencido(s)`, aoClicar: () => navigate('/financeiro') },
            { rotulo: 'Vence hoje', valor: brl0(receber.venceHoje), cor: receber.venceHoje > 0 ? CORES.info : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [{ rotulo: 'Próximos 7 dias', valor: brl0(receber.proximos7) }, { rotulo: 'Recebido no mês', valor: brl0(receber.recebidoMes), cor: CORES.ok }]),
          ]} />
        </div>
        <div>
          <Text strong style={{ fontSize: 12 }}>A pagar</Text>
          <NumerosCartao tamanho={tamanho} itens={[
            { rotulo: 'Vencido', valor: brl0(pagar.vencido), cor: pagar.vencido > 0 ? CORES.perigo : undefined, aoClicar: () => navigate('/financeiro/pagar') },
            { rotulo: 'Próximos 7 dias', valor: brl0(pagar.proximos7), cor: pagar.proximos7 > 0 ? CORES.aviso : undefined },
            ...(tamanho === 'COMPACTO' ? [] : [{ rotulo: 'Em aberto', valor: brl0(pagar.aberto) }, { rotulo: 'Pago no mês', valor: brl0(pagar.pagoMes) }]),
          ]} />
        </div>
      </Flex>
    )}</ConteudoCartao>
  );
};

const Consignados: React.FC<PropsCartaoInicio> = ({ tamanho }) => {
  const carga = useCarga(portalApi.carregar);
  return (
    <ConteudoCartao carga={carga}>{d => {
      const r = resumoDosProdutos(d.itens);
      return (
        <NumerosCartao tamanho={tamanho} itens={[
          { rotulo: 'Produtos com saldo', valor: `${r.comSaldo} de ${r.produtos}` },
          { rotulo: 'Valor de venda', valor: brl0(r.valorVenda) },
          ...(r.semPreco ? [{ rotulo: 'Sem preço', valor: r.semPreco, cor: CORES.aviso, dica: 'Produtos sem preço não vendem no PDV da loja.' }] : []),
        ]} />
      );
    }}</ConteudoCartao>
  );
};

const Atalhos: React.FC<PropsCartaoInicio> = ({ atalhos, tamanho }) => {
  const navigate = useNavigate();
  if (!atalhos.length) return <Text type="secondary">Nenhum atalho: escolha as telas em Personalizar.</Text>;
  return (
    <Flex gap={8} wrap vertical={tamanho === 'COMPACTO' && atalhos.length <= 4}>
      {atalhos.map(r => <Button key={r} onClick={() => navigate(r)}>{tituloDaRota(r).split(' › ').pop()}</Button>)}
    </Flex>
  );
};

export const CARTOES_NUCLEO: CartaoInicio[] = [
  { id: 'TAREFAS', titulo: 'Tarefas do dia', descricao: 'O que está atrasado, o que é para hoje e para a semana (a central do dia).',
    icone: <CheckSquareOutlined />, rota: '/inicio/tarefas', ordem: 10, tamanho: 'DESTAQUE', pacotes: ['LOJA'], Componente: Tarefas },
  { id: 'VENDAS_CAIXA', titulo: 'Vendas e caixa de hoje', descricao: 'Vendido, quantidade, ticket médio, lucro e o caixa aberto.',
    icone: <ShopOutlined />, rota: '/vendas', ordem: 20, tamanho: 'NORMAL', pacotes: ['LOJA'], Componente: VendasCaixa },
  { id: 'FINANCEIRO', titulo: 'Financeiro', descricao: 'Contas a receber e a pagar: vencido, para hoje e próximos dias.',
    icone: <DollarOutlined />, rota: '/financeiro/painel', ordem: 30, tamanho: 'NORMAL', Componente: Financeiro },
  { id: 'CONSIGNADO', titulo: 'Produtos consignados', descricao: 'Os seus produtos na loja parceira: saldo, valor e sem preço.',
    icone: <ShoppingOutlined />, rota: ROTA_DO_PARCEIRO, ordem: 50, tamanho: 'COMPACTO', condicao: c => c.consignado, Componente: Consignados },
  { id: 'ATALHOS', titulo: 'Atalhos', descricao: 'As telas que você mais usa, a um clique.',
    icone: <RocketOutlined />, ordem: 90, tamanho: 'NORMAL', Componente: Atalhos },
];

/** Atalhos de quem ainda não escolheu os seus. */
export const atalhosPadrao = (pacote: 'LOJA' | 'SERVICOS') => (pacote === 'LOJA'
  ? ['/vendas/pdv', '/compras/entrada-nfe', '/vendas/orcamentos', '/estoque/inventario', '/compras/inteligente', '/estoque/onde-focar']
  : ['/financeiro', '/financeiro/pagar', '/parceiros/clientes']);
