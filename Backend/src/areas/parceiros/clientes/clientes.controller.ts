import { Request, Response } from 'express';
import pool from '../../../infra/db'; // Ajuste o caminho do seu pool do banco
import type { PoolConnection } from 'mysql2/promise';
import { cepDoCadastro, documentoDaPessoa, ErroCadastro, limparRg, telefoneDoCadastro, ufDoCadastro } from '../documentos';
import { daLista, linhasPreenchidas, separarLinhas, STATUS_CLIENTE, TIPOS_EMAIL, TIPOS_ENDERECO, TIPOS_TELEFONE } from './clientes';

/** CPF/CNPJ, telefone e CEP gravam só com números (as buscas comparam os dígitos; a tela formata) e são conferidos:
 *  dígitos verificadores do documento, DDD no telefone, 8 números no CEP, UF que existe. */
const normalizarCadastro = (dados: any, tipo: 'PF' | 'PJ') => {
  dados.documento = documentoDaPessoa(tipo, dados.documento);
  dados.rg = limparRg(dados.rg) || null;
  for (const end of Array.isArray(dados.enderecos) ? dados.enderecos : []) {
    if (!end) continue;
    end.cep = cepDoCadastro(end.cep);
    end.estado = ufDoCadastro(end.estado);
  }
  for (const tel of Array.isArray(dados.telefones) ? dados.telefones : []) if (tel) tel.telefone = telefoneDoCadastro(tel.telefone);
};

// 🟢 [CREATE] Cadastrar Pessoa Completa (PJ/PF com Endereços, E-mails e Telefones normalizados)
export const createCliente = async (req: Request, res: Response) => {
  const tenantId = Number(req.query.tenant_id || req.body.tenant_id || 1);
  const dados = req.body;
  try {
    normalizarCadastro(dados, (dados.tipo_pessoa || 'PJ') === 'PJ' ? 'PJ' : 'PF');
  } catch (e: any) {
    if (e instanceof ErroCadastro) return res.status(e.status).json({ success: false, error: e.message });
    throw e;
  }

  const connection = await pool.getConnection();
  try {
    // Inicia a transação com segurança
    await connection.beginTransaction();

    const tipoPessoa = dados.tipo_pessoa || 'PJ';
    const status = 'ATIVO';
    const observacoes = dados.observacoes || null;

    // 1. Insere na tabela core (pessoas_core)
    const queryCore = `
      INSERT INTO pessoas_core (tenant_id, tipo_pessoa, status, observacoes, created_at)
      VALUES (?, ?, ?, ?, NOW())
    `;
    const [resultCore]: any = await connection.execute(queryCore, [
      tenantId,
      tipoPessoa,
      status,
      observacoes
    ]);
    const idPessoa = resultCore.insertId;

    // 2. Insere na entidade específica (PJ ou PF) de acordo com o schema real
    if (tipoPessoa === 'PJ') {
      const queryPJ = `
        INSERT INTO pessoas_pj (
          id_cliente, tenant_id, razao_social, nome_fantasia, cnpj, 
          inscricao_estadual, inscricao_municipal, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      `;
      await connection.execute(queryPJ, [
        idPessoa,
        tenantId,
        dados.razao_social || '',
        dados.nome_fantasia || null,
        dados.documento || '', // CNPJ salvo em 'documento' no front vindo do form
        dados.inscricao_estadual || null,
        dados.inscricao_municipal || null
      ]);
    } else {
      const queryPF = `
        INSERT INTO pessoas_pf (
          id_cliente, tenant_id, nome, cpf, rg, created_at
        ) VALUES (?, ?, ?, ?, ?, NOW())
      `;
      await connection.execute(queryPF, [
        idPessoa,
        tenantId,
        dados.nome_pf || '',
        dados.documento || null, // CPF (vazio = sem CPF)
        dados.rg || null
      ]);
    }

    // 3. Atribui o Papel de Consumidor/Cliente na tabela pivô (id_cliente_papel = 1)
    const queryPapel = `
      INSERT INTO pessoas_papeis_atribuido (tenant_id, id_cliente, id_cliente_papel, created_at)
      VALUES (?, ?, 1, NOW())
    `;
    await connection.execute(queryPapel, [tenantId, idPessoa]);

    // 4. Insere Endereços (Mapeando para o schema de pessoas_enderecos)
    if (dados.enderecos && Array.isArray(dados.enderecos)) {
      for (const end of dados.enderecos) {
        if (end.logradouro) {
          const queryEnd = `
            INSERT INTO pessoas_enderecos (
              id_cliente, tenant_id, tipo, principal, logradouro, numero, complemento, bairro, cidade, estado, cep, pais, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Brasil', NOW())
          `;
          await connection.execute(queryEnd, [
            idPessoa,
            tenantId,
            end.tipo || 'PRINCIPAL',
            end.is_principal ? 1 : 0,
            end.logradouro || '',
            end.numero || '',
            end.complemento || null,
            end.bairro || '',
            end.cidade || '',
            end.estado || '',
            end.cep || ''
          ]);
        }
      }
    }

    // 5. Insere E-mails (Mapeando para o schema de pessoas_emails)
    if (dados.emails && Array.isArray(dados.emails)) {
      for (const mail of dados.emails) {
        if (mail.email) {
          const queryMail = `
            INSERT INTO pessoas_emails (
              id_cliente, tenant_id, email, tipo, principal, created_at
            ) VALUES (?, ?, ?, ?, ?, NOW())
          `;
          await connection.execute(queryMail, [
            idPessoa,
            tenantId,
            mail.email,
            mail.tipo || 'PESSOAL',
            mail.is_principal ? 1 : 0
          ]);
        }
      }
    }

    // 6. Insere Telefones/Contatos (Mapeando para o schema de pessoas_contatos)
    if (dados.telefones && Array.isArray(dados.telefones)) {
      for (const tel of dados.telefones) {
        if (tel.telefone) {
          const queryTel = `
            INSERT INTO pessoas_contatos (
              id_cliente, tenant_id, nome_contato, tipo, telefone, principal, whatsapp, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
          `;
          await connection.execute(queryTel, [
            idPessoa,
            tenantId,
            tel.nome_contato || 'Contato Principal',
            tel.tipo || 'CELULAR',
            tel.telefone,
            tel.is_principal ? 1 : 0,
            tel.whatsapp ? 1 : 0
          ]);
        }
      }
    }

    // Efetiva a transação no banco de dados
    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Cliente cadastrado com sucesso!',
      id_pessoa: idPessoa
    });

  } catch (error: any) {
    // Desfaz tudo se houver qualquer erro
    await connection.rollback();
    console.error('Erro ao cadastrar cliente:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro interno ao processar o cadastro.',
      details: error.message
    });
  } finally {
    connection.release();
  }
};

// 🔌 [READ] Buscar Clientes/Pessoas (Unindo Core com PF e PJ)
export const getClientes = async (req: Request, res: Response) => {
  const tenantId = Number(req.query.tenant_id || req.headers['x-tenant-id'] || 1);

  const connection = await pool.getConnection();
  try {
    // 1. Busca registros core que possuem o papel de Cliente/Consumidor
    const queryCore = `
      SELECT DISTINCT
        c.id_pessoa, c.tenant_id, c.tipo_pessoa, c.status, c.observacoes, c.created_at,
        pf.nome as pf_nome, pf.cpf, pf.rg, pf.data_nascimento, pf.genero,
        pj.razao_social, pj.nome_fantasia, pj.cnpj, pj.inscricao_estadual, pj.inscricao_municipal
      FROM pessoas_core c
      INNER JOIN pessoas_papeis_atribuido pa ON c.id_pessoa = pa.id_cliente
      INNER JOIN pessoas_papeis_definicao pd ON pa.id_cliente_papel = pd.id_cliente_papel
      LEFT JOIN pessoas_pf pf ON c.id_pessoa = pf.id_cliente
      LEFT JOIN pessoas_pj pj ON c.id_pessoa = pj.id_cliente
      WHERE c.tenant_id = ? 
        AND c.deleted_at IS NULL
        AND (pd.codigo = 'CONSUMIDOR' OR pd.codigo = 'CLIENTE')
      ORDER BY c.id_pessoa DESC
    `;
    const [rows]: [any[], any] = await connection.execute(queryCore, [tenantId]);

    if (rows.length === 0) {
      return res.json([]);
    }

    const idsPessoas = rows.map(r => r.id_pessoa);

    // 2. Busca em lote os endereços, e-mails e contatos vinculados a esses clientes
    const [enderecos]: [any[], any] = await connection.query(
      `SELECT * FROM pessoas_enderecos WHERE id_cliente IN (?) AND deleted_at IS NULL`,
      [idsPessoas]
    );

    const [emails]: [any[], any] = await connection.query(
      `SELECT * FROM pessoas_emails WHERE id_cliente IN (?) AND deleted_at IS NULL`,
      [idsPessoas]
    );

    const [contatos]: [any[], any] = await connection.query(
      `SELECT * FROM pessoas_contatos WHERE id_cliente IN (?) AND deleted_at IS NULL`,
      [idsPessoas]
    );

    // 3. Agrega os dados no formato esperado pelo Frontend (ClienteAggregate)
    const resultadoFormatado = rows.map(pessoa => {
      const isPJ = pessoa.tipo_pessoa === 'PJ';
      
      const endsDoCliente = enderecos.filter(e => e.id_cliente === pessoa.id_pessoa);
      const emailsDoCliente = emails.filter(m => m.id_cliente === pessoa.id_pessoa);
      const contatosDoCliente = contatos.filter(t => t.id_cliente === pessoa.id_pessoa);

      const emailPrincipal = emailsDoCliente.find(m => m.principal) || emailsDoCliente[0];
      const contatoPrincipal = contatosDoCliente.find(t => t.principal) || contatosDoCliente[0];

      return {
        id_pessoa: pessoa.id_pessoa,
        tenant_id: pessoa.tenant_id,
        tipo_pessoa: pessoa.tipo_pessoa,
        status: pessoa.status,
        observacoes: pessoa.observacoes,
        
        nome_razao: isPJ ? pessoa.razao_social : pessoa.pf_nome,
        nome_fantasia: pessoa.nome_fantasia,
        documento: isPJ ? pessoa.cnpj : pessoa.cpf,
        inscricao_estadual: pessoa.inscricao_estadual,
        inscricao_municipal: pessoa.inscricao_municipal,
        rg: pessoa.rg,
        
        email: emailPrincipal ? emailPrincipal.email : '',
        telefone: contatoPrincipal ? contatoPrincipal.telefone : '',
        
        enderecos: endsDoCliente,
        emails: emailsDoCliente,
        telefones: contatosDoCliente
      };
    });

    return res.json(resultadoFormatado);
  } catch (error) {
    console.error('Erro ao buscar lista de clientes:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar lista de clientes.' });
  } finally {
    connection.release();
  }
};
/**
 * GET /clientes/:id/vendas — histórico do cliente: as vendas (concluídas e canceladas) e os orçamentos, com a nota
 * emitida de cada venda e o resumo (quantas compras, total comprado, a última). Pedidos suspensos no PDV ficam de fora.
 */
export const historicoDoCliente = async (req: Request, res: Response) => {
  const tenantId = Number(req.query.tenant_id || req.headers['x-tenant-id'] || 1);
  const idCliente = Number(req.params.id);
  try {
    if (!Number.isInteger(idCliente) || idCliente <= 0) return res.status(400).json({ error: 'Cliente inválido.' });
    const [rows]: any = await pool.execute(
      `SELECT v.id_venda, v.status, v.total_liquido, v.observacao, v.operador,
              DATE_FORMAT(v.created_at, '%Y-%m-%d %H:%i') AS data, DATE_FORMAT(v.validade, '%Y-%m-%d') AS validade,
              (SELECT COUNT(*) FROM vendas_pedidos_itens i WHERE i.id_venda = v.id_venda AND i.quantidade > 0) AS itens,
              (SELECT CONCAT(d.modelo, '|', d.status, '|', IFNULL(d.numero, '')) FROM fiscal_documentos d
                WHERE d.id_venda = v.id_venda AND d.tenant_id = v.tenant_id AND d.status <> 'CANCELADA' ORDER BY d.id_documento DESC LIMIT 1) AS nota
       FROM vendas_pedidos v
       WHERE v.tenant_id = ? AND v.id_cliente = ? AND v.status <> 'SUSPENSA'
       ORDER BY v.id_venda DESC LIMIT 200`, [tenantId, idCliente]);
    const vendas = rows.map((r: any) => {
      const [modelo, status, numero] = r.nota ? String(r.nota).split('|') : [];
      return {
        idVenda: Number(r.id_venda), status: r.status, data: r.data, validade: r.validade || null, total: Number(r.total_liquido) || 0,
        itens: Number(r.itens) || 0, observacao: r.observacao || null, operador: r.operador || null,
        nota: r.nota ? { modelo, status, numero: numero ? Number(numero) : null } : null,
      };
    });
    const concluidas = vendas.filter((v: any) => v.status === 'CONCLUIDA');
    return res.json({
      resumo: {
        compras: concluidas.length,
        totalComprado: Math.round(concluidas.reduce((s: number, v: any) => s + v.total, 0) * 100) / 100,
        ultimaCompra: concluidas[0]?.data || null,
        orcamentosAbertos: vendas.filter((v: any) => v.status === 'ORCAMENTO').length,
      },
      vendas,
    });
  } catch (e: any) {
    console.error('Erro ao carregar o histórico do cliente', e);
    return res.status(500).json({ error: 'Erro ao carregar o histórico do cliente.', details: e?.message });
  }
};

/** Endereços, e-mails e telefones: atualiza os que voltaram com id, inclui os novos e tira (deleted_at) os removidos. */
const gravarListas = async (conn: PoolConnection, tenantId: number, idPessoa: number, dados: any) => {
  const listas = [
    {
      tabela: 'pessoas_enderecos', pk: 'id_endereco', linhas: linhasPreenchidas<any>(dados.enderecos, 'logradouro'),
      colunas: ['tipo', 'principal', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'estado', 'cep'],
      valores: (e: any) => [daLista(TIPOS_ENDERECO, e.tipo), e.is_principal ? 1 : 0, String(e.logradouro).trim(), e.numero || '', e.complemento || null,
        e.bairro || '', e.cidade || '', e.estado || '', e.cep || ''],
    },
    {
      tabela: 'pessoas_emails', pk: 'id_email', linhas: linhasPreenchidas<any>(dados.emails, 'email'),
      colunas: ['email', 'tipo', 'principal'],
      valores: (m: any) => [String(m.email).trim(), daLista(TIPOS_EMAIL, m.tipo), m.is_principal ? 1 : 0],
    },
    {
      tabela: 'pessoas_contatos', pk: 'id_contato', linhas: linhasPreenchidas<any>(dados.telefones, 'telefone'),
      colunas: ['nome_contato', 'tipo', 'telefone', 'principal', 'whatsapp'],
      valores: (t: any) => [t.nome_contato || 'Contato Principal', daLista(TIPOS_TELEFONE, t.tipo), t.telefone, t.is_principal ? 1 : 0, t.whatsapp ? 1 : 0],
    },
  ];
  for (const l of listas) {
    const [atuais]: any = await conn.execute(`SELECT ${l.pk} AS id FROM ${l.tabela} WHERE id_cliente = ? AND deleted_at IS NULL`, [idPessoa]);
    const plano = separarLinhas(atuais.map((x: any) => Number(x.id)), l.linhas, (x: any) => x?.[l.pk]);
    for (const a of plano.atualizar) {
      await conn.execute(`UPDATE ${l.tabela} SET ${l.colunas.map(c => `${c} = ?`).join(', ')}, updated_at = NOW() WHERE ${l.pk} = ? AND id_cliente = ?`,
        [...l.valores(a.linha), a.id, idPessoa]);
    }
    for (const x of plano.inserir) {
      await conn.execute(`INSERT INTO ${l.tabela} (id_cliente, tenant_id, ${l.colunas.join(', ')}${l.tabela === 'pessoas_enderecos' ? ', pais' : ''}, created_at)
        VALUES (?, ?, ${l.colunas.map(() => '?').join(', ')}${l.tabela === 'pessoas_enderecos' ? ", 'Brasil'" : ''}, NOW())`, [idPessoa, tenantId, ...l.valores(x)]);
    }
    if (plano.remover.length) {
      await conn.query(`UPDATE ${l.tabela} SET deleted_at = NOW() WHERE id_cliente = ? AND ${l.pk} IN (?)`, [idPessoa, plano.remover]);
    }
  }
};

/** PUT /clientes/:id — altera o cadastro: dados principais (o tipo PF/PJ não muda), situação, observações e as listas
 *  de endereços, e-mails e telefones. Mesmas conferências do cadastro (documento, telefone, CEP, UF). */
export const atualizarCliente = async (req: Request, res: Response) => {
  const tenantId = Number(req.query.tenant_id || req.body?.tenant_id || 1);
  const idPessoa = Number(req.params.id);
  const dados = req.body || {};
  if (!Number.isInteger(idPessoa) || idPessoa <= 0) return res.status(400).json({ error: 'Cliente inválido.' });
  const conn = await pool.getConnection();
  try {
    const [[pessoa]]: any = await conn.execute(`SELECT id_pessoa, tipo_pessoa FROM pessoas_core WHERE id_pessoa = ? AND tenant_id = ? AND deleted_at IS NULL`, [idPessoa, tenantId]);
    if (!pessoa) return res.status(404).json({ error: 'Cliente não encontrado.' });
    const tipo: 'PF' | 'PJ' = pessoa.tipo_pessoa === 'PF' ? 'PF' : 'PJ';
    normalizarCadastro(dados, tipo);
    const nome = String((tipo === 'PJ' ? dados.razao_social : dados.nome_pf) || '').trim();
    if (!nome) throw new ErroCadastro(tipo === 'PJ' ? 'Informe a razão social.' : 'Informe o nome.');
    if (tipo === 'PJ' && !dados.documento) throw new ErroCadastro('Informe o CNPJ.');
    // o mesmo documento em outro cliente ativo confunde a busca do PDV e a nota
    if (dados.documento) {
      const [rep]: any = await conn.execute(
        tipo === 'PJ'
          ? `SELECT pj.id_cliente FROM pessoas_pj pj INNER JOIN pessoas_core c ON c.id_pessoa = pj.id_cliente AND c.deleted_at IS NULL
             WHERE c.tenant_id = ? AND pj.cnpj = ? AND pj.id_cliente <> ? LIMIT 1`
          : `SELECT pf.id_cliente FROM pessoas_pf pf INNER JOIN pessoas_core c ON c.id_pessoa = pf.id_cliente AND c.deleted_at IS NULL
             WHERE c.tenant_id = ? AND pf.cpf = ? AND pf.id_cliente <> ? LIMIT 1`, [tenantId, dados.documento, idPessoa]);
      if (rep.length) throw new ErroCadastro(`Este ${tipo === 'PJ' ? 'CNPJ' : 'CPF'} já está no cadastro do cliente ${rep[0].id_cliente}.`);
    }
    await conn.beginTransaction();
    await conn.execute(`UPDATE pessoas_core SET status = ?, observacoes = ?, updated_at = NOW() WHERE id_pessoa = ?`,
      [daLista(STATUS_CLIENTE, dados.status), String(dados.observacoes || '').trim() || null, idPessoa]);
    if (tipo === 'PJ') {
      await conn.execute(
        `UPDATE pessoas_pj SET razao_social = ?, nome_fantasia = ?, cnpj = ?, inscricao_estadual = ?, inscricao_municipal = ?, updated_at = NOW() WHERE id_cliente = ?`,
        [nome.slice(0, 255), String(dados.nome_fantasia || '').trim().slice(0, 255) || null, dados.documento, String(dados.inscricao_estadual || '').trim().slice(0, 30) || null,
          String(dados.inscricao_municipal || '').trim().slice(0, 30) || null, idPessoa]);
    } else {
      await conn.execute(`UPDATE pessoas_pf SET nome = ?, cpf = ?, rg = ?, updated_at = NOW() WHERE id_cliente = ?`, [nome.slice(0, 255), dados.documento, dados.rg, idPessoa]);
    }
    await gravarListas(conn, tenantId, idPessoa, dados);
    await conn.commit();
    return res.json({ success: true, message: 'Cadastro alterado.' });
  } catch (e: any) {
    await conn.rollback().catch(() => undefined);
    if (e instanceof ErroCadastro) return res.status(e.status).json({ success: false, error: e.message });
    console.error('Erro ao alterar o cliente:', e);
    return res.status(500).json({ success: false, error: 'Erro ao alterar o cadastro do cliente.', details: e?.message });
  } finally {
    conn.release();
  }
};

/** GET /resumo — quantos clientes e fornecedores ativos há (para o painel de Parceiros). */
export const resumoParceiros = async (req: Request, res: Response) => {
  const tenantId = Number(req.query.tenant_id || req.headers['x-tenant-id'] || 1);
  try {
    // mesmas condições das listas de Clientes e de Fornecedores (fornecedor é sempre PJ)
    const contar = async (codigos: string[], soPj = false) => {
      const [[r]]: any = await pool.query(
        `SELECT COUNT(DISTINCT c.id_pessoa) AS total FROM pessoas_core c
         INNER JOIN pessoas_papeis_atribuido pa ON pa.id_cliente = c.id_pessoa
         INNER JOIN pessoas_papeis_definicao pd ON pd.id_cliente_papel = pa.id_cliente_papel
         ${soPj ? 'INNER JOIN pessoas_pj pj ON pj.id_cliente = c.id_pessoa' : ''}
         WHERE c.tenant_id = ? AND c.deleted_at IS NULL AND pd.codigo IN (?)`, [tenantId, codigos]);
      return Number(r?.total) || 0;
    };
    return res.json({ clientes: await contar(['CLIENTE', 'CONSUMIDOR']), fornecedores: await contar(['FORNECEDOR'], true) });
  } catch (e: any) {
    console.error('Erro no resumo de parceiros:', e);
    return res.status(500).json({ error: 'Erro ao contar os parceiros.' });
  }
};
