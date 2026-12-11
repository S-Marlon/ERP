import assert from 'assert';
import { CAMADAS_PADRAO, CENTRO_PADRAO, conferirArea, filtrarCidades, localDoEndereco, textoRelatorioRegiao, corDoPoco, corPotencial, enquadramento, lerCamadas, lerGpsTexto, preencherVazios, referenciaSeca, textoGps, textoRaio, textoVazao } from './mapaRegional';
import { foneBr } from './obrasApi';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };

teste('mapa de poços: cores do potencial e dos poços', () => {
  assert.deepStrictEqual([corPotencial(120), corPotencial(76.9), corPotencial(30), corPotencial(5)], ['#0B0033', '#3B4CCA', '#D6E4F0', '#FFFFFF']);
  assert.strictEqual(corDoPoco({ situacao: 'ATIVO', ultimaObra: null }), '#52c41a');
  assert.strictEqual(corDoPoco({ situacao: 'ATIVO', ultimaObra: { idObra: 1, situacao: 'AGUARDANDO_SINAL', servicos: [] } }), '#faad14');
  assert.strictEqual(corDoPoco({ situacao: 'ATIVO', ultimaObra: { idObra: 1, situacao: 'CANCELADA', servicos: [] } }), '#52c41a');
  assert.strictEqual(corDoPoco({ situacao: 'SECO', ultimaObra: { idObra: 1, situacao: 'EM_EXECUCAO', servicos: [] } }), '#595959');
});

teste('mapa de poços: camadas lembradas e enquadramento', () => {
  assert.deepStrictEqual(lerCamadas(null), CAMADAS_PADRAO);
  assert.deepStrictEqual(lerCamadas('{"potencial":true,"nossos":"x"}'), { ...CAMADAS_PADRAO, potencial: true });
  assert.deepStrictEqual(lerCamadas('quebrado'), CAMADAS_PADRAO);
  assert.deepStrictEqual(enquadramento([]), { centro: CENTRO_PADRAO, zoom: 10 });
  assert.deepStrictEqual(enquadramento([{ latitude: -23, longitude: -46 }, { latitude: -23.2, longitude: -46.4 }]), { centro: [-23.1, -46.2], zoom: 11 });
  assert.deepStrictEqual(enquadramento([], { latitude: -22, longitude: -47 }), { centro: [-22, -47], zoom: 15 });
  assert.deepStrictEqual([textoRaio(2000), textoRaio(1500), textoRaio(800)], ['2 km', '1,5 km', '800 m']);
  assert.deepStrictEqual([lerGpsTexto('-23.0544, -47.0466'), lerGpsTexto('-23,05; -47,04'), lerGpsTexto('rua')], [{ latitude: -23.0544, longitude: -47.0466 }, { latitude: -23.05, longitude: -47.04 }, null]);
  assert.deepStrictEqual([foneBr('11998765432'), foneBr('1144556677'), foneBr(null)], ['(11) 99876-5432', '(11) 4455-6677', '']);
});

teste('GPS: aceita o formato que vier (decimal, graus/minutos/segundos, link)', () => {
  const ok = { latitude: -23.139081, longitude: -46.557203 };
  const perto = (g: { latitude: number; longitude: number } | null, o = ok) => !!g && Math.abs(g.latitude - o.latitude) < 1e-5 && Math.abs(g.longitude - o.longitude) < 1e-5;
  for (const t of [
    '-23.139081, -46.557203', '-23.139081 -46.557203', '-23.139081;-46.557203', '-23,139081 -46,557203', '-23,139081, -46,557203',
    '23°08\'20.7"S 46°33\'25.9"W', '23°08′20.7″S 46°33′25.9″W', '23º08\'20.7"S, 46º33\'25.9"O', 'S 23° 08\' 20.7" W 46° 33\' 25.9"',
    '23 08 20.7 S 46 33 25.9 W', '46°33\'25.9"W 23°08\'20.7"S', 'Lat: -23.139081 Long: -46.557203',
    'https://www.google.com/maps/@-23.139081,-46.557203,17z', 'https://maps.google.com/?q=-23.139081,-46.557203',
    'https://www.google.com/maps/place/x/@-23.1,-46.5,17z/data=!3m1!4b1!4m5!3m4!1s0x0:0x0!8m2!3d-23.139081!4d-46.557203',
  ]) assert.ok(perto(lerGpsTexto(t)), t);
  assert.ok(perto(lerGpsTexto('23°08.345\'S 46°33.432\'W'), { latitude: -23.139083, longitude: -46.5572 }), 'graus e minutos');
  for (const t of ['rua das flores', '-23.1', '23°70\'00"S 46°00\'00"W', '95, 10', '', '0, 0']) assert.strictEqual(lerGpsTexto(t), null, t);
  assert.strictEqual(textoGps({ latitude: -23.1, longitude: -46.557203 }), '-23.100000, -46.557203');
});

teste('endereço pelo GPS: só preenche o que está vazio', () => {
  const achado = { endereco: 'Rua Casuarina', bairro: 'Jardim Paulista', cidade: 'Atibaia', uf: 'SP', cep: '12947452' };
  assert.deepStrictEqual(preencherVazios({ endereco: 'Sítio Boa Vista', bairro: '', cidade: null, uf: 'SP' }, achado),
    { bairro: 'Jardim Paulista', cidade: 'Atibaia', cep: '12947452' });
  assert.deepStrictEqual(preencherVazios({ cidade: 'Atibaia' }, { ...achado, endereco: null, cep: null }), { bairro: 'Jardim Paulista', uf: 'SP' });
});

teste('mapa de poços: regiões do SIAGAS', () => {
  assert.ok(referenciaSeca('Seco') && !referenciaSeca('Bombeando') && !referenciaSeca(null));
  assert.strictEqual(conferirArea({ latMin: -21.3, latMax: -21.1, lonMin: -45.1, lonMax: -44.9 }), null);
  assert.match(conferirArea({ latMin: -23, latMax: -21, lonMin: -46, lonMax: -45 }) || '', /grande demais/);
  assert.match(conferirArea(null) || '', /Abra o mapa/);
  assert.strictEqual(textoVazao(3.73), '3,73 m³/h (3.730 L/h)');
  assert.strictEqual(textoVazao(null), '—');
});

teste('mapa de poços: busca de cidade', () => {
  const l = [{ nome: 'Lavras', uf: 'MG' }, { nome: 'Lavras do Sul', uf: 'RS' }, { nome: 'Lavras da Mangabeira', uf: 'CE' }, { nome: 'Três Lavras', uf: 'XX' },
    { nome: 'São João del Rei', uf: 'MG' }, { nome: 'Luminárias', uf: 'MG' }];
  assert.deepStrictEqual(filtrarCidades(l, 'lavras').map(c => c.nome), ['Lavras', 'Lavras do Sul', 'Lavras da Mangabeira', 'Três Lavras']);
  assert.deepStrictEqual(filtrarCidades(l, 'lavras mg').map(c => c.uf), ['MG']);
  assert.deepStrictEqual(filtrarCidades(l, 'Lavras/RS').map(c => c.nome), ['Lavras do Sul']);
  assert.deepStrictEqual(filtrarCidades(l, 'sao joao').map(c => c.nome), ['São João del Rei']);
  assert.deepStrictEqual(filtrarCidades(l, 'luminarias').map(c => c.nome), ['Luminárias']);
  assert.deepStrictEqual(filtrarCidades(l, 'l'), []);
  assert.strictEqual(filtrarCidades(l, 'lavras', 2).length, 2);
});

teste('mapa de poços: relatório da região para o WhatsApp', () => {
  const a = { latitude: -21.2425512, longitude: -44.9991978, raioM: 2000, quantidade: 12, nossos: 1, secos: 2, profundidadeMedia: 88.4, profundidadeMediana: 84,
    profundidadeMin: 60, profundidadeMax: 152, vazaoMediaM3h: 3.7, nivelEstaticoMedio: 9.9, nivelDinamicoMedio: 42.4, metrosSugeridos: 90 };
  assert.strictEqual(textoRelatorioRegiao({ analise: a, local: 'Centro · Lavras/MG', empresa: 'JS Poços' }), [
    '*Estudo da região para poço artesiano*',
    'Local: Centro · Lavras/MG (-21.24255, -44.99920)',
    'https://maps.google.com/?q=-21.242551,-44.999198',
    'Raio analisado: 2 km',
    '',
    '*Poços na região:* 12 (2 secos, fora das médias)',
    '*Profundidade:* em geral 84 m (média 88,4 m; de 60 a 152 m)',
    '*Vazão média:* 3,7 m³/h (3.700 L/h)',
    '*Nível da água:* parado 9,9 m · bombeando 42,4 m de profundidade',
    '',
    '*Previsão de perfuração:* cerca de 90 m',
    '',
    '_Estimativa com base nos poços cadastrados na região (SIAGAS / Serviço Geológico do Brasil e poços que já perfuramos). A profundidade e a vazão reais só se confirmam na perfuração._',
    '',
    'JS Poços',
  ].join('\n'));
  // poucos poços: avisa; sem vazão/níveis: as linhas somem; sem poço nosso: só o SIAGAS na fonte
  const poucos = textoRelatorioRegiao({ analise: { ...a, quantidade: 2, nossos: 0, secos: 0, vazaoMediaM3h: null, nivelEstaticoMedio: null, nivelDinamicoMedio: null, profundidadeMin: 80, profundidadeMax: 80 }, local: null, empresa: null });
  assert.ok(poucos.includes('Local: -21.24255, -44.99920\n') &&poucos.includes('poucos poços') && !poucos.includes('Vazão') && !poucos.includes('Nível'));
  assert.ok(poucos.includes('(média 88,4 m)') && poucos.includes('(SIAGAS / Serviço Geológico do Brasil)'));
  const nada = textoRelatorioRegiao({ analise: { ...a, quantidade: 0, secos: 0, metrosSugeridos: null }, local: null, empresa: null });
  assert.ok(nada.includes('Não há poços cadastrados neste raio') && !nada.includes('Previsão'));
  assert.strictEqual(localDoEndereco({ bairro: 'Centro', cidade: 'Lavras', uf: 'MG' }), 'Centro · Lavras/MG');
  assert.strictEqual(localDoEndereco({ bairro: null, cidade: null, uf: 'MG' }), null);
  assert.strictEqual(localDoEndereco(null), null);
});
