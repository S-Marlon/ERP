// Empresa (tenant) deste computador: regras puras. Sem login por enquanto (combinado em 2026-12-23): o operador troca de
// usuário com um clique e a empresa acompanha o usuário escolhido. A Atimang é a empresa 1; com ela nada muda (sem
// cabeçalho nas chamadas e as mesmas chaves no navegador de antes). Ver docs/plano-empresas.md.

export const EMPRESA_PADRAO = 1;
/** Empresa escolhida neste computador (vale para todas as empresas, por isso não leva prefixo). */
export const CHAVE_EMPRESA = 'erp:empresa-atual';

export interface EmpresaAtual { id: number; nome: string }

export const lerEmpresa = (texto: string | null): EmpresaAtual => {
  try {
    const e = texto ? JSON.parse(texto) : null;
    if (e && Number(e.id) > 0) return { id: Number(e.id), nome: String(e.nome ?? '') };
  } catch { /* valor estragado: volta à padrão */ }
  return { id: EMPRESA_PADRAO, nome: '' };
};

/** Chaves do navegador que são do computador, não da empresa: ficam iguais em todas. */
const GLOBAIS = new Set([CHAVE_EMPRESA, 'erp:usuario-atual', 'erp:usuarios', 'erp:empresas', 'erp:estacao', 'erp:estacao:liberadoAte']);

/** Nome da chave no navegador para a empresa: a 1 usa a chave de sempre; as outras ganham "t<id>:" na frente. */
export const chaveDaEmpresa = (chave: string, empresa: number) =>
  empresa === EMPRESA_PADRAO || GLOBAIS.has(chave) || /^t\d+:/.test(chave) ? chave : `t${empresa}:${chave}`;

/** Cabeçalho que leva a empresa ao backend (tenantDe lê x-tenant-id); a 1 não manda nada. */
export const cabecalhoDaEmpresa = (empresa: number): Record<string, string> =>
  empresa === EMPRESA_PADRAO ? {} : { 'x-tenant-id': String(empresa) };
