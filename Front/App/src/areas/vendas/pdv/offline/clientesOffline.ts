// PDV · modo offline: cliente rápido (nome e telefone) cadastrado sem conexão. Fica guardado neste computador com um id
// negativo (não existe no servidor) e sobe junto com a venda: o servidor procura pelo telefone e, se não achar, cadastra.
// Com a conexão de volta antes de vender, o PDV cadastra no servidor e usa o id de verdade.
import type { ClienteBusca } from '../services/api/products';

export interface ClienteLocal { id: number; nome: string; telefone: string; criadoEm: string }

const CHAVE = 'erp:pdv-clientes-offline';
const digitos = (v: string) => String(v || '').replace(/\D/g, '');
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Mesmas regras do cadastro rápido do servidor: nome com 3 letras ou mais, telefone com DDD (10 ou 11 números). */
export const validarClienteLocal = (nome: string, telefone: string) => {
  const n = String(nome || '').replace(/\s+/g, ' ').trim();
  if (n.length < 3) return { erro: 'Informe o nome do cliente (ao menos 3 letras).' } as const;
  let t = digitos(telefone);
  if (t.startsWith('55') && t.length >= 12) t = t.slice(2);
  if (t.length !== 10 && t.length !== 11) return { erro: 'Telefone com DDD: 10 ou 11 números (ex.: 11 98888-7777).' } as const;
  return { nome: n, telefone: t } as const;
};

/** Novo cliente na lista local; o mesmo telefone já guardado devolve o que existe (não duplica). */
export const incluirNaLista = (lista: ClienteLocal[], nome: string, telefone: string, agora: Date) => {
  const v = validarClienteLocal(nome, telefone);
  if ('erro' in v) return { erro: v.erro as string };
  const existe = lista.find(c => c.telefone === v.telefone);
  if (existe) return { cliente: existe, lista };
  const menor = Math.min(0, ...lista.map(c => c.id));
  const cliente: ClienteLocal = { id: menor - 1, nome: v.nome, telefone: v.telefone, criadoEm: agora.toISOString() };
  return { cliente, lista: [...lista, cliente] };
};

/** Busca nos clientes locais (nome sem acento ou parte do telefone), no formato da busca do PDV. */
export const buscarNaLista = (lista: ClienteLocal[], busca: string): ClienteBusca[] => {
  const termo = normalizar(busca.trim()), d = digitos(busca);
  return lista
    .filter(c => !termo || normalizar(c.nome).includes(termo) || (d.length >= 3 && c.telefone.includes(d)))
    .map(c => ({ id: c.id, tipo: 'PF', nome: c.nome, razaoSocial: null, documento: '', telefone: c.telefone }));
};

const ler = (): ClienteLocal[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    return Array.isArray(v) ? v.filter(c => Number(c?.id) < 0 && c?.nome && c?.telefone) : [];
  } catch { return []; }
};

export const clientesOffline = {
  lista: ler,
  /** Cadastra (ou reaproveita pelo telefone) neste computador. */
  incluir(nome: string, telefone: string) {
    const r = incluirNaLista(ler(), nome, telefone, new Date());
    if ('erro' in r) return { erro: r.erro as string };
    localStorage.setItem(CHAVE, JSON.stringify(r.lista));
    return { cliente: r.cliente };
  },
  doId: (id: number | null | undefined) => (id != null && id < 0 ? ler().find(c => c.id === id) ?? null : null),
  buscar: (busca: string) => buscarNaLista(ler(), busca),
};
