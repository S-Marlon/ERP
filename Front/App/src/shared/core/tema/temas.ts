// Temas de cor do sistema: cor do menu lateral e cor principal (botões, links, seleção). Cada empresa escolhe o seu em
// Configurações › Dados da Empresa, para o dono distinguir de relance em qual empresa está. Regras puras (sem React).

export interface Tema {
  id: string;
  nome: string;
  /** Fundo do menu lateral (degradê de cima para baixo). */
  menu: string;
  /** Cor principal do antd (colorPrimary). */
  primaria: string;
}

const degrade = (a: string, b: string, c: string, d: string) => `linear-gradient(180deg, ${a} 0%, ${b} 35%, ${c} 85%, ${d} 100%)`;

export const TEMAS: Tema[] = [
  { id: 'VINHO', nome: 'Vinho', menu: degrade('#9c2e2e', '#712626', '#1e0d0d', '#0f0606'), primaria: '#1677ff' }, // o de sempre
  { id: 'OCEANO', nome: 'Oceano', menu: degrade('#1f5fa8', '#174579', '#0b1a2e', '#050c17'), primaria: '#1668dc' },
  { id: 'FLORESTA', nome: 'Floresta', menu: degrade('#2e7d4f', '#215c3a', '#0c2216', '#06110b'), primaria: '#2f8f5b' },
  { id: 'ROXO', nome: 'Roxo', menu: degrade('#6a3fb0', '#4e2f84', '#1a1030', '#0d0818'), primaria: '#722ed1' },
  { id: 'TERRA', nome: 'Terra', menu: degrade('#b35f1f', '#854716', '#2b1607', '#160b03'), primaria: '#d46b08' },
  { id: 'GRAFITE', nome: 'Grafite', menu: degrade('#4a515c', '#363b43', '#15171a', '#0a0b0d'), primaria: '#1677ff' },
];

/** Sem escolha, cada empresa nasce com uma cor diferente (a Atimang fica com a de sempre). */
const PADRAO_POR_EMPRESA: Record<number, string> = { 1: 'VINHO', 2: 'OCEANO', 3: 'FLORESTA' };

export const temaPadraoDaEmpresa = (empresa: number): Tema =>
  TEMAS.find(t => t.id === PADRAO_POR_EMPRESA[empresa]) ?? TEMAS[Math.abs(empresa - 1) % TEMAS.length];

/** Tema escolhido (id guardado nos Dados da Empresa) ou o padrão da empresa. */
export const temaDaEmpresa = (escolhido: string | undefined | null, empresa: number): Tema =>
  TEMAS.find(t => t.id === escolhido) ?? temaPadraoDaEmpresa(empresa);
