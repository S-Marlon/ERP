// Perfil deste computador guardado no navegador (localStorage), e a liberação temporária pela senha de autorização.
// Regras puras em estacao.ts.
import { useSyncExternalStore } from 'react';
import { json, pedir } from '../../api/cliente';
import { ConfigEstacao, lerConfig, MINUTOS_LIBERADO } from './estacao';

const CHAVE = 'erp:estacao';
const CHAVE_LIBERADO = 'erp:estacao:liberadoAte';

export interface EstadoEstacao {
  config: ConfigEstacao;
  /** Até quando (ms) a senha liberou todas as telas; 0 = não liberado. */
  liberadoAte: number;
  /** Telas que aparecem agora; null = todas (computador completo ou balcão liberado). */
  telas: string[] | null;
}

const ler = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
const gravar = (chave: string, valor: string | null) => {
  try { if (valor === null) localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch { /* sem localStorage */ }
};

const ouvintes = new Set<() => void>();
let fimDaLiberacao: ReturnType<typeof setTimeout> | null = null;

const montar = (): EstadoEstacao => {
  const config = lerConfig(ler(CHAVE));
  let liberadoAte = Number(ler(CHAVE_LIBERADO)) || 0;
  if (liberadoAte <= Date.now()) liberadoAte = 0;
  return { config, liberadoAte, telas: config.perfil === 'BALCAO' && !liberadoAte ? config.telas : null };
};

let estado = montar();

const atualizar = () => {
  estado = montar();
  if (fimDaLiberacao) clearTimeout(fimDaLiberacao);
  fimDaLiberacao = estado.liberadoAte ? setTimeout(atualizar, estado.liberadoAte - Date.now() + 50) : null;
  ouvintes.forEach(o => o());
};
atualizar();

// Outra aba do mesmo computador mudou o perfil ou liberou: acompanha
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === CHAVE || e.key === CHAVE_LIBERADO) atualizar(); });
}

export const estacaoStore = {
  estado: () => estado,
  salvar(config: ConfigEstacao) {
    gravar(CHAVE, JSON.stringify(config));
    atualizar();
  },
  /** Confere a senha de autorização no servidor e libera todas as telas por MINUTOS_LIBERADO. */
  async liberar(senha: string) {
    await pedir('/api/vendas/configuracoes/conferir-senha', json('POST', { senha }), 'Erro ao conferir a senha.');
    gravar(CHAVE_LIBERADO, String(Date.now() + MINUTOS_LIBERADO * 60_000));
    atualizar();
  },
  /** Volta a esconder as telas antes do tempo acabar. */
  bloquear() {
    gravar(CHAVE_LIBERADO, null);
    atualizar();
  },
};

export const useEstacao = () => useSyncExternalStore(
  (o) => { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
  () => estado,
);
