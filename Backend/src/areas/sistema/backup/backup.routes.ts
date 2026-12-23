import { Router } from 'express';
import { abrirPastaBackup, fazerBackup, situacaoBackup } from './backup.controller';

const router = Router();

router.get('/', situacaoBackup);
router.post('/', fazerBackup);
router.post('/abrir-pasta', abrirPastaBackup);

export default router;
