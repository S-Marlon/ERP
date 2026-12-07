// Fiscal: notas fiscais de saída das vendas (NFC-e/NF-e). Montado em /api/fiscal.
import express from 'express';
import notasSaidaRoutes from './saida/notasSaida.routes';
import { estadoCertificado } from './certificado/certificado.controller';

const router = express.Router();

router.get('/certificado', estadoCertificado);   // certificado A1 configurado? (Configurações › Certificado digital)
router.use(notasSaidaRoutes);

export default router;
