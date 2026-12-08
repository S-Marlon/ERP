// Campo "Grupo de preço" do cadastro do cliente (preço profissional): escolhe o grupo e grava na hora.
import React, { useEffect, useState } from 'react';
import { Select, Space, Typography, message } from 'antd';
import { Link } from 'react-router-dom';
import { GrupoPreco, gruposPrecoApi } from './gruposPrecoApi';
import { pct0 as pct } from '../../../shared/utils/formatar';


export const GrupoPrecoCliente: React.FC<{ idPessoa: number }> = ({ idPessoa }) => {
  const [grupos, setGrupos] = useState<GrupoPreco[]>([]);
  const [atual, setAtual] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    Promise.all([gruposPrecoApi.listar(), gruposPrecoApi.grupoDoCliente(idPessoa)])
      .then(([lista, g]) => { if (ativo) { setGrupos(lista); setAtual(g?.idGrupo ?? null); } })
      .catch(e => message.error(e instanceof Error ? e.message : 'Erro.'))
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [idPessoa]);

  const mudar = async (idGrupo: number | null) => {
    setSalvando(true);
    try {
      await gruposPrecoApi.definirGrupo(idPessoa, idGrupo);
      setAtual(idGrupo);
      message.success(idGrupo ? 'Cliente no grupo de preço.' : 'Cliente sem grupo de preço.');
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSalvando(false); }
  };

  const grupo = grupos.find(g => g.idGrupo === atual);
  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      <Select allowClear placeholder="Sem grupo (preço normal)" style={{ width: '100%', maxWidth: 360 }} loading={carregando || salvando}
        value={atual ?? undefined} onChange={v => void mudar(v ?? null)}
        options={grupos.map(g => ({ value: g.idGrupo, label: `${g.nome}${g.ativo ? '' : ' (desligado)'}` }))} />
      {grupo && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {grupo.regras.length
            ? grupo.regras.map(r => `${r.nomeAlvo}: −${pct(r.desconto)}`).join(' · ')
            : 'O grupo ainda não tem regras.'}
        </Typography.Text>
      )}
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Grupos e regras em <Link to="/vendas/precos-profissionais">Vendas › Preço profissional</Link>.
      </Typography.Text>
    </Space>
  );
};

export default GrupoPrecoCliente;
