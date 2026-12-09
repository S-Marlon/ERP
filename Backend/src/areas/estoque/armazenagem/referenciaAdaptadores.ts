// Vagas do catálogo para os adaptadores (combinado com o dono em 2026-12-09): o catálogo de adaptadores da Hylik é grande
// demais para reservar tudo, então entra só o que completa o que a loja já trabalha. Filtro: a família (pelo nome do
// item no cadastro), a faixa de medida que a loja já tem nela (da menor à maior peça) e a combinação de roscas e medidas
// que a loja ainda não tem. Regra pura; os dados ficam em catalogoAdaptadores.ts.
import { ADAPTADORES_HYLIK, FamiliaHylik } from './catalogoAdaptadores';
import { dashDaRosca, Forma, ItemClassificado, LadoRosca, medidaBase, METRICA_BASE, rotuloRosca, semAcento, VagaAdaptador } from './armazenagem';

export interface ReferenciaAdaptador {
  fornecedor: string; codigo: string; familia: string; forma: Forma; lados: LadoRosca[];
  /** tamanho da peça: o maior dash em polegada (a ponta métrica só conta quando não há outra) */
  tamanho: number;
}

/** Tamanho da peça para a faixa da família: o maior dash das pontas em polegada (rosca métrica = 100 + mm fica de fora). */
export const tamanhoDaPeca = (lados: Array<{ dash: number | null }>) => {
  const d = lados.map(l => l.dash).filter((x): x is number => x !== null);
  const pol = d.filter(x => x < METRICA_BASE);
  return Math.max(0, ...(pol.length ? pol : d));
};

/** Chave da combinação de roscas e medidas, sem a ordem das pontas ("JIC:4|NPT:8"); o tee de lados iguais vira "JIC:6". */
export const chaveDosLados = (lados: Array<{ rosca: string; dash: number | null }>) =>
  [...new Set(lados.map(l => `${l.rosca}:${l.dash}`))].sort().join('|');

const formaDaFamilia = (f: FamiliaHylik, lados: LadoRosca[]): Forma => {
  if (f.forma) return f.forma;
  const n = semAcento(f.nome);
  if (f.roscas.length === 3) return 'TEE';
  if (/COTOVELO 90/.test(n)) return 'COTOVELO_90';
  if (/COTOVELO 45/.test(n)) return 'COTOVELO_45';
  if (/REDUCAO/.test(n) || medidaBase(lados[0].valor) !== medidaBase(lados[1].valor)) return 'REDUCAO';
  return 'RETO';
};

/** As linhas de uma família: "HAMJ06MJ04 9/16 7/16" → código e as pontas com o dash de cada rosca. */
export const linhasDaFamilia = (f: FamiliaHylik, fornecedor = f.fornecedor ?? 'Hylik'): ReferenciaAdaptador[] =>
  f.itens.split(',').map(s => s.trim().split(/\s+/)).filter(p => p.length === f.roscas.length + 1).map(([codigo, ...medidas]) => {
    const lados: LadoRosca[] = medidas.map((valor, i) => ({ rosca: f.roscas[i], valor, dash: dashDaRosca(f.roscas[i], valor), ordem: i + 1 }));
    return { fornecedor, codigo, familia: f.nome, forma: formaDaFamilia(f, lados), lados, tamanho: tamanhoDaPeca(lados) };
  });

/** Referências que viram vaga: das famílias que a loja tem, na faixa de tamanho dela e com a combinação que falta (a
 *  família de linha nova entra inteira). */
export const referenciasAdaptadores = (itens: ItemClassificado[], familias: FamiliaHylik[] = ADAPTADORES_HYLIK): ReferenciaAdaptador[] => {
  const saida: ReferenciaAdaptador[] = [];
  for (const f of familias) {
    const daLoja = itens.filter(c => c.tipo === 'ADAPTADOR' && f.doItem.test(semAcento(c.nome)));
    if (!daLoja.length && !f.linhaNova) continue;
    // linha nova sem nada na loja: todas as medidas
    const tamanhos = daLoja.map(c => tamanhoDaPeca(c.roscas));
    const menor = tamanhos.length && !f.linhaNova ? Math.min(...tamanhos) : 0, maior = tamanhos.length && !f.linhaNova ? Math.max(...tamanhos) : Infinity;
    const tem = new Set(daLoja.map(c => chaveDosLados(c.roscas)));
    for (const r of linhasDaFamilia(f)) {
      const chave = chaveDosLados(r.lados);
      if (r.lados.some(l => l.dash === null) || tem.has(chave) || r.tamanho < menor || r.tamanho > maior) continue;
      tem.add(chave);   // o site repete a mesma peça com as pontas trocadas
      saida.push(r);
    }
  }
  return saida;
};

/** "Hylik HAMJ06MJ04 · Niple duplo JIC 9/16 × 7/16 — a comprar" (até 120 letras; começa com o fornecedor, como as dos terminais). */
export const descricaoAdaptador = (r: ReferenciaAdaptador) =>
  `${r.fornecedor} ${r.codigo} · ${r.familia} ${r.lados.map(l => l.valor).join(' × ')} — a comprar`.slice(0, 120);

export const rotuloDasRoscas = (r: ReferenciaAdaptador) => [...new Set(r.lados.map(l => rotuloRosca(l.rosca)))].join(' × ');

/** Família do catálogo do adaptador (pelo nome do item), para ficar junto das vagas da mesma família na gaveta. */
export const familiaDoItem = (c: ItemClassificado, familias: FamiliaHylik[] = ADAPTADORES_HYLIK) =>
  c.tipo === 'ADAPTADOR' ? familias.find(f => f.doItem.test(semAcento(c.nome)))?.nome : undefined;

/** As vagas do catálogo prontas para o móvel. */
export const vagasDoCatalogo = (itens: ItemClassificado[], familias: FamiliaHylik[] = ADAPTADORES_HYLIK): VagaAdaptador[] =>
  referenciasAdaptadores(itens, familias).map(r => ({ codigo: r.codigo, descricao: descricaoAdaptador(r), familia: r.familia, forma: r.forma, lados: r.lados }));
