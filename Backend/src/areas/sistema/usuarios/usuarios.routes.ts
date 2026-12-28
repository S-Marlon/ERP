import { Router } from 'express';
import { conferirSenhaUsuario, criarUsuario, definirSenhaUsuario, listarUsuarios, marcarUsoUsuario, salvarAcessoCargo, salvarUsuario } from './usuarios.controller';

const router = Router();

router.get('/', listarUsuarios);
router.post('/', criarUsuario);
router.put('/cargos/:id/acesso', salvarAcessoCargo);
router.put('/:id', salvarUsuario);
router.post('/:id/uso', marcarUsoUsuario);
router.put('/:id/senha', definirSenhaUsuario);
router.post('/:id/conferir-senha', conferirSenhaUsuario);

export default router;
