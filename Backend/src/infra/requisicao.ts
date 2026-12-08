// Kit do núcleo para controllers (áreas e módulos plugáveis usam daqui; o núcleo nunca importa módulo).
// Loja (tenant) e operador da requisição. Sem login por enquanto: loja 1 e o operador vem do front (nome do perfil) ou ADM.
// Quando houver login, só estas funções mudam (passam a ler do usuário autenticado).
import type { Request } from 'express';

/** Loja da requisição: ?tenant_id, cabeçalho x-tenant-id ou corpo; padrão 1. */
export const tenantDe = (req: Request): number =>
  Number(req.query.tenant_id || req.headers['x-tenant-id'] || req.body?.tenant_id || 1);

/** Quem fez: corpo, ?operador ou cabeçalho x-operador; até 60 letras (tamanho das colunas operador); padrão ADM. */
export const operadorDe = (req: Request): string =>
  String(req.body?.operador || req.query.operador || req.headers['x-operador'] || '').trim().slice(0, 60) || 'ADM';
