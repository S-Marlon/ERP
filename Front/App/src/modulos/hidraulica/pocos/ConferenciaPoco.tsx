// Conferência do poço: aponta as divergências de metragem (contrato, relatório, ficha do poço, etapas de perfuração,
// perfil geológico) com o botão da correção. Fica na obra aberta e na ficha do poço. Regras em conferenciaPoco.ts.
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Flex, Space, Tag, Typography, message } from 'antd';
import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { obrasApi, PocoCompleto } from './obrasApi';
import { comEtapaNova, conferirPoco, Correcao, Divergencia, etapasDaEstrutura, perfilAte } from './conferenciaMetragem';
import { abrirFichaPoco } from './navPocos';

const { Text } = Typography;
const COR = { ALTA: 'red', MEDIA: 'orange', BAIXA: 'default' } as const;

export const ConferenciaPoco: React.FC<{
  idPoco: number | null;
  /** Na obra: metros contratados, profundidade do relatório e se o excedente já foi lançado */
  contratadoM?: number | null; relatorioM?: number | null; excedenteCobrado?: boolean;
  onCobrarExcedente?: () => void;
  /** Depois de corrigir (para a tela de quem chamou recarregar) */
  onCorrigido?: () => void;
  /** Muda quando quem chamou recarregou (relatório salvo, adicional lançado) */
  versao?: number;
  /** Sem divergência, mostra a linha "metragem confere" (na ficha do poço fica escondida) */
  mostrarOk?: boolean;
}> = ({ idPoco, contratadoM = null, relatorioM = null, excedenteCobrado = false, onCobrarExcedente, onCorrigido, versao, mostrarOk = true }) => {
  const [poco, setPoco] = useState<PocoCompleto | null>(null);
  const [corrigindo, setCorrigindo] = useState<string | null>(null);
  const carregar = useCallback(() => {
    if (!idPoco) { setPoco(null); return; }
    obrasApi.pocoCompleto(idPoco).then(setPoco).catch(() => setPoco(null));
  }, [idPoco]);
  useEffect(() => { carregar(); }, [carregar, versao]);

  // a estrutura que se edita é a do próprio poço; sem ela, a juntada dos relatórios das obras
  const estrutura = poco?.estruturaPropria || poco?.estrutura || null;
  const etapas = etapasDaEstrutura(estrutura);
  const lista = conferirPoco({
    contratadoM, relatorioM, pocoM: poco?.poco.profundidadeM ?? null, perfuracoes: idPoco ? etapas : [],
    perfilAteM: idPoco ? perfilAte(estrutura) : null, excedenteCobrado,
  })
    // sem poço ainda (criado ao concluir a perfuração), só o que não mexe no poço
    .filter(d => idPoco || d.correcao.tipo === 'COBRAR_EXCEDENTE');

  const corrigir = async (d: Divergencia) => {
    const c: Correcao = d.correcao;
    if (c.tipo === 'COBRAR_EXCEDENTE') { onCobrarExcedente?.(); return; }
    if (!idPoco) return;
    if (c.tipo === 'ABRIR_ESTRUTURA') { abrirFichaPoco(idPoco, 'ESTRUTURA'); return; }
    setCorrigindo(d.codigo);
    try {
      if (c.tipo === 'ATUALIZAR_POCO') await obrasApi.salvarProfundidadePoco(idPoco, c.profundidade);
      else await obrasApi.salvarEstruturaPoco(idPoco, comEtapaNova(estrutura, c));
      message.success('Corrigido.');
      carregar();
      onCorrigido?.();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao corrigir.'); } finally { setCorrigindo(null); }
  };

  if (!lista.length) {
    if (!mostrarOk || (!relatorioM && !poco?.poco.profundidadeM)) return null;
    const partes = [contratadoM && `contrato ${contratadoM} m`, relatorioM && `relatório ${relatorioM} m`, poco?.poco.profundidadeM && `ficha ${poco.poco.profundidadeM} m`,
      etapas.length && `etapas até ${Math.max(...etapas.map(e => e.ate))} m`].filter(Boolean).join(' · ');
    return <Text type="secondary" style={{ fontSize: 12 }}><CheckCircleOutlined style={{ color: '#52c41a' }} /> Metragem confere{partes ? `: ${partes}` : ''}.</Text>;
  }
  return (
    <div style={{ border: '1px solid #ffd591', background: '#fff7e6', borderRadius: 6, padding: '8px 12px' }}>
      <Text strong><WarningOutlined style={{ color: '#fa8c16' }} /> Conferência do poço: {lista.length} divergência(s)</Text>
      <Space direction="vertical" size={6} style={{ width: '100%', marginTop: 6 }}>
        {lista.map(d => (
          <Flex key={d.codigo + d.texto} justify="space-between" align="center" gap={8} wrap>
            <span><Tag color={COR[d.gravidade]} style={{ marginInlineEnd: 6 }}>{d.gravidade === 'ALTA' ? 'importante' : d.gravidade === 'MEDIA' ? 'corrigir' : 'conferir'}</Tag>{d.texto}</span>
            <Button size="small" type={d.gravidade === 'BAIXA' ? 'default' : 'primary'} loading={corrigindo === d.codigo} onClick={() => void corrigir(d)}>{d.botao}</Button>
          </Flex>
        ))}
      </Space>
    </div>
  );
};

export default ConferenciaPoco;
