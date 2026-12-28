// Obras de poços › as parcelas da obra são contas a receber padrão do financeiro (origem HIDRAULICA_POCOS, id_origem =
// obra, tipo_origem = SINAL/SALDO) e os recebimentos são as baixas delas. O cliente da obra é uma pessoa da empresa
// (pessoas_*); a tabela de clientes do módulo guarda os dados de contrato e a ligação (id_pessoa). Obra sem cliente usa
// o cliente genérico da empresa (o nome e o telefone de quem contratou ficam na obra).
// As antigas modulo_hidraulica_pocos_parcelas/_recebimentos foram passadas em 2026-12-23 e apagadas em 2026-12-28.

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };

export const ORIGEM_OBRA = 'HIDRAULICA_POCOS';

/** As contas a receber das obras com os nomes antigos das colunas (para as leituras do módulo). Usar com apelido: `${PARCELAS_OBRA} p`. */
export const PARCELAS_OBRA = `(SELECT id_titulo AS id_parcela, tenant_id, id_origem AS id_obra, tipo_origem AS tipo, parcela, total_parcelas, descricao,
    vencimento, valor, valor_pago, status, operador, created_at, updated_at, id_cliente AS id_pessoa
  FROM financeiro_contas_receber WHERE origem = '${ORIGEM_OBRA}')`;

/** As baixas das contas das obras com os nomes antigos (id_recebimento = id_baixa). Usar com apelido: `${RECEBIMENTOS_OBRA} r`. */
export const RECEBIMENTOS_OBRA = `(SELECT b.id_baixa AS id_recebimento, b.tenant_id, b.id_titulo AS id_parcela, t.id_origem AS id_obra, b.forma, b.valor,
    b.observacao, b.estornado_em, b.estorno_motivo, b.operador, b.created_at
  FROM financeiro_contas_receber_baixas b JOIN financeiro_contas_receber t ON t.id_titulo = b.id_titulo WHERE t.origem = '${ORIGEM_OBRA}')`;

const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');

/** Cria a pessoa (core + PF/PJ + papel de cliente) e devolve o id. */
const criarPessoa = async (conn: Conn, tenant: number, p: { tipo: 'PF' | 'PJ'; nome: string; documento: string | null; rgIe: string | null; observacao: string | null }) => {
  const [ins]: any = await conn.execute(
    `INSERT INTO pessoas_core (tenant_id, tipo_pessoa, status, observacoes, created_at) VALUES (?, ?, 'ATIVO', ?, NOW())`, [tenant, p.tipo, p.observacao]);
  const id = Number(ins.insertId);
  if (p.tipo === 'PJ') {
    await conn.execute(`INSERT INTO pessoas_pj (id_cliente, tenant_id, razao_social, cnpj, inscricao_estadual, created_at) VALUES (?, ?, ?, ?, ?, NOW())`,
      [id, tenant, p.nome, p.documento || '', p.rgIe]);
  } else {
    await conn.execute(`INSERT INTO pessoas_pf (id_cliente, tenant_id, nome, cpf, rg, created_at) VALUES (?, ?, ?, ?, ?, NOW())`, [id, tenant, p.nome, p.documento, p.rgIe]);
  }
  await conn.execute(`INSERT INTO pessoas_papeis_atribuido (tenant_id, id_cliente, id_cliente_papel, created_at) VALUES (?, ?, 1, NOW())`, [tenant, id]);
  return id;
};

/** Contato principal, e-mail e endereço principal da pessoa iguais aos do cliente da obra (cria ou atualiza). */
const acertarContatos = async (conn: Conn, tenant: number, idPessoa: number, c: any) => {
  const tel = soDigitos(c.telefone);
  if (tel) {
    const [[atual]]: any = await conn.execute(`SELECT id_contato FROM pessoas_contatos WHERE id_cliente = ? AND principal = 1 AND deleted_at IS NULL LIMIT 1`, [idPessoa]);
    const celular = tel.length === 11;
    if (atual) await conn.execute(`UPDATE pessoas_contatos SET telefone = ?, tipo = ?, whatsapp = ? WHERE id_contato = ?`, [tel, celular ? 'CELULAR' : 'FIXO', celular ? 1 : 0, atual.id_contato]);
    else await conn.execute(`INSERT INTO pessoas_contatos (id_cliente, tenant_id, nome_contato, tipo, telefone, principal, whatsapp, created_at) VALUES (?, ?, 'Contato Principal', ?, ?, 1, ?, NOW())`,
      [idPessoa, tenant, celular ? 'CELULAR' : 'FIXO', tel, celular ? 1 : 0]);
  }
  const email = String(c.email || '').trim();
  if (email) {
    const [[atual]]: any = await conn.execute(`SELECT id_email FROM pessoas_emails WHERE id_cliente = ? AND principal = 1 AND deleted_at IS NULL LIMIT 1`, [idPessoa]);
    if (atual) await conn.execute(`UPDATE pessoas_emails SET email = ? WHERE id_email = ?`, [email, atual.id_email]);
    else await conn.execute(`INSERT INTO pessoas_emails (id_cliente, tenant_id, email, tipo, principal, created_at) VALUES (?, ?, ?, 'PESSOAL', 1, NOW())`, [idPessoa, tenant, email]);
  }
  if (c.endereco || c.cidade) {
    const campos = [c.endereco || '', c.bairro || '', c.cidade || '', c.uf || '', soDigitos(c.cep)];
    const [[atual]]: any = await conn.execute(`SELECT id_endereco FROM pessoas_enderecos WHERE id_cliente = ? AND principal = 1 AND deleted_at IS NULL LIMIT 1`, [idPessoa]);
    if (atual) await conn.execute(`UPDATE pessoas_enderecos SET logradouro = ?, bairro = ?, cidade = ?, estado = ?, cep = ? WHERE id_endereco = ?`, [...campos, atual.id_endereco]);
    else await conn.execute(`INSERT INTO pessoas_enderecos (id_cliente, tenant_id, tipo, principal, logradouro, numero, bairro, cidade, estado, cep, pais, created_at)
      VALUES (?, ?, 'PRINCIPAL', 1, ?, '', ?, ?, ?, ?, 'Brasil', NOW())`, [idPessoa, tenant, ...campos]);
  }
};

/**
 * Liga o cliente da obra a uma pessoa da empresa (cria se ainda não tem; com o mesmo CPF/CNPJ já cadastrado, usa essa)
 * e deixa nome, documento, telefone, e-mail e endereço da pessoa iguais aos do cliente. Devolve o id da pessoa.
 */
export const sincronizarPessoaDoCliente = async (conn: Conn, tenant: number, idCliente: number): Promise<number> => {
  const [[c]]: any = await conn.execute(`SELECT * FROM modulo_hidraulica_pocos_clientes WHERE id_cliente = ? AND tenant_id = ?`, [idCliente, tenant]);
  if (!c) throw new Error('Cliente da obra não encontrado.');
  const tipo: 'PF' | 'PJ' = c.tipo_pessoa === 'PJ' ? 'PJ' : 'PF';
  const doc = soDigitos(c.documento) || null;
  let idPessoa = c.id_pessoa ? Number(c.id_pessoa) : null;
  if (!idPessoa && doc) {
    const [[mesmo]]: any = await conn.execute(tipo === 'PJ'
      ? `SELECT id_cliente FROM pessoas_pj WHERE tenant_id = ? AND cnpj = ? AND deleted_at IS NULL LIMIT 1`
      : `SELECT id_cliente FROM pessoas_pf WHERE tenant_id = ? AND cpf = ? AND deleted_at IS NULL LIMIT 1`, [tenant, doc]);
    if (mesmo) idPessoa = Number(mesmo.id_cliente);
  }
  if (!idPessoa) {
    idPessoa = await criarPessoa(conn, tenant, { tipo, nome: c.nome, documento: doc, rgIe: c.rg_ie || null, observacao: c.observacao || null });
  } else if (tipo === 'PJ') {
    await conn.execute(`UPDATE pessoas_pj SET razao_social = ?, cnpj = COALESCE(?, cnpj), inscricao_estadual = COALESCE(?, inscricao_estadual) WHERE id_cliente = ?`,
      [c.nome, doc, c.rg_ie || null, idPessoa]);
  } else {
    await conn.execute(`UPDATE pessoas_pf SET nome = ?, cpf = COALESCE(?, cpf), rg = COALESCE(?, rg) WHERE id_cliente = ?`, [c.nome, doc, c.rg_ie || null, idPessoa]);
  }
  await acertarContatos(conn, tenant, idPessoa, c);
  if (Number(c.id_pessoa) !== idPessoa) await conn.execute(`UPDATE modulo_hidraulica_pocos_clientes SET id_pessoa = ? WHERE id_cliente = ?`, [idPessoa, idCliente]);
  return idPessoa;
};

/** O cliente genérico das obras da empresa (cria na primeira vez). */
export const pessoaGenerica = async (conn: Conn, tenant: number): Promise<number> => {
  await conn.execute(`INSERT IGNORE INTO modulo_hidraulica_pocos_config (tenant_id) VALUES (?)`, [tenant]);
  const [[cfg]]: any = await conn.execute(`SELECT id_pessoa_generica FROM modulo_hidraulica_pocos_config WHERE tenant_id = ? FOR UPDATE`, [tenant]);
  if (cfg?.id_pessoa_generica) return Number(cfg.id_pessoa_generica);
  const id = await criarPessoa(conn, tenant, { tipo: 'PF', nome: 'Cliente de obra (sem cadastro)', documento: null, rgIe: null,
    observacao: 'Cliente genérico das obras de poços: o nome e o telefone de quem contratou ficam na obra.' });
  await conn.execute(`UPDATE modulo_hidraulica_pocos_config SET id_pessoa_generica = ? WHERE tenant_id = ?`, [id, tenant]);
  return id;
};

/** A pessoa que deve a obra: o cliente da obra (ligado ao cadastro de pessoas) ou o cliente genérico. */
export const pessoaDaObra = async (conn: Conn, tenant: number, idObra: number): Promise<number> => {
  const [[o]]: any = await conn.execute(`SELECT id_cliente FROM modulo_hidraulica_pocos_obras WHERE id_obra = ? AND tenant_id = ?`, [idObra, tenant]);
  return o?.id_cliente ? sincronizarPessoaDoCliente(conn, tenant, Number(o.id_cliente)) : pessoaGenerica(conn, tenant);
};

/** Lança uma parcela da obra como conta a receber. */
export const lancarParcelaObra = async (conn: Conn, tenant: number, p: {
  idObra: number; idPessoa: number; tipo: 'SINAL' | 'SALDO'; parcela: number; totalParcelas: number; descricao: string; vencimento: string | null; valor: number; operador: string;
}) => {
  const [ins]: any = await conn.execute(
    `INSERT INTO financeiro_contas_receber (tenant_id, id_cliente, origem, id_origem, tipo_origem, parcela, total_parcelas, descricao, vencimento, valor, operador)
     VALUES (?, ?, '${ORIGEM_OBRA}', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenant, p.idPessoa, p.idObra, p.tipo, p.parcela, p.totalParcelas, p.descricao.slice(0, 150), p.vencimento, p.valor, p.operador]);
  return Number(ins.insertId);
};

/** As contas em aberto da obra passam para quem deve agora (o cliente da obra mudou). */
export const acertarPessoaDasParcelas = async (conn: Conn, tenant: number, idObra: number) => {
  const idPessoa = await pessoaDaObra(conn, tenant, idObra);
  await conn.execute(`UPDATE financeiro_contas_receber SET id_cliente = ? WHERE tenant_id = ? AND origem = '${ORIGEM_OBRA}' AND id_origem = ? AND status = 'ABERTO' AND id_cliente <> ?`,
    [idPessoa, tenant, idObra, idPessoa]);
};
