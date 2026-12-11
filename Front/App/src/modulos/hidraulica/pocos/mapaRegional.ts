// Mapa regional dos poços: regras puras da tela (cores, legenda, enquadramento e as camadas ligadas).
import type { AnaliseRegiao, PocoNoMapa, SituacaoObra } from './obrasApi';

/** Escala de cor do potencial hídrico (a mesma do maperf): quanto mais escuro o azul, mais água. */
export const FAIXAS_POTENCIAL: { acima: number; cor: string }[] = [
  { acima: 110, cor: '#0B0033' }, { acima: 90, cor: '#1C1C6C' }, { acima: 70, cor: '#3B4CCA' }, { acima: 50, cor: '#6699FF' },
  { acima: 30, cor: '#A3C4F3' }, { acima: 20, cor: '#D6E4F0' }, { acima: 10, cor: '#EEEEEE' }, { acima: -Infinity, cor: '#FFFFFF' },
];
export const corPotencial = (valor: number) => FAIXAS_POTENCIAL.find(f => valor > f.acima)!.cor;

/** Cor do marcador do poço do cliente: a situação da última obra (sem obra: verde se ativo, cinza se seco/desativado). */
const COR_OBRA: Record<SituacaoObra, string> = {
  ORCAMENTO: '#8c8c8c', AGUARDANDO_SINAL: '#faad14', EM_EXECUCAO: '#1677ff', CONCLUIDA: '#52c41a', CANCELADA: '#bfbfbf',
};
export const corDoPoco = (p: Pick<PocoNoMapa, 'situacao' | 'ultimaObra'>) => {
  if (p.situacao !== 'ATIVO') return '#595959';
  return p.ultimaObra && p.ultimaObra.situacao !== 'CANCELADA' ? COR_OBRA[p.ultimaObra.situacao] : '#52c41a';
};
export const LEGENDA_POCOS: { cor: string; texto: string }[] = [
  { cor: '#52c41a', texto: 'ativo / obra concluída' }, { cor: '#1677ff', texto: 'obra em execução' }, { cor: '#faad14', texto: 'aguardando sinal' },
  { cor: '#8c8c8c', texto: 'em orçamento' }, { cor: '#595959', texto: 'seco ou desativado' },
];

/** Camadas que o operador liga e desliga (lembradas no navegador). */
export interface Camadas { nossos: boolean; referencias: boolean; potencial: boolean; satelite: boolean }
export const CAMADAS_PADRAO: Camadas = { nossos: true, referencias: true, potencial: false, satelite: false };
export const lerCamadas = (texto: string | null): Camadas => {
  try {
    const c = JSON.parse(texto || '{}');
    return Object.fromEntries(Object.entries(CAMADAS_PADRAO).map(([k, v]) => [k, typeof c[k] === 'boolean' ? c[k] : v])) as unknown as Camadas;
  } catch { return { ...CAMADAS_PADRAO }; }
};

/** Centro do maperf (região de Jundiaí/Atibaia/Guarulhos), usado quando ainda não há poço nenhum. */
export const CENTRO_PADRAO: [number, number] = [-23.1171, -46.5565];

/** Onde o mapa abre: no foco pedido, senão no meio dos nossos poços, senão no centro padrão. */
export const enquadramento = (pocos: { latitude: number; longitude: number }[], foco?: { latitude: number; longitude: number } | null) => {
  if (foco) return { centro: [foco.latitude, foco.longitude] as [number, number], zoom: 15 };
  if (!pocos.length) return { centro: CENTRO_PADRAO, zoom: 10 };
  const lat = pocos.reduce((s, p) => s + p.latitude, 0) / pocos.length;
  const lon = pocos.reduce((s, p) => s + p.longitude, 0) / pocos.length;
  return { centro: [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6] as [number, number], zoom: pocos.length === 1 ? 14 : 11 };
};

/** "1,5 km" / "800 m" */
export const textoRaio = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km` : `${m} m`);

/**
 * Coordenada digitada ou colada do jeito que vier: "-23.139081, -46.557203", "-23,139081 -46,557203",
 * 23°08'20.7"S 46°33'25.9"W, 23°08.345'S 46°33.432'O, S 23 08 20.7 W 46 33 25.9 ou um link do Google Maps.
 * null quando não dá para ler. (A mesma regra está no backend, obras.ts › lerGps.)
 */
export const lerGpsTexto = (v: string | null | undefined): { latitude: number; longitude: number } | null => {
  let s = String(v ?? '').trim();
  if (!s) return null;
  const valida = (lat: number, lon: number) => (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0)
    ? { latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lon * 1e6) / 1e6 } : null);
  // link do Google Maps: …!3d-23.13!4d-46.55 · …/@-23.13,-46.55,17z · ?q=-23.13,-46.55
  const d34 = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const link = d34 || (/https?:\/\/|maps|goo\.gl/i.test(s) ? s.match(/[@=/](-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) : null);
  if (link) return valida(Number(link[1]), Number(link[2]));
  s = s.toUpperCase().replace(/[º˚]/g, '°').replace(/[′’‘´`]/g, "'").replace(/[″”“]/g, '"').replace(/−/g, '-');
  // vírgula decimal ("-23,139081 -46,557203"): sem ponto e com dois números "d,d"
  if (!s.includes('.') && (s.match(/\d,\d/g) || []).length === 2) s = s.replace(/(\d),(\d)/g, '$1.$2');
  const nums: { neg: boolean; valor: number; ini: number; fim: number }[] = [];
  const reNum = /(-?)\s*(\d+(?:\.\d+)?)/g;
  for (let m = reNum.exec(s); m; m = reNum.exec(s)) nums.push({ neg: m[1] === '-', valor: Number(m[2]), ini: m.index, fim: m.index + m[0].length });
  // 2 números = graus decimais; 4 = graus e minutos; 6 = graus, minutos e segundos
  if (![2, 4, 6].includes(nums.length)) return null;
  const k = nums.length / 2;
  const metades = [nums.slice(0, k), nums.slice(k)];
  // hemisfério: N/S, L/E (leste), O/W (oeste), antes ou depois do número
  const letras: { l: string; pos: number }[] = [];
  const reLetra = /[NSLOEW]/g;
  for (let m = reLetra.exec(s); m; m = reLetra.exec(s)) {
    if (!/[A-Z]/.test(s[m.index - 1] || '') && !/[A-Z]/.test(s[m.index + 1] || '')) letras.push({ l: m[0], pos: m.index });
  }
  const antes = letras.length > 0 && letras[0].pos < nums[0].ini;
  const letraDe = [null, null] as (string | null)[];
  for (const x of letras) {
    const i = antes ? (x.pos < metades[0][k - 1].fim ? 0 : 1) : (x.pos >= metades[1][k - 1].fim ? 1 : 0);
    letraDe[i] = x.l;
  }
  const coord = (g: typeof nums, letra: string | null) => {
    if (g.slice(1).some(x => x.valor >= 60 || x.neg)) return NaN;
    const v = g[0].valor + (g[1]?.valor || 0) / 60 + (g[2]?.valor || 0) / 3600;
    return g[0].neg || letra === 'S' || letra === 'O' || letra === 'W' ? -v : v;
  };
  const trocado = (!!letraDe[0] && 'LOEW'.includes(letraDe[0])) || (!!letraDe[1] && 'NS'.includes(letraDe[1]));
  const a = coord(metades[0], letraDe[0]);
  const b = coord(metades[1], letraDe[1]);
  return trocado ? valida(b, a) : valida(a, b);
};

/** Coordenada no formato gravado: "-23.139081, -46.557203". */
export const textoGps = (g: { latitude: number; longitude: number }) => `${g.latitude.toFixed(6)}, ${g.longitude.toFixed(6)}`;

/**
 * Endereço achado pelo GPS no que o operador já tem: só preenche o que está vazio (nunca apaga o digitado).
 * Devolve só os campos que mudam.
 */
export const preencherVazios = <T extends { endereco?: string | null; bairro?: string | null; cidade?: string | null; uf?: string | null; cep?: string | null }>(
  atual: T, achado: { endereco: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null },
): Partial<T> => {
  const out: Partial<T> = {};
  for (const k of ['endereco', 'bairro', 'cidade', 'uf', 'cep'] as const) {
    const ja = atual[k];
    if ((ja === null || ja === undefined || String(ja).trim() === '') && achado[k]) (out as any)[k] = achado[k];
  }
  return out;
};

// ------------------------------------------------------------------------------------------ SIAGAS (base pública)

/** Texto comparável: sem acento e minúsculo ("sao joao" acha "São João del Rei"). */
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Poço de referência seco (situação do SIAGAS): marcador vermelho e fora das médias. */
export const referenciaSeca = (situacao: string | null) => /^\s*seco\b/i.test(situacao || '');
export const COR_REFERENCIA_SECA = '#ff7875';

/** Lado máximo (graus) da área do mapa que o servidor aceita baixar de uma vez (≈ 110 km), igual ao backend (siagas.ts). */
export const LADO_MAXIMO_AREA = 1;
export interface AreaMapa { latMin: number; latMax: number; lonMin: number; lonMax: number }
/** A área visível do mapa pode ser baixada? (senão, o motivo para mostrar no botão) */
export const conferirArea = (a: AreaMapa | null): string | null => {
  if (!a) return 'Abra o mapa primeiro.';
  if (a.latMax - a.latMin > LADO_MAXIMO_AREA || a.lonMax - a.lonMin > LADO_MAXIMO_AREA) return 'Área grande demais (mais de ≈ 110 km): aproxime o mapa ou baixe por município.';
  return null;
};

/** Vazão em m³/h com o equivalente em L/h ("3,73 m³/h (3.730 L/h)"). */
export const textoVazao = (m3h: number | null) => (m3h === null ? '—'
  : `${m3h.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³/h (${Math.round(m3h * 1000).toLocaleString('pt-BR')} L/h)`);

/**
 * Cidades que combinam com o que foi digitado (sem acento): as que começam com o texto primeiro, depois as que contêm.
 * Aceita "lavras mg" ou "lavras/mg" para filtrar pelo estado.
 */
export const filtrarCidades = <T extends { nome: string; uf: string }>(lista: T[], busca: string, max = 15): T[] => {
  const b = semAcento(busca).replace(/[/,-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (b.length < 2) return [];
  const m = b.match(/^(.*?)\s+([a-z]{2})$/);
  const nome = m && lista.some(c => semAcento(c.uf) === m[2]) ? m[1] : b;
  const uf = nome !== b ? m![2] : null;
  const candidatas = lista.filter(c => (!uf || semAcento(c.uf) === uf) && semAcento(c.nome).includes(nome));
  const comeca = candidatas.filter(c => semAcento(c.nome).startsWith(nome));
  const resto = candidatas.filter(c => !semAcento(c.nome).startsWith(nome));
  const ordem = (a: T, c: T) => a.nome.length - c.nome.length || a.nome.localeCompare(c.nome, 'pt-BR');
  return [...comeca.sort(ordem), ...resto.sort(ordem)].slice(0, max);
};

/** Poucos poços no raio: a estimativa fica fraca (o relatório avisa). */
export const POCOS_MINIMOS_ANALISE = 3;

/**
 * Relatório da região para mandar por WhatsApp (negrito com *): onde, quantos poços em volta, profundidade, vazão,
 * níveis e a previsão de perfuração, com a fonte e o aviso de que só a perfuração confirma.
 */
export const textoRelatorioRegiao = (d: {
  analise: Pick<AnaliseRegiao, 'latitude' | 'longitude' | 'raioM' | 'quantidade' | 'nossos' | 'secos' | 'profundidadeMedia' | 'profundidadeMediana' | 'profundidadeMin'
    | 'profundidadeMax' | 'vazaoMediaM3h' | 'nivelEstaticoMedio' | 'nivelDinamicoMedio' | 'metrosSugeridos'>;
  /** "Bairro dos Pires · Atibaia/SP" (sem rua); null = só a coordenada */
  local: string | null;
  empresa: string | null;
}) => {
  const a = d.analise;
  const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const gps = `${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}`;
  const linhas: string[] = [
    '*Estudo da região para poço artesiano*',
    `Local: ${d.local ? `${d.local} (${gps})` : gps}`,
    `https://maps.google.com/?q=${a.latitude.toFixed(6)},${a.longitude.toFixed(6)}`,
    `Raio analisado: ${textoRaio(a.raioM)}`,
    '',
  ];
  if (!a.quantidade) {
    linhas.push('Não há poços cadastrados neste raio. Vale ampliar a área ou avaliar o terreno no local.');
  } else {
    const validos = a.quantidade - a.secos;
    linhas.push(`*Poços na região:* ${a.quantidade}${a.secos ? ` (${a.secos} seco${a.secos > 1 ? 's' : ''}, fora das médias)` : ''}`);
    if (a.profundidadeMediana !== null) {
      linhas.push(`*Profundidade:* em geral ${n(a.profundidadeMediana)} m (média ${n(a.profundidadeMedia!)} m${a.profundidadeMin !== a.profundidadeMax ? `; de ${n(a.profundidadeMin!)} a ${n(a.profundidadeMax!)} m` : ''})`);
    }
    if (a.vazaoMediaM3h !== null) linhas.push(`*Vazão média:* ${textoVazao(a.vazaoMediaM3h)}`);
    if (a.nivelEstaticoMedio !== null || a.nivelDinamicoMedio !== null) {
      linhas.push(`*Nível da água:* ${[a.nivelEstaticoMedio !== null && `parado ${n(a.nivelEstaticoMedio)} m`, a.nivelDinamicoMedio !== null && `bombeando ${n(a.nivelDinamicoMedio)} m`].filter(Boolean).join(' · ')} de profundidade`);
    }
    if (a.metrosSugeridos !== null) linhas.push('', `*Previsão de perfuração:* cerca de ${a.metrosSugeridos} m`);
    if (validos < POCOS_MINIMOS_ANALISE) linhas.push('', 'Atenção: poucos poços na região, a previsão é menos segura.');
  }
  const fonte = a.nossos ? 'SIAGAS / Serviço Geológico do Brasil e poços que já perfuramos' : 'SIAGAS / Serviço Geológico do Brasil';
  linhas.push('', `_Estimativa com base nos poços cadastrados na região (${fonte}). A profundidade e a vazão reais só se confirmam na perfuração._`);
  if (d.empresa) linhas.push('', d.empresa);
  return linhas.join('\n');
};

/** O lugar do ponto para o relatório: bairro e cidade (a rua não vai). */
export const localDoEndereco = (e: { bairro: string | null; cidade: string | null; uf: string | null } | null) => {
  if (!e) return null;
  const cidade = e.cidade ? `${e.cidade}${e.uf ? `/${e.uf}` : ''}` : null;
  return [e.bairro, cidade].filter(Boolean).join(' · ') || null;
};
