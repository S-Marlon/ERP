// PDV · modo offline: a fila de vendas feitas sem conexão neste computador. Guarda no navegador e, cada vez que o vigia
// vê o servidor respondendo, manda uma por uma, a mais antiga primeiro. Venda que o servidor recusa fica com o erro para
// o operador ver (tentar de novo ou descartar).
import { useSyncExternalStore } from 'react';
import { apagarLocal, gravarLocal, listarLocal } from './bancoLocal';
import { conexaoStore } from './conexaoStore';
import { EntradaFila, ordemDeEnvio, pararEnvio } from './filaVendas';
import { salesService, ErroVendaPdv } from '../services/salesService';

export interface VendaEnviada { codigo: string; idVenda: number; total: number; cliente: string; conferir: string | null }

interface EstadoFila { fila: EntradaFila[]; enviando: boolean; enviadas: VendaEnviada[]; carregada: boolean }

let estado: EstadoFila = { fila: [], enviando: false, enviadas: [], carregada: false };
const ouvintes = new Set<() => void>();
const definir = (parcial: Partial<EstadoFila>) => { estado = { ...estado, ...parcial }; ouvintes.forEach(o => o()); };
const recarregar = async () => definir({ fila: ordemDeEnvio(await listarLocal<EntradaFila>('fila')), carregada: true });

let iniciada = false;

export const filaStore = {
  /** Carrega a fila guardada e passa a enviar sempre que o vigia vê o servidor. */
  iniciar() {
    if (iniciada) return;
    iniciada = true;
    void recarregar().catch(() => definir({ carregada: true }));
    conexaoStore.aoVerOnline(() => { void filaStore.enviar(); });
  },
  /** Guarda uma venda feita sem conexão. */
  async guardar(entrada: EntradaFila) {
    await gravarLocal('fila', entrada.codigo, entrada);
    await recarregar();
  },
  /** Manda as pendentes (e, com `tambemComErro`, as que deram erro). */
  async enviar(tambemComErro = false) {
    if (estado.enviando) return;
    if (!estado.carregada) await recarregar().catch(() => undefined);
    const fila = estado.fila.filter(e => e.situacao === 'PENDENTE' || tambemComErro);
    if (!fila.length) return;
    definir({ enviando: true });
    try {
      for (const e of fila) {
        try {
          const r = await salesService.enviarVendaOffline(e);
          await apagarLocal('fila', e.codigo);
          definir({ enviadas: [{ codigo: e.codigo, idVenda: r.idVenda, total: r.totalLiquido, cliente: e.resumo.cliente, conferir: r.conferir ?? null }, ...estado.enviadas].slice(0, 50) });
          window.dispatchEvent(new CustomEvent('erp:venda-concluida', { detail: { idVenda: r.idVenda, idCliente: e.payload.idCliente ?? null } }));
        } catch (erro: any) {
          const status = erro instanceof ErroVendaPdv ? erro.status : 0;
          const codigo = erro instanceof ErroVendaPdv ? erro.detalhes?.codigo : undefined;
          if (status === 0 || status >= 500) { conexaoStore.marcarSemConexao(); break; }
          await gravarLocal('fila', e.codigo, { ...e, situacao: 'ERRO', erro: String(erro?.message || 'Erro ao enviar.'), tentativas: e.tentativas + 1 } as EntradaFila);
          if (pararEnvio(status, codigo)) break;
        }
      }
    } finally {
      await recarregar().catch(() => undefined);
      definir({ enviando: false });
    }
  },
  /** Tira da fila uma venda que não vai subir (o operador confirma antes). */
  async descartar(codigo: string) {
    await apagarLocal('fila', codigo);
    await recarregar();
  },
  /** Quantas vendas deste computador ainda não subiram (lê o guardado, mesmo fora do PDV). */
  async contar() { return (await listarLocal<EntradaFila>('fila').catch(() => [])).length; },
};

export const useFila = () => useSyncExternalStore(
  (ouvinte) => { ouvintes.add(ouvinte); return () => { ouvintes.delete(ouvinte); }; },
  () => estado,
);
