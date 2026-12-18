// Venda feita no modo offline do PDV (sem conexão): o navegador guarda e manda depois, com o código único dela e a hora
// em que foi feita. O que a venda online recusaria (estoque, crédito, desconto sem senha) aqui não recusa — a venda já
// aconteceu no balcão —, mas fica anotado em `conferir_offline` para o dono olhar. Ver docs/plano-pdv-offline.md.
import { ErroVenda } from './vendaPdv';

export interface VendaOffline { codigo: string; feitaEm: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê `offline: { codigo, feitaEm }` do corpo; null = venda online. feitaEm sai no formato do banco (hora local). */
export const lerVendaOffline = (corpo: any, agora = new Date()): VendaOffline | null => {
  const o = corpo?.offline;
  if (!o) return null;
  const codigo = String(o.codigo || '').trim().toLowerCase();
  if (!UUID.test(codigo)) throw new ErroVenda('Registro feito sem conexão chegou sem código válido.');
  const d = new Date(String(o.feitaEm || ''));
  if (Number.isNaN(d.getTime())) throw new ErroVenda('Registro feito sem conexão chegou sem a hora em que foi feito.');
  // relógio do computador adiantado: não deixa a venda no futuro
  const quando = d.getTime() > agora.getTime() ? agora : d;
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    codigo,
    feitaEm: `${quando.getFullYear()}-${p(quando.getMonth() + 1)}-${p(quando.getDate())} ${p(quando.getHours())}:${p(quando.getMinutes())}:${p(quando.getSeconds())}`,
  };
};

/** O que conferir na venda offline, numa linha só (cabe nos 255 da coluna). */
export const textoConferir = (avisos: string[]) => {
  const t = [...new Set(avisos.map(a => a.trim()).filter(Boolean))].join(' | ');
  return t ? (t.length > 255 ? `${t.slice(0, 252)}...` : t) : null;
};
