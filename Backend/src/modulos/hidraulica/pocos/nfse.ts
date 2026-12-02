// Leitura do XML da NFS-e (nota de serviço) anexada na obra de poço: número, data, valor, tomador e descrição, para
// mostrar na obra e conferir com o cliente e o valor contratado. Aceita o Padrão Nacional (NFSe/infNFSe), o ABRASF
// (CompNfse/Nfse/InfNfse, dos sistemas das prefeituras) e o da Prefeitura de São Paulo (NumeroNFe). Regras puras.

export type PadraoNfse = 'NACIONAL' | 'ABRASF' | 'PAULISTANA';

export interface DadosNfse {
  padrao: PadraoNfse;
  numero: string;
  codigoVerificacao: string | null;
  emitidaEm: string | null;          // AAAA-MM-DD
  valorServicos: number | null;
  valorLiquido: number | null;
  tomadorNome: string | null;
  tomadorDocumento: string | null;   // só números
  prestadorDocumento: string | null; // só números
  descricao: string | null;
}

export class ErroNfse extends Error {}

const decodificar = (t: string) => t
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&amp;/g, '&');

/** Conteúdo da primeira tag com um destes nomes (com ou sem prefixo de namespace), dentro do trecho. */
const tag = (xml: string, nomes: string[]): string | null => {
  for (const nome of nomes) {
    const m = new RegExp(`<(?:[\\w.-]+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${nome}>`).exec(xml);
    if (m) return m[1];
  }
  return null;
};
const texto = (xml: string | null, nomes: string[]) => {
  if (!xml) return null;
  const v = tag(xml, nomes);
  const t = v === null ? '' : decodificar(v).replace(/\s+/g, ' ').trim();
  return t || null;
};
const numero = (v: string | null) => {
  if (v === null) return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};
const data = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const digitos = (v: string | null) => (v ? v.replace(/\D/g, '') || null : null);

/** Lê a NFS-e; erro quando o XML não é uma nota de serviço conhecida. */
export const lerNfse = (xml: string): DadosNfse => {
  const x = String(xml || '').replace(/^﻿/, '');
  if (!/<\?xml|<[\w:]*(NFSe|CompNfse|Nfse|RetornoConsulta|NFe)\b/i.test(x)) throw new ErroNfse('O arquivo não parece um XML de nota fiscal.');

  // Padrão Nacional: NFSe > infNFSe (nNFSe, dhProc, valores/vLiq) > DPS > infDPS (dhEmi, prest, toma, serv, valores)
  const inf = tag(x, ['infNFSe']);
  if (inf) {
    const dps = tag(inf, ['infDPS']) || inf;
    const toma = tag(dps, ['toma']);
    const prest = tag(dps, ['prest']) || tag(inf, ['emit']);
    const numeroNota = texto(inf, ['nNFSe']);
    if (!numeroNota) throw new ErroNfse('XML da NFS-e sem o número da nota.');
    return {
      padrao: 'NACIONAL', numero: numeroNota, codigoVerificacao: texto(inf, ['cVerif', 'codVerif']),
      emitidaEm: data(texto(dps, ['dhEmi', 'dCompet']) || texto(inf, ['dhProc'])),
      valorServicos: numero(texto(tag(dps, ['valores']) || dps, ['vServ'])),
      valorLiquido: numero(texto(tag(inf, ['valores']) || inf, ['vLiq'])),
      tomadorNome: texto(toma, ['xNome']), tomadorDocumento: digitos(texto(toma, ['CNPJ', 'CPF'])),
      prestadorDocumento: digitos(texto(prest, ['CNPJ', 'CPF'])),
      descricao: texto(tag(dps, ['serv']) || dps, ['xDescServ']),
    };
  }

  // ABRASF: CompNfse > Nfse > InfNfse (Numero, CodigoVerificacao, DataEmissao, Servico, PrestadorServico, TomadorServico)
  const abrasf = tag(x, ['InfNfse']);
  if (abrasf) {
    const tomador = tag(abrasf, ['TomadorServico', 'Tomador']);
    const prestador = tag(abrasf, ['PrestadorServico', 'Prestador', 'IdentificacaoPrestador']);
    const servico = tag(abrasf, ['Servico']) || abrasf;
    const numeroNota = texto(abrasf, ['Numero']);
    if (!numeroNota) throw new ErroNfse('XML da NFS-e sem o número da nota.');
    return {
      padrao: 'ABRASF', numero: numeroNota, codigoVerificacao: texto(abrasf, ['CodigoVerificacao']),
      emitidaEm: data(texto(abrasf, ['DataEmissao', 'Competencia'])),
      valorServicos: numero(texto(servico, ['ValorServicos'])),
      valorLiquido: numero(texto(abrasf, ['ValorLiquidoNfse'])),
      tomadorNome: texto(tomador, ['RazaoSocial', 'NomeFantasia']), tomadorDocumento: digitos(texto(tomador, ['Cnpj', 'Cpf'])),
      prestadorDocumento: digitos(texto(prestador, ['Cnpj', 'Cpf'])),
      descricao: texto(servico, ['Discriminacao']),
    };
  }

  // Prefeitura de São Paulo: NFe (NumeroNFe, DataEmissaoNFe, ValorServicos, CPFCNPJTomador, RazaoSocialTomador)
  const numeroSp = texto(x, ['NumeroNFe']);
  if (numeroSp) {
    return {
      padrao: 'PAULISTANA', numero: numeroSp, codigoVerificacao: texto(x, ['CodigoVerificacao']),
      emitidaEm: data(texto(x, ['DataEmissaoNFe', 'DataEmissaoRPS'])),
      valorServicos: numero(texto(x, ['ValorServicos'])), valorLiquido: null,
      tomadorNome: texto(x, ['RazaoSocialTomador']), tomadorDocumento: digitos(texto(tag(x, ['CPFCNPJTomador']), ['CNPJ', 'CPF'])),
      prestadorDocumento: digitos(texto(tag(x, ['CPFCNPJPrestador']), ['CNPJ', 'CPF'])),
      descricao: texto(x, ['Discriminacao']),
    };
  }
  throw new ErroNfse('Não reconheci o modelo deste XML de NFS-e (Padrão Nacional, ABRASF ou Prefeitura de São Paulo).');
};

/** Avisos ao anexar: a nota é de outro cliente ou com valor diferente do contratado (só avisa; quem decide é o operador). */
export const conferirNfse = (n: DadosNfse, obra: { documentoCliente: string | null; valorContratado: number | null }) => {
  const avisos: string[] = [];
  const doc = digitos(obra.documentoCliente);
  if (doc && n.tomadorDocumento && doc !== n.tomadorDocumento) avisos.push(`O tomador da nota (${n.tomadorDocumento}) não é o CPF/CNPJ do cliente da obra (${doc}).`);
  const valor = n.valorServicos ?? n.valorLiquido;
  if (obra.valorContratado && valor !== null && Math.abs(valor - obra.valorContratado) >= 0.01) {
    avisos.push(`O valor da nota (R$ ${valor.toFixed(2).replace('.', ',')}) é diferente do contratado (R$ ${obra.valorContratado.toFixed(2).replace('.', ',')}).`);
  }
  return avisos;
};
