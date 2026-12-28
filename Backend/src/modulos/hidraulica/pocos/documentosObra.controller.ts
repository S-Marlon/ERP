// Documentos da obra de poço: NFS-e (PDF e XML, com número, data, valor e tomador lidos do XML), contrato assinado,
// comprovantes, ART e outros. Arquivos em /uploads/pocos/obras/<obra>/documentos. Regras em documentosObra.ts e nfse.ts.
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { operadorDe } from '../../../infra/requisicao';
import { apagarArquivoDaUrl, ErroArquivo, salvarArquivo } from '../../../infra/arquivos';
import { ErroObra } from './obras';
import { responderErro } from './obras.controller';
import { textoDoXml, validarDocumento, validarEdicaoDocumento } from './documentosObra';
import { conferirNfse, DadosNfse, ErroNfse, lerNfse } from './nfse';
import { tenantDe } from '../../../infra/requisicao';

const erro = (res: Response, e: unknown, padrao: string) =>
  (e instanceof ErroArquivo || e instanceof ErroNfse ? res.status(400).json({ error: e.message }) : responderErro(res, e, padrao));

const url = (relativo: string | null) => (relativo ? `/uploads/${relativo}` : null);
const formatar = (r: any) => ({
  idDocumento: Number(r.id_documento), tipo: r.tipo, descricao: r.descricao || null,
  arquivo: url(r.arquivo), arquivoXml: url(r.arquivo_xml),
  nfse: r.nfse_numero ? {
    numero: r.nfse_numero, emitidaEm: r.emitida_txt || null, valor: r.nfse_valor === null ? null : Number(r.nfse_valor),
    tomadorDocumento: r.nfse_tomador_documento || null, tomadorNome: r.nfse_tomador_nome || null,
  } : null,
  operador: r.operador, criadoEm: r.criado_txt,
});
const SELECT = `SELECT d.*, DATE_FORMAT(d.nfse_emitida_em, '%Y-%m-%d') AS emitida_txt, DATE_FORMAT(d.created_at, '%Y-%m-%d %H:%i') AS criado_txt
  FROM modulo_hidraulica_pocos_documentos d`;

/** Obra com o CPF/CNPJ do cliente e o valor contratado (para conferir a nota). */
const obraParaConferir = async (tenant: number, idObra: number) => {
  const [[o]]: any = await pool.execute(
    `SELECT o.id_obra, o.valor_contratado, c.documento FROM modulo_hidraulica_pocos_obras o
     LEFT JOIN modulo_hidraulica_pocos_clientes c ON c.id_cliente = o.id_cliente
     WHERE o.id_obra = ? AND o.tenant_id = ?`, [idObra, tenant]);
  if (!o) throw new ErroObra('Obra não encontrada.', 404);
  return { documentoCliente: o.documento || null, valorContratado: o.valor_contratado === null ? null : Number(o.valor_contratado) };
};

// GET /obras/:id/documentos
export const documentosDaObra = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const idObra = Number(req.params.id);
    const obra = await obraParaConferir(tenant, idObra);
    const [rows]: any = await pool.execute(`${SELECT} WHERE d.id_obra = ? AND d.tenant_id = ? ORDER BY d.created_at DESC, d.id_documento DESC`, [idObra, tenant]);
    return res.json(rows.map((r: any) => {
      const doc = formatar(r);
      // a conferência é refeita na leitura (o cliente ou o valor da obra podem ter mudado depois)
      const avisos = doc.nfse ? conferirNfse({ tomadorDocumento: doc.nfse.tomadorDocumento, valorServicos: doc.nfse.valor, valorLiquido: null } as DadosNfse, obra) : [];
      return { ...doc, avisos };
    }));
  } catch (e) { return erro(res, e, 'Erro ao listar os documentos da obra.'); }
};

// POST /obras/:id/documentos { tipo, descricao, arquivo?: { nome, conteudo }, xml?: { nome, conteudo } }
export const anexarDocumento = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const gravados: string[] = [];
  try {
    const idObra = Number(req.params.id);
    const obra = await obraParaConferir(tenant, idObra);
    const d = validarDocumento(req.body);
    // a nota é lida antes de gravar qualquer arquivo: XML que não é NFS-e volta com o motivo
    const nfse = d.xml ? lerNfse(textoDoXml(d.xml.conteudo)) : null;
    const pasta = `pocos/obras/${idObra}/documentos`;
    const arq = d.arquivo ? salvarArquivo(pasta, d.arquivo.nome, d.arquivo.conteudo) : null;
    if (arq) gravados.push(arq.relativo);
    if (arq && !arq.tipo.startsWith('image/') && arq.tipo !== 'application/pdf') throw new ErroObra('O arquivo do documento deve ser PDF ou foto.');
    const xml = d.xml ? salvarArquivo(pasta, d.xml.nome, d.xml.conteudo, 'application/xml', { permitirXml: true }) : null;
    if (xml) gravados.push(xml.relativo);
    const descricao = d.descricao || (nfse ? `NFS-e nº ${nfse.numero}` : null);
    const [ins]: any = await pool.execute(
      `INSERT INTO modulo_hidraulica_pocos_documentos (tenant_id, id_obra, tipo, descricao, arquivo, arquivo_xml, nfse_numero, nfse_emitida_em, nfse_valor,
         nfse_tomador_documento, nfse_tomador_nome, operador) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant, idObra, d.tipo, descricao, arq?.relativo ?? null, xml?.relativo ?? null, nfse?.numero.slice(0, 30) ?? null, nfse?.emitidaEm ?? null,
        nfse ? (nfse.valorServicos ?? nfse.valorLiquido) : null, nfse?.tomadorDocumento?.slice(0, 14) ?? null, nfse?.tomadorNome?.slice(0, 150) ?? null, operadorDe(req)]);
    // a via assinada da autorização de serviço anexada já marca a etapa do checklist (se ainda não estava)
    if (d.tipo === 'AUTORIZACAO') {
      await pool.execute(
        `INSERT IGNORE INTO modulo_hidraulica_pocos_processo (tenant_id, id_obra, etapa, situacao, feito_em, observacao, operador)
         VALUES (?, ?, 'AUTORIZACAO_ASSINADA', 'FEITO', NOW(), 'via assinada anexada', ?)`, [tenant, idObra, operadorDe(req)]);
    }
    const [[r]]: any = await pool.execute(`${SELECT} WHERE d.id_documento = ?`, [Number(ins.insertId)]);
    return res.status(201).json({ ...formatar(r), avisos: nfse ? conferirNfse(nfse, obra) : [] });
  } catch (e) {
    gravados.forEach(g => apagarArquivoDaUrl(`/uploads/${g}`));
    return erro(res, e, 'Erro ao anexar o documento.');
  }
};

// PUT /documentos/:id { tipo, descricao }
export const salvarDocumento = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[atual]]: any = await pool.execute(`SELECT arquivo_xml FROM modulo_hidraulica_pocos_documentos WHERE id_documento = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!atual) throw new ErroObra('Documento não encontrado.', 404);
    const d = validarEdicaoDocumento(req.body, !!atual.arquivo_xml);
    await pool.execute(`UPDATE modulo_hidraulica_pocos_documentos SET tipo = ?, descricao = ?, operador = ? WHERE id_documento = ? AND tenant_id = ?`,
      [d.tipo, d.descricao, operadorDe(req), Number(req.params.id), tenant]);
    return res.json({ ok: true });
  } catch (e) { return erro(res, e, 'Erro ao salvar o documento.'); }
};

// DELETE /documentos/:id (apaga os arquivos também)
export const apagarDocumento = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const [[d]]: any = await pool.execute(`SELECT arquivo, arquivo_xml FROM modulo_hidraulica_pocos_documentos WHERE id_documento = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    if (!d) throw new ErroObra('Documento não encontrado.', 404);
    await pool.execute(`DELETE FROM modulo_hidraulica_pocos_documentos WHERE id_documento = ? AND tenant_id = ?`, [Number(req.params.id), tenant]);
    [d.arquivo, d.arquivo_xml].filter(Boolean).forEach((a: string) => apagarArquivoDaUrl(`/uploads/${a}`));
    return res.json({ ok: true });
  } catch (e) { return erro(res, e, 'Erro ao apagar o documento.'); }
};
