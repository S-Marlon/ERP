// Empresa deste computador e o isolamento do que fica guardado no navegador. Este arquivo é o PRIMEIRO import do
// main.tsx: precisa rodar antes de qualquer store ler o localStorage. Regras puras em empresa.ts.
import { CHAVE_EMPRESA, chaveDaEmpresa, EmpresaAtual, lerEmpresa } from './empresa';

// fora do navegador (testes com tsx) não há Storage: fica a empresa 1 e nada é trocado
const semNavegador = typeof Storage === 'undefined';
const original = semNavegador
  ? { get: () => null, set: () => undefined, remove: () => undefined } as unknown as { get: Storage['getItem']; set: Storage['setItem']; remove: Storage['removeItem'] }
  : { get: Storage.prototype.getItem, set: Storage.prototype.setItem, remove: Storage.prototype.removeItem };

const ler = (): EmpresaAtual => {
  try { return lerEmpresa(original.get.call(window.localStorage, CHAVE_EMPRESA)); } catch { return lerEmpresa(null); }
};

const atual = ler();

/** Empresa escolhida (fixa até recarregar a página: trocar de empresa sempre recarrega). */
export const empresaAtual = (): EmpresaAtual => atual;

/** Troca a empresa e recarrega a tela (nada da empresa anterior fica na memória). */
export const trocarEmpresa = (e: EmpresaAtual) => {
  original.set.call(window.localStorage, CHAVE_EMPRESA, JSON.stringify({ id: e.id, nome: e.nome }));
  window.location.reload();
};

/** Guarda o nome da empresa atual (vem do servidor) sem recarregar. */
export const anotarNomeDaEmpresa = (nome: string) => {
  if (nome && nome !== atual.nome) {
    atual.nome = nome;
    original.set.call(window.localStorage, CHAVE_EMPRESA, JSON.stringify(atual));
  }
};

// Cada empresa com as suas preferências, filas e rascunhos neste navegador, sem mexer nas telas: o localStorage passa a
// usar a chave da empresa (a Atimang continua com as chaves de sempre).
if (!semNavegador && typeof window !== 'undefined' && atual.id !== 1) {
  const local = window.localStorage;
  Storage.prototype.getItem = function (this: Storage, k: string) { return original.get.call(this, this === local ? chaveDaEmpresa(k, atual.id) : k); };
  Storage.prototype.setItem = function (this: Storage, k: string, v: string) { original.set.call(this, this === local ? chaveDaEmpresa(k, atual.id) : k, v); };
  Storage.prototype.removeItem = function (this: Storage, k: string) { original.remove.call(this, this === local ? chaveDaEmpresa(k, atual.id) : k); };
}
