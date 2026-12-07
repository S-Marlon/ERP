// GET /api/fiscal/certificado — se o backend tem certificado A1 utilizável (sem expor caminho nem senha).
import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { situacaoCertificado } from './certificado';

export const estadoCertificado = (_req: Request, res: Response) => {
  // caminho relativo ao diretório do backend (onde o .env fica)
  const existe = (c: string) => { try { return fs.statSync(path.resolve(process.cwd(), c)).isFile(); } catch { return false; } };
  return res.json(situacaoCertificado({ arquivo: process.env.FISCAL_CERTIFICADO_ARQUIVO, senha: process.env.FISCAL_CERTIFICADO_SENHA }, existe));
};
