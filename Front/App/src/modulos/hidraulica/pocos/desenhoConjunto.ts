// Desenho do conjunto instalado (ficha do poço › Bomba e instalação): o que desce no poço — tubo edutor contado por barra
// (as emendas marcadas: 6 barras de 6 m = 36 m), o fio da bomba, a corda — e a bomba (bombeador em cima do motor), com o
// quadro e a cabeça do poço na superfície. E a conferência: os tubos batem com a profundidade da bomba? o fio e a corda
// chegam lá? a bomba está abaixo do nível dinâmico e acima do fundo? Puro, com teste.
import { corPadrao } from './materiaisPoco';
import { esc } from '../../../shared/utils/formatar';

export interface ConjuntoDesenho {
  bombaTipo?: string | null; bombaMarca?: string | null; bombaModelo?: string | null; potenciaCv?: number | null; tensao?: string | null; estagios?: number | null;
  motorMarca?: string | null; motorModelo?: string | null; bombeadorMarca?: string | null; bombeadorModelo?: string | null;
  profundidadeBombaM?: number | null; tuboMaterial?: string | null; tuboDiametro?: string | null; tuboBarras?: number | null; tuboMetros?: number | null;
  tuboLuva?: string | null; anosDeUso?: number | null;
  fioTipo?: string | null; fioBitola?: string | null; fioMetros?: number | null; cordaMaterial?: string | null; cordaMetros?: number | null;
  quadroComando?: string | null; cabecaPoco?: string | null;
}
export interface PocoDoConjunto { profundidadeM?: number | null; nivelEstaticoM?: number | null; nivelDinamicoM?: number | null }

const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const junta = (...v: unknown[]) => v.filter(x => x !== null && x !== undefined && String(x).trim() !== '').join(' ');

/** Tubo por barra: quantas, de quantos metros cada e o total (o comprimento sai de metros ÷ barras). */
export const barrasDoConjunto = (c: ConjuntoDesenho) => {
  const barras = num(c.tuboBarras), metros = num(c.tuboMetros);
  const comprimento = barras > 0 && metros > 0 ? Math.round((metros / barras) * 100) / 100 : null;
  return { barras: barras || null, comprimento, total: metros || null };
};

/** "6 barras de 6 m = 36 m" (ou só "6 barras" / "36 m" com o que se sabe). */
export const textoTubo = (c: ConjuntoDesenho) => {
  const { barras, comprimento, total } = barrasDoConjunto(c);
  if (barras && comprimento) return `${barras} ${barras === 1 ? 'barra' : 'barras'} de ${fmt(comprimento)} m = ${fmt(total!)} m`;
  if (barras) return `${barras} ${barras === 1 ? 'barra' : 'barras'} (metros não informados)`;
  return total ? `${fmt(total)} m` : '';
};

export interface Conferencia { ok: boolean; texto: string }

/** Opções de união das barras do tubo edutor. */
export const LUVAS = ['Luva de PVC', 'Luva galvanizada', 'Luva de inox', 'Luva de latão', 'Soldado (sem luva)'];
/** Tipo da luva pelo texto: metal (oxida), PVC (pode trincar no aperto) ou soldado; null = não informado. */
export const tipoLuva = (luva: unknown): 'METAL' | 'PVC' | 'SOLDADO' | null => {
  const t = String(luva ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (!t.trim()) return null;
  if (/solda/.test(t)) return 'SOLDADO';
  if (/galvan|inox|latao|metal|\baco\b|ferro|bronze/.test(t)) return 'METAL';
  if (/pvc|plastic/.test(t)) return 'PVC';
  return null;
};
/** Material soldado (PVC de irrigação) já diz que não tem luva. */
export const luvaPeloMaterial = (material: unknown) => (/solda/i.test(String(material ?? '')) ? 'Soldado (sem luva)' : null);

/**
 * A corda de segurança é para o tubo que não aguenta o peso sozinho (PVC de irrigação soldado, PEAD, mangueira, flexível);
 * no tubo de rosca com luva (geomecânico, galvanizado) é opcional. null = material não diz (não cobra).
 */
export const precisaCorda = (material: unknown): boolean | null => {
  const t = String(material ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (!t.trim()) return null;
  if (/solda|irriga|pead|polietileno|mangueira|flex|subteck|pex/.test(t)) return true;
  if (/rosca|luva|geomec|galvan|aco|inox/.test(t)) return false;
  return null;
};

/**
 * Regra de 3 do tubo: com dois de (profundidade da bomba, barras, comprimento da barra) sugere o terceiro.
 * Barras sempre inteiras (arredondadas para cima, e avisa quando a conta não é exata).
 */
export const sugestoesTubo = (profundidade: unknown, barras: unknown, comprimento: unknown) => {
  const p = num(profundidade), b = num(barras), c = num(comprimento);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return {
    barras: p > 0 && c > 0 && !b ? { valor: Math.ceil(p / c - 1e-6), exata: Math.abs(p / c - Math.round(p / c)) < 1e-6 } : null,
    comprimento: p > 0 && b > 0 && !c ? r2(p / b) : null,
    profundidade: b > 0 && c > 0 && !p ? r2(b * c) : null,
  };
};

/** O que dá para conferir com o que foi registrado (só aparece o que tem dado). */
export const conferirConjunto = (c: ConjuntoDesenho, p: PocoDoConjunto = {}): Conferencia[] => {
  const r: Conferencia[] = [];
  const bomba = num(c.profundidadeBombaM);
  const { total } = barrasDoConjunto(c);
  if (bomba && total) {
    const dif = total - bomba;
    r.push(Math.abs(dif) <= 1
      ? { ok: true, texto: `Tubos (${fmt(total)} m) batem com a bomba a ${fmt(bomba)} m.` }
      : { ok: false, texto: `Tubos somam ${fmt(total)} m e a bomba está a ${fmt(bomba)} m (${dif > 0 ? 'sobram' : 'faltam'} ${fmt(Math.abs(dif))} m): confira as barras.` });
  }
  const fio = num(c.fioMetros);
  if (bomba && fio) {
    r.push(fio < bomba ? { ok: false, texto: `Fio de ${fmt(fio)} m não chega à bomba a ${fmt(bomba)} m.` }
      : fio - bomba < 3 ? { ok: false, texto: fio === bomba ? `Fio de ${fmt(fio)} m: sem sobra até o quadro (bomba a ${fmt(bomba)} m).` : `Fio com só ${fmt(fio - bomba)} m de sobra até o quadro.` }
        : { ok: true, texto: `Fio de ${fmt(fio)} m: sobram ${fmt(fio - bomba)} m até o quadro.` });
  }
  const corda = num(c.cordaMetros);
  if (bomba && corda) r.push(corda < bomba ? { ok: false, texto: `Corda de ${fmt(corda)} m não chega à bomba a ${fmt(bomba)} m.` } : { ok: true, texto: `Corda de ${fmt(corda)} m segura a bomba.` });
  // corda: só cobra no tubo que pede (soldado, PEAD, flexível); no de rosca com luva é opcional
  if (bomba && !corda && c.bombaTipo !== 'SUPERFICIE' && precisaCorda(c.tuboMaterial)) r.push({ ok: false, texto: 'Tubo soldado/flexível sem corda de segurança registrada.' });
  if (tipoLuva(c.tuboLuva) === 'METAL' && num(c.anosDeUso) >= 5) r.push({ ok: false, texto: `Luvas de metal com ${num(c.anosDeUso)} anos: confira oxidação na próxima retirada.` });
  const fundo = num(p.profundidadeM), nd = num(p.nivelDinamicoM);
  if (bomba && fundo && bomba > fundo) r.push({ ok: false, texto: `Bomba a ${fmt(bomba)} m, abaixo do fundo do poço (${fmt(fundo)} m): confira.` });
  else if (bomba && fundo && fundo - bomba < 2) r.push({ ok: false, texto: `Bomba a ${fmt(fundo - bomba)} m do fundo: risco de puxar areia.` });
  if (bomba && nd && bomba <= nd) r.push({ ok: false, texto: `Bomba a ${fmt(bomba)} m, acima do nível dinâmico (${fmt(nd)} m): pode puxar ar.` });
  else if (bomba && nd) r.push({ ok: true, texto: `Bomba ${fmt(bomba - nd)} m abaixo do nível dinâmico.` });
  return r;
};

/** Desenho do que desce no poço (SVG). */
export const svgConjunto = (c: ConjuntoDesenho, p: PocoDoConjunto = {}, opcoes: { largura?: number; altura?: number } = {}) => {
  const W = opcoes.largura || 460, H = opcoes.altura || 480;
  const bomba = num(c.profundidadeBombaM);
  // a bomba fica pendurada na ponta do tubo e desce dali (o fundo do desenho dá espaço para ela)
  const fundo = Math.max(num(p.profundidadeM), bomba * 1.12 + 3, num(c.tuboMetros), 10);
  const topo = 70, base = H - 16;
  const y = (m: number) => topo + (Math.min(Math.max(m, 0), fundo) / fundo) * (base - topo);
  const cx = 130, larg = 38;
  const partes: string[] = [`<defs><pattern id="grade" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#d9d9d9"/><circle cx="1.5" cy="1.5" r="0.7" fill="#434343"/></pattern></defs>`];
  const legendas: Array<{ y: number; texto: string; cor: string; negrito?: boolean }> = [];

  // superfície: quadro de comando e cabeça do poço
  partes.push(`<line x1="20" x2="${cx + 120}" y1="${topo}" y2="${topo}" stroke="#7c5c2c" stroke-width="2"/>`);
  partes.push(`<rect x="24" y="${topo - 46}" width="44" height="34" rx="3" fill="#f0f0f0" stroke="#595959"/><text x="46" y="${topo - 25}" font-size="8" text-anchor="middle" fill="#333">quadro</text>`);
  partes.push(`<rect x="${cx - 16}" y="${topo - 22}" width="32" height="14" rx="2" fill="#d9d9d9" stroke="#595959"><title>${esc(c.cabecaPoco || 'Cabeça do poço')}</title></rect>`);
  partes.push(`<line x1="${cx + 16}" x2="${cx + 52}" y1="${topo - 15}" y2="${topo - 15}" stroke="#595959" stroke-width="3"/>`);
  // poço (paredes) e níveis
  partes.push(`<rect x="${cx - larg}" y="${topo}" width="${larg * 2}" height="${y(fundo) - topo}" fill="#f5efe4" stroke="#b39b7a"/>`);
  const ne = num(p.nivelEstaticoM), nd = num(p.nivelDinamicoM);
  if (ne > 0 && ne < fundo) {
    partes.push(`<rect x="${cx - larg + 1}" y="${y(ne)}" width="${larg * 2 - 2}" height="${y(fundo) - y(ne)}" fill="#91caff" opacity="0.4"/>`);
    partes.push(`<line x1="${cx - larg - 6}" x2="${cx + larg + 6}" y1="${y(ne)}" y2="${y(ne)}" stroke="#1677ff" stroke-dasharray="4 3"/>`);
    legendas.push({ y: y(ne), texto: `NE · ${fmt(ne)} m`, cor: '#1677ff' });
  }
  if (nd > 0 && nd < fundo) {
    partes.push(`<line x1="${cx - larg - 6}" x2="${cx + larg + 6}" y1="${y(nd)}" y2="${y(nd)}" stroke="#d46b08" stroke-dasharray="2 3"/>`);
    legendas.push({ y: y(nd), texto: `ND · ${fmt(nd)} m`, cor: '#d46b08' });
  }

  // bomba "palito" (submersa): estreita e comprida, presa na ponta do tubo
  const alturaBomba = Math.min(110, Math.max(64, (base - topo) * 0.2));
  const topoBomba = bomba ? y(bomba) : y(fundo) - alturaBomba;
  // fio da bomba (do quadro até o motor) e corda
  if (num(c.fioMetros) || c.fioBitola || c.fioTipo) {
    partes.push(`<polyline points="46,${topo - 12} 46,${topo + 4} ${cx + 10},${topo + 4} ${cx + 10},${topoBomba + alturaBomba * 0.7}" fill="none" stroke="#cf1322" stroke-width="1.6"><title>${esc(junta('Fio', c.fioTipo, c.fioBitola, c.fioMetros ? `${fmt(num(c.fioMetros))} m` : ''))}</title></polyline>`);
    legendas.push({ y: y(Math.max(bomba * 0.5, 2)) + 13, texto: junta('Fio', c.fioTipo, c.fioBitola, c.fioMetros ? `· ${fmt(num(c.fioMetros))} m` : ''), cor: '#cf1322' });
  }
  if (num(c.cordaMetros) || c.cordaMaterial) {
    partes.push(`<line x1="${cx - 11}" x2="${cx - 11}" y1="${topo - 8}" y2="${topoBomba}" stroke="#ad8b00" stroke-width="1.3" stroke-dasharray="5 2"><title>${esc(junta('Corda', c.cordaMaterial, c.cordaMetros ? `${fmt(num(c.cordaMetros))} m` : ''))}</title></line>`);
    // "Corda de nylon" já diz que é corda
    const corda = /corda|cabo de a/i.test(String(c.cordaMaterial || '')) ? c.cordaMaterial : junta('Corda', c.cordaMaterial);
    legendas.push({ y: y(Math.max(bomba * 0.5, 2)) + 26, texto: junta(corda, c.cordaMetros ? `· ${fmt(num(c.cordaMetros))} m` : ''), cor: '#ad8b00' });
  }
  // tubo edutor com as emendas de cada barra
  const { barras, comprimento } = barrasDoConjunto(c);
  const corTubo = corPadrao(junta(c.tuboMaterial, 'edutor'));
  const fimTubo = bomba || num(c.tuboMetros);
  if (fimTubo > 0) {
    partes.push(`<line x1="${cx}" x2="${cx}" y1="${topo - 8}" y2="${topoBomba}" stroke="${corTubo}" stroke-width="5"><title>${esc(junta('Tubo edutor', c.tuboMaterial, c.tuboDiametro, textoTubo(c)))}</title></line>`);
    if (barras && comprimento && barras <= 60) {
      for (let i = 1; i < barras; i++) {
        const m = i * comprimento;
        if (m >= fimTubo) break;
        const tl = tipoLuva(c.tuboLuva);
        const corLuva = tl === 'PVC' ? '#e8e8e8' : tl === 'SOLDADO' ? corTubo : '#262626';
        partes.push(`<rect x="${cx - 5}" y="${y(m) - 2}" width="10" height="${tl === 'SOLDADO' ? 2 : 4}" fill="${corLuva}" stroke="${tl === 'PVC' ? '#8c8c8c' : 'none'}" stroke-width="0.6"><title>Emenda ${i}/${i + 1} · ${fmt(m)} m${c.tuboLuva ? ` · ${esc(String(c.tuboLuva).toLowerCase())}` : ''}</title></rect>`);
        if (barras <= 20) partes.push(`<text x="${cx - larg - 4}" y="${y(m) + 3}" font-size="8" text-anchor="end" fill="#8c8c8c">${fmt(m)} m</text>`);
      }
    }
    legendas.push({ y: y(Math.max(bomba * 0.5, 2)), texto: junta('Tubo edutor', c.tuboDiametro, c.tuboMaterial, textoTubo(c) ? `· ${textoTubo(c)}` : '', c.tuboLuva ? `· ${String(c.tuboLuva).toLowerCase()}` : ''), cor: corTubo, negrito: true });
  }
  // bomba: bombeador em cima, motor embaixo
  if (bomba || c.bombaMarca || c.bombaModelo) {
    // bombeador (com os estágios), grade de sucção e motor; largura de uma bomba de 4" dentro do poço
    const lb = 9, bombeador = alturaBomba * 0.55, grade = alturaBomba * 0.08, motorAlt = alturaBomba - bombeador - grade;
    const tituloBomb = esc(junta('Bombeador', c.bombeadorMarca || c.bombaMarca, c.bombeadorModelo || c.bombaModelo, c.estagios ? `${c.estagios} estágios` : ''));
    const tituloMotor = esc(junta('Motor', c.motorMarca, c.motorModelo, c.potenciaCv ? `${fmt(num(c.potenciaCv))} CV` : '', c.tensao));
    partes.push(`<rect x="${cx - 5}" y="${topoBomba - 3}" width="10" height="5" rx="1" fill="#1d39c4"/>`);   // bocal de recalque
    partes.push(`<rect x="${cx - lb}" y="${topoBomba + 2}" width="${lb * 2}" height="${bombeador}" rx="${lb}" fill="#2f54eb"><title>${tituloBomb}</title></rect>`);
    const estagios = Math.min(Math.max(num(c.estagios) || 6, 3), 24);
    for (let i = 1; i < estagios; i++) {
      const ly = topoBomba + 2 + (bombeador * i) / estagios;
      partes.push(`<line x1="${cx - lb + 2}" x2="${cx + lb - 2}" y1="${ly}" y2="${ly}" stroke="#adc6ff" stroke-width="0.8"/>`);
    }
    const yGrade = topoBomba + 2 + bombeador;
    partes.push(`<rect x="${cx - lb}" y="${yGrade}" width="${lb * 2}" height="${grade}" fill="url(#grade)" stroke="#595959" stroke-width="0.6"><title>Grade de sucção</title></rect>`);
    partes.push(`<rect x="${cx - lb}" y="${yGrade + grade}" width="${lb * 2}" height="${motorAlt}" rx="${lb}" fill="#434343"><title>${tituloMotor}</title></rect>`);
    partes.push(`<rect x="${cx - 3}" y="${yGrade + grade + motorAlt - 2}" width="6" height="4" rx="1" fill="#262626"/>`);
    const metade = bombeador / 2;
    const bombaTexto = junta(c.bombaMarca || c.bombeadorMarca, c.bombaModelo || c.bombeadorModelo, c.potenciaCv ? `· ${fmt(num(c.potenciaCv))} CV` : '', c.tensao ? `· ${c.tensao}` : '', c.estagios ? `· ${c.estagios} estágios` : '');
    legendas.push({ y: topoBomba + metade, texto: `Bomba${bomba ? ` a ${fmt(bomba)} m` : ''}${bombaTexto ? ` · ${bombaTexto}` : ''}`, cor: '#1d39c4', negrito: true });
    const motor = junta(c.motorMarca, c.motorModelo);
    if (motor) legendas.push({ y: topoBomba + alturaBomba * 0.82, texto: `Motor ${motor}`, cor: '#434343' });
  }
  // fundo
  if (num(p.profundidadeM)) legendas.push({ y: y(fundo), texto: `Fundo · ${fmt(fundo)} m`, cor: '#8c6d3f' });
  partes.push(`<text x="${cx}" y="${topo - 54}" font-size="9" text-anchor="middle" fill="#7c5c2c">${esc(c.cabecaPoco ? 'cabeça do poço' : 'superfície')}</text>`);

  // legendas à direita, sem sobrepor
  // legenda longa quebra em duas linhas (no " · " mais perto do meio), para não cortar na borda
  const caberLinha = Math.max(24, Math.floor((W - (cx + larg + 14)) / 5.4));
  const quebrar = (t: string) => {
    if (t.length <= caberLinha) return [t];
    const partesTxt = t.split(' · ');
    let a = partesTxt[0], i = 1;
    while (i < partesTxt.length && (a + ' · ' + partesTxt[i]).length <= caberLinha) { a += ' · ' + partesTxt[i]; i++; }
    return i < partesTxt.length ? [a, partesTxt.slice(i).join(' · ')] : [t];
  };
  let ultimo = -99;
  for (const l of legendas.sort((a, b) => a.y - b.y)) {
    const linhas = quebrar(l.texto);
    const ly = Math.min(Math.max(l.y, ultimo + 13), base);
    ultimo = ly + (linhas.length - 1) * 11;
    partes.push(`<text x="${cx + larg + 14}" y="${ly + 3}" font-size="9.5" fill="${l.cor}"${l.negrito ? ' font-weight="600"' : ''}>${linhas.map((t, k) => `<tspan x="${cx + larg + 14}" dy="${k ? 11 : 0}">${esc(t)}</tspan>`).join('')}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Segoe UI, Arial, sans-serif">${partes.join('')}</svg>`;
};

/**
 * Relatório técnico › Sistema de bombeamento → o conjunto do desenho e da conferência (os nomes dos campos do relatório
 * são os antigos: bombaQtdTubos, bombaTamTubo, bombaCabeamento...). Os níveis vêm da bomba ou, sem eles, do teste.
 */
export const conjuntoDoRelatorio = (d: Record<string, any>, teste?: { ne: number | null; nd: number | null }): { conjunto: ConjuntoDesenho; poco: PocoDoConjunto } => {
  const barras = num(d.bombaQtdTubos), comp = num(d.bombaTamTubo);
  const medida = String(d.bombaMedidaTubo ?? '').trim();
  return {
    conjunto: {
      bombaMarca: d.bombaMarca || null, motorModelo: d.imgMotorModelo || null, bombeadorModelo: d.imgBombeadorModelo || null,
      profundidadeBombaM: num(d.bombaProfundidade) || null,
      tuboMaterial: d.bombaTubulacao || null, tuboDiametro: medida ? `${medida}${d.bombaTuboUnidade === 'mm' ? ' mm' : '"'}` : null,
      tuboBarras: barras || null, tuboMetros: barras && comp ? Math.round(barras * comp * 100) / 100 : null, tuboLuva: d.bombaLuva || null,
      fioTipo: d.bombaCabeamento || null, fioMetros: num(d.bombaCaboMetros) || null,
      cordaMaterial: d.bombaCorda || null, cordaMetros: num(d.bombaCordaMetros) || null,
      cabecaPoco: d.bombaCavalete || null,
    },
    poco: {
      profundidadeM: num(d.profundidade) || null,
      nivelEstaticoM: num(d.bombaNivelEstatico) || teste?.ne || null,
      nivelDinamicoM: num(d.bombaNivelDinamico) || teste?.nd || null,
    },
  };
};
