// Formulário "Dados da obra" em etapas: o que cada etapa pede, se já está completa e o resumo do que foi preenchido
// (aparece na lista de etapas, à esquerda). Regras puras, com teste.
import type { ObraForm, Servico } from './obrasApi';

export type EtapaForm = 'CLIENTE' | 'POCO' | 'VALORES' | 'PAGAMENTO' | 'PDF' | 'OUTROS';
export type NivelEtapa = 'obrigatório' | 'recomendado' | 'opcional';
export type ModoPocoForm = 'EXISTENTE' | 'NOVO' | 'DEPOIS';

export interface EtapaDoForm { etapa: EtapaForm; titulo: string; nivel: NivelEtapa; ajuda: string; completa: boolean; resumo: string | null }

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const etapasDoFormObra = (p: {
  f: ObraForm; cliente: string | null; servicos: Record<Servico, string>; modoPoco: ModoPocoForm; nomePoco: string | null; novoPocoNome: string | null;
  /** Poço a perfurar: onde é a obra (endereço, bairro, cidade), se já foi preenchido. */
  localDepois?: string | null;
}): EtapaDoForm[] => {
  const { f } = p;
  const servicos = f.servicos.map(s => p.servicos[s]).join(' + ');
  return [
    {
      etapa: 'CLIENTE', titulo: 'Cliente e serviço', nivel: 'obrigatório',
      ajuda: 'Para quem é a obra e o que vai ser feito. É o mínimo para criar a obra; o resto pode ficar para depois.',
      completa: Boolean(p.cliente && f.servicos.length), resumo: [p.cliente, servicos].filter(Boolean).join(' · ') || null,
    },
    {
      etapa: 'POCO', titulo: 'Poço', nivel: 'recomendado',
      ajuda: 'Em qual poço é a obra. Na perfuração de um poço novo, ele pode ser criado sozinho ao concluir, com o que o relatório mediu.',
      completa: (p.modoPoco === 'DEPOIS' && !!p.localDepois) || (p.modoPoco === 'EXISTENTE' && !!f.idPoco) || p.modoPoco === 'NOVO',
      resumo: p.modoPoco === 'DEPOIS' ? (p.localDepois ? `a perfurar · ${p.localDepois}` : 'a perfurar (sem local)') : p.modoPoco === 'NOVO' ? `novo: ${p.novoPocoNome || 'poço do cliente'}` : p.nomePoco,
    },
    {
      etapa: 'VALORES', titulo: 'Metragem e valor', nivel: 'recomendado',
      ajuda: 'O que foi contratado: os metros, o valor e o preço de cada metro além do previsto (o excedente).',
      completa: Boolean(f.metrosPrevistos && f.valorContratado),
      resumo: [f.metrosPrevistos && `${f.metrosPrevistos} m`, f.valorContratado && brl(f.valorContratado)].filter(Boolean).join(' · ') || null,
    },
    {
      etapa: 'PAGAMENTO', titulo: 'Pagamento e garantia', nivel: 'recomendado',
      ajuda: 'Sinal, se tem preço parcelado no cartão e a garantia. O sinal "antes" segura o início da obra até ser recebido.',
      completa: f.garantiaMeses !== null && f.garantiaMeses !== undefined,
      resumo: [f.valorSinal ? `sinal ${brl(f.valorSinal)}` : 'sem sinal', f.garantiaMeses !== null && f.garantiaMeses !== undefined ? `garantia ${f.garantiaMeses} meses` : null].filter(Boolean).join(' · '),
    },
    {
      etapa: 'PDF', titulo: 'Orçamento em PDF', nivel: 'opcional',
      ajuda: 'O que sai escrito no orçamento para o cliente: o escopo, o prazo, a forma de pagamento e a validade. Vazio, usa o padrão da configuração.',
      completa: Boolean(f.escopo || f.prazoExecucaoDias || f.formaPagamento || f.validadeOrcamentoDias),
      resumo: [f.prazoExecucaoDias && `prazo ${f.prazoExecucaoDias} dias`, f.escopo && 'com escopo'].filter(Boolean).join(' · ') || null,
    },
    {
      etapa: 'OUTROS', titulo: 'Outros', nivel: 'opcional',
      ajuda: 'Um título para achar a obra, quando ela deve começar e uma observação interna.',
      completa: Boolean(f.titulo || f.dataPrevisao || f.observacao), resumo: f.titulo || null,
    },
  ];
};

/** O que impede salvar (só o obrigatório): leva o formulário até a etapa que falta. */
export const faltaObrigatorio = (etapas: EtapaDoForm[]) => etapas.find(e => e.nivel === 'obrigatório' && !e.completa) ?? null;
