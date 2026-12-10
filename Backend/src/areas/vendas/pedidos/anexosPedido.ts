// Documentos anexados a pedidos/vendas (vendas_pedidos_anexos): tipos, validação do envio e leitura do XML da NF-e
// (número, série, chave, emissão, valor e destinatário) para preencher e conferir o faturamento. Sem banco.
import { ErroPedido } from './pedidosFaturados';

export const TIPOS_ANEXO = ['NFE_PDF', 'NFE_XML', 'PEDIDO_CLIENTE', 'COMPROVANTE', 'CANHOTO', 'OUTRO'] as const;
export type TipoAnexo = typeof TIPOS_ANEXO[number];

export interface NovoAnexo { tipo: TipoAnexo; nome: string; conteudo: string; observacao: string | null }

/** Corpo do POST: { tipo, arquivo: { nome, conteudo (data URL) }, observacao? }. XML da NF-e só no tipo NFE_XML. */
export const validarAnexo = (corpo: any): NovoAnexo => {
  const tipo = String(corpo?.tipo || 'OUTRO').toUpperCase() as TipoAnexo;
  if (!TIPOS_ANEXO.includes(tipo)) throw new ErroPedido(`Tipo de documento inválido: ${corpo?.tipo}.`);
  const nome = String(corpo?.arquivo?.nome || '').trim();
  const conteudo = String(corpo?.arquivo?.conteudo || '');
  if (!nome || !conteudo) throw new ErroPedido('Escolha o arquivo.');
  const ehXml = /\.xml$/i.test(nome) || /^data:(application|text)\/xml/i.test(conteudo);
  if (ehXml && tipo !== 'NFE_XML') throw new ErroPedido('Arquivo XML: escolha o tipo "XML da NF-e".');
  if (!ehXml && tipo === 'NFE_XML') throw new ErroPedido('O tipo "XML da NF-e" pede o arquivo .xml da nota.');
  return { tipo, nome: nome.slice(0, 150), conteudo, observacao: String(corpo?.observacao ?? '').trim().slice(0, 255) || null };
};

/** Texto de um data URL/base64 (o XML vem do navegador como data URL). */
export const textoDoConteudo = (conteudo: string) => {
  const m = /^data:[^;]*;base64,(.*)$/s.exec(conteudo);
  return m ? Buffer.from(m[1], 'base64').toString('utf8') : conteudo;
};

export interface DadosNfe {
  numero: number; serie: number; chave: string | null; emitidaEm: string | null; valor: number | null;
  destinatarioDocumento: string | null; destinatarioNome: string | null; modelo: string | null;
}

const tag = (xml: string, nome: string, dentro?: string) => {
  const base = dentro ? (new RegExp(`<(?:\\w+:)?${dentro}[\\s>][\\s\\S]*?</(?:\\w+:)?${dentro}>`).exec(xml)?.[0] ?? '') : xml;
  return new RegExp(`<(?:\\w+:)?${nome}>([^<]*)</(?:\\w+:)?${nome}>`).exec(base)?.[1]?.trim() ?? null;
};

/** Lê a NF-e (nfeProc ou NFe solta). XML que não é NF-e volta com o motivo. */
export const lerNfeXml = (xml: string): DadosNfe => {
  if (!/<(?:\w+:)?infNFe[\s>]/.test(xml)) throw new ErroPedido('Este XML não é de uma NF-e (não tem infNFe).');
  const numero = Number(tag(xml, 'nNF', 'ide'));
  if (!(numero > 0)) throw new ErroPedido('Não achei o número da nota (nNF) no XML.');
  const chave = tag(xml, 'chNFe') || /<(?:\w+:)?infNFe[^>]*Id="NFe(\d{44})"/.exec(xml)?.[1] || null;
  const emissao = tag(xml, 'dhEmi', 'ide') || tag(xml, 'dEmi', 'ide');
  const valor = Number(tag(xml, 'vNF', 'ICMSTot'));
  return {
    numero, serie: Number(tag(xml, 'serie', 'ide')) || 0, chave: chave && /^\d{44}$/.test(chave) ? chave : null,
    emitidaEm: emissao && /^\d{4}-\d{2}-\d{2}/.test(emissao) ? emissao.slice(0, 10) : null,
    valor: Number.isFinite(valor) && valor > 0 ? valor : null,
    destinatarioDocumento: tag(xml, 'CNPJ', 'dest') || tag(xml, 'CPF', 'dest'), destinatarioNome: tag(xml, 'xNome', 'dest'),
    modelo: tag(xml, 'mod', 'ide'),
  };
};

/** Avisos ao comparar a nota com o pedido (não impedem anexar). */
export const conferirNfe = (nfe: DadosNfe, pedido: { total: number; documentoCliente: string | null }) => {
  const avisos: string[] = [];
  if (nfe.modelo && nfe.modelo !== '55') avisos.push(`A nota é modelo ${nfe.modelo}, não NF-e (55).`);
  if (nfe.valor !== null && Math.abs(nfe.valor - pedido.total) > 0.009) {
    avisos.push(`Valor da nota (R$ ${nfe.valor.toFixed(2).replace('.', ',')}) diferente do pedido (R$ ${pedido.total.toFixed(2).replace('.', ',')}).`);
  }
  const doc = String(pedido.documentoCliente || '').replace(/\D/g, '');
  if (doc && nfe.destinatarioDocumento && doc !== nfe.destinatarioDocumento.replace(/\D/g, '')) {
    avisos.push(`O destinatário da nota (${nfe.destinatarioNome || nfe.destinatarioDocumento}) não é o cliente do pedido.`);
  }
  return avisos;
};
