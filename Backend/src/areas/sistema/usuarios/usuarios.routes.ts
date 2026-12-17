import { Router } from 'express';
import { criarUsuario, listarUsuarios, marcarUsoUsuario, salvarUsuario } from './usuarios.controller';

const router = Router();

router.get('/', listarUsuarios);
router.post('/', criarUsuario);
router.put('/:id', salvarUsuario);
router.post('/:id/uso', marcarUsoUsuario);

export default router;
