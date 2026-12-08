// Kit do núcleo para responder erro (áreas e módulos plugáveis usam daqui; o núcleo nunca importa módulo).
// Um jeito só de transformar um erro em resposta: o operador lê o motivo de verdade, não só "Erro ao ...".
import type { Response } from 'express';

export interface ErroTraduzido {
  status: number;
  corpo: { error: string; detalhes?: unknown; details?: string };
  /** true = erro inesperado (vai para o log do servidor). */
  registrar: boolean;
}

// Códigos do MySQL e do driver que têm uma explicação clara para o operador
const DUPLICADO = ['ER_DUP_ENTRY'];
const EM_USO = ['ER_ROW_IS_REFERENCED', 'ER_ROW_IS_REFERENCED_2'];
const REFERENCIA_SUMIU = ['ER_NO_REFERENCED_ROW', 'ER_NO_REFERENCED_ROW_2'];
const BANCO_DESATUALIZADO = ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'];
const CONCORRENCIA = ['ER_LOCK_WAIT_TIMEOUT', 'ER_LOCK_DEADLOCK'];
const SEM_BANCO = ['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ER_ACCESS_DENIED_ERROR'];

/**
 * Regra pura: erro → status e corpo da resposta.
 * 1. Erro de regra de negócio (as classes ErroXxx das áreas, com status 4xx/5xx): a mensagem dele, com os detalhes.
 * 2. Erro conhecido do banco: explicação para o operador (cadastro repetido, registro em uso, script não rodado, sem conexão).
 * 3. O resto: a mensagem padrão da rota (500) e vai para o log.
 */
export const traduzirErro = (e: any, padrao: string, duplicado?: string): ErroTraduzido => {
  const status = Number(e?.status);
  if (e instanceof Error && !(e as any).isAxiosError && !(e as any).code && status >= 400 && status < 600) {
    const detalhes = (e as any).detalhes;
    return { status, corpo: { error: e.message, ...(detalhes !== undefined ? { detalhes } : {}) }, registrar: status >= 500 };
  }
  const codigo = String(e?.code || '');
  if (DUPLICADO.includes(codigo)) return { status: 409, corpo: { error: duplicado || 'Já existe um cadastro com esses dados (valor repetido).', details: e.sqlMessage }, registrar: false };
  if (EM_USO.includes(codigo)) return { status: 409, corpo: { error: 'Não dá para apagar: o registro está em uso em outro lugar do sistema.', details: e.sqlMessage }, registrar: false };
  if (REFERENCIA_SUMIU.includes(codigo)) return { status: 400, corpo: { error: 'Um item ligado a este registro não existe mais. Recarregue a tela e tente de novo.', details: e.sqlMessage }, registrar: false };
  if (CONCORRENCIA.includes(codigo)) return { status: 409, corpo: { error: 'O registro estava sendo alterado em outra tela ao mesmo tempo. Tente de novo.', details: e.sqlMessage }, registrar: true };
  if (BANCO_DESATUALIZADO.includes(codigo)) {
    return { status: 500, corpo: { error: `${padrao} O banco está sem uma tabela ou coluna nova: confira se o último script do banco foi rodado.`, details: e.sqlMessage }, registrar: true };
  }
  if (SEM_BANCO.includes(codigo)) return { status: 503, corpo: { error: 'Sem conexão com o banco de dados (servidor fora do ar ou internet caiu). Tente de novo em instantes.', details: codigo }, registrar: true };
  return { status: 500, corpo: { error: padrao, details: e?.message }, registrar: true };
};

export interface OpcoesErro {
  /** Mensagem própria para cadastro repetido (ex.: "Já existe um veículo com essa placa."). */
  duplicado?: string;
  /** Campos a mais no corpo da resposta (ex.: { success: false } das telas antigas). */
  extra?: Record<string, unknown>;
}

/** Responde o erro numa rota (catch). "padrao" é a mensagem da rota quando o erro é inesperado. */
export const responderErro = (res: Response, e: unknown, padrao: string, opcoes: OpcoesErro = {}) => {
  const t = traduzirErro(e, padrao, opcoes.duplicado);
  if (t.registrar) console.error(padrao, e);
  return res.status(t.status).json({ ...opcoes.extra, ...t.corpo });
};
