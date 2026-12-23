import { Router } from 'express';
import { criarAdm, criarEmpresa, listarEmpresas, salvarEmpresa } from './empresas.controller';

const router = Router();

router.get('/', listarEmpresas);
router.post('/', criarEmpresa);
router.put('/:id', salvarEmpresa);
router.post('/:id/adm', criarAdm);

export default router;
