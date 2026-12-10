// Documentos anexados ao pedido/venda (NF-e em PDF/XML, pedido de compra do cliente, comprovante, canhoto).
// Arquivos em /uploads/vendas/pedidos/<id>; o XML da NF-e é lido para preencher e conferir o faturamento. Regras em anexosPedido.ts.
import fs from 'fs';
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { operadorDe, tenantDe } from '../../../infra/requisicao';
import { responderErro } from '../../../infra/erros';
import { apagarArquivoDaUrl, caminhoLocalDaUrl, ErroArquivo, salvarArquivo } from '../../../infra/arquivos';
import { ErroPedido } from './pedidosFaturados';
import { conferirNfe, lerNfeXml, textoDoConteudo, validarAnexo, type DadosNfe } from './anexosPedido';

const SELECT = `SELECT id_anexo, tipo, nome_original, url, mime, bytes, observacao, operador, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS quando
  FROM vendas_pedidos_anexos`;

/** Pedido com o total e o CPF/CNPJ do cliente (para conferir a nota). */
const pedidoParaConferir = async (tenant: number, idVenda: number) => {
  const [[p]]: any = await pool.execute(
    `SELECT v.id_venda, v.total_liquido, COALESCE(pj.cnpj, pf.cpf) AS documento FROM vendas_pedidos v
     LEFT JOIN pessoas_pj pj ON pj.id_cliente = v.id_cliente LEFT JOIN pessoas_pf pf ON pf.id_cliente = v.id_cliente
     WHERE v.id_venda = ? AND v.tenant_id = ?`, [idVenda, tenant]);
  if (!p) throw new ErroPedido('Pedido não encontrado.', 404);
  return { total: Number(p.total_liquido) || 0, documentoCliente: p.documento || null };
};

const nfeDoArquivo = (url: string): DadosNfe | null => {
  const caminho = caminhoLocalDaUrl(url);
  if (!caminho) return null;
  try { return lerNfeXml(fs.readFileSync(caminho, 'utf8')); } catch { return null; }
};

const formatar = (r: any, pedido: { total: number; documentoCliente: string | null }) => {
  const nfe = r.tipo === 'NFE_XML' ? nfeDoArquivo(r.url) : null;
  return {
    idAnexo: Number(r.id_anexo), tipo: r.tipo, nome: r.nome_original, url: r.url, mime: r.mime, bytes: Number(r.bytes),
    observacao: r.observacao || null, operador: r.operador, quando: r.quando, nfe, avisos: nfe ? conferirNfe(nfe, pedido) : [],
  };
};

// GET /:id/anexos
export const listarAnexosPedido = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const id = Number(req.params.id);
    const pedido = await pedidoParaConferir(tenant, id);
    const [rows]: any = await pool.execute(`${SELECT} WHERE tenant_id = ? AND id_venda = ? ORDER BY id_anexo DESC`, [tenant, id]);
    return res.json(rows.map((r: any) => formatar(r, pedido)));
  } catch (e) { return responderErro(res, e, 'Erro ao listar os documentos do pedido.'); }
};

// POST /:id/anexos { tipo, arquivo: { nome, conteudo }, observacao? }
export const anexarAoPedido = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  let gravado: string | null = null;
  try {
    const id = Number(req.params.id);
    const pedido = await pedidoParaConferir(tenant, id);
    const a = validarAnexo(req.body);
    // a nota é lida antes de gravar: XML que não é NF-e volta com o motivo
    if (a.tipo === 'NFE_XML') lerNfeXml(textoDoConteudo(a.conteudo));
    let arq;
    try {
      arq = a.tipo === 'NFE_XML'
        ? salvarArquivo(`vendas/pedidos/${id}`, a.nome, a.conteudo, 'application/xml', { permitirXml: true })
        : salvarArquivo(`vendas/pedidos/${id}`, a.nome, a.conteudo);
    } catch (e) { throw e instanceof ErroArquivo ? new ErroPedido(e.message) : e; }
    gravado = `/uploads/${arq.relativo}`;
    const [ins]: any = await pool.execute(
      `INSERT INTO vendas_pedidos_anexos (tenant_id, id_venda, tipo, nome_original, url, mime, bytes, observacao, operador)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, id, a.tipo, a.nome, gravado, arq.tipo.slice(0, 60), arq.bytes, a.observacao, String(operadorDe(req)).slice(0, 60)]);
    const [[r]]: any = await pool.execute(`${SELECT} WHERE id_anexo = ?`, [Number(ins.insertId)]);
    return res.status(201).json(formatar(r, pedido));
  } catch (e) {
    if (gravado) apagarArquivoDaUrl(gravado);
    return responderErro(res, e, 'Erro ao anexar o documento.');
  }
};

// DELETE /:id/anexos/:idAnexo (apaga o arquivo também)
export const apagarAnexoPedido = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[a]]: any = await pool.execute(`SELECT url FROM vendas_pedidos_anexos WHERE id_anexo = ? AND id_venda = ? AND tenant_id = ?`,
      [Number(req.params.idAnexo), Number(req.params.id), tenant]);
    if (!a) throw new ErroPedido('Documento não encontrado.', 404);
    await pool.execute(`DELETE FROM vendas_pedidos_anexos WHERE id_anexo = ? AND tenant_id = ?`, [Number(req.params.idAnexo), tenant]);
    apagarArquivoDaUrl(a.url);
    return res.json({ success: true });
  } catch (e) { return responderErro(res, e, 'Erro ao apagar o documento.'); }
};
