import { Router } from 'express';
import { listarEmpresas } from './empresas.controller';

const router = Router();

router.get('/', listarEmpresas);

export default router;
