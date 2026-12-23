import { empresaAtual } from '../../../../shared/core/empresa/empresaAtual';

// PDV · modo offline: o que fica guardado no navegador deste computador (IndexedDB "erp-pdv"). "dados" guarda a cópia
// do catálogo; "fila" vai guardar as vendas feitas sem conexão até subirem para o servidor.
// cada empresa com o seu catálogo e a sua fila (a Atimang continua com o banco de sempre)
const NOME = empresaAtual().id === 1 ? 'erp-pdv' : `erp-pdv-${empresaAtual().id}`;
const VERSAO = 1;

let aberto: Promise<IDBDatabase> | null = null;
const abrir = () => {
  if (!aberto) {
    aberto = new Promise((ok, falha) => {
      const r = indexedDB.open(NOME, VERSAO);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains('dados')) r.result.createObjectStore('dados');
        if (!r.result.objectStoreNames.contains('fila')) r.result.createObjectStore('fila');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { aberto = null; falha(r.error); };
    });
  }
  return aberto;
};

export type Gaveta = 'dados' | 'fila';

export const lerLocal = async <T,>(gaveta: Gaveta, chave: string): Promise<T | null> => {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const r = db.transaction(gaveta, 'readonly').objectStore(gaveta).get(chave);
    r.onsuccess = () => ok((r.result as T) ?? null);
    r.onerror = () => falha(r.error);
  });
};

export const gravarLocal = async (gaveta: Gaveta, chave: string, valor: unknown): Promise<void> => {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const t = db.transaction(gaveta, 'readwrite');
    t.objectStore(gaveta).put(valor, chave);
    t.oncomplete = () => ok();
    t.onerror = () => falha(t.error);
  });
};

export const listarLocal = async <T,>(gaveta: Gaveta): Promise<T[]> => {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const r = db.transaction(gaveta, 'readonly').objectStore(gaveta).getAll();
    r.onsuccess = () => ok((r.result as T[]) ?? []);
    r.onerror = () => falha(r.error);
  });
};

export const apagarLocal = async (gaveta: Gaveta, chave: string): Promise<void> => {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const t = db.transaction(gaveta, 'readwrite');
    t.objectStore(gaveta).delete(chave);
    t.oncomplete = () => ok();
    t.onerror = () => falha(t.error);
  });
};
