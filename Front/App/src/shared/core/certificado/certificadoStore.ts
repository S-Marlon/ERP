// Se o backend tem certificado A1 (GET /api/fiscal/certificado). Carregado uma vez; a tela do certificado recarrega.
// Sem resposta do backend, conta como sem certificado (os botões ficam bloqueados, nada quebra).
import { useEffect, useSyncExternalStore } from 'react';
import { API_URL } from '../../api/config';

export type SituacaoCertificado = 'SEM_CERTIFICADO' | 'SEM_SENHA' | 'ARQUIVO_NAO_ENCONTRADO' | 'CONFIGURADO';
export interface EstadoCertificado { carregado: boolean; configurado: boolean; situacao: SituacaoCertificado; mensagem: string }

let estado: EstadoCertificado = { carregado: false, configurado: false, situacao: 'SEM_CERTIFICADO', mensagem: '' };
const ouvintes = new Set<() => void>();
let carregando: Promise<void> | null = null;

export const recarregarCertificado = () => {
  carregando = fetch(`${API_URL}/api/fiscal/certificado`)
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      estado = d && typeof d.configurado === 'boolean'
        ? { carregado: true, configurado: d.configurado, situacao: d.situacao, mensagem: d.mensagem || '' }
        : { carregado: true, configurado: false, situacao: 'SEM_CERTIFICADO', mensagem: 'Não foi possível consultar o certificado no backend (reinicie com rs).' };
    })
    .catch(() => { estado = { carregado: true, configurado: false, situacao: 'SEM_CERTIFICADO', mensagem: 'Backend fora do ar.' }; })
    .finally(() => ouvintes.forEach(o => o()));
  return carregando;
};

export const useCertificado = () => {
  const atual = useSyncExternalStore(o => { ouvintes.add(o); return () => { ouvintes.delete(o); }; }, () => estado);
  useEffect(() => { if (!atual.carregado && !carregando) recarregarCertificado(); }, [atual.carregado]);
  return atual;
};
