// Relatório técnico › revestimento = material da obra. Cada linha de revestimento com material do cadastro vira uma
// linha em Materiais da obra (usada), e o relatório guarda o vínculo (chave da linha → id da linha de material) em
// `dados._materiaisRevestimento`, para atualizar ou tirar quando o relatório muda. Regras puras, com teste.
// A quantidade segue a mesma regra do front (materiaisPoco.ts › qtdDoRevestimento).

export const CAMPO_VINCULOS = '_materiaisRevestimento';

export interface MaterialCadastro { idMaterial: number; nome: string; unidade: string; comprimentoM: number | null }
export interface ConsumoRevestimento { chave: string; idMaterial: number; quantidade: number; observacao: string }

const num = (v: unknown) => { const x = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const fmt = (v: unknown) => String(r2(num(v))).replace('.', ',');

/**
 * Quantidade na unidade do material: a informada (em barras ou em metros) ou, sem ela, a do trecho (até − de):
 * material por metro = metros; por barra/unidade = barras inteiras pelo comprimento da barra do cadastro.
 */
export const qtdDoRevestimento = (l: any, m: Pick<MaterialCadastro, 'unidade' | 'comprimentoM'>): number => {
  const comp = num(m.comprimentoM);
  const porMetro = m.unidade === 'm';
  const informada = num(l?.revQtd);
  if (informada > 0) {
    const emMetros = l?.revQtdUnidade === 'M';
    if (porMetro) return r2(emMetros || !comp ? informada : informada * comp);
    return emMetros && comp ? Math.ceil(informada / comp - 1e-6) : r2(informada);
  }
  const metros = num(l?.revAte) - num(l?.revDe);
  if (!(metros > 0)) return 0;
  if (porMetro) return r2(metros);
  return comp ? Math.ceil(metros / comp - 1e-6) : 0;
};

const TIPO: Record<string, string> = { EXTERNO: 'revestimento', INTERNO: 'revestimento interno', FILTRO: 'filtro' };

/** As linhas de revestimento que entram como material (com material do cadastro, chave e quantidade > 0). */
export const consumoDosRevestimentos = (dados: any, catalogo: Map<number, MaterialCadastro>): ConsumoRevestimento[] => {
  const out: ConsumoRevestimento[] = [];
  for (const l of Array.isArray(dados?.revestimentos) ? dados.revestimentos : []) {
    const m = catalogo.get(Number(l?.revIdMaterial));
    const chave = String(l?.revChave ?? '').trim();
    if (!m || !chave) continue;
    const quantidade = qtdDoRevestimento(l, m);
    if (!(quantidade > 0)) continue;
    const trecho = num(l?.revAte) > num(l?.revDe) ? ` ${fmt(l?.revDe)}–${fmt(l?.revAte)} m` : '';
    out.push({ chave, idMaterial: m.idMaterial, quantidade, observacao: `Relatório técnico: ${TIPO[l?.revTipo] || 'revestimento'}${trecho}`.slice(0, 255) });
  }
  return out;
};

export interface LinhaVinculada { idLinha: number; idMaterial: number | null; cobradaAParte: boolean }

/**
 * O que fazer em Materiais da obra: inserir o revestimento novo, atualizar o que já tem linha (mesmo material) e tirar
 * a linha do que saiu do relatório (a cobrada à parte fica, só perde o vínculo). Trocar o material = tira e insere.
 */
export const planoRevestimentos = (consumo: ConsumoRevestimento[], vinculos: Record<string, number>, linhas: Map<number, LinhaVinculada>) => {
  const inserir: ConsumoRevestimento[] = [];
  const atualizar: { idLinha: number; c: ConsumoRevestimento }[] = [];
  const remover: number[] = [];
  const usadas = new Set<number>();
  for (const c of consumo) {
    const id = Number(vinculos?.[c.chave]);
    const linha = id ? linhas.get(id) : undefined;
    if (linha && linha.idMaterial === c.idMaterial) { atualizar.push({ idLinha: id, c }); usadas.add(id); } else inserir.push(c);
  }
  for (const id of Object.values(vinculos || {}).map(Number)) {
    const linha = linhas.get(id);
    if (linha && !usadas.has(id) && !linha.cobradaAParte) remover.push(id);
  }
  return { inserir, atualizar, remover: [...new Set(remover)] };
};
