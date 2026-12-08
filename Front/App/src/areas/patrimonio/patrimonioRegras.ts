// Patrimônio: regras puras da tela (rótulos, a sugestão de valor igual à do backend e a relação de bens para imprimir).
import type { Ativo, Categoria, Criterio, Estado, Origem, Situacao } from './patrimonioApi';

export const CATEGORIAS: Record<Categoria, { rotulo: string; vidaUtilAnos: number }> = {
  FERRAMENTA_MAQUINA: { rotulo: 'Máquinas e ferramentas', vidaUtilAnos: 10 },
  MOVEL_EXPOSITOR: { rotulo: 'Móveis e expositores', vidaUtilAnos: 10 },
  INFORMATICA: { rotulo: 'Informática', vidaUtilAnos: 5 },
  INSTALACAO: { rotulo: 'Instalações', vidaUtilAnos: 10 },
  OUTROS: { rotulo: 'Outros', vidaUtilAnos: 10 },
};
export const ESTADOS: Record<Estado, { rotulo: string; fator: number; cor: string }> = {
  NOVO: { rotulo: 'Novo', fator: 1, cor: 'green' },
  BOM: { rotulo: 'Bom', fator: 0.8, cor: 'blue' },
  REGULAR: { rotulo: 'Regular', fator: 0.6, cor: 'gold' },
  RUIM: { rotulo: 'Ruim', fator: 0.35, cor: 'red' },
};
export const SITUACOES: Record<Situacao, { rotulo: string; cor: string }> = {
  A_CONFERIR: { rotulo: 'A conferir', cor: 'orange' },
  EM_USO: { rotulo: 'Em uso', cor: 'green' },
  PARADO: { rotulo: 'Parado', cor: 'default' },
  MANUTENCAO: { rotulo: 'Em manutenção', cor: 'purple' },
  BAIXADO: { rotulo: 'Baixado', cor: 'red' },
};
export const ORIGENS: Record<Origem, string> = { LEVANTAMENTO: 'Levantamento', APORTE: 'Aporte na junção', NF: 'Nota fiscal', DOACAO: 'Doação' };
export const CRITERIOS: Record<Criterio, { rotulo: string; ajuda: string }> = {
  MERCADO_USADO: { rotulo: 'Preço de usado', ajuda: 'Quanto um igual usado está sendo vendido (anúncio, loja de usados).' },
  NOVO_DEPRECIADO: { rotulo: 'Novo × estado × idade', ajuda: 'Preço de um novo hoje, descontado pelo estado e pela idade (a sugestão do sistema).' },
  NF: { rotulo: 'Valor da nota', ajuda: 'O que foi pago na compra.' },
  INFORMADO: { rotulo: 'Estimado', ajuda: 'Valor estimado por quem conhece o bem.' },
};
export const RESIDUAL_MINIMO = 0.2;

const anosEntre = (de: string, ate: string) => {
  const a = new Date(`${de}T12:00:00`).getTime(), b = new Date(`${ate}T12:00:00`).getTime();
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, (b - a) / (365.25 * 24 * 3600 * 1000));
};

/** Igual ao backend: preço de um novo × quantidade × fator do estado × fator da idade (linha reta, mínimo 20%). */
export const sugerirValor = (p: { valorNovo: number; quantidade: number; estado: Estado; categoria: Categoria; dataAquisicao: string | null; dataAvaliacao: string }) => {
  const fatorEstado = ESTADOS[p.estado]?.fator ?? 1;
  const vida = CATEGORIAS[p.categoria]?.vidaUtilAnos ?? 10;
  const anos = p.dataAquisicao ? anosEntre(p.dataAquisicao, p.dataAvaliacao) : 0;
  const fatorIdade = p.dataAquisicao ? Math.round(Math.max(RESIDUAL_MINIMO, 1 - anos / vida) * 10000) / 10000 : 1;
  return { fatorEstado, fatorIdade, anos: Math.round(anos * 10) / 10, valor: Math.round(p.valorNovo * Math.max(1, p.quantidade) * fatorEstado * fatorIdade * 100) / 100 };
};

export const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const dataBr = (s: string | null | undefined) => (s ? s.split('-').reverse().join('/') : '—');

/** Filtros do título das colunas da lista (Estado, Proprietário); vazio = todos. "" = sem proprietário. */
export interface FiltrosColuna { estado?: string[] | null; proprietario?: string[] | null }
export const filtrarPorColunas = (ativos: Ativo[], f: FiltrosColuna) => ativos.filter(a =>
  (!f.estado?.length || f.estado.includes(a.estado)) && (!f.proprietario?.length || f.proprietario.includes(a.proprietario?.trim() || '')));

/** Total da lista filtrada (todas as páginas): bens e valor atual; baixado conta como bem mas não soma valor. */
export const totalDaLista = (ativos: Ativo[]) => ({
  bens: ativos.length,
  valor: Math.round(ativos.reduce((s, a) => s + (a.situacao !== 'BAIXADO' ? a.valorAtual || 0 : 0), 0) * 100) / 100,
  semValor: ativos.filter(a => a.situacao !== 'BAIXADO' && a.valorAtual === null).length,
});

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Relação de bens para imprimir: agrupada por proprietário, com o valor atual e a data da avaliação (anexo da junção). */
export const htmlRelacao = (ativos: Ativo[], titulo: string, hoje: string) => {
  const ativosValidos = ativos.filter(a => a.situacao !== 'BAIXADO');
  const grupos = new Map<string, Ativo[]>();
  for (const a of ativosValidos) {
    const dono = a.proprietario?.trim() || 'Sem proprietário';
    if (!grupos.has(dono)) grupos.set(dono, []);
    grupos.get(dono)!.push(a);
  }
  const soma = (l: Ativo[]) => Math.round(l.reduce((s, a) => s + (a.valorAtual || 0), 0) * 100) / 100;
  const blocos = [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([dono, lista]) => `
    <h2>${esc(dono)} <small>${lista.length} bem(ns) · ${brl(soma(lista))}</small></h2>
    <table><thead><tr><th>Nº</th><th>Bem</th><th>Categoria</th><th>Qtd</th><th>Local</th><th>Estado</th><th>Avaliado em</th><th class="v">Valor</th></tr></thead><tbody>
    ${lista.map(a => `<tr><td>${esc(a.numero)}</td><td>${esc(a.descricao)}${a.marcaModelo ? `<br><small>${esc(a.marcaModelo)}${a.numeroSerie ? ` · série ${esc(a.numeroSerie)}` : ''}</small>` : ''}</td>
      <td>${esc(CATEGORIAS[a.categoria]?.rotulo)}</td><td>${a.quantidade}</td><td>${esc(a.local || '')}</td><td>${esc(ESTADOS[a.estado]?.rotulo)}</td>
      <td>${dataBr(a.avaliadoEm)}</td><td class="v">${a.valorAtual === null ? 'sem avaliação' : brl(a.valorAtual)}</td></tr>`).join('')}
    </tbody></table>`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    body{font-family:Arial,sans-serif;font-size:12px;color:#111;margin:24px}h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:20px 0 6px}
    h2 small{font-weight:400;color:#555}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top}
    th{background:#f1f5f9}.v{text-align:right;white-space:nowrap}small{color:#555}.total{margin-top:18px;font-size:14px}.ass{margin-top:60px;display:flex;gap:60px}
    .ass div{flex:1;border-top:1px solid #333;padding-top:4px;text-align:center}@media print{body{margin:10mm}}</style></head><body>
    <h1>${esc(titulo)}</h1><div>Emitida em ${dataBr(hoje)} · ${ativosValidos.length} bem(ns) (os baixados não entram)</div>
    ${blocos || '<p>Nenhum bem.</p>'}
    <div class="total"><b>Total geral: ${brl(soma(ativosValidos))}</b></div>
    <div class="ass">${[...grupos.keys()].map(d => `<div>${esc(d)}</div>`).join('')}</div>
    </body></html>`;
};

/** Folha em branco para anotar andando pela loja (A4 em pé, para a prancheta), na mesma ordem dos campos do Levantamento
 *  rápido: no topo o proprietário e o local (que ficam de um bem para o outro); cada bem ocupa duas linhas (o que é, obs.,
 *  nº da etiqueta e qtd em cima; marca/modelo, estado, categoria e valor embaixo) e tem uma casinha para marcar o que já
 *  foi lançado no sistema. */
export const htmlFolhaLevantamento = (paginas = 4, linhasPorPagina = 15) => {
  const caixas = (l: string[]) => l.map(x => `<span class="cx">&#9744;</span>${x}`).join(' ');
  const linhas = (pagina: number) => Array.from({ length: linhasPorPagina }, (_, i) => `<tr class="l1">
    <td class="n" rowspan="2">${(pagina - 1) * linhasPorPagina + i + 1}</td><td></td><td></td><td></td><td></td><td class="ok" rowspan="2">&#9744;</td></tr>
    <tr class="l2"><td></td><td class="op">${caixas(['N', 'B', 'R', 'Ru'])}</td><td class="op">${caixas(['M', 'E', 'I', 'In', 'O'])}</td><td class="rs">R$</td></tr>`).join('');
  const folha = (pagina: number) => `<section class="folha">
    <div class="topo">
      <h1>Levantamento de patrimônio <small>· folha ${pagina} de ${paginas}</small></h1>
      <div class="sub">Bens da empresa (não os produtos à venda) · depois lance em Financeiro › Patrimônio › Levantamento rápido</div>
      <div class="campos">
        <div><b>Proprietário:</b><span class="linha"></span></div><div><b>Local:</b><span class="linha"></span></div>
        <div><b>Data:</b><span class="linha curta">&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/</span></div><div><b>Quem anotou:</b><span class="linha"></span></div>
      </div>
    </div>
    <table>
      <colgroup><col style="width:5%"><col style="width:35%"><col style="width:23%"><col style="width:20%"><col style="width:12%"><col style="width:5%"></colgroup>
      <thead>
        <tr><th rowspan="2" class="c">#</th><th>O que é</th><th>Obs. (série, outro dono...)</th><th>Nº etiqueta <span class="th2">(se já tiver)</span></th><th>Qtd</th><th rowspan="2" class="c">Lanç.</th></tr>
        <tr class="h2"><th>Marca / modelo</th><th>Estado</th><th>Categoria</th><th>Valor estimado</th></tr>
      </thead>
      <tbody>${linhas(pagina)}</tbody>
    </table>
    <div class="leg">
      <span><b>Estado:</b> N novo · B bom · R regular · Ru ruim</span>
      <span><b>Categoria:</b> M máquinas e ferramentas · E móveis e expositores · I informática · In instalações · O outros</span>
      <span><b>Nº etiqueta:</b> bem que já tem etiqueta PAT- não é cadastrado de novo; anote o número para conferir</span>
      <span><b>Lanç.:</b> marque quando o bem já foi lançado no sistema</span>
      <span>Qtd maior que 1 = lote igual: o valor é do lote inteiro. Mudou de local ou de dono? Comece outra folha. Valor não sabe? Deixe em branco.</span>
    </div>
  </section>`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Levantamento de patrimônio</title><style>
    @page{size:A4 portrait;margin:9mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;margin:0}
    .folha{page-break-after:always}.folha:last-child{page-break-after:auto}
    .topo{margin-bottom:5px}h1{font-size:16px;margin:0}h1 small{font-size:11px;font-weight:400;color:#555}.sub{font-size:10px;color:#555;margin:2px 0 6px}
    .campos{display:grid;grid-template-columns:1fr 1fr;gap:7px 18px;font-size:12px}
    .campos div{display:flex;align-items:flex-end;gap:6px}.linha{flex:1;border-bottom:1px solid #333;height:15px;font-size:12px}.linha.curta{flex:0 0 32mm}
    table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;border-top:0.3mm solid #444;border-left:0.3mm solid #444}
    th,td{border:0;border-right:0.3mm solid #444;border-bottom:0.3mm solid #444;padding:1px 4px;font-size:10.5px}
    th{background:#e5e7eb;text-align:left;line-height:1.1;height:5mm}th.c,td.n,td.ok{text-align:center}.th2{font-weight:400;font-size:9px;color:#555}
    tr.h2 th{background:#f3f4f6;font-weight:400;font-style:italic}thead tr.h2 th,tbody tr.l2 td{border-bottom:0.7mm solid #111}thead th.c{border-bottom:0.7mm solid #111}
    tr.l1 td{height:8mm;border-bottom:0.2mm dashed #888}tr.l2 td{height:6.6mm}
    tr.l1 td.n{color:#555;border-bottom:0.7mm solid #111}tr.l1 td.ok{font-size:15px;border-bottom:0.7mm solid #111}
    td.op{font-size:10px;white-space:nowrap}.cx{font-size:12.5px;margin-right:1px}td.rs{color:#999;font-size:9.5px;vertical-align:middle}
    .leg{display:flex;flex-wrap:wrap;gap:3px 16px;font-size:9.5px;color:#333;margin-top:5px}
    </style></head><body>${Array.from({ length: paginas }, (_, i) => folha(i + 1)).join('')}</body></html>`;
};

/**
 * Folha de conferência (A4 deitado): os bens já cadastrados, agrupados por local, para conferir andando pela loja.
 * Em cada bem: achei · estado mudou (N/B/R/Ru) · não achei, e espaço para o local novo ou observação.
 */
export const htmlFolhaConferencia = (ativos: Ativo[], titulo: string, hoje: string) => {
  const validos = ativos.filter(a => a.situacao !== 'BAIXADO');
  const grupos = new Map<string, Ativo[]>();
  for (const a of validos) {
    const local = a.local?.trim() || 'Sem local';
    if (!grupos.has(local)) grupos.set(local, []);
    grupos.get(local)!.push(a);
  }
  const ordenados = [...grupos.entries()].sort((a, b) =>
    (a[0] === 'Sem local' ? 1 : 0) - (b[0] === 'Sem local' ? 1 : 0) || a[0].localeCompare(b[0], 'pt-BR'));
  const cx = '<span class="cx">&#9744;</span>';
  const blocos = ordenados.map(([local, lista]) => `
    <tr class="grupo"><td colspan="8">${esc(local)} <small>· ${lista.length} bem(ns)</small></td></tr>
    ${[...lista].sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })).map(a => `<tr>
      <td class="num">${esc(a.numero)}</td>
      <td>${esc(a.descricao)}${a.marcaModelo || a.proprietario ? `<br><small>${esc([a.marcaModelo, a.proprietario].filter(Boolean).join(' · '))}</small>` : ''}</td>
      <td class="c">${a.quantidade}</td><td>${esc(ESTADOS[a.estado]?.rotulo)}</td>
      <td class="c">${cx}</td><td class="op">${['N', 'B', 'R', 'Ru'].map(x => `${cx}${x}`).join(' ')}</td><td class="c">${cx}</td><td></td></tr>`).join('')}`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    @page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;margin:0;font-size:11px}
    .topo{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:6px}
    h1{font-size:17px;margin:0}.sub{font-size:10.5px;color:#555;margin-top:2px}
    .campos{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;font-size:12px;min-width:110mm}
    .campos div{display:flex;align-items:flex-end;gap:6px}.linha{flex:1;border-bottom:1px solid #333;height:15px}
    table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #555;padding:2px 4px;vertical-align:middle}
    thead{display:table-header-group}tr{page-break-inside:avoid}th{background:#e5e7eb;text-align:left;line-height:1.1}
    td{height:8.5mm}td.num{font-weight:700;white-space:nowrap}td.c{text-align:center}td.op{white-space:nowrap}
    .cx{font-size:14px;margin-right:1px}small{color:#555}tr.grupo td{background:#f3f4f6;font-weight:700;height:6.5mm}
    .leg{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:10px;color:#333;margin-top:5px}
    </style></head><body>
    <div class="topo">
      <div><h1>${esc(titulo)}</h1><div class="sub">Impressa em ${dataBr(hoje)} · ${validos.length} bem(ns) cadastrados, por local (os baixados não entram)</div></div>
      <div class="campos"><div><b>Data:</b><span class="linha"></span></div><div><b>Quem conferiu:</b><span class="linha"></span></div></div>
    </div>
    <table>
      <colgroup><col style="width:8%"><col style="width:33%"><col style="width:4.5%"><col style="width:7.5%"><col style="width:6%"><col style="width:13%"><col style="width:6.5%"><col style="width:21.5%"></colgroup>
      <thead><tr><th>Nº</th><th>Bem</th><th>Qtd</th><th>Estado</th><th>Achei</th><th>Estado mudou</th><th>Não achei</th><th>Local novo / obs.</th></tr></thead>
      <tbody>${blocos || '<tr><td colspan="8">Nenhum bem.</td></tr>'}</tbody>
    </table>
    <div class="leg">
      <span><b>Achei:</b> o bem está no local e a etiqueta está nele</span>
      <span><b>Estado mudou:</b> N novo · B bom · R regular · Ru ruim</span>
      <span><b>Não achei:</b> procure antes de dar baixa; achou em outro lugar? anote o local novo</span>
      <span>Qtd maior que 1: anote em obs. quantas achou se faltar alguma (ex.: 28 de 30)</span>
    </div>
    </body></html>`;
};
