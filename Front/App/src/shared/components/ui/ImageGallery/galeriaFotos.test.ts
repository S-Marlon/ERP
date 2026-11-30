import { montarGaleria } from './galeriaFotos';

const ok = (c: boolean, m: string) => { if (!c) throw new Error(m); };

{
  const itens = [
    { imagens: [{ url_anexo: 'a.jpg' }, { url_anexo: 'b.jpg' }, { url_anexo: 'f1.jpg', da_familia: true }] },
    { imagens: [{ url_anexo: 'c.jpg' }, { url_anexo: 'b.jpg' }, { url_anexo: 'f1.jpg', da_familia: true }, { url_anexo: 'f2.jpg', da_familia: true }] },
  ];
  const g = montarGaleria('c.jpg', itens);
  ok(g.fotos.map(f => f.url).join(',') === 'a.jpg,b.jpg,c.jpg,f1.jpg,f2.jpg', 'itens antes da família, sem repetir');
  ok(g.inicio === 2, 'começa na clicada');
  ok(g.fotos[3].daFamilia && !g.fotos[0].daFamilia, 'marca a da família');
  console.log('galeria de vários itens: ok');
}
{
  // A foto clicada (ex.: a da família no PDV) que não veio na lista entra na frente
  const g = montarGaleria(' x.jpg ', [{ imagens: [{ url_anexo: 'a.jpg' }] }]);
  ok(g.fotos[0].url === 'x.jpg' && g.inicio === 0 && g.fotos.length === 2, 'clicada fora da lista');
  const vazio = montarGaleria(null, []);
  ok(vazio.fotos.length === 0 && vazio.inicio === 0, 'sem fotos');
  console.log('foto clicada fora da lista: ok');
}
