// Kit do núcleo para mostrar valores (áreas e módulos plugáveis usam daqui; o núcleo nunca importa módulo).
// Um jeito só de mostrar dinheiro, porcentagem e data no sistema inteiro. Vazio vira "—" nas versões "OuTraco".

const real = (casasMin: number, casasMax: number) => ({ style: 'currency', currency: 'BRL', minimumFractionDigits: casasMin, maximumFractionDigits: casasMax }) as const;

/** R$ 1.234,56 (vazio ou inválido = R$ 0,00). */
export const brl = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', real(2, 2));

/**
 * "R$ 1.234,56" com espaço comum, para texto que sai do sistema (WhatsApp, PDF, proposta). O brl usa o espaço fixo do
 * navegador, que o gerador de PDF pode desenhar errado e que não bate com o texto digitado.
 */
export const brlTexto = (v: number | null | undefined) =>
  `R$ ${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** R$ 1.234,56 ou "—" quando não há valor (null/undefined). */
export const brlOuTraco = (v: number | null | undefined) => (v === null || v === undefined ? '—' : brl(v));

/** R$ 1.235 (sem centavos: painéis e totais grandes). */
export const brl0 = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', real(0, 0));

/** R$ 1,2345 (até 4 casas: custo unitário, preço de fracionado). */
export const brl4 = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', real(2, 4));

/** 0,123 → "12,3%" (fração; até 1 casa); vazio = "—". */
export const pct = (v: number | null | undefined) =>
  (v === null || v === undefined ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);

/** 0,123 → "12%" (fração, sem casas); vazio = "—". */
export const pct0 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);

/** Data de hoje no fuso do computador (AAAA-MM-DD). Não usar toISOString: é UTC e vira o dia seguinte à noite. */
export const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "2026-12-08" (ou com hora) → "08/12/2026"; vazio = "—". */
export const dataBr = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');

/** Escapa texto para montar HTML de impressão (& < > "). */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
