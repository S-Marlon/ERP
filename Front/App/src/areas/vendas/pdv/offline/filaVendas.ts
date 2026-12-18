// PDV · modo offline: a venda feita sem conexão. Fica na fila deste computador (IndexedDB) com um código único e a hora
// em que foi feita, e sobe sozinha quando a conexão volta (o servidor não grava duas vezes o mesmo código). Fiado
// offline imprime duas vias da lista de itens com espaço para assinatura. Puro, com teste.
import { brl, esc } from '../../../../shared/utils/formatar';
import type { FormaPagamentoPdv, VendaPdvPayload } from '../services/salesService';

interface BaseFila {
  codigo: string;
  /** hora em que foi feita no balcão (ISO) */
  feitaEm: string;
  operador: string;
  resumo: { cliente: string; total: number; itens: number; formas: string[] };
  /** PENDENTE = esperando conexão; ERRO = o servidor recusou (fica para o operador ver) */
  situacao: 'PENDENTE' | 'ERRO';
  erro?: string;
  tentativas: number;
}
/** Venda feita sem conexão (as guardadas antes da etapa 3 não têm `tipo`). */
export interface EntradaVenda extends BaseFila { tipo?: 'VENDA'; payload: VendaPdvPayload }
export type TipoMovimentoOffline = 'SANGRIA' | 'SUPRIMENTO';
/** Sangria ou suprimento feito sem conexão: sobe para o caixa aberto, na ordem, junto com as vendas. */
export interface EntradaMovimento extends BaseFila { tipo: 'MOVIMENTO'; movimento: { tipo: TipoMovimentoOffline; valor: number; motivo: string } }
export type EntradaFila = EntradaVenda | EntradaMovimento;

export const ehMovimento = (e: EntradaFila): e is EntradaMovimento => e.tipo === 'MOVIMENTO';
export const ROTULO_MOVIMENTO_OFFLINE: Record<TipoMovimentoOffline, string> = { SANGRIA: 'Sangria', SUPRIMENTO: 'Suprimento' };

/** Monta a entrada da fila de uma sangria/suprimento feito sem conexão (o valor em reais, arredondado). */
export const entradaMovimento = (tipo: TipoMovimentoOffline, valor: number, motivo: string, operador: string, codigo: string, agora: Date): EntradaMovimento => {
  const v = Math.round((Number(valor) || 0) * 100) / 100;
  return {
    tipo: 'MOVIMENTO', codigo, feitaEm: agora.toISOString(), operador, situacao: 'PENDENTE', tentativas: 0,
    movimento: { tipo, valor: v, motivo: String(motivo || '').trim().slice(0, 255) },
    resumo: { cliente: ROTULO_MOVIMENTO_OFFLINE[tipo], total: v, itens: 0, formas: ['DINHEIRO'] },
  };
};

/** O que dá para receber sem conexão: dinheiro, Pix, cartão (maquininha), transferência e fiado. Sinal não (o saldo
 *  dele está no servidor). */
export const FORMAS_OFFLINE: FormaPagamentoPdv[] = ['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'TRANSFERENCIA', 'PRAZO'];
export const formasForaDoOffline = (formas: FormaPagamentoPdv[]) => [...new Set(formas.filter(f => !FORMAS_OFFLINE.includes(f)))];

/** Código único da venda (UUID v4); usa o do navegador quando há. */
export const novoCodigo = (): string => {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b: number[] = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  if (c?.getRandomValues) { const u = new Uint8Array(16); c.getRandomValues(u); u.forEach((x, i) => { b[i] = x; }); }
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/** Número que sai no comprovante enquanto a venda não tem o número do servidor: OFF-1A2B3C4D. */
export const numeroOffline = (codigo: string) => `OFF-${codigo.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

/** Ordem de envio: a mais antiga primeiro. */
export const ordemDeEnvio = (fila: EntradaFila[]) => [...fila].sort((a, b) => a.feitaEm.localeCompare(b.feitaEm));

/** Falha que deve parar o envio (sem conexão, servidor sem banco, caixa fechado) ou só marcar esta venda com erro? */
export const pararEnvio = (status: number, codigo?: string) => status === 0 || status >= 500 || codigo === 'CAIXA_FECHADO';

export interface DadosViaFiado {
  numero: string;
  feitaEm: string;
  cliente: { nome: string; documento?: string; telefone?: string | null };
  itens: Array<{ codigo: string; nome: string; quantidade: number; unidade: string; preco: number }>;
  total: number;
  valorFiado: number;
  operador: string;
  /** Feita sem conexão (a nota no pé diz que entra no sistema quando a conexão voltar). */
  offline?: boolean;
}

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Duas vias (loja e cliente) da compra a prazo (fiado/pendurado), em 80 mm, com espaço para assinar. */
export const htmlViasFiado = (d: DadosViaFiado) => {
  const linhas = d.itens.map(i => `<tr><td class="q">${esc(i.quantidade.toLocaleString('pt-BR'))} ${esc(i.unidade)}</td>`
    + `<td>${esc(i.nome)}<div class="cod">${esc(i.codigo)} · ${esc(brl(i.preco))}</div></td><td class="v">${esc(brl(Math.round(i.preco * i.quantidade * 100) / 100))}</td></tr>`).join('');
  const via = (qual: string) => `<section>
    <div class="c b">COMPRA A PRAZO (FIADO)</div><div class="c">${esc(qual)}</div><div class="hr"></div>
    <div>Venda ${esc(d.numero)} · ${esc(quando(d.feitaEm))}</div>
    <div>Cliente: <b>${esc(d.cliente.nome)}</b></div>
    ${d.cliente.documento ? `<div>CPF/CNPJ: ${esc(d.cliente.documento)}</div>` : ''}${d.cliente.telefone ? `<div>Telefone: ${esc(d.cliente.telefone)}</div>` : ''}
    <div class="hr"></div><table>${linhas}</table><div class="hr"></div>
    <div class="f"><span>TOTAL</span><b>${esc(brl(d.total))}</b></div>
    <div class="f"><span>A PRAZO (FIADO)</span><b>${esc(brl(d.valorFiado))}</b></div>
    <div class="ass">________________________________<br>Assinatura do cliente</div>
    <div class="nota">Reconheço a compra dos itens acima. Atendente: ${esc(d.operador)}.${d.offline ? ' Feita sem conexão com o sistema; lançada quando a conexão voltar.' : ''}</div>
    <div class="corte"></div></section>`;
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}@page{size:80mm auto;margin:0}
    body{width:80mm;padding:3mm;font-family:'Courier New',monospace;font-size:11px;font-weight:600;color:#000}
    .c{text-align:center}.b{font-size:13px;font-weight:700}.hr{border-bottom:1px dashed #000;margin:5px 0}
    table{width:100%;border-collapse:collapse}td{padding:2px 1px;vertical-align:top}.q{white-space:nowrap;width:16mm}.v{text-align:right;white-space:nowrap}
    .cod{font-size:9px}.f{display:flex;justify-content:space-between;margin:2px 0}
    .ass{margin-top:16mm;text-align:center}.nota{margin-top:4mm;font-size:9px}.corte{height:14mm;border-bottom:1px dashed #000;margin-bottom:6mm}
  </style></head><body>${via('1ª via · fica na loja')}${via('2ª via · cliente')}</body></html>`;
};
