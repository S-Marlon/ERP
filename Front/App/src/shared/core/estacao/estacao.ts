// Perfil deste computador (estação): COMPLETO mostra todas as telas; BALCAO mostra só as telas marcadas
// (menu, busca de telas e rotas). Vale para qualquer pessoa que use o computador; quando houver login, o que o
// usuário vê será o que o cargo dele permite DENTRO do que a estação mostra. Esconder no front não é trava de
// segurança: a trava de verdade virá das permissões no backend (docs/plano-usuarios.md).
import type { ItemMenu } from '../../../app/layout/menuRotas';

export type PerfilEstacao = 'COMPLETO' | 'BALCAO';

export interface ConfigEstacao {
  perfil: PerfilEstacao;
  /** Nome do computador (ex.: "Balcão 1"), para aparecer na tela e, no futuro, nas sessões. */
  nome: string;
  /** Telas (chave do item do menu) que o balcão vê. */
  telas: string[];
}

/** Telas que o balcão vê de saída (o ADM marca ou desmarca em Configurações › Este computador). */
export const TELAS_BALCAO_PADRAO = [
  '/vendas/pdv',
  '/vendas/do-dia',
  '/vendas/orcamentos',
  '/estoque/consulta',
  '/parceiros/clientes',
];

/** Telas do usuário de cargo "só PDV" (o painel do caixa fica dentro do PDV), em qualquer computador. */
export const TELAS_SO_PDV = ['/vendas/pdv'];

/** Telas que aparecem: o cargo só PDV manda (a senha de autorização do balcão não libera mais que isso); senão, as do
 *  computador (null = todas). */
export const telasVisiveis = (telasDoComputador: string[] | null, soPdv: boolean): string[] | null =>
  soPdv ? TELAS_SO_PDV : telasDoComputador;

/** Telas que nunca somem (o operador precisa trocar o nome, pedir ajuda e ver/liberar este computador). */
export const TELAS_SEMPRE = ['/configuracoes/perfil', '/configuracoes/computador', '/ajuda'];

export const CONFIG_PADRAO: ConfigEstacao = { perfil: 'COMPLETO', nome: '', telas: TELAS_BALCAO_PADRAO };

/** Lê a configuração guardada (texto do localStorage), ignorando lixo. */
export const lerConfig = (texto: string | null): ConfigEstacao => {
  try {
    const c = JSON.parse(texto || '');
    return {
      perfil: c?.perfil === 'BALCAO' ? 'BALCAO' : 'COMPLETO',
      nome: typeof c?.nome === 'string' ? c.nome.slice(0, 40) : '',
      telas: Array.isArray(c?.telas) ? c.telas.filter((t: unknown) => typeof t === 'string') : TELAS_BALCAO_PADRAO,
    };
  } catch {
    return CONFIG_PADRAO;
  }
};

/** A tela (chave do item do menu; null = rota fora do menu) aparece neste computador? */
export const telaLiberada = (chave: string | null, telas: string[] | null): boolean => {
  if (!telas) return true; // sem restrição
  if (!chave) return false;
  return TELAS_SEMPRE.includes(chave) || telas.includes(chave);
};

/** Menu só com as telas liberadas; grupo sem nenhuma tela some, e o "abrir o grupo" só fica se a tela dele estiver liberada. */
export const filtrarMenu = (menu: ItemMenu[], telas: string[] | null): ItemMenu[] => {
  if (!telas) return menu;
  return menu.flatMap(i => {
    if (!i.children) return telaLiberada(i.key, telas) ? [i] : [];
    const filhos = filtrarMenu(i.children, telas);
    if (!filhos.length) return [];
    return [{ ...i, children: filhos, rota: i.rota && telaLiberada(i.rota, telas) ? i.rota : undefined }];
  });
};

/** Para onde vai quem abre uma tela que o balcão não vê (ex.: o Início): a primeira tela liberada, de preferência o PDV. */
export const telaInicialDoBalcao = (telas: string[]): string =>
  telas.includes('/vendas/pdv') ? '/vendas/pdv' : (telas[0] || '/configuracoes/computador');

/** Quantos minutos a senha de autorização libera tudo num computador de balcão. */
export const MINUTOS_LIBERADO = 30;
