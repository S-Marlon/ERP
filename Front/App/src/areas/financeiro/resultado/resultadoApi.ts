// API do resultado do mês (/api/financeiro/resultado): os últimos meses com as linhas da cascata.
import { API_URL } from '../../../shared/api/config';
import { pedir } from '../../../shared/api/cliente';

export type TipoLinha = 'RECEITA' | 'DEDUCAO' | 'SUBTOTAL' | 'RESULTADO';
export interface LinhaResultado { chave: string; rotulo: string; tipo: TipoLinha; valor: number; pct: number | null; detalhe?: { nome: string; valor: number }[] }
export interface MesResultado { mes: string; rotulo: string; linhas: LinhaResultado[]; comprasMercadoria: number }

export const resultadoApi = {
  carregar: async (meses: number): Promise<{ hoje: string; meses: MesResultado[] }> => {
    return pedir<{ hoje: string; meses: MesResultado[] }>(`${API_URL}/api/financeiro/resultado?tenant_id=1&meses=${meses}`, undefined, 'Erro ao carregar o resultado.');
  },
};

/** Linhas da comparação entre meses: as fixas na ordem da cascata e os grupos de despesa de todos os meses. */
export const linhasDaComparacao = (meses: MesResultado[]) => {
  const vistas = new Map<string, { chave: string; rotulo: string; tipo: TipoLinha }>();
  const fixasAntes = ['vendas', 'devolucoes', 'receita', 'cmv', 'bruto', 'cartao', 'ml', 'margem'];
  for (const m of meses) for (const l of m.linhas) if (!vistas.has(l.chave)) vistas.set(l.chave, { chave: l.chave, rotulo: l.chave === 'vendas' ? 'Vendas' : l.rotulo, tipo: l.tipo });
  const todas = [...vistas.values()];
  const despesas = todas.filter(l => l.chave.startsWith('desp:')).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  const modulos = todas.filter(l => l.chave.startsWith('mod:'));   // receita dos módulos (ex.: obras de poços), logo depois das vendas
  const fixas = fixasAntes.map(c => vistas.get(c)).filter((l): l is NonNullable<typeof l> => !!l);
  const iVendas = fixas.findIndex(l => l.chave === 'vendas') + 1;
  return [
    ...fixas.slice(0, iVendas), ...modulos, ...fixas.slice(iVendas),
    ...despesas,
    ...todas.filter(l => l.chave === 'resultado'),
  ];
};
