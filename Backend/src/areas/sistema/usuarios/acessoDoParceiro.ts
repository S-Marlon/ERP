// Acesso do parceiro de consignação (regras puras): o usuário ligado a um parceiro (sistema_usuarios.id_parceiro) só usa
// o acesso do parceiro (/api/estoque/consignacao/portal, com os produtos dele). O resto da loja fica fechado para ele:
// não grava nada fora do acesso e não lê vendas, financeiro, compras, notas, patrimônio nem os outros parceiros.
// Trava de uso (o usuário vem do cabeçalho x-usuario-id), não login. Middleware em travaDoParceiro.ts.

export const ROTA_DO_PARCEIRO = '/api/estoque/consignacao/portal';

/** Leituras fechadas para o parceiro (dados da loja). */
const LEITURAS_FECHADAS = [
  '/api/financeiro', '/api/vendas', '/api/compras', '/api/fiscal', '/api/patrimonio', '/api/parceiros', '/api/inicio',
  '/api/sistema/backup', '/api/estoque/consignacao', '/api/stagings', '/api/pedidos',
];
/** Leituras liberadas dentro das fechadas (o que a tela pede ao abrir). */
const LEITURAS_LIBERADAS = ['/api/fiscal/certificado'];
/** Gravações liberadas fora do acesso: escolher o usuário no computador. */
const GRAVACOES_LIBERADAS = [/^\/api\/sistema\/usuarios\/\d+\/(uso|conferir-senha)$/];

const dentro = (caminho: string, prefixo: string) => caminho === prefixo || caminho.startsWith(`${prefixo}/`);

/** O usuário do parceiro pode fazer esta chamada? `caminho` sem a query (ex.: /api/estoque/consignacao/portal/precos). */
export const parceiroPode = (metodo: string, caminho: string): boolean => {
  const c = caminho.replace(/\/+$/, '') || '/';
  if (dentro(c, ROTA_DO_PARCEIRO)) return true;
  if (metodo.toUpperCase() === 'GET' || metodo.toUpperCase() === 'HEAD') {
    if (LEITURAS_LIBERADAS.some(p => dentro(c, p))) return true;
    return !LEITURAS_FECHADAS.some(p => dentro(c, p));
  }
  if (metodo.toUpperCase() === 'OPTIONS') return true;
  return GRAVACOES_LIBERADAS.some(r => r.test(c));
};
