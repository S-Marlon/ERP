// PDV · modo offline: está falando com o servidor (e ele com o banco)? E a cópia do catálogo guardada neste computador.
// O PDV liga o vigia ao abrir: a cada 20 s pergunta /api/saude; online, baixa a cópia se ela tiver mais de 10 min.
// Quando uma chamada falha por falta de conexão, a tela usa a cópia (services/api/products.ts) e o vigia confere de novo.
import { useSyncExternalStore } from 'react';
import { API_URL } from '../../../../shared/api/config';
import { pedir } from '../../../../shared/api/cliente';
import { gravarLocal, lerLocal } from './bancoLocal';
import type { PacoteOffline } from './buscaOffline';

const A_CADA_MS = 20_000;
const COPIA_VELHA_MS = 10 * 60_000;

interface EstadoConexao {
  /** null = ainda não sabe */
  online: boolean | null;
  /** quando o servidor montou a cópia guardada (ISO); null = sem cópia neste computador */
  copiaEm: string | null;
  itensNaCopia: number;
  baixando: boolean;
}

let estado: EstadoConexao = { online: null, copiaEm: null, itensNaCopia: 0, baixando: false };
let pacote: PacoteOffline | null = null;
let vigia: ReturnType<typeof setInterval> | null = null;
/** Quem quer saber a cada verificação com o servidor respondendo (a fila de vendas offline sobe nessa hora). */
const aoVerOnline = new Set<() => void>();
const ouvintes = new Set<() => void>();
const definir = (parcial: Partial<EstadoConexao>) => { estado = { ...estado, ...parcial }; ouvintes.forEach(o => o()); };

const usarPacote = (p: PacoteOffline) => { pacote = p; definir({ copiaEm: p.geradoEm, itensNaCopia: p.itens.length }); };

/** Pergunta ao servidor se ele alcança o banco (até 6 s). */
const servidorResponde = async () => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6000);
  try {
    const r = await fetch(`${API_URL}/api/saude`, { signal: c.signal, cache: 'no-store' });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
};

export const conexaoStore = {
  /** Liga o vigia (uma vez só) e carrega a cópia guardada. */
  iniciar() {
    if (vigia) return;
    lerLocal<PacoteOffline>('dados', 'pacote').then(p => { if (p && !pacote) usarPacote(p); }).catch(() => undefined);
    void conexaoStore.verificar();
    vigia = setInterval(() => { void conexaoStore.verificar(); }, A_CADA_MS);
  },
  async verificar() {
    const online = await servidorResponde();
    definir({ online });
    if (online) aoVerOnline.forEach(f => f());
    const velha = !estado.copiaEm || Date.now() - new Date(estado.copiaEm).getTime() > COPIA_VELHA_MS;
    if (online && velha && !estado.baixando) await conexaoStore.baixarCopia().catch(() => undefined);
  },
  /** Baixa a cópia do catálogo e clientes e guarda neste computador. */
  async baixarCopia() {
    definir({ baixando: true });
    try {
      const p = await pedir<PacoteOffline>('/api/vendas/pdv/pacote-offline', undefined, 'Erro ao baixar a cópia do PDV.');
      usarPacote(p);
      await gravarLocal('dados', 'pacote', p).catch(() => undefined);
    } finally {
      definir({ baixando: false });
    }
  },
  /** Uma chamada falhou por falta de conexão: passa para o modo offline até o vigia ver o servidor de volta. */
  marcarSemConexao() { if (estado.online !== false) definir({ online: false }); },
  estaOffline: () => estado.online === false,
  aoVerOnline: (f: () => void) => { aoVerOnline.add(f); },
  /** A cópia guardada (null se este computador ainda não baixou). */
  pacote: () => pacote,
};

export const useConexao = () => useSyncExternalStore(
  (ouvinte) => { ouvintes.add(ouvinte); return () => { ouvintes.delete(ouvinte); }; },
  () => estado,
);
