import assert from 'assert';
import fs from 'fs';
import path from 'path';
import {
  arquivoDaRegiao, arquivoRegiaoValido, ehPocoTubular, ehSeco, inicioDaRocha, lerArquivoRegiao, lerFichaSiagas, lerFiltroRegiao, lerPocosWfs,
  lerPontoSiagas, nomeDaRegiao, urlWfs, vazaoDoTeste,
} from './siagas';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
// páginas reais do SIAGAS guardadas em 2026-12-11 (um poço antigo completo e um recente quase vazio)
const pagina = (ponto: string) => fs.readFileSync(path.join(__dirname, 'fixtures', `siagas-${ponto}.html`), 'utf8');

teste('siagas: filtro da região (município ou área do mapa)', () => {
  const m = lerFiltroRegiao({ uf: 'mg', geocodigo: '3138203', municipio: ' Lavras ' });
  assert.deepStrictEqual(m, { tipo: 'MUNICIPIO', uf: 'MG', geocodigo: 3138203, municipio: 'Lavras' });
  assert.strictEqual(nomeDaRegiao(m), 'Lavras/MG');
  assert.strictEqual(arquivoDaRegiao(m), 'mg-3138203.json');
  assert.ok(urlWfs(m).includes('CQL_FILTER=geocodigo%3D3138203') && urlWfs(m).includes('typeName=hidrogeologia%3Asiagas'));
  const a = lerFiltroRegiao({ area: { latMin: -21.3, latMax: -21.1, lonMin: -45.1, lonMax: -44.9 } });
  assert.strictEqual(arquivoDaRegiao(a), 'area_-21.300_-21.100_-45.100_-44.900.json');
  assert.ok(urlWfs(a).includes('BBOX=-45.1%2C-21.3%2C-44.9%2C-21.1%2CEPSG%3A4326'));
  assert.strictEqual(nomeDaRegiao(a), 'Área em -21.200, -45.000 (21 × 22 km)');
  assert.throws(() => lerFiltroRegiao({ uf: 'MG' }), /município/);
  assert.throws(() => lerFiltroRegiao({ geocodigo: 3138203, municipio: 'Lavras' }), /estado/);
  assert.throws(() => lerFiltroRegiao({ area: { latMin: -23, latMax: -21, lonMin: -46, lonMax: -45 } }), /grande demais/);
  assert.throws(() => lerFiltroRegiao({ area: { latMin: -21, latMax: -21.2, lonMin: -45, lonMax: -44.9 } }), /inválida/);
  assert.ok(arquivoRegiaoValido('mg-3138203.json') && arquivoRegiaoValido('area_-21.300_-21.100_-45.100_-44.900.json'));
  assert.ok(!arquivoRegiaoValido('../.env') && !arquivoRegiaoValido('mg-3138203.json/../x.json'));
  assert.strictEqual(lerPontoSiagas(' 3100027650 '), '3100027650');
  assert.throws(() => lerPontoSiagas('31000276x0'), /inválido/);
});

teste('siagas: poços do serviço do SGB viram referências do mapa', () => {
  const f = (p: any, coords: [number, number] | null = [p.longitude, p.latitude]) => ({ type: 'Feature', geometry: coords && { type: 'Point', coordinates: coords }, properties: p });
  const r = lerPocosWfs({ totalFeatures: 4, features: [
    f({ idt_ponto: 3100027650, latitude: -21.188889, longitude: -45.080556, municipio: 'Lavras', situacao: 'Bombeando', profundidade_m: 81, nd_m: 20.3, ne_m: 7.2, vazao_especifica_m: 0.285 }),
    f({ idt_ponto: 3100005992, latitude: -21.217222, longitude: -45.025277, municipio: 'Lavras', situacao: 'Seco', profundidade_m: 83, nd_m: 0, ne_m: null }),
    f({ idt_ponto: 3100027650, latitude: -21.188889, longitude: -45.080556 }),        // repetido: ignora
    f({ idt_ponto: 3100000001, latitude: 0, longitude: 0 }),                         // sem coordenada: ignora
    f({ idt_ponto: 3100000002, latitude: -21.2, longitude: -45, natureza_ponto: 'Piezometro', profundidade_m: 7.4 }),   // raso: fora
    f({ idt_ponto: 3100000003, latitude: -21.2, longitude: -45, natureza_ponto: 'Nascente' }),
  ] });
  assert.strictEqual(r.total, 4);
  assert.strictEqual(r.outrosPontos, 2);
  assert.ok(ehPocoTubular('Poço tubular') && ehPocoTubular(null) && ehPocoTubular('Po��o tubular') && !ehPocoTubular('Poço de monitoramento') && !ehPocoTubular('Poço amazonas'));
  assert.deepStrictEqual(r.pocos, [
    { idExterno: '3100027650', municipio: 'Lavras', latitude: -21.188889, longitude: -45.080556, profundidadeM: 81, vazaoM3h: 3.73, situacao: 'Bombeando', nivelEstaticoM: 7.2, nivelDinamicoM: 20.3 },
    { idExterno: '3100005992', municipio: 'Lavras', latitude: -21.217222, longitude: -45.025277, profundidadeM: 83, vazaoM3h: null, situacao: 'Seco', nivelEstaticoM: null, nivelDinamicoM: null },
  ]);
  assert.throws(() => lerPocosWfs({ erro: 'x' }), /formato inesperado/);
  assert.deepStrictEqual([vazaoDoTeste(0.285, 7.2, 20.3), vazaoDoTeste(null, 7, 20), vazaoDoTeste(0.3, 20, 7)], [3.73, null, null]);
  assert.ok(ehSeco('Seco') && ehSeco(' seco ') && !ehSeco('Bombeando') && !ehSeco(null));
  const arq = lerArquivoRegiao({ versao: 1, nome: 'Lavras/MG', filtro: { tipo: 'MUNICIPIO' }, baixadoEm: '2026-12-11 10:00', total: 2, pocos: [...r.pocos, { latitude: 'x' }] });
  assert.strictEqual(arq.pocos.length, 2);
  assert.throws(() => lerArquivoRegiao({ pocos: [] }), /inválido/);
});

teste('siagas: ficha completa de um poço antigo (camadas, revestimento, teste)', () => {
  const f = lerFichaSiagas(pagina('3500000468'), '3500000468');
  assert.deepStrictEqual([f.municipio, f.uf, f.localidade, f.natureza, f.usoAgua, f.cotaM], ['Jarinu', 'SP', 'PROX RODOVIA PARA JARINU', 'Poço tubular', 'Abastecimento urbano', 750]);
  assert.deepStrictEqual([f.situacao, f.situacaoEm], ['Abandonado', '12/09/1996']);
  assert.deepStrictEqual(f.perfuracao, { data: '03/04/1980', profundidadeM: 160, perfurador: 'Hidropoços Ltda.', metodo: 'Percussao' });
  assert.deepStrictEqual(f.diametros.map(d => [d.deM, d.ateM, d.polegadas]), [[0, 15, 14], [15, 22.5, 12], [22.5, 122.5, 8], [122.5, 160, 6]]);
  assert.deepStrictEqual(f.revestimentos, [{ deM: 0.7, ateM: 22.5, polegadas: 8, material: 'Nao especificado' }]);
  assert.deepStrictEqual(f.filtros, []);
  assert.strictEqual(f.profundidadeUtilM, 160);
  assert.strictEqual(f.formacao, 'Complexo Varginha-Guaxupe');
  assert.strictEqual(f.camadas.length, 9);
  assert.deepStrictEqual(f.camadas[0], { deM: 0, ateM: 13, litologia: 'Solo', descricao: 'SOLO MARROM A AMAR. OCRE ARENOSO SILTOSO' });
  assert.strictEqual(f.camadas[8].descricao, 'GNAISSE C/EVIDENCIAS DE ALTO GRAU DE ALT.,PRESENCADE FELDSP.ROSEO OU QZ R.');
  assert.strictEqual(f.inicioRochaM, 22);                                   // solo e colúvio até 22 m, gnaisse daí para baixo
  assert.deepStrictEqual(f.aquifero, { tipo: 'Fissural', condicao: 'Livre' });
  assert.deepStrictEqual(f.teste, { data: null, tipo: 'Rebaixamento', duracao: '21:00', nivelEstaticoM: 2.6, nivelDinamicoM: 106.8, vazaoEspecifica: 0.15, vazaoM3h: 16 });
});

teste('siagas: ficha de um poço recente quase vazio', () => {
  const f = lerFichaSiagas(pagina('3100027650'), '3100027650');
  assert.deepStrictEqual([f.municipio, f.uf, f.localidade, f.situacao, f.situacaoEm], ['Lavras', 'MG', null, 'Bombeando', '07/10/2021']);
  assert.deepStrictEqual(f.perfuracao, { data: '01/01/2016', profundidadeM: 81, perfurador: null, metodo: null });
  assert.deepStrictEqual([f.camadas, f.diametros, f.revestimentos, f.formacao, f.inicioRochaM, f.cotaM], [[], [], [], null, null, null]);
  assert.deepStrictEqual(f.aquifero, { tipo: null, condicao: null });
  assert.deepStrictEqual(f.teste, { data: '01/01/2020', tipo: 'Continuo', duracao: '24:00', nivelEstaticoM: 7.2, nivelDinamicoM: 20.3, vazaoEspecifica: 0.285, vazaoM3h: 3.74 });
  // a página de outro poço (ou de poço que não existe) não serve
  assert.throws(() => lerFichaSiagas(pagina('3100027650'), '3100027651'), /não tem o poço/);
  assert.throws(() => lerFichaSiagas('<html><body>SIAGAS</body></html>', '1'), /não tem o poço/);
  assert.strictEqual(inicioDaRocha([{ deM: 0, ateM: 8, litologia: 'Argila', descricao: null }, { deM: 8, ateM: 40, litologia: 'Basalto', descricao: null }]), 8);
});
