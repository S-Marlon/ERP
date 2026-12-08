// GET /gps/endereco?lat=&lon= — o endereço perto do ponto do poço (Nominatim/OpenStreetMap; CEP completado pelo ViaCEP).
// Só a coordenada sai do sistema (nada do cliente). Política do Nominatim: no máximo 1 consulta por segundo e o sistema
// se identifica (NOMINATIM_USER_AGENT no .env, opcional); as respostas ficam guardadas em memória para não repetir.
import { Request, Response } from 'express';
import { ErroObra } from './obras';
import { responderErro } from './obras.controller';
import { EnderecoGps, escolherCepViaCep, descreverEndereco, lerNominatim, ruaParaBusca } from './enderecoGps';

const AGENTE = process.env.NOMINATIM_USER_AGENT || 'ERP-ObrasDePocos/1.0 (uso interno)';
const guardados = new Map<string, EnderecoGps | null>();
let fila: Promise<unknown> = Promise.resolve();
let ultima = 0;

/** Uma consulta por vez, com 1,1 s entre elas. */
const naVez = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = fila.then(async () => {
    const espera = ultima + 1100 - Date.now();
    if (espera > 0) await new Promise(r => setTimeout(r, espera));
    try { return await fn(); } finally { ultima = Date.now(); }
  });
  fila = p.catch(() => undefined);
  return p;
};

const buscarJson = async (url: string, cabecalhos: Record<string, string> = {}) => {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...cabecalhos }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

export const enderecoDoGps = async (req: Request, res: Response) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new ErroObra('Coordenada inválida.');
    const chave = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    if (guardados.has(chave)) return res.json({ endereco: guardados.get(chave) });

    let achado: EnderecoGps | null;
    try {
      const r = await naVez(() => buscarJson(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=pt-BR&lat=${lat}&lon=${lon}`,
        { 'User-Agent': AGENTE },
      ));
      achado = lerNominatim(r);
    } catch {
      throw new ErroObra('Não deu para consultar o endereço agora (serviço de mapas fora do ar). Preencha à mão.', 502);
    }
    // sem CEP no ponto: o CEP da rua no ViaCEP (aproximado: conferir)
    const rua = ruaParaBusca(achado?.endereco ?? null);
    if (achado && !achado.cep && achado.uf && achado.cidade && rua) {
      try {
        const lista = await buscarJson(`https://viacep.com.br/ws/${achado.uf}/${encodeURIComponent(achado.cidade)}/${encodeURIComponent(rua)}/json/`);
        const cep = escolherCepViaCep(lista, achado.bairro);
        if (cep) { achado = { ...achado, cep, cepAproximado: true }; achado.descricao = descreverEndereco(achado); }
      } catch { /* sem CEP: segue com o resto */ }
    }
    if (guardados.size > 1000) guardados.clear();
    guardados.set(chave, achado);
    return res.json({ endereco: achado });
  } catch (e) { return responderErro(res, e, 'Erro ao buscar o endereço pelo GPS.'); }
};
