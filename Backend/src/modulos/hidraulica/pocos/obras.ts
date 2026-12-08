// Obras de poços (etapa 1): regras puras de obra e de poço. A obra tem os serviços (perfuração, instalação...), a
// situação (orçamento → aguardando sinal → em execução → concluída, ou cancelada) e o relatório técnico (o formulário
// do módulo, em JSON). O poço é uma ficha própria; a perfuração concluída atualiza a ficha com o que o relatório mediu.

export class ErroObra extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const SERVICOS = ['PERFURACAO', 'INSTALACAO', 'LIMPEZA', 'MANUTENCAO', 'TROCA_BOMBA', 'TESTE_VAZAO', 'OUTRO'] as const;
export type Servico = typeof SERVICOS[number];
export const SITUACOES_OBRA = ['ORCAMENTO', 'AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CONCLUIDA', 'CANCELADA'] as const;
export type SituacaoObra = typeof SITUACOES_OBRA[number];
export const SITUACOES_POCO = ['ATIVO', 'SECO', 'DESATIVADO'] as const;
export const PERFURADO_POR = ['NOS', 'TERCEIRO', 'DESCONHECIDO'] as const;

/** Para onde a obra pode ir de cada situação (voltar uma casa é permitido, para corrigir). */
const PASSAGENS: Record<SituacaoObra, SituacaoObra[]> = {
  ORCAMENTO: ['AGUARDANDO_SINAL', 'EM_EXECUCAO', 'CANCELADA'],
  AGUARDANDO_SINAL: ['ORCAMENTO', 'EM_EXECUCAO', 'CANCELADA'],
  EM_EXECUCAO: ['AGUARDANDO_SINAL', 'CONCLUIDA', 'CANCELADA'],
  CONCLUIDA: ['EM_EXECUCAO'],
  CANCELADA: ['ORCAMENTO'],
};
export const podeIrPara = (de: SituacaoObra, para: SituacaoObra) => PASSAGENS[de]?.includes(para) ?? false;
export const proximasSituacoes = (de: SituacaoObra) => PASSAGENS[de] || [];

const texto = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
const numero = (v: unknown, nome: string, max = 1e9) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > max) throw new ErroObra(`${nome}: número inválido.`);
  return Math.round(n * 10000) / 10000;
};
const dataIso = (v: unknown, nome: string) => {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(`${s}T12:00:00`).getTime())) throw new ErroObra(`${nome}: data inválida.`);
  return s;
};

// ------------------------------------------------------------------ datas reais da obra
/**
 * Início e conclusão de verdade (obra já feita lançada depois, ou data errada): não podem ser no futuro, a conclusão
 * não vem antes do início, obra concluída tem a data de conclusão e só obra iniciada tem a de início.
 */
export const validarDatasObra = (b: any, situacao: SituacaoObra, hoje: string) => {
  const dataInicio = dataIso(b?.dataInicio, 'Início');
  const dataTermino = dataIso(b?.dataTermino, 'Conclusão');
  if (dataInicio && dataInicio > hoje) throw new ErroObra('O início não pode ser no futuro (para o que ainda vai acontecer, use o início previsto).');
  if (dataTermino && dataTermino > hoje) throw new ErroObra('A conclusão não pode ser no futuro.');
  if (dataInicio && dataTermino && dataTermino < dataInicio) throw new ErroObra('A conclusão não pode ser antes do início.');
  if (situacao === 'CONCLUIDA' && !dataTermino) throw new ErroObra('Obra concluída precisa da data de conclusão.');
  if (dataTermino && situacao !== 'CONCLUIDA') throw new ErroObra('Só obra concluída tem data de conclusão.');
  if (dataInicio && situacao !== 'EM_EXECUCAO' && situacao !== 'CONCLUIDA') throw new ErroObra('Só obra iniciada (em execução ou concluída) tem data de início.');
  return { dataInicio, dataTermino };
};

// ------------------------------------------------------------------ fechamento do contrato
/** Todo serviço que sai do orçamento tem contrato: escrito (papel assinado) ou informal (de boca/WhatsApp, só no controle interno). */
export const FORMAS_CONTRATO = ['ESCRITO', 'INFORMAL'] as const;
export type FormaContrato = typeof FORMAS_CONTRATO[number];

/** Como o contrato foi fechado: forma, dia (hoje se vazio; nunca no futuro) e, no informal, como foi combinado. */
export const validarFechamento = (b: any, hoje: string) => {
  const forma = String(b?.formaContrato || '').toUpperCase();
  if (!(FORMAS_CONTRATO as readonly string[]).includes(forma)) throw new ErroObra('Diga como o contrato foi fechado: escrito (assinado) ou informal (de boca ou WhatsApp).');
  const fechadoEm = dataIso(b?.fechadoEm, 'Data do fechamento') || hoje;
  if (fechadoEm > hoje) throw new ErroObra('A data do fechamento não pode ser no futuro.');
  const combinadoComo = texto(b?.combinadoComo, 255);
  if (forma === 'INFORMAL' && !combinadoComo) throw new ErroObra('No contrato informal, anote como foi combinado (ex.: por WhatsApp com o João).');
  return { formaContrato: forma as FormaContrato, fechadoEm, combinadoComo };
};

/** Sair do orçamento para obra fechada (sinal, execução) pede o fechamento, se a obra ainda não tem. Cancelar não pede. */
export const precisaFechamento = (de: SituacaoObra, para: SituacaoObra, formaAtual: string | null | undefined) =>
  de === 'ORCAMENTO' && para !== 'CANCELADA' && para !== 'ORCAMENTO' && !formaAtual;

/** Os serviços da obra: lista sem repetir, na ordem da lista padrão (vem como array ou "A,B"). */
export const lerServicos = (v: unknown): Servico[] => {
  const lista = (Array.isArray(v) ? v : String(v ?? '').split(',')).map(x => String(x).trim().toUpperCase()).filter(Boolean);
  const invalido = lista.find(x => !(SERVICOS as readonly string[]).includes(x));
  if (invalido) throw new ErroObra(`Serviço inválido: ${invalido}.`);
  return SERVICOS.filter(s => lista.includes(s));
};

export const validarObra = (b: any) => {
  // sem cliente só por escolha explícita: serviço prestado para outra empresa, sem dados do proprietário
  const semCliente = b?.semCliente === true || b?.semCliente === 'true';
  const idCliente = semCliente ? null : Number(b?.idCliente);
  if (!semCliente && !(Number(idCliente) > 0)) throw new ErroObra('Escolha o cliente da obra (ou marque "sem cliente" quando o serviço é para outra empresa).');
  const servicos = lerServicos(b?.servicos);
  if (!servicos.length) throw new ErroObra('Escolha ao menos um serviço (perfuração, instalação, limpeza...).');
  const garantia = b?.garantiaMeses === undefined || b?.garantiaMeses === null || b?.garantiaMeses === '' ? null : Math.floor(Number(b.garantiaMeses));
  if (garantia !== null && !(garantia >= 0 && garantia <= 120)) throw new ErroObra('Garantia: de 0 a 120 meses.');
  return {
    idCliente, contratante: semCliente ? texto(b?.contratante, 120) : null,
    idPoco: Number(b?.idPoco) > 0 ? Number(b.idPoco) : null, servicos,
    titulo: texto(b?.titulo, 150), dataPrevisao: dataIso(b?.dataPrevisao, 'Início previsto'),
    garantiaMeses: garantia, metrosPrevistos: numero(b?.metrosPrevistos, 'Metros previstos', 2000),
    valorContratado: numero(b?.valorContratado, 'Valor contratado'), valorMetroExcedente: numero(b?.valorMetroExcedente, 'Valor do metro excedente'),
    // preço se pago parcelado (cartão), ao lado do à vista
    valorParcelado: numero(b?.valorParcelado, 'Valor parcelado') || null,
    valorSinal: numero(b?.valorSinal, 'Sinal') || null,
    sinalQuando: String(b?.sinalQuando || '').toUpperCase() === 'NO_ATO' ? 'NO_ATO' : 'ANTES',
    observacao: texto(b?.observacao, 255),
    // o que vai no orçamento em PDF
    escopo: String(b?.escopo ?? '').replace(/\r\n/g, '\n').trim().slice(0, 5000) || null,
    prazoExecucaoDias: diasOuNulo(b?.prazoExecucaoDias, 'Prazo de execução'), formaPagamento: texto(b?.formaPagamento, 255),
    validadeOrcamentoDias: diasOuNulo(b?.validadeOrcamentoDias, 'Validade do orçamento'),
  };
};

function diasOuNulo(v: unknown, nome: string) {
  if (v === undefined || v === null || v === '') return null;
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 365) throw new ErroObra(`${nome}: de 1 a 365 dias.`);
  return n;
}

/**
 * Coordenada digitada ou colada do jeito que vier: "-23.139081, -46.557203", "-23,139081 -46,557203",
 * 23°08'20.7"S 46°33'25.9"W, 23°08.345'S 46°33.432'O, S 23 08 20.7 W 46 33 25.9 ou um link do Google Maps.
 * null quando não dá para ler. (A mesma regra está no front, mapaRegional.ts › lerGpsTexto.)
 */
export const lerGps = (v: unknown): { latitude: number; longitude: number } | null => {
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

/** Nome do poço quando o operador não dá um: "Poço de <cliente>"; o segundo em diante "Poço de <cliente> #2", "#3"... */
export const nomePadraoPoco = (cliente: string | null | undefined, existentes: Array<string | null>) => {
  const base = `Poço de ${String(cliente || '').trim().replace(/\s+/g, ' ') || 'cliente'}`.slice(0, 94);
  const usados = new Set(existentes.filter(Boolean).map(s => String(s).trim().toLowerCase()));
  if (!usados.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) { const nome = `${base} #${n}`; if (!usados.has(nome.toLowerCase())) return nome; }
};

/** Poço sem dono e sem nome: "Poço (<cidade>) #1", "#2"... pela cidade (ou bairro); sem local, "Poço (sem local) #1". */
export const nomePadraoPocoSemDono = (local: string | null | undefined, existentes: Array<string | null>) => {
  const base = `Poço (${String(local || '').trim().replace(/\s+/g, ' ').slice(0, 80) || 'sem local'})`;
  const usados = new Set(existentes.filter(Boolean).map(s => String(s).trim().toLowerCase()));
  for (let n = 1; ; n++) { const nome = `${base} #${n}`; if (!usados.has(nome.toLowerCase())) return nome; }
};

export const validarPoco = (b: any) => {
  // sem identificação, o poço ganha o nome automático ao gravar: "Poço de <cliente>" ou, sem dono, "Poço (<cidade>) #1"
  const identificacao = texto(b?.identificacao, 100);
  const gps = b?.latitude !== undefined && b?.latitude !== null && b?.latitude !== '' ? lerGps(`${b.latitude}, ${b.longitude}`) : lerGps(b?.gps);
  if ((b?.gps || b?.latitude) && !gps) throw new ErroObra('Localização (GPS) inválida: use "-23.550520, -46.633308".');
  const opcao = <T extends readonly string[]>(lista: T, v: unknown, padrao: T[number]): T[number] =>
    (lista as readonly string[]).includes(String(v ?? '').toUpperCase()) ? String(v).toUpperCase() as T[number] : padrao;
  const uf = String(b?.uf ?? '').trim().toUpperCase().slice(0, 2) || null;
  return {
    identificacao, idProprietario: Number(b?.idProprietario) > 0 ? Number(b.idProprietario) : null,
    endereco: texto(b?.endereco, 150), bairro: texto(b?.bairro, 60), cidade: texto(b?.cidade, 60), uf, cep: texto(b?.cep, 9),
    latitude: gps?.latitude ?? null, longitude: gps?.longitude ?? null,
    profundidadeM: numero(b?.profundidadeM, 'Profundidade', 2000), diametro: texto(b?.diametro, 20), vazaoLh: numero(b?.vazaoLh, 'Vazão'),
    nivelEstaticoM: numero(b?.nivelEstaticoM, 'Nível estático', 2000), nivelDinamicoM: numero(b?.nivelDinamicoM, 'Nível dinâmico', 2000),
    tipoSolo: texto(b?.tipoSolo, 60), dataPerfuracao: dataIso(b?.dataPerfuracao, 'Data da perfuração'),
    perfuradoPor: opcao(PERFURADO_POR, b?.perfuradoPor, 'NOS'), perfuradoPorNome: texto(b?.perfuradoPorNome, 100),
    situacao: opcao(SITUACOES_POCO, b?.situacao, 'ATIVO'), observacao: texto(b?.observacao, 255),
  };
};

/** Cliente de poço (cadastro do módulo, separado do cadastro geral): basta o nome; telefone e documento só com os dígitos. */
export const validarCliente = (b: any) => {
  const nome = texto(b?.nome, 120);
  if (!nome) throw new ErroObra('Informe o nome do cliente.');
  const digitos = (v: unknown, max: number) => String(v ?? '').replace(/\D/g, '').slice(0, max) || null;
  const telefone = digitos(b?.telefone, 20);
  if (telefone && telefone.length < 8) throw new ErroObra('Telefone incompleto.');
  const tipoPessoa = String(b?.tipoPessoa || 'PF').toUpperCase() === 'PJ' ? 'PJ' : 'PF';
  const documento = digitos(b?.documento, 18);
  if (documento && documento.length !== 11 && documento.length !== 14) throw new ErroObra('Documento: CPF com 11 ou CNPJ com 14 dígitos.');
  if (documento && tipoPessoa === 'PJ' && documento.length !== 14) throw new ErroObra('Empresa (PJ): o CNPJ tem 14 dígitos.');
  if (documento && tipoPessoa === 'PF' && documento.length !== 11) throw new ErroObra('Pessoa física: o CPF tem 11 dígitos (empresa: marque PJ).');
  const email = texto(b?.email, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ErroObra('E-mail inválido.');
  const telefone2 = digitos(b?.telefone2, 20);
  const cep = digitos(b?.cep, 8);
  if (cep && cep.length !== 8) throw new ErroObra('CEP com 8 dígitos.');
  const representanteDocumento = tipoPessoa === 'PJ' ? digitos(b?.representanteDocumento, 11) : null;
  if (representanteDocumento && representanteDocumento.length !== 11) throw new ErroObra('CPF do representante com 11 dígitos.');
  return {
    nome, tipoPessoa, telefone, telefone2, documento, rgIe: texto(b?.rgIe, 20), estadoCivil: tipoPessoa === 'PF' ? texto(b?.estadoCivil, 20) : null,
    profissao: tipoPessoa === 'PF' ? texto(b?.profissao, 60) : null, email: email ? email.toLowerCase() : null,
    endereco: texto(b?.endereco, 150), bairro: texto(b?.bairro, 60), cidade: texto(b?.cidade, 60),
    uf: String(b?.uf ?? '').trim().toUpperCase().slice(0, 2) || null, cep: cep ? `${cep.slice(0, 5)}-${cep.slice(5)}` : null,
    representante: tipoPessoa === 'PJ' ? texto(b?.representante, 120) : null, representanteDocumento, observacao: texto(b?.observacao, 255),
  };
};

type Rel = Record<string, any>;
const num = (v: unknown) => (v === undefined || v === null || String(v).trim() === '' ? null : Number(String(v).replace(',', '.')) || null);

/** O relatório da obra nova já vem com o cliente e o poço (o operador não digita de novo). */
export const relatorioInicial = (c: { nome: string; documento?: string | null; telefone?: string | null }, p: {
  endereco?: string | null; bairro?: string | null; cidade?: string | null; uf?: string | null; cep?: string | null;
  latitude?: number | null; longitude?: number | null; profundidadeM?: number | null; vazaoLh?: number | null;
} | null, o: { metrosPrevistos?: number | null; valorContratado?: number | null; valorMetroExcedente?: number | null; garantiaMeses?: number | null }): Rel => ({
  cliente: c.nome, documento: c.documento || undefined, celular: c.telefone || undefined,
  endereco: p?.endereco || undefined, bairro: p?.bairro || undefined, cidade: p?.cidade || undefined, uf: p?.uf || undefined, cep: p?.cep || undefined,
  localizacao: p?.latitude !== null && p?.latitude !== undefined && p?.longitude !== null && p?.longitude !== undefined ? `${p.latitude}, ${p.longitude}` : undefined,
  profundidade: p?.profundidadeM ?? undefined, vazaoAprox: p?.vazaoLh ?? undefined,
  finMetrosContratados: o.metrosPrevistos ?? undefined, finValorContratado: o.valorContratado ?? undefined,
  finValorMetroExcedente: o.valorMetroExcedente ?? undefined, garantiaMeses: o.garantiaMeses ?? undefined,
});

/**
 * Onde é a obra enquanto o poço não existe (perfuração: o poço é criado ao concluir). Fica no relatório da obra, que é de
 * onde a conclusão cria o poço; o GPS vai como "lat, long". undefined = não veio (não mexe); campo vazio = apaga.
 */
export const localDaObra = (l: any) => {
  if (!l || typeof l !== 'object') return undefined;
  const gps = lerGps(l.gps);
  if (String(l.gps ?? '').trim() && !gps) throw new ErroObra('Localização (GPS): use "latitude, longitude" (ex.: -23.550520, -46.633308).');
  return {
    endereco: texto(l.endereco, 255), bairro: texto(l.bairro, 100), cidade: texto(l.cidade, 100), uf: texto(l.uf, 2)?.toUpperCase() ?? null,
    cep: String(l.cep ?? '').replace(/\D/g, '').slice(0, 8) || null, latitude: gps?.latitude ?? null, longitude: gps?.longitude ?? null,
  };
};

/** Põe o local no relatório da obra (sem apagar o resto do que o relatório já tem). */
export const relatorioComLocal = (rel: Rel, l: NonNullable<ReturnType<typeof localDaObra>>): Rel => ({
  ...rel, endereco: l.endereco || undefined, bairro: l.bairro || undefined, cidade: l.cidade || undefined, uf: l.uf || undefined, cep: l.cep || undefined,
  localizacao: l.latitude !== null && l.longitude !== null ? `${l.latitude}, ${l.longitude}` : undefined,
});

/**
 * O que o relatório mediu e vai para a ficha do poço (na perfuração concluída): profundidade (a informada ou o fundo
 * da perfuração), vazão, níveis, solo, data e GPS. Só os campos preenchidos.
 */
export const pocoDoRelatorio = (r: Rel) => {
  const fundo = (r.perfuracoes || []).reduce((m: number, c: Rel) => Math.max(m, Number(c?.perfAte) || 0), 0);
  const gps = lerGps(r.localizacao);
  const saida: Record<string, number | string> = {};
  const profundidade = num(r.profundidade) || (fundo > 0 ? fundo : null);
  if (profundidade) saida.profundidadeM = profundidade;
  const vazao = num(r.vazaoAprox) ?? num(r.bombaVazaoEstimada);
  if (vazao) saida.vazaoLh = vazao;
  if (num(r.bombaNivelEstatico)) saida.nivelEstaticoM = num(r.bombaNivelEstatico)!;
  if (num(r.bombaNivelDinamico)) saida.nivelDinamicoM = num(r.bombaNivelDinamico)!;
  if (r.tipoSolo) saida.tipoSolo = String(r.tipoSolo).slice(0, 60);
  if (r.diametroInterno) saida.diametro = `${r.diametroInterno}${r.diamInternoUnidade || '"'}`.slice(0, 20);
  if (r.dtTermino && /^\d{4}-\d{2}-\d{2}/.test(String(r.dtTermino))) saida.dataPerfuracao = String(r.dtTermino).slice(0, 10);
  if (gps) { saida.latitude = gps.latitude; saida.longitude = gps.longitude; }
  return saida;
};

/** Garantia até (AAAA-MM-DD): conclusão + meses; null sem um dos dois. */
export const garantiaAte = (dataTermino: string | null, meses: number | null) => {
  if (!dataTermino || !meses) return null;
  const d = new Date(`${dataTermino}T12:00:00Z`);
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d.toISOString().slice(0, 10);
};

/** Profundidade do poço corrigida pela conferência (relatório x ficha x etapas de perfuração): de 1 a 2000 m. */
export const validarProfundidade = (v: unknown) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 1 || n > 2000) throw new ErroObra('Profundidade: de 1 a 2000 m.');
  return Math.round(n * 100) / 100;
};
