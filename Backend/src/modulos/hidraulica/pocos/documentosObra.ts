// Documentos da obra de poço (NFS-e com PDF e XML, contrato assinado, comprovantes, ART): regras puras do que pode ser
// anexado e da leitura do texto do XML. O banco fica em documentosObra.controller.ts; a nota em nfse.ts.
import { ErroObra } from './obras';

export const TIPOS_DOCUMENTO = ['NFSE', 'CONTRATO', 'AUTORIZACAO', 'COMPROVANTE', 'ART', 'OUTRO'] as const;
export type TipoDocumento = typeof TIPOS_DOCUMENTO[number];

export interface ArquivoEnviado { nome: string; conteudo: string }
export interface DocumentoPedido { tipo: TipoDocumento; descricao: string | null; arquivo: ArquivoEnviado | null; xml: ArquivoEnviado | null }

const lerArquivo = (v: any): ArquivoEnviado | null =>
  v && typeof v === 'object' && String(v.conteudo || '').length ? { nome: String(v.nome || 'arquivo').slice(0, 120), conteudo: String(v.conteudo) } : null;

/** O que chegou para anexar: tipo conhecido, ao menos um arquivo; XML só na NFS-e. */
export const validarDocumento = (b: any): DocumentoPedido => {
  const tipo = String(b?.tipo || 'OUTRO').toUpperCase() as TipoDocumento;
  if (!TIPOS_DOCUMENTO.includes(tipo)) throw new ErroObra('Tipo de documento: NFS-e, contrato, comprovante, ART ou outro.');
  const arquivo = lerArquivo(b?.arquivo);
  const xml = lerArquivo(b?.xml);
  if (xml && tipo !== 'NFSE') throw new ErroObra('O XML só vai na NFS-e.');
  if (!arquivo && !xml) throw new ErroObra(tipo === 'NFSE' ? 'Envie o PDF e/ou o XML da nota.' : 'Escolha o arquivo (PDF ou foto).');
  return { tipo, descricao: String(b?.descricao ?? '').replace(/\s+/g, ' ').trim().slice(0, 150) || null, arquivo, xml };
};

/** Edição: só o tipo e a descrição (o arquivo, para trocar, apaga e anexa de novo). */
export const validarEdicaoDocumento = (b: any, temXml: boolean) => {
  const tipo = String(b?.tipo || '').toUpperCase() as TipoDocumento;
  if (!TIPOS_DOCUMENTO.includes(tipo)) throw new ErroObra('Tipo de documento: NFS-e, contrato, comprovante, ART ou outro.');
  if (temXml && tipo !== 'NFSE') throw new ErroObra('Documento com o XML da nota é uma NFS-e.');
  return { tipo, descricao: String(b?.descricao ?? '').replace(/\s+/g, ' ').trim().slice(0, 150) || null };
};

/** Texto do XML (data URL ou base64): UTF-8, ou ISO-8859-1 quando o próprio XML declara (algumas prefeituras). */
export const textoDoXml = (conteudo: string) => {
  const m = /^data:[^;]*;base64,(.*)$/s.exec(conteudo);
  const dados = Buffer.from(m ? m[1] : conteudo, 'base64');
  const inicio = dados.subarray(0, 200).toString('latin1');
  return /encoding=["']\s*(iso-8859-1|latin-?1|windows-1252)/i.test(inicio) ? dados.toString('latin1') : dados.toString('utf8').replace(/^﻿/, '');
};
