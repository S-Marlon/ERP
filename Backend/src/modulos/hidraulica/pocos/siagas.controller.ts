// Obras de poços › mapa: regiões e fichas do SIAGAS (Serviço Geológico do Brasil), guardadas em arquivo
// (Backend/dados/siagas, ou SIAGAS_DIR no .env), fora do banco. Regras em siagas.ts.
// - regioes/<uf>-<código IBGE>.json ou regioes/area_*.json: os poços de uma região, baixados quando o operador pede
//   (uma região só entra no mapa depois de baixada); baixar de novo atualiza o arquivo.
// - fichas/<nº do poço>.json: a ficha completa, lida da página do SIAGAS no primeiro clique e guardada.
import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { ErroObra } from './obras';
import { responderErro } from './obras.controller';
import {
  ArquivoRegiao, arquivoDaRegiao, arquivoRegiaoValido, FichaSiagas, lerFichaSiagas, lerFiltroRegiao, lerPocosWfs, lerPontoSiagas,
  nomeDaRegiao, urlFichaSiagas, urlWfs,
} from './siagas';

export const pastaSiagas = () => path.resolve(process.env.SIAGAS_DIR || path.join(__dirname, '../../../../dados/siagas'));
export const pastaRegioes = () => path.join(pastaSiagas(), 'regioes');
const pastaFichas = () => path.join(pastaSiagas(), 'fichas');

const AGENTE = 'ERP-ObrasDePocos/1.0 (uso interno)';
const dois = (n: number) => String(n).padStart(2, '0');
/** Data e hora local "AAAA-MM-DD HH:MM" (sem toISOString, que desloca o fuso). */
const agora = () => { const d = new Date(); return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())} ${dois(d.getHours())}:${dois(d.getMinutes())}`; };

/** Grava inteiro ou nada (arquivo temporário + troca), para o mapa nunca ler um arquivo pela metade. */
const gravarJson = (arquivo: string, dados: unknown) => {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados));
  fs.renameSync(tmp, arquivo);
};

const buscar = async (url: string, quem: string, ms: number) => {
  let r: globalThis.Response;
  try { r = await fetch(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(ms) }); }
  catch { throw new ErroObra(`Não deu para falar com o ${quem} (sem internet, fora do ar ou demorou demais). Tente de novo em instantes.`, 503); }
  if (!r.ok) throw new ErroObra(`O ${quem} respondeu com erro (${r.status}). Tente de novo mais tarde.`, 503);
  return r;
};

// GET /mapa/siagas/municipios?uf=MG — municípios do estado (IBGE), para escolher a região pelo código
const municipiosGuardados = new Map<string, { geocodigo: number; nome: string }[]>();
export const municipiosDaUf = async (req: Request, res: Response) => {
  try {
    const uf = String(req.query.uf || '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(uf)) throw new ErroObra('Escolha o estado.');
    if (!municipiosGuardados.has(uf)) {
      const r = await buscar(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`, 'serviço do IBGE', 20000);
      const lista = ((await r.json()) as any[]).map(m => ({ geocodigo: Number(m.id), nome: String(m.nome) })).filter(m => m.geocodigo && m.nome);
      if (!lista.length) throw new ErroObra('Estado sem municípios no IBGE (confira a sigla).', 404);
      municipiosGuardados.set(uf, lista);
    }
    return res.json(municipiosGuardados.get(uf));
  } catch (e) { return responderErro(res, e, 'Erro ao listar os municípios.'); }
};

// POST /mapa/siagas/regioes { uf, geocodigo, municipio } ou { area: { latMin, latMax, lonMin, lonMax } }
export const baixarRegiao = async (req: Request, res: Response) => {
  try {
    const filtro = lerFiltroRegiao(req.body);
    const r = await buscar(urlWfs(filtro), 'serviço do SIAGAS', 90000);
    let json: any;
    try { json = await r.json(); } catch { throw new ErroObra('O serviço do SIAGAS respondeu num formato inesperado.', 503); }
    const { total, pocos, outrosPontos } = lerPocosWfs(json);
    if (!pocos.length) throw new ErroObra(`O SIAGAS não tem poços tubulares com localização em ${nomeDaRegiao(filtro)}.`, 404);
    const arquivo = arquivoDaRegiao(filtro);
    const dados: ArquivoRegiao = { versao: 1, nome: nomeDaRegiao(filtro), filtro, baixadoEm: agora(), total, pocos };
    gravarJson(path.join(pastaRegioes(), arquivo), dados);
    return res.json({
      arquivo, nome: dados.nome, baixadoEm: dados.baixadoEm, quantidade: pocos.length, total,
      // para o mapa ir até a região baixada
      limites: [[Math.min(...pocos.map(p => p.latitude)), Math.min(...pocos.map(p => p.longitude))],
        [Math.max(...pocos.map(p => p.latitude)), Math.max(...pocos.map(p => p.longitude))]],
      aviso: total > pocos.length
        ? `O SIAGAS tem ${total} pontos na região; ${pocos.length} poços tubulares entraram no mapa${outrosPontos ? ` (${outrosPontos} piezômetros, nascentes e outros ficaram de fora)` : ''}.`
        : null,
    });
  } catch (e) { return responderErro(res, e, 'Erro ao baixar a região do SIAGAS.'); }
};

// DELETE /mapa/siagas/regioes/:arquivo — tira a região do mapa (as fichas guardadas ficam)
export const apagarRegiao = async (req: Request, res: Response) => {
  try {
    const arquivo = String(req.params.arquivo || '');
    if (!arquivoRegiaoValido(arquivo)) throw new ErroObra('Região inválida.');
    const caminho = path.join(pastaRegioes(), arquivo);
    if (!fs.existsSync(caminho)) throw new ErroObra('Essa região já não está no mapa.', 404);
    fs.unlinkSync(caminho);
    return res.json({ ok: true });
  } catch (e) { return responderErro(res, e, 'Erro ao tirar a região do mapa.'); }
};

// GET /mapa/siagas/ficha/:ponto?atualizar=1 — a ficha completa do poço (guardada depois da primeira vez)
let fila: Promise<unknown> = Promise.resolve();   // uma página por vez no site deles
export const fichaSiagas = async (req: Request, res: Response) => {
  try {
    const ponto = lerPontoSiagas(req.params.ponto);
    const caminho = path.join(pastaFichas(), `${ponto}.json`);
    let guardada: { buscadaEm: string; ficha: FichaSiagas } | null = null;
    if (fs.existsSync(caminho)) { try { guardada = JSON.parse(fs.readFileSync(caminho, 'utf8')); } catch { guardada = null; } }
    if (guardada?.ficha && req.query.atualizar !== '1') return res.json({ ...guardada.ficha, buscadaEm: guardada.buscadaEm, aviso: null });
    try {
      const vez = fila.then(async () => {
        const r = await buscar(urlFichaSiagas(ponto), 'site do SIAGAS', 30000);
        return lerFichaSiagas(await r.text(), ponto);
      });
      fila = vez.catch(() => undefined);
      const ficha = await vez;
      const dados = { buscadaEm: agora(), ficha };
      gravarJson(caminho, dados);
      return res.json({ ...ficha, buscadaEm: dados.buscadaEm, aviso: null });
    } catch (e) {
      // sem internet ou página fora do ar: a ficha guardada continua valendo
      if (guardada?.ficha) return res.json({ ...guardada.ficha, buscadaEm: guardada.buscadaEm, aviso: `Não deu para atualizar agora (${e instanceof Error ? e.message : 'erro'}); mostrando a ficha guardada.` });
      throw e;
    }
  } catch (e) { return responderErro(res, e, 'Erro ao ler a ficha do SIAGAS.'); }
};
