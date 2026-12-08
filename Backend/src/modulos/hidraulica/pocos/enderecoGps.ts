// Endereço a partir do GPS do poço (geocodificação reversa): lê a resposta do Nominatim (OpenStreetMap) e, quando ele
// não traz o CEP, escolhe um da busca do ViaCEP por rua. Regras puras, com teste; a consulta fica no controller.

export interface EnderecoGps {
  endereco: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null;
  /** CEP achado pela rua no ViaCEP (não pelo ponto): conferir */
  cepAproximado: boolean;
  /** "Estrada do Rio Abaixo · Terra Preta · Mairiporã/SP · 07600-000" */
  descricao: string | null;
}

const UF_DO_ESTADO: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES',
  goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA', paraiba: 'PB',
  parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS',
  rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};
export const semAcento = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const t = (v: unknown, max: number) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s ? s.slice(0, max) : null; };
const so8 = (v: unknown) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length === 8 ? d : null; };

export const descreverEndereco = (e: Omit<EnderecoGps, 'descricao'>) => {
  const cidade = e.cidade ? `${e.cidade}${e.uf ? `/${e.uf}` : ''}` : e.uf;
  const cep = e.cep ? `${e.cep.slice(0, 5)}-${e.cep.slice(5)}` : null;
  return [e.endereco, e.bairro, cidade, cep].filter(Boolean).join(' · ') || null;
};

/** Resposta do /reverse do Nominatim (format=jsonv2, addressdetails=1) → os campos do local da obra. */
export const lerNominatim = (r: any): EnderecoGps | null => {
  const a = r?.address;
  if (!a || typeof a !== 'object') return null;
  const cidade = t(a.city ?? a.town ?? a.municipality ?? a.village, 60);
  const uf = (String(a['ISO3166-2-lvl4'] ?? '').match(/^BR-([A-Z]{2})$/)?.[1]) || UF_DO_ESTADO[semAcento(a.state)] || null;
  const rua = t(a.road, 120);
  const endereco = rua ? t(`${rua}${a.house_number ? `, ${a.house_number}` : ''}`, 150) : null;
  // bairro: o que houver mais perto; a vila só conta quando não é a própria cidade
  const vila = a.village && semAcento(a.village) !== semAcento(cidade) ? a.village : null;
  const bairro = t(a.suburb ?? a.neighbourhood ?? a.quarter ?? a.hamlet ?? vila ?? a.city_district, 60);
  const base = { endereco, bairro, cidade, uf, cep: so8(a.postcode), cepAproximado: false };
  if (!base.cidade && !base.endereco && !base.bairro) return null;
  return { ...base, descricao: descreverEndereco(base) };
};

/** Da busca do ViaCEP por rua (uf/cidade/logradouro), o CEP do mesmo bairro; sem bairro igual, o primeiro. */
export const escolherCepViaCep = (lista: unknown, bairro: string | null): string | null => {
  if (!Array.isArray(lista) || !lista.length) return null;
  const mesmoBairro = bairro ? lista.find((x: any) => semAcento(x?.bairro) === semAcento(bairro)) : null;
  return so8((mesmoBairro ?? lista[0])?.cep);
};

/** Rua para a busca do ViaCEP (pede ao menos 3 letras; sem o número). */
export const ruaParaBusca = (endereco: string | null) => {
  const rua = String(endereco ?? '').split(',')[0].trim();
  return (rua.match(/\p{L}/gu) || []).length >= 3 ? rua : null;
};
