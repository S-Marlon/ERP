// Kit do núcleo para controllers (áreas e módulos plugáveis usam daqui; o núcleo nunca importa módulo).
// Loja (tenant) e operador da requisição. Sem login por enquanto: loja 1 e o operador vem do front (nome do perfil) ou ADM.
// Quando houver login, só estas funções mudam (passam a ler do usuário autenticado).
import type { Request } from 'express';

/** Empresa (loja) da requisição: cabeçalho x-tenant-id, ?tenant_id ou corpo; padrão 1 (Atimang).
 *  O cabeçalho vem primeiro (2026-12-23): o front manda a empresa escolhida no cabeçalho (a 1 não manda nada), e algumas
 *  telas antigas ainda mandam ?tenant_id=1 fixo, que não pode passar por cima da empresa escolhida. */
export const tenantDe = (req: Request): number =>
  Number(req.headers['x-tenant-id'] || req.query.tenant_id || req.body?.tenant_id || 1);

/** Usuário escolhido no computador (cabeçalho x-usuario-id, mandado pelo front em toda chamada); sem ele, null.
 *  Sem login ainda: serve para as travas de uso (ex.: só o ADM cadastra usuários), não como segurança. */
export const usuarioDe = (req: Request): number | null => {
  const id = Number(req.headers['x-usuario-id']);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** Quem fez: corpo, ?operador ou cabeçalho x-operador; até 60 letras (tamanho das colunas operador); padrão ADM. */
export const operadorDe = (req: Request): string =>
  String(req.body?.operador || req.query.operador || req.headers['x-operador'] || '').trim().slice(0, 60) || 'ADM';
