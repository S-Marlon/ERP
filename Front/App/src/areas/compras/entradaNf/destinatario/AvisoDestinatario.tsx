// Aviso da Entrada de NF quando a nota não saiu para o CNPJ da loja (CPF do sócio, CPF/CNPJ de terceiro): o operador
// diz quem pagou. Da loja paga pelo sócio (aporte ou reembolso), da loja paga por terceiro (reembolso) ou mercadoria do
// terceiro (consignação, pelo "Dono da mercadoria"). Some quando a nota é da loja e foi paga por ela.
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Checkbox, Col, Form, Input, Modal, Radio, Row, Select, Space, Typography, message } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { CampoData } from '../../../../shared/formularios/CamposNumero';
import { nomeSugerido, OrigemPagamento, PagamentoDaNota, pagamentoNotaApi, precisaAvisar, resumoDoPagamento, textoDestinatario } from './destinatarioNota';

const { Text } = Typography;

type Opcao = OrigemPagamento | 'DO_TERCEIRO';

const FORMAS = [
  { value: 'PIX', label: 'PIX' }, { value: 'TRANSFERENCIA', label: 'Transferência' }, { value: 'DINHEIRO', label: 'Dinheiro' },
];

export const AvisoDestinatario: React.FC<{ loteId: number; readOnly?: boolean; onMudou?: () => void }> = ({ loteId, readOnly, onMudou }) => {
  const navigate = useNavigate();
  const [dados, setDados] = useState<PagamentoDaNota | null>(null);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [opcao, setOpcao] = useState<Opcao>('SOCIO');
  const [nome, setNome] = useState('');
  const [reembolsar, setReembolsar] = useState(false);
  const [vencimento, setVencimento] = useState<Dayjs | null>(dayjs());
  const [forma, setForma] = useState('PIX');

  const carregar = () => pagamentoNotaApi.carregar(loteId).then(setDados).catch(() => setDados(null));
  useEffect(() => { carregar(); }, [loteId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dados || !precisaAvisar(dados)) return null;

  const podeMudar = dados.editavel && !readOnly;
  const abrir = () => {
    setOpcao(dados.idParceiro ? 'DO_TERCEIRO' : dados.origem === 'LOJA' ? 'SOCIO' : dados.origem);
    setNome(nomeSugerido(dados));
    setReembolsar(Boolean(dados.reembolso));
    setVencimento(dados.reembolso ? dayjs(dados.reembolso.vencimento) : dayjs());
    setAberto(true);
  };

  const salvar = async () => {
    if (opcao === 'DO_TERCEIRO') { setAberto(false); return; }
    const comReembolso = opcao === 'TERCEIRO' || (opcao === 'SOCIO' && reembolsar);
    if (opcao !== 'LOJA' && nome.trim().length < 2) { message.warning('Informe o nome de quem pagou.'); return; }
    if (comReembolso && !vencimento) { message.warning('Informe o vencimento do reembolso.'); return; }
    setSalvando(true);
    try {
      await pagamentoNotaApi.definir(loteId, {
        origem: opcao, nome: nome.trim(), reembolsar: comReembolso, vencimento: vencimento?.format('YYYY-MM-DD') || null, forma,
      });
      message.success(opcao === 'LOJA' ? 'Nota marcada como paga pela loja.'
        : comReembolso ? 'Reembolso lançado no contas a pagar.' : 'Nota marcada como aporte do sócio: sem conta a pagar.');
      setAberto(false);
      await carregar();
      onMudou?.();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setSalvando(false);
    }
  };

  const decidido = dados.origem !== 'LOJA';
  const destino = textoDestinatario(dados.destinatario);
  const comReembolso = opcao === 'TERCEIRO' || (opcao === 'SOCIO' && reembolsar);

  return (
    <>
      <Alert
        type={decidido ? 'info' : 'warning'} showIcon style={{ marginTop: 6 }}
        message={decidido
          ? <span>Nota emitida para {destino}. <b>{resumoDoPagamento(dados)}</b></span>
          : <span>Nota emitida para <b>{destino}</b>, não para o CNPJ da loja. Quem pagou esta compra?</span>}
        action={podeMudar ? <Button size="small" type={decidido ? 'default' : 'primary'} onClick={abrir}>{decidido ? 'Alterar' : 'Informar quem pagou'}</Button> : undefined}
      />

      <Modal
        open={aberto} title="Quem pagou esta nota?" onCancel={() => setAberto(false)} destroyOnHidden width={620}
        okText={opcao === 'DO_TERCEIRO' ? 'Fechar' : 'Salvar'} cancelText="Cancelar" onOk={salvar} confirmLoading={salvando}
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          A nota saiu para {destino}. Valor da nota: {dados.valorNota.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.
        </Text>
        <Radio.Group value={opcao} onChange={e => setOpcao(e.target.value)} style={{ width: '100%' }}>
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <Radio value="SOCIO"><b>É da loja, paga pelo sócio</b> <Text type="secondary">· aporte (sem conta a pagar) ou a loja reembolsa</Text></Radio>
            <Radio value="TERCEIRO"><b>É da loja, paga por terceiro</b> <Text type="secondary">· a loja reembolsa quem pagou</Text></Radio>
            <Radio value="DO_TERCEIRO"><b>A mercadoria é do terceiro</b> <Text type="secondary">· consignação: entra no estoque como dele</Text></Radio>
            <Radio value="LOJA"><b>Paga pela loja</b> <Text type="secondary">· a nota só saiu em outro nome</Text></Radio>
          </Space>
        </Radio.Group>

        {(opcao === 'SOCIO' || opcao === 'TERCEIRO') && (
          <Form layout="vertical" style={{ marginTop: 16 }}>
            <Form.Item label={opcao === 'SOCIO' ? 'Sócio que pagou' : 'Quem pagou'} required style={{ marginBottom: 8 }}>
              <Input value={nome} onChange={e => setNome(e.target.value)} maxLength={100} placeholder="Nome" autoFocus />
            </Form.Item>
            {opcao === 'SOCIO' && (
              <Checkbox checked={reembolsar} onChange={e => setReembolsar(e.target.checked)} style={{ marginBottom: 8 }}>
                A loja vai reembolsar o sócio (lança no contas a pagar). Sem marcar, fica como aporte do sócio.
              </Checkbox>
            )}
            {comReembolso && (
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item label="Vencimento do reembolso" required style={{ marginBottom: 0 }}>
                    <CampoData value={vencimento} onChange={v => setVencimento(v as Dayjs | null)} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item label="Forma" style={{ marginBottom: 0 }}>
                    <Select value={forma} onChange={setForma} options={FORMAS} />
                  </Form.Item>
                </Col>
              </Row>
            )}
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
              {comReembolso
                ? `Vai lançar no contas a pagar: reembolso para ${nome.trim() || '...'} no valor da nota. A cobrança do fornecedor não é lançada (já foi paga).`
                : 'A cobrança do fornecedor fica dispensada (o sócio pagou com o dinheiro dele).'}
            </Text>
          </Form>
        )}

        {opcao === 'DO_TERCEIRO' && (
          <Alert type="info" showIcon style={{ marginTop: 16 }}
            message="Use o “Dono da mercadoria” logo acima dos cards da nota e escolha o parceiro: a mercadoria entra como dele e a nota não gera conta a pagar nossa."
            description={<span>Se ele ainda não é parceiro de consignação, cadastre em <a onClick={() => navigate('/estoque/consignacao')}>Estoque › Consignação</a> e volte para esta nota.</span>} />
        )}
      </Modal>
    </>
  );
};
