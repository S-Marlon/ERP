// Obras de poços › mapa: poços do SIAGAS (Serviço Geológico do Brasil). Regras puras, sem banco nem rede.
// - Regiões: o operador escolhe um município (código IBGE) ou uma área do mapa; o servidor busca os poços no serviço
//   oficial de dados do SGB (WFS, camada hidrogeologia:siagas) e grava um arquivo por região em Backend/dados/siagas.
//   Uma região só entra no mapa depois de baixada (decisão do dono: ir incluindo conforme a demanda).
// - Ficha: ao clicar num poço, a página de detalhe do SIAGAS é lida (camadas do terreno, revestimento, teste de
//   bombeamento) e guardada em arquivo. A página não é uma API: se mudar, a leitura falha e a tela mostra o link.
// Nada disso vai para o banco (a base pública fica em arquivos, como a do maperf).
import { ErroObra } from './obras';
import type { Referencia } from './mapa';

export const WFS_SIAGAS = 'https://geoservicos.sgb.gov.br/geoserver/ows';
export const urlFichaSiagas = (ponto: string) => `https://siagasweb.sgb.gov.br/layout/detalhe.php?ponto=${encodeURIComponent(ponto)}`;

/** Lado máximo da área baixada de uma vez (≈ 110 km): mais que isso, melhor baixar por município. */
export const LADO_MAXIMO_AREA = 1;
/** Teto de poços numa região (São Paulo capital tem alguns milhares; o serviço aceita bem mais). */
export const MAXIMO_POCOS_REGIAO = 20000;

export type FiltroRegiao =
  | { tipo: 'MUNICIPIO'; uf: string; geocodigo: number; municipio: string }
  | { tipo: 'AREA'; latMin: number; latMax: number; lonMin: number; lonMax: number };

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** O que a tela manda para baixar uma região: { uf, geocodigo, municipio } ou { area: { latMin, latMax, lonMin, lonMax } }. */
export const lerFiltroRegiao = (b: any): FiltroRegiao => {
  if (b?.area) {
    const a = b.area;
    const [latMin, latMax, lonMin, lonMax] = [a.latMin, a.latMax, a.lonMin, a.lonMax].map(Number);
    if (![latMin, latMax, lonMin, lonMax].every(Number.isFinite) || Math.abs(latMin) > 90 || Math.abs(latMax) > 90
      || Math.abs(lonMin) > 180 || Math.abs(lonMax) > 180 || latMin >= latMax || lonMin >= lonMax) throw new ErroObra('Área do mapa inválida.');
    if (latMax - latMin > LADO_MAXIMO_AREA || lonMax - lonMin > LADO_MAXIMO_AREA)
      throw new ErroObra('Área grande demais para baixar de uma vez (máximo ≈ 110 km de lado): aproxime o mapa ou baixe por município.');
    return { tipo: 'AREA', latMin: r6(latMin), latMax: r6(latMax), lonMin: r6(lonMin), lonMax: r6(lonMax) };
  }
  const uf = String(b?.uf || '').trim().toUpperCase();
  const geocodigo = Number(b?.geocodigo);
  const municipio = String(b?.municipio || '').trim().slice(0, 80);
  if (!/^[A-Z]{2}$/.test(uf)) throw new ErroObra('Escolha o estado.');
  if (!Number.isInteger(geocodigo) || geocodigo < 1000000 || geocodigo > 9999999 || !municipio) throw new ErroObra('Escolha o município.');
  return { tipo: 'MUNICIPIO', uf, geocodigo, municipio };
};

/** Endereço do serviço do SGB que devolve os poços da região em GeoJSON. */
export const urlWfs = (f: FiltroRegiao) => {
  const p = new URLSearchParams({
    service: 'WFS', version: '1.0.0', request: 'GetFeature', typeName: 'hidrogeologia:siagas',
    outputFormat: 'application/json', srsName: 'EPSG:4326', maxFeatures: String(MAXIMO_POCOS_REGIAO),
  });
  if (f.tipo === 'MUNICIPIO') p.set('CQL_FILTER', `geocodigo=${f.geocodigo}`);
  else p.set('BBOX', `${f.lonMin},${f.latMin},${f.lonMax},${f.latMax},EPSG:4326`);
  return `${WFS_SIAGAS}?${p.toString()}`;
};

export const nomeDaRegiao = (f: FiltroRegiao) => {
  if (f.tipo === 'MUNICIPIO') return `${f.municipio}/${f.uf}`;
  const latC = (f.latMin + f.latMax) / 2, lonC = (f.lonMin + f.lonMax) / 2;
  const largura = Math.round((f.lonMax - f.lonMin) * 111.32 * Math.cos(latC * Math.PI / 180));
  const altura = Math.round((f.latMax - f.latMin) * 111.32);
  return `Área em ${latC.toFixed(3)}, ${lonC.toFixed(3)} (${largura} × ${altura} km)`;
};

/** Nome do arquivo da região (o mesmo filtro cai no mesmo arquivo: baixar de novo atualiza). */
export const arquivoDaRegiao = (f: FiltroRegiao) => (f.tipo === 'MUNICIPIO'
  ? `${f.uf.toLowerCase()}-${f.geocodigo}.json`
  : `area_${[f.latMin, f.latMax, f.lonMin, f.lonMax].map(n => n.toFixed(3)).join('_')}.json`);
/** Nome de arquivo aceito ao apagar (evita sair da pasta). */
export const arquivoRegiaoValido = (nome: string) => /^(?:[a-z]{2}-\d{7}|area(?:_-?\d+\.\d{3}){4})\.json$/.test(nome);

const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const positivo = (v: unknown) => { const n = num(v); return n !== null && n > 0 ? n : null; };
const coord = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) && Math.abs(n) <= max && n !== 0 ? Math.round(n * 1e7) / 1e7 : null; };
const texto = (v: unknown, max = 60) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };

/**
 * Vazão do poço a partir do teste: vazão específica (m³/h por metro rebaixado) × rebaixamento (dinâmico − estático).
 * Conferido com a ficha do poço 3100027650 (0,285 × (20,3 − 7,2) = 3,73; a ficha diz 3,74 após estabilizar).
 */
export const vazaoDoTeste = (especifica: number | null, estatico: number | null, dinamico: number | null) =>
  (especifica !== null && especifica > 0 && estatico !== null && dinamico !== null && dinamico > estatico
    ? Math.round(especifica * (dinamico - estatico) * 100) / 100 : null);

/**
 * Só poço tubular serve de referência para perfurar. Piezômetro, poço de monitoramento, nascente, ponteira e cacimba
 * (amazonas) ficam de fora: são rasos e puxariam a profundidade da região para baixo (em Lavras/MG, 10 piezômetros de
 * 7 a 28 m). Sem tipo informado entra.
 */
export const ehPocoTubular = (natureza: unknown) => { const s = String(natureza ?? '').trim(); return !s || /tubular/i.test(s); };

/** Os poços que o serviço do SGB devolveu (GeoJSON da camada hidrogeologia:siagas), no formato das referências do mapa. */
export const lerPocosWfs = (json: any): { total: number; pocos: Referencia[]; outrosPontos: number } => {
  const features: any[] = Array.isArray(json?.features) ? json.features : null as any;
  if (!features) throw new ErroObra('O serviço do SIAGAS respondeu num formato inesperado.', 502);
  const pocos: Referencia[] = [];
  const vistos = new Set<string>();
  let outrosPontos = 0;
  for (const f of features) {
    const p = f?.properties || {};
    if (!ehPocoTubular(p.natureza_ponto)) { outrosPontos++; continue; }
    const [lon, lat] = f?.geometry?.coordinates || [p.longitude, p.latitude];
    const latitude = coord(lat, 90), longitude = coord(lon, 180);
    const id = texto(p.idt_ponto, 30);
    if (latitude === null || longitude === null || !id || vistos.has(id)) continue;
    vistos.add(id);
    const ne = positivo(p.ne_m), nd = positivo(p.nd_m);
    pocos.push({
      idExterno: id, municipio: texto(p.municipio), latitude, longitude,
      profundidadeM: positivo(p.profundidade_m), vazaoM3h: vazaoDoTeste(positivo(p.vazao_especifica_m), ne, nd),
      situacao: texto(p.situacao, 30), nivelEstaticoM: ne, nivelDinamicoM: nd,
    });
  }
  return { total: num(json.totalFeatures ?? json.numberMatched) ?? pocos.length, pocos, outrosPontos };
};

/** Arquivo de uma região baixada (Backend/dados/siagas/regioes/*.json). */
export interface ArquivoRegiao { versao: 1; nome: string; filtro: FiltroRegiao; baixadoEm: string; total: number; pocos: Referencia[] }

export const lerArquivoRegiao = (json: any): ArquivoRegiao => {
  if (json?.versao !== 1 || !Array.isArray(json?.pocos) || !json?.filtro) throw new ErroObra('Arquivo de região do SIAGAS inválido.');
  const pocos = (json.pocos as any[]).filter(p => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude) && p?.idExterno);
  return { versao: 1, nome: String(json.nome || 'sem nome'), filtro: json.filtro, baixadoEm: String(json.baixadoEm || ''), total: Number(json.total) || pocos.length, pocos };
};

/** É um poço seco? (situação do SIAGAS) */
export const ehSeco = (situacao: string | null | undefined) => /^\s*seco\b/i.test(situacao || '');

// ------------------------------------------------------------------------------------------- ficha do poço (página)

export interface CamadaTerreno { deM: number | null; ateM: number | null; litologia: string | null; descricao: string | null }
export interface TrechoPoco { deM: number | null; ateM: number | null; polegadas: number | null; material?: string | null }
export interface FichaSiagas {
  ponto: string; municipio: string | null; uf: string | null; localidade: string | null;
  natureza: string | null; usoAgua: string | null; cotaM: number | null;
  situacao: string | null; situacaoEm: string | null;
  perfuracao: { data: string | null; profundidadeM: number | null; perfurador: string | null; metodo: string | null };
  diametros: TrechoPoco[]; revestimentos: TrechoPoco[]; filtros: TrechoPoco[];
  profundidadeUtilM: number | null; formacao: string | null; camadas: CamadaTerreno[]; inicioRochaM: number | null;
  aquifero: { tipo: string | null; condicao: string | null };
  teste: {
    data: string | null; tipo: string | null; duracao: string | null; nivelEstaticoM: number | null; nivelDinamicoM: number | null;
    vazaoEspecifica: number | null; vazaoM3h: number | null;
  };
  url: string;
}

const ENTIDADES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", micro: 'µ', ordm: 'º', ordf: 'ª', deg: '°',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  agrave: 'à', Agrave: 'À', acirc: 'â', ecirc: 'ê', ocirc: 'ô', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô',
  atilde: 'ã', otilde: 'õ', Atilde: 'Ã', Otilde: 'Õ', ccedil: 'ç', Ccedil: 'Ç', uuml: 'ü', Uuml: 'Ü',
};
const decodificar = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&([a-zA-Z]+);/g, (m, n) => ENTIDADES[n] ?? m);
const limpar = (s: string) => decodificar(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Rótulo comparável: sem acento, minúsculo, sem ":" e espaços. */
const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[:\s?]+/g, ' ').trim();
/** Restos de texto que a página cola no fim da última célula da seção (o HTML deles tem tags sem fechar). */
const semRabicho = (s: string) => s.replace(/\s*(Gr[aá]fico de evolu[cç][aã]o.*|Dados Litol[oó]gicos:?|Resultados Anal[ií]ticos.*|N[ií]vel da [AÁ]gua:?)$/i, '').trim();

type Linha = string[];
/** Uma aba da página (#tabs-N) em linhas de células de texto. */
const linhasDaAba = (html: string, n: number): Linha[] => {
  const ini = html.indexOf(`id="tabs-${n}"`);
  if (ini < 0) return [];
  const prox = html.indexOf(`id="tabs-${n + 1}"`, ini);
  const parte = html.slice(ini, prox < 0 ? undefined : html.lastIndexOf('<', prox));
  return parte.split(/<tr\b[^>]*>/i).slice(1)
    .map(tr => tr.split(/<td\b[^>]*>/i).slice(1).map(c => semRabicho(limpar(c))))
    .filter(l => l.length);
};

const ehRotulo = (s: string) => /:$/.test(s.trim());
const soRotulos = (l: Linha) => l.filter(x => x).every(ehRotulo);
/**
 * Valor de um campo. A página tem três jeitos: linha de duas células (rótulo | valor), o valor dentro da própria
 * célula ("Aquífero: Fissural") e as tabelas de cabeçalho + valores (perfuração, teste de bombeamento), em que o valor
 * fica na linha de baixo, na mesma coluna.
 */
const campo = (linhas: Linha[], rotulo: string): string | null => {
  const k = chave(rotulo);
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    for (let j = 0; j < l.length; j++) {
      const cel = l[j];
      const p = cel.indexOf(':');
      if (p > 0 && p < cel.trim().length - 1 && chave(cel.slice(0, p)) === k) return cel.slice(p + 1).trim() || null;   // "Aquífero: Fissural"
      if (chave(cel) !== k) continue;
      if (l.length === 2) return l[1].trim() || null;                                          // rótulo | valor
      if (soRotulos(l)) {                                                                       // cabeçalho: valor embaixo
        const baixo = linhas[i + 1];
        return baixo && !soRotulos(baixo) ? (baixo[j] || '').trim() || null : null;
      }
      return l[j + 1] !== undefined && !ehRotulo(l[j + 1]) ? l[j + 1].trim() || null : null;  // "Data: x  Situação: y"
    }
  }
  return null;
};

/** Linhas de valores depois de um cabeçalho (`ehCabecalho`), até a próxima linha com rótulos (outra seção). */
const valoresApos = (linhas: Linha[], ehCabecalho: (l: Linha) => boolean, aPartirDe = 0): Linha[] => {
  const h = linhas.findIndex((l, i) => i >= aPartirDe && ehCabecalho(l));
  if (h < 0) return [];
  const out: Linha[] = [];
  for (let i = h + 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (l.some(ehRotulo)) break;
    if (l.some(x => x)) out.push(l);
  }
  return out;
};
/** A tabela de uma seção da aba ("Diâmetro:", "Revestimento:"...): o cabeçalho que começa com `primeiro` depois do título. */
const tabela = (linhas: Linha[], secao: string, primeiro = 'De (m):'): Linha[] => {
  const ks = chave(secao), kp = chave(primeiro);
  const s = linhas.findIndex(l => chave(l[0] || '') === ks);
  return s < 0 ? [] : valoresApos(linhas, l => chave(l[0] || '') === kp, s + 1);
};

const numBr = (s: string | null | undefined) => {
  const t = String(s ?? '').trim().replace(',', '.');
  return t && Number.isFinite(Number(t)) ? Number(t) : null;
};
const posBr = (s: string | null | undefined) => { const n = numBr(s); return n !== null && n > 0 ? n : null; };
const txt = (s: string | null | undefined, max = 80) => { const t = String(s ?? '').trim(); return t ? t.slice(0, max) : null; };

/** Rocha dura (cristalina) na descrição das camadas: é onde a perfuração fica lenta e o revestimento costuma parar. */
const ROCHA = /rocha|gnaiss|granit|basalt|diabas|xist|quartzit|migmatit|filit|charnock|anfibol|gabro|milonit|metabas|ardosia|ardósia/i;
export const inicioDaRocha = (camadas: CamadaTerreno[]) => camadas.find(x => ROCHA.test(x.litologia || ''))?.deM ?? null;

/** Lê a página de detalhe do poço (siagasweb .../layout/detalhe.php?ponto=N). */
export const lerFichaSiagas = (html: string, ponto: string): FichaSiagas => {
  const fimTopo = html.indexOf('id="tabs"');
  const topo = limpar(html.slice(0, fimTopo < 0 ? 0 : html.lastIndexOf('<', fimTopo)).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' '));
  const cab = topo.match(/Po[cç]o:\s*(\d+)\s*UF:\s*([A-Z]{2})?\s*Munic[ií]pio:\s*(.*?)\s*Localidade:\s*(.*)$/i);
  if (!cab || cab[1] !== String(ponto)) throw new ErroObra(`O SIAGAS não tem o poço ${ponto} (ou a página mudou).`, 404);
  const g = linhasDaAba(html, 1), c = linhasDaAba(html, 2), geo = linhasDaAba(html, 3), h = linhasDaAba(html, 4), t = linhasDaAba(html, 5);
  if (!g.length || !t.length) throw new ErroObra('Não deu para ler a ficha do SIAGAS (a página mudou).', 502);

  const perf = tabela(c, 'Perfuração:', 'Data:')[0] || [];
  const linhaSituacao = g.find(l => l.length >= 4 && chave(l[2] || '') === 'situacao');
  const trechos = (secao: string, comMaterial: boolean): TrechoPoco[] => tabela(c, secao).map(l => ({
    deM: numBr(l[0]), ateM: numBr(l[1]),
    polegadas: posBr(comMaterial ? l[3] : l[2]),
    ...(comMaterial ? { material: txt(l[2], 40) } : {}),
  })).filter(x => x.deM !== null || x.ateM !== null);
  const camadas: CamadaTerreno[] = valoresApos(geo, l => chave(l[0] || '') === 'de (m)' && chave(l[2] || '') === 'litologia').map(l => ({ deM: numBr(l[0]), ateM: numBr(l[1]), litologia: txt(l[2], 60), descricao: txt(l[3], 200) }))
    .filter(x => x.deM !== null && x.ateM !== null);
  // "Dados Litológicos" vem grudado na célula do tipo de formação; a linha de valores fica logo após o cabeçalho
  const iForm = geo.findIndex(l => l.some(x => chave(x).startsWith('tipo de formacao')));
  const linhaForm = iForm >= 0 ? geo[iForm + 1] : null;
  const formacao = linhaForm && !linhaForm.some(ehRotulo) && chave(linhaForm[0] || '') !== chave('De (m):') ? txt(linhaForm[2], 80) : null;

  const ne = posBr(campo(t, 'Nível Estático (m):')), nd = posBr(campo(t, 'Nível Dinâmico (m):'));
  const esp = posBr(campo(t, 'Vazão Específica (m3/h/m):'));
  const vazaoEst = posBr(campo(t, 'Vazão Após Estabilização (m3/h):'));
  return {
    ponto: String(ponto), uf: cab[2] || null, municipio: txt(cab[3], 60), localidade: txt(cab[4], 120),
    natureza: txt(campo(g, 'Natureza do Ponto:'), 40), usoAgua: txt(campo(g, 'Uso da Água:'), 60), cotaM: posBr(campo(g, 'Cota do Terreno (m):')),
    situacao: txt(linhaSituacao?.[3], 30), situacaoEm: txt(linhaSituacao?.[1], 10),
    perfuracao: { data: txt(perf[0], 10), profundidadeM: posBr(perf[2]), perfurador: txt(perf[3], 80), metodo: txt(perf[4], 40) },
    diametros: trechos('Diâmetro:', false), revestimentos: trechos('Revestimento:', true), filtros: trechos('Filtro:', true),
    profundidadeUtilM: posBr(tabela(c, 'Profundidade Útil:', 'Data:')[0]?.[1]),
    formacao, camadas, inicioRochaM: inicioDaRocha(camadas),
    aquifero: { tipo: txt(campo(h, 'Aquífero:'), 40), condicao: txt(campo(h, 'Condição:'), 30) },
    teste: {
      data: txt(campo(t, 'Data:'), 10), tipo: txt(campo(t, 'Tipo do Teste:'), 30), duracao: txt(campo(t, 'Duração do Teste (h):'), 10),
      nivelEstaticoM: ne, nivelDinamicoM: nd, vazaoEspecifica: esp, vazaoM3h: vazaoEst ?? posBr(campo(t, 'Vazão Livre (m3/h):')) ?? vazaoDoTeste(esp, ne, nd),
    },
    url: urlFichaSiagas(String(ponto)),
  };
};

/** Número de poço do SIAGAS (10 dígitos, começa com o código IBGE do estado). */
export const lerPontoSiagas = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (!/^\d{6,12}$/.test(s)) throw new ErroObra('Número de poço do SIAGAS inválido.');
  return s;
};
