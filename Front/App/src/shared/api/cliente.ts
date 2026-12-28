// Kit do núcleo para chamar o backend (áreas e módulos plugáveis usam daqui; o núcleo nunca importa módulo).
// Um lugar só para: endereço, JSON, mensagem de erro para o operador e o aviso "reinicie o backend".
// Quando houver login, é aqui que a sessão entra em todas as chamadas (sem mexer nas telas).
import { API_URL } from './config';
import { cabecalhoDaEmpresa } from '../core/empresa/empresa';
import { empresaAtual } from '../core/empresa/empresaAtual';
import { CHAVE_USUARIO_ATUAL, lerUsuarioAtual } from '../core/usuarios/usuarios';

/** Erro de uma chamada ao backend: mensagem para o operador, status HTTP (0 = sem conexão) e detalhes do backend. */
export class ErroApi extends Error {
  constructor(message: string, public status = 0, public detalhes: any = null) {
    super(message);
    this.name = 'ErroApi';
  }
}

/**
 * Fábrica de erro própria da área (ex.: ErroInventario com detalhes), para a tela continuar usando instanceof.
 * "corpo" é a resposta inteira do backend, para quando o erro traz outro campo além de detalhes (ex.: a análise do lote).
 */
export type CriarErro = (mensagem: string, status: number, detalhes: any, corpo: any) => Error;

const urlCompleta = (url: string) => (/^https?:\/\//.test(url) ? url : `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`);

/** Usuário escolhido neste computador (só se for da empresa aberta), para as travas do backend (ex.: só o ADM cadastra). */
const cabecalhoDoUsuario = (): Record<string, string> => {
  try {
    const u = lerUsuarioAtual(localStorage.getItem(CHAVE_USUARIO_ATUAL));
    return u && u.empresa === empresaAtual().id ? { 'x-usuario-id': String(u.id) } : {};
  } catch { return {}; }
};

/** A empresa e o usuário vão no cabeçalho de toda chamada (a Atimang, empresa 1, não manda a empresa: igual a antes). */
const comEmpresa = (init?: RequestInit): RequestInit | undefined => {
  const extra = { ...cabecalhoDaEmpresa(empresaAtual().id), ...cabecalhoDoUsuario() };
  if (!Object.keys(extra).length) return init;
  const headers = new Headers(init?.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return { ...init, headers };
};

/**
 * Chama o backend e devolve o JSON. Sem conexão, rota inexistente (backend desatualizado) e erro da regra de negócio viram
 * um erro com mensagem que o operador entende; "erro" é a mensagem quando o backend não manda nenhuma.
 */
export const pedir = async <T,>(url: string, init?: RequestInit, erro = 'Erro ao falar com o servidor.', criarErro?: CriarErro): Promise<T> => {
  const falhar = (mensagem: string, status: number, detalhes: any = null, corpo: any = {}) =>
    (criarErro ? criarErro(mensagem, status, detalhes, corpo) : new ErroApi(mensagem, status, detalhes));
  let r: Response;
  try {
    r = await fetch(urlCompleta(url), comEmpresa(init));
  } catch {
    throw falhar('Sem conexão com o servidor: confira se o backend está ligado.', 0);
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 404 && !d?.error) throw falhar('Rota não encontrada: reinicie o backend (rs).', 404, null, d);
  if (!r.ok) throw falhar(d?.error || erro, r.status, d?.detalhes ?? null, d);
  return d as T;
};

/** Monta o init de um envio em JSON (POST/PUT/PATCH/DELETE). */
export const json = (metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE', corpo?: unknown): RequestInit => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json' },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
});
