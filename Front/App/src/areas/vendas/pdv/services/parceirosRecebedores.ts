// Parceiros (consignação) em cuja conta o cliente pode pagar: PIX ou maquininha dele. A lista fica guardada neste
// computador para o PDV continuar mostrando a opção sem conexão.
import { useEffect, useState } from 'react';
import { consignacaoApi } from '../../../estoque/consignacao/consignacaoApi';

export interface ParceiroRecebedor { id: number; nome: string }

const CHAVE = 'erp:pdv-parceiros-recebedores';
/** Formas que podem entrar na conta do parceiro (as mesmas que o servidor aceita). */
export const FORMAS_NA_CONTA_DO_PARCEIRO = ['PIX', 'DEBITO', 'CREDITO', 'TRANSFERENCIA'];

const lerGuardados = (): ParceiroRecebedor[] => {
    try {
        const v = JSON.parse(localStorage.getItem(CHAVE) || '[]');
        return Array.isArray(v) ? v.filter(p => Number(p?.id) > 0).map(p => ({ id: Number(p.id), nome: String(p.nome || '') })) : [];
    } catch { return []; }
};

/** Primeiro nome curto para o botão (ex.: "JS Poços (jurandir)" → "JS Poços"). */
export const nomeCurto = (nome: string) => nome.replace(/\s*\(.*\)\s*$/, '').trim() || nome;

export const useParceirosRecebedores = () => {
    const [lista, setLista] = useState<ParceiroRecebedor[]>(lerGuardados);
    useEffect(() => {
        let vivo = true;
        consignacaoApi.parceiros()
            .then(ps => {
                const ativos = ps.filter(p => p.ativo).map(p => ({ id: p.id, nome: p.nome }));
                localStorage.setItem(CHAVE, JSON.stringify(ativos));
                if (vivo) setLista(ativos);
            })
            .catch(() => undefined); // sem conexão: fica a lista guardada
        return () => { vivo = false; };
    }, []);
    return lista;
};
