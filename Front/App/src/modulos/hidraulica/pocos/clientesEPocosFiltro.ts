// Regra da busca da tela "Clientes e poços": junta cada cliente com os poços dele e filtra pelo texto digitado, que
// pode ser do cliente (nome, telefone, CPF/CNPJ, cidade, representante) ou do poço (identificação, endereço, bairro,
// cidade). Cliente que bate mostra todos os poços; cliente que só aparece por um poço mostra só os poços que batem.

export interface ClienteBusca {
  idCliente: number; nome: string; telefone: string | null; telefone2: string | null; documento: string | null;
  cidade: string | null; representante: string | null;
}
export interface PocoBusca {
  idPoco: number; idProprietario: number | null; identificacao: string; endereco: string | null; bairro: string | null;
  cidade: string | null; latitude: number | null; longitude: number | null;
}

/** Sem acento e em minúsculas, para comparar */
export const normalizar = (x: unknown) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const bate = (termo: string, digitos: string, campos: unknown[], numeros: unknown[] = []) =>
  campos.some(c => normalizar(c).includes(termo)) || (digitos.length >= 3 && numeros.some(n => String(n ?? '').replace(/\D/g, '').includes(digitos)));

export function filtrarClientesEPocos<C extends ClienteBusca, P extends PocoBusca>(
  clientes: C[], pocos: P[], busca: string, mostrarSemDono: boolean,
): { grupos: { cliente: C; pocos: P[] }[]; semDono: P[]; idsPocos: number[]; semGps: number } {
  const termo = normalizar(busca);
  // só dígitos (telefone, CPF): compara também os números sem máscara
  const digitos = /^[\d\s().\-/]+$/.test(busca.trim()) ? busca.replace(/\D/g, '') : '';
  const pocoBate = (p: P) => !termo || bate(termo, '', [p.identificacao, p.endereco, p.bairro, p.cidade]);
  const porDono = new Map<number, P[]>();
  for (const p of pocos) if (p.idProprietario !== null) porDono.set(p.idProprietario, [...(porDono.get(p.idProprietario) || []), p]);

  const grupos: { cliente: C; pocos: P[] }[] = [];
  for (const c of clientes) {
    const dele = porDono.get(c.idCliente) || [];
    const clienteBate = !termo || bate(termo, digitos, [c.nome, c.cidade, c.representante], [c.telefone, c.telefone2, c.documento]);
    if (clienteBate) { grupos.push({ cliente: c, pocos: dele }); continue; }
    const quais = dele.filter(pocoBate);
    if (quais.length) grupos.push({ cliente: c, pocos: quais });
  }
  const semDono = mostrarSemDono ? pocos.filter(p => p.idProprietario === null && pocoBate(p)) : [];
  const todos = [...grupos.flatMap(g => g.pocos), ...semDono];
  return {
    grupos, semDono,
    idsPocos: todos.map(p => p.idPoco),
    semGps: todos.filter(p => p.latitude === null || p.longitude === null).length,
  };
}
