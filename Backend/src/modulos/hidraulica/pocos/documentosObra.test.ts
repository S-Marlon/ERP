import assert from 'assert';
import { textoDoXml, validarDocumento, validarEdicaoDocumento } from './documentosObra';

const teste = (nome: string, fn: () => void) => { fn(); console.log(`${nome}: ok`); };
const pdf = { nome: 'nota.pdf', conteudo: 'data:application/pdf;base64,JVBERi0=' };
const xml = { nome: 'nota.xml', conteudo: 'data:application/xml;base64,PD94bWw/Pg==' };

teste('documentos da obra: o que pode anexar', () => {
  const n = validarDocumento({ tipo: 'nfse', descricao: '  NF   212 ', arquivo: pdf, xml });
  assert.deepStrictEqual([n.tipo, n.descricao, !!n.arquivo, !!n.xml], ['NFSE', 'NF 212', true, true]);
  assert.strictEqual(validarDocumento({ tipo: 'NFSE', xml }).arquivo, null, 'NFS-e só com o XML');
  assert.strictEqual(validarDocumento({ tipo: 'CONTRATO', arquivo: pdf }).tipo, 'CONTRATO');
  assert.strictEqual(validarDocumento({ arquivo: pdf }).tipo, 'OUTRO', 'sem tipo: outro');
  assert.throws(() => validarDocumento({ tipo: 'CONTRATO', arquivo: pdf, xml }), /XML só vai na NFS-e/);
  assert.throws(() => validarDocumento({ tipo: 'NFSE' }), /PDF e\/ou o XML/);
  assert.throws(() => validarDocumento({ tipo: 'COMPROVANTE', arquivo: { nome: 'x', conteudo: '' } }), /Escolha o arquivo/);
  assert.throws(() => validarDocumento({ tipo: 'BOLETO', arquivo: pdf }), /Tipo de documento/);
  assert.deepStrictEqual(validarEdicaoDocumento({ tipo: 'art', descricao: 'ART 123' }, false), { tipo: 'ART', descricao: 'ART 123' });
  assert.throws(() => validarEdicaoDocumento({ tipo: 'OUTRO' }, true), /é uma NFS-e/);
});

teste('documentos da obra: texto do XML (UTF-8 ou ISO-8859-1)', () => {
  const utf8 = '<?xml version="1.0" encoding="UTF-8"?><xNome>Perfuração</xNome>';
  assert.strictEqual(textoDoXml(`data:text/xml;base64,${Buffer.from(`﻿${utf8}`, 'utf8').toString('base64')}`), utf8);
  const latin = '<?xml version="1.0" encoding="ISO-8859-1"?><xNome>Perfuração</xNome>';
  assert.strictEqual(textoDoXml(Buffer.from(latin, 'latin1').toString('base64')), latin);
});
