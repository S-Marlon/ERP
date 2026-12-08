// Campos de equipe do relatório técnico: a equipe e os equipamentos vêm do cadastro (Agenda › Equipe e Equipamentos),
// com o nome de quem não está cadastrado digitado na hora. Na obra, sugere quem a agenda escalou. Grava texto
// ("João, Pedro, Sonda Prominas"), que é o que sai no impresso. Servem no Form (value/onChange).
import React, { useEffect, useState } from 'react';
import { AutoComplete, Button, Select, Typography } from 'antd';
import { agendaApi, Compromisso, Equipamento, FUNCOES_EQUIPE, Membro, TIPOS_EQUIPAMENTO, TipoEquipamento } from './obrasApi';
import { equipeDaAgenda, listaDaEquipe, textoDaEquipe } from './equipeObra';

const { Text } = Typography;

// cadastro lido uma vez por tela (os campos da perfuração e da bomba usam o mesmo)
let cadastro: Promise<{ equipe: Membro[]; equipamentos: Equipamento[] }> | null = null;
const lerCadastro = () => {
  if (!cadastro) {
    cadastro = Promise.all([agendaApi.equipe(), agendaApi.equipamentos()]).then(([equipe, equipamentos]) => ({ equipe, equipamentos }));
    cadastro.catch(() => { cadastro = null; });
  }
  return cadastro;
};
const useCadastro = () => {
  const [c, setC] = useState<{ equipe: Membro[]; equipamentos: Equipamento[] }>({ equipe: [], equipamentos: [] });
  useEffect(() => { lerCadastro().then(setC).catch(() => undefined); }, []);
  return c;
};

/** Equipe e equipamentos da etapa (escolher vários; dá para digitar quem não está no cadastro). */
export const CampoEquipe: React.FC<{
  value?: string | null; onChange?: (v: string | null) => void;
  /** Tipos de equipamento que fazem sentido aqui (ex.: sonda e compressor na perfuração) */
  tipos?: TipoEquipamento[];
  /** Obra: sugere a equipe escalada na agenda */
  idObra?: number;
}> = ({ value, onChange, tipos, idObra }) => {
  const { equipe, equipamentos } = useCadastro();
  const [agenda, setAgenda] = useState<Compromisso[]>([]);
  useEffect(() => { if (idObra) agendaApi.daObra(idObra).then(setAgenda).catch(() => setAgenda([])); }, [idObra]);
  const lista = listaDaEquipe(value);
  const sugestao = idObra && !lista.length ? equipeDaAgenda(agenda, tipos) : [];
  const mudar = (l: string[]) => onChange?.(textoDaEquipe(l) || null);
  return (
    <div>
      <Select mode="tags" value={lista} onChange={mudar} style={{ width: '100%' }} tokenSeparators={[',']} placeholder="Escolha do cadastro ou digite o nome"
        options={[
          { label: 'Equipe', options: equipe.map(m => ({ value: m.nome, label: <>{m.nome} <Text type="secondary" style={{ fontSize: 12 }}>{FUNCOES_EQUIPE[m.funcao]}</Text></> })) },
          { label: 'Equipamentos', options: equipamentos.filter(e => !tipos || tipos.includes(e.tipo)).map(e => ({ value: e.nome, label: <>{e.nome} <Text type="secondary" style={{ fontSize: 12 }}>{TIPOS_EQUIPAMENTO[e.tipo]}</Text></> })) },
        ].filter(g => g.options.length)} />
      {sugestao.length > 0 && (
        <Text type="secondary" style={{ fontSize: 12 }}>
          Na agenda: {sugestao.join(', ')}{' '}
          <Button type="link" size="small" style={{ padding: 0, height: 'auto', fontSize: 12 }} onClick={() => mudar(sugestao)}>usar</Button>
        </Text>
      )}
    </div>
  );
};

/** Responsável (um nome): da equipe cadastrada ou digitado (com o registro, ex.: "João Silva · CREA 12345"). */
export const CampoResponsavel: React.FC<{ value?: string | null; onChange?: (v: string | null) => void; placeholder?: string }> = ({ value, onChange, placeholder }) => {
  const { equipe } = useCadastro();
  const texto = String(value || '').toLowerCase();
  return (
    <AutoComplete value={value || ''} onChange={v => onChange?.(v || null)} placeholder={placeholder} style={{ width: '100%' }}
      options={equipe.filter(m => !texto || m.nome.toLowerCase().includes(texto)).map(m => ({ value: m.nome, label: <>{m.nome} <Text type="secondary" style={{ fontSize: 12 }}>{FUNCOES_EQUIPE[m.funcao]}</Text></> }))} />
  );
};
