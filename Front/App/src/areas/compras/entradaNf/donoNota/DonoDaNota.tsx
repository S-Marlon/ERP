// Dono da mercadoria da nota de entrada (consignação): nossa ou de um parceiro. Nota do parceiro entra no estoque como
// dele e não gera conta a pagar nossa (a cobrança fica dispensada). Mostra a sugestão (CNPJ do destinatário, CFOP de
// consignação ou categorias do parceiro); quem decide é o operador. Sem parceiro cadastrado, não aparece.
import React, { useEffect, useState } from 'react';
import { Alert, Button, Select, Space, Tag, Typography, message } from 'antd';
import { API_URL } from '../../../../shared/api/config';

const { Text } = Typography;
const API = `${API_URL}/api/compras/lotes`;

export interface DonoNota {
  idParceiro: number | null; parceiro: string | null; editavel: boolean;
  parceiros: Array<{ id: number; nome: string; ativo: boolean }>;
  sugestao: { idParceiro: number; motivo: string } | null;
}

const ler = async <T,>(r: Response, erro: string): Promise<T> => {
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d.error) throw new Error('Rota não encontrada: reinicie o backend.');
  if (!r.ok) throw new Error(d.error || erro);
  return d as T;
};
export const donoNotaApi = {
  carregar: async (loteId: number) => ler<DonoNota>(await fetch(`${API}/${loteId}/dono`), 'Erro ao carregar o dono da nota.'),
  definir: async (loteId: number, idParceiro: number | null) => ler(await fetch(`${API}/${loteId}/dono`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idParceiro }),
  }), 'Erro ao definir o dono da nota.'),
};

export const DonoDaNota: React.FC<{ loteId: number; readOnly?: boolean; onMudou?: () => void }> = ({ loteId, readOnly, onMudou }) => {
  const [dono, setDono] = useState<DonoNota | null>(null);
  const [salvando, setSalvando] = useState(false);
  const carregar = () => donoNotaApi.carregar(loteId).then(setDono).catch(() => setDono(null));
  useEffect(() => { carregar(); }, [loteId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dono || (!dono.parceiros.length && !dono.idParceiro)) return null;

  const definir = async (idParceiro: number | null) => {
    setSalvando(true);
    try {
      await donoNotaApi.definir(loteId, idParceiro);
      message.success(idParceiro ? 'Nota marcada como do parceiro: a cobrança ficou dispensada.' : 'Nota marcada como nossa.');
      await carregar();
      onMudou?.();
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSalvando(false); }
  };
  const podeMudar = dono.editavel && !readOnly;
  const nomeSugerido = dono.sugestao ? dono.parceiros.find(p => p.id === dono.sugestao!.idParceiro)?.nome : null;

  return (
    <div style={{ marginTop: 6 }}>
      <Space wrap size={6}>
        <Text type="secondary" style={{ fontSize: 12 }}>Dono da mercadoria:</Text>
        {podeMudar ? (
          <Select size="small" style={{ width: 230 }} loading={salvando} value={dono.idParceiro ?? 0} onChange={v => definir(v || null)}
            options={[{ value: 0, label: 'Nossa' }, ...dono.parceiros.filter(p => p.ativo).map(p => ({ value: p.id, label: `Parceiro: ${p.nome}` }))]} />
        ) : dono.idParceiro ? <Tag color="purple" style={{ margin: 0 }}>{dono.parceiro}</Tag> : <Tag style={{ margin: 0 }}>Nossa</Tag>}
      </Space>
      {dono.idParceiro ? (
        <Alert type="info" showIcon style={{ marginTop: 6, borderColor: '#d3adf7', background: '#f9f0ff' }}
          message={<span>Mercadoria de <b>{dono.parceiro}</b> (consignação): entra na prateleira como dele, pelo custo da nota, e não gera conta a pagar nossa.</span>} />
      ) : dono.sugestao && podeMudar ? (
        <Alert type="warning" showIcon style={{ marginTop: 6 }}
          message={<span>Parece ser nota de <b>{nomeSugerido}</b>: {dono.sugestao.motivo}</span>}
          action={<Button size="small" loading={salvando} onClick={() => definir(dono.sugestao!.idParceiro)}>Marcar como de {nomeSugerido}</Button>} />
      ) : null}
    </div>
  );
};
