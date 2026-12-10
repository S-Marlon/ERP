// Histórico de orçamentos e pedidos (vendas_pedidos_historico): regras puras para comparar os itens de antes e depois
// de uma alteração e montar o texto do evento. Sem banco (o gravador fica em historicoPedidoBanco.ts).

export const EVENTOS_HISTORICO = [
  'CRIADO', 'ALTERADO', 'RENEGOCIADO', 'VALIDADE_RENOVADA', 'PAGAMENTO_RECEBIDO', 'PAGAMENTO_DEVOLVIDO',
  'SUSPENSO', 'VENDIDO', 'VIROU_PEDIDO', 'DEVOLUCAO',
] as const;
export type EventoHistorico = typeof EVENTOS_HISTORICO[number];

/** Uma linha do orçamento/venda como entra na comparação (preço = unitário praticado). */
export interface LinhaHistorico {
  idItem: number; idUnidade: number | null; nome: string; unidade?: string | null;
  quantidade: number; preco: number; total: number;
}

export interface ItemAlterado {
  idItem: number; nome: string; unidade?: string | null;
  quantidadeAntes: number; quantidadeDepois: number; precoAntes: number; precoDepois: number; totalAntes: number; totalDepois: number;
}

export interface DiferencaItens { incluidos: LinhaHistorico[]; removidos: LinhaHistorico[]; alterados: ItemAlterado[] }

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
// mesmo item, mesma unidade e mesmo nome (o nome do kit leva as trocas) = mesma linha
const chave = (l: LinhaHistorico) => `${l.idItem}|${l.idUnidade ?? ''}|${l.nome.trim().toUpperCase()}`;

/** Junta linhas repetidas do mesmo item (soma quantidade e total; preço = total ÷ quantidade). */
const agrupar = (linhas: LinhaHistorico[]) => {
  const m = new Map<string, LinhaHistorico>();
  for (const l of linhas) {
    const k = chave(l);
    const a = m.get(k);
    if (!a) { m.set(k, { ...l }); continue; }
    a.quantidade = r4(a.quantidade + l.quantidade);
    a.total = r2(a.total + l.total);
    a.preco = a.quantidade > 0 ? r4(a.total / a.quantidade) : l.preco;
  }
  return m;
};

/** O que mudou nos itens: incluídos, removidos e alterados (quantidade ou preço). */
export const compararItens = (antes: LinhaHistorico[], depois: LinhaHistorico[]): DiferencaItens => {
  const a = agrupar(antes);
  const d = agrupar(depois);
  const incluidos: LinhaHistorico[] = [];
  const removidos: LinhaHistorico[] = [];
  const alterados: ItemAlterado[] = [];
  for (const [k, l] of d) if (!a.has(k)) incluidos.push(l);
  for (const [k, l] of a) {
    const n = d.get(k);
    if (!n) { removidos.push(l); continue; }
    if (Math.abs(n.quantidade - l.quantidade) > 0.00005 || Math.abs(n.preco - l.preco) > 0.00005) {
      alterados.push({
        idItem: l.idItem, nome: l.nome, unidade: l.unidade ?? n.unidade ?? null,
        quantidadeAntes: l.quantidade, quantidadeDepois: n.quantidade, precoAntes: l.preco, precoDepois: n.preco,
        totalAntes: l.total, totalDepois: n.total,
      });
    }
  }
  return { incluidos, removidos, alterados };
};

export const semDiferenca = (d: DiferencaItens) => !d.incluidos.length && !d.removidos.length && !d.alterados.length;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Resumo curto: "1 item incluído, 2 removidos, 3 alterados" (vazio = nada mudou nos itens). */
export const resumoDiferenca = (d: DiferencaItens) => [
  d.incluidos.length ? plural(d.incluidos.length, 'item incluído', 'itens incluídos') : '',
  d.removidos.length ? plural(d.removidos.length, 'removido', 'removidos') : '',
  d.alterados.length ? plural(d.alterados.length, 'alterado', 'alterados') : '',
].filter(Boolean).join(', ');

const brl = (v: number) => `R$ ${r2(v).toFixed(2).replace('.', ',')}`;

/** Texto do evento de alteração, ex.: "Renegociado: 1 item incluído, 2 alterados · R$ 100,00 → R$ 120,00". */
export const descricaoAlteracao = (rotulo: string, d: DiferencaItens, totalAntes: number, totalDepois: number) => {
  const partes = [resumoDiferenca(d) || 'itens sem mudança'];
  if (Math.abs(totalAntes - totalDepois) >= 0.005) partes.push(`${brl(totalAntes)} → ${brl(totalDepois)}`);
  return `${rotulo}: ${partes.join(' · ')}`.slice(0, 255);
};

/** Alteração que precisa de motivo: orçamento com dinheiro do cliente e algo mudou nos itens ou no total. */
export const exigeMotivo = (recebidoAberto: number, d: DiferencaItens, totalAntes: number, totalDepois: number) =>
  recebidoAberto > 0.004 && (!semDiferenca(d) || Math.abs(totalAntes - totalDepois) >= 0.005);
