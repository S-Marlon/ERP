// Monta a lista do visualizador de fotos: as fotos dos itens (principal primeiro) e depois as da família,
// sem repetir o mesmo endereço, começando na foto em que o operador clicou.

export interface ImagemDaGaleria { url_anexo: string; da_familia?: boolean }
export interface FotoNaGaleria { url: string; daFamilia: boolean }

const limpa = (u?: string | null) => String(u || '').trim();

export const montarGaleria = (
  clicada: string | undefined | null,
  itens: Array<{ imagens: ImagemDaGaleria[] }>,
): { fotos: FotoNaGaleria[]; inicio: number } => {
  const fotos: FotoNaGaleria[] = [];
  const vistas = new Set<string>();
  const por = (url: string, daFamilia: boolean) => {
    if (!url || vistas.has(url)) return;
    vistas.add(url);
    fotos.push({ url, daFamilia });
  };
  // Fotos dos próprios itens antes das da família (de todos os itens)
  for (const i of itens) for (const f of i.imagens || []) if (!f.da_familia) por(limpa(f.url_anexo), false);
  for (const i of itens) for (const f of i.imagens || []) if (f.da_familia) por(limpa(f.url_anexo), true);
  const alvo = limpa(clicada);
  if (alvo && !vistas.has(alvo)) fotos.unshift({ url: alvo, daFamilia: false });
  const inicio = Math.max(0, fotos.findIndex(f => f.url === alvo));
  return { fotos, inicio };
};
