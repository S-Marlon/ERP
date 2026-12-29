import { Router } from 'express';
import { apagarLayoutInicio, lerLayoutInicio, salvarLayoutEmpresa, salvarLayoutInicio } from './inicio.controller';

const router = Router();

router.get('/layout', lerLayoutInicio);
router.put('/layout', salvarLayoutInicio);
router.put('/layout/empresa', salvarLayoutEmpresa);
router.delete('/layout', apagarLayoutInicio);

export default router;
