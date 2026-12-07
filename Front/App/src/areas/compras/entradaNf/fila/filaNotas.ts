// Fila de notas da Entrada de NF: vários XML escolhidos (ou arrastados) de uma vez. Cada nota aberta já vira rascunho
// na Staging, então o operador vai de uma em uma e ajusta depois. Regras puras: ler o resumo do XML, juntar sem
// repetir e escolher a próxima.

export type SituacaoFila = 'NOVA' | 'EM_CONFERENCIA' | 'IMPORTADO' | 'DESCARTADO';

export interface NotaNaFila {
  chave: string;
  arquivo: string;
  numero: string | null;
  fornecedor: string | null;
  valor: number | null;
  emissao: string | null;   // AAAA-MM-DD
  xml: string;
  situacao: SituacaoFila;
  loteId: number | null;
}

const tag = (xml: string, nome: string): string | null => {
  const m = new RegExp(`<${nome}>\\s*([^<]*?)\\s*</${nome}>`).exec(xml);
  return m ? m[1] : null;
};

/** Resumo do XML para a lista, ou o motivo de não ser uma NF-e que dá para dar entrada. */
export const lerResumoXml = (arquivo: string, xml: string): { nota: NotaNaFila } | { erro: string } => {
  const x = String(xml || '');
  if (!/<infNFe[\s>]/.test(x)) {
    if (/<resNFe[\s>]/.test(x)) return { erro: 'é só o resumo da nota (sem os itens): baixe o XML completo' };
    if (/<(procEventoNFe|evento)[\s>]/.test(x)) return { erro: 'é um evento (cancelamento, carta de correção...), não a nota' };
    return { erro: 'não é o XML de uma NF-e' };
  }
  if (!/<det[\s>]/.test(x)) return { erro: 'a nota não tem itens' };
  const chave = tag(x, 'chNFe') || /Id="NFe(\d{44})"/.exec(x)?.[1] || null;
  if (!chave || !/^\d{44}$/.test(chave)) return { erro: 'chave de acesso não encontrada no XML' };
  const emit = /<emit>([\s\S]*?)<\/emit>/.exec(x)?.[1] || '';
  const valor = Number(tag(x, 'vNF'));
  const data = (tag(x, 'dhEmi') || tag(x, 'dEmi') || '').slice(0, 10);
  return {
    nota: {
      chave, arquivo, numero: tag(x, 'nNF'), fornecedor: tag(emit, 'xFant') || tag(emit, 'xNome'),
      valor: Number.isFinite(valor) && tag(x, 'vNF') !== null ? valor : null,
      emissao: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null, xml: x, situacao: 'NOVA', loteId: null,
    },
  };
};

/** Junta os arquivos à fila: a mesma nota (chave) não entra duas vezes; arquivos inválidos voltam com o motivo. */
export const juntarNaFila = (fila: NotaNaFila[], arquivos: Array<{ nome: string; xml: string }>) => {
  const resultado = [...fila];
  const novas: string[] = [];
  const invalidas: Array<{ nome: string; motivo: string }> = [];
  let repetidas = 0;
  for (const a of arquivos) {
    const r = lerResumoXml(a.nome, a.xml);
    if ('erro' in r) { invalidas.push({ nome: a.nome, motivo: r.erro }); continue; }
    if (resultado.some(n => n.chave === r.nota.chave)) { repetidas++; continue; }
    resultado.push(r.nota);
    novas.push(r.nota.chave);
  }
  return { fila: resultado, novas, repetidas, invalidas };
};

export const finalizada = (n: NotaNaFila) => n.situacao === 'IMPORTADO' || n.situacao === 'DESCARTADO';

/** Próxima nota ainda por fazer depois da atual (volta ao começo da lista se precisar). */
export const proximaPendente = (fila: NotaNaFila[], chaveAtual: string | null): NotaNaFila | null => {
  const i = fila.findIndex(n => n.chave === chaveAtual);
  const ordem = [...fila.slice(i + 1), ...fila.slice(0, Math.max(0, i))];
  return ordem.find(n => !finalizada(n) && n.chave !== chaveAtual) || null;
};

/** Situação da nota pelo lote na Staging (sem lote = ainda não aberta). */
export const situacaoDoLote = (status: string | null | undefined): SituacaoFila =>
  !status ? 'NOVA' : status === 'IMPORTADO' ? 'IMPORTADO' : status === 'DESCARTADO' ? 'DESCARTADO' : 'EM_CONFERENCIA';

/** Só os arquivos .xml do que foi arrastado ou escolhido. */
export const ehArquivoXml = (nome: string, tipo?: string) => /\.xml$/i.test(nome) || /xml/i.test(tipo || '');
