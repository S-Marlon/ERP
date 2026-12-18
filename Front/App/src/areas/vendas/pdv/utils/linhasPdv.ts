// Filtro rápido do PDV por linha de produto: a mesma palavra ("cotovelo", "tampão") existe na hidráulica industrial
// (JIC, NPT, ORFS) e na predial (PVC Amanco/Tigre). Cada linha é um grupo de categorias de cima (vale com as de baixo).
/** icone: o mesmo emoji da categoria de cima no catálogo (o operador já reconhece). */
export interface LinhaPdv { chave: string; rotulo: string; icone: string; dica: string; categorias: number[] }

export const LINHAS_PDV: LinhaPdv[] = [
  { chave: 'INDUSTRIAL', rotulo: 'Industrial', icone: '⚙️', dica: 'Hidráulica industrial: terminais, adaptadores JIC/NPT/ORFS, mangueiras hidráulicas', categorias: [1] },
  { chave: 'PREDIAL', rotulo: 'Predial (PVC)', icone: '🚰', dica: 'Tubos e conexões PVC, válvulas e registros, bombas e poços', categorias: [55, 63, 61] },
  { chave: 'PNEUMATICA', rotulo: 'Pneumática', icone: '💨', dica: 'Conexões e engates pneumáticos', categorias: [85] },
];

/** Linhas que existem no catálogo (categoria apagada não quebra o filtro) e as categorias de cada uma. */
export const linhasDisponiveis = (idsCategorias: Iterable<number | string>) => {
  const existe = new Set([...idsCategorias].map(Number));
  return LINHAS_PDV
    .map(l => ({ ...l, categorias: l.categorias.filter(c => existe.has(c)) }))
    .filter(l => l.categorias.length > 0);
};

/** Todos os ids de uma árvore no formato do TreeSelect ({ value, children }). */
export const idsDaArvore = (nos: Array<{ value: unknown; children?: any[] }>): number[] =>
  nos.flatMap(n => [Number(n.value), ...idsDaArvore(n.children || [])]).filter(n => Number.isFinite(n));
