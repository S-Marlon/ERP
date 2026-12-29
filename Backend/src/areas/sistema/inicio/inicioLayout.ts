// Tela Início personalizável: regra pura de como o layout chega do front e é gravado (sistema_inicio_layouts.layout, JSON).
// Quais cartões existem é coisa do front (núcleo + módulos ligados); aqui só se confere a forma e o tamanho.
export class ErroInicio extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const TAMANHOS = ['DESTAQUE', 'NORMAL', 'COMPACTO'] as const;
export type Tamanho = typeof TAMANHOS[number];
export interface CartaoLayout { id: string; tamanho: Tamanho; visivel: boolean }
export interface LayoutInicio { cartoes: CartaoLayout[]; atalhos: string[] }

const MAX_CARTOES = 40;
const MAX_ATALHOS = 16;

/** Layout vindo do corpo da requisição: confere e limpa (id repetido some; tamanho estranho vira NORMAL). */
export const lerLayout = (v: unknown): LayoutInicio => {
  if (!v || typeof v !== 'object') throw new ErroInicio('Layout do Início inválido.');
  const bruto = v as { cartoes?: unknown; atalhos?: unknown };
  if (!Array.isArray(bruto.cartoes)) throw new ErroInicio('Layout do Início sem a lista de cartões.');
  const vistos = new Set<string>();
  const cartoes: CartaoLayout[] = [];
  for (const c of bruto.cartoes.slice(0, MAX_CARTOES) as any[]) {
    const id = String(c?.id ?? '').trim().slice(0, 40);
    if (!/^[A-Z0-9_]+$/.test(id) || vistos.has(id)) continue;
    vistos.add(id);
    const tamanho = (TAMANHOS as readonly string[]).includes(c?.tamanho) ? c.tamanho as Tamanho : 'NORMAL';
    cartoes.push({ id, tamanho, visivel: c?.visivel !== false });
  }
  const atalhos = Array.isArray(bruto.atalhos)
    ? [...new Set((bruto.atalhos as unknown[]).map(a => String(a ?? '').trim().slice(0, 120)).filter(a => a.startsWith('/')))].slice(0, MAX_ATALHOS)
    : [];
  return { cartoes, atalhos };
};

/** Layout lido do banco (texto JSON): se estiver estragado, volta null (a tela usa o padrão). */
export const layoutDoBanco = (texto: unknown): LayoutInicio | null => {
  if (typeof texto !== 'string' || !texto.trim()) return null;
  try { return lerLayout(JSON.parse(texto)); } catch { return null; }
};
