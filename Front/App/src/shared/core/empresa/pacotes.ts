// Pacote de cada empresa: o que do NÚCLEO ela usa (os módulos já ligam/desligam por empresa em sistema_modulos).
// LOJA = tudo (Atimang); SERVICOS = empresa sem loja (as de poço): sem vendas/PDV, catálogo, estoque e compras.
// Esconde menu, busca de telas e rotas. Como no perfil Balcão, esconder no front não é trava de segurança: a trava
// virá das permissões no backend (docs/plano-usuarios.md). Ver docs/plano-empresas.md (etapa 4).
import type { ItemMenu } from '../../../app/layout/menuRotas';

export type Pacote = 'LOJA' | 'SERVICOS';

export const PACOTES: Record<Pacote, { nome: string; descricao: string }> = {
  LOJA: { nome: 'Loja', descricao: 'Tudo: vendas e PDV, catálogo, estoque, compras, financeiro.' },
  SERVICOS: { nome: 'Serviços', descricao: 'Sem loja: parceiros, financeiro, relatórios e os módulos ligados (frota, poços).' },
};

export const lerPacote = (v: unknown): Pacote => (v === 'SERVICOS' ? 'SERVICOS' : 'LOJA');

/** A loja recebe pelo caixa do dia; a empresa de serviços (sem PDV nem caixa) recebe direto (igual ao backend). */
export const usaCaixa = (pacote: Pacote) => pacote !== 'SERVICOS';

/** Grupos do menu que só a loja tem. */
const GRUPOS_DA_LOJA = ['grp:vendas', 'grp:catalogo', 'grp:estoque', 'grp:compras'];
/** Telas soltas que só fazem sentido com loja (o Início é a central do dia da loja; fundos repõem estoque). */
const TELAS_DA_LOJA = ['/', '/financeiro/fundos', '/financeiro/faturamento'];
/** Rotas (e as sub-rotas) da loja, para bloquear também quem digita o endereço. */
const PREFIXOS_DA_LOJA = ['/vendas', '/catalogo', '/estoque', '/compras', '/stagings', '/pedidos', '/financeiro/fundos', '/financeiro/faturamento'];

const casa = (caminho: string, prefixo: string) => caminho === prefixo || caminho.startsWith(`${prefixo}/`);

export const telaNoPacote = (caminho: string, pacote: Pacote): boolean =>
  pacote === 'LOJA' || (caminho !== '/' && !PREFIXOS_DA_LOJA.some(p => casa(caminho, p)));

export const filtrarMenuDoPacote = (menu: ItemMenu[], pacote: Pacote): ItemMenu[] => {
  if (pacote === 'LOJA') return menu;
  return menu
    .filter(i => !GRUPOS_DA_LOJA.includes(i.key) && !TELAS_DA_LOJA.includes(i.key))
    .map(i => (i.children ? { ...i, children: i.children.filter(c => telaNoPacote(c.key, pacote)) } : i));
};

/** Onde abre o sistema (e para onde vai o Início): a central do módulo de poços, se ligado; senão o painel financeiro. */
export const telaInicialDoPacote = (pacote: Pacote, modulosAtivos: string[]): string =>
  pacote === 'LOJA' ? '/' : modulosAtivos.includes('HIDRAULICA_POCOS') ? '/modulos/hidraulica/pocos' : '/financeiro/painel';
