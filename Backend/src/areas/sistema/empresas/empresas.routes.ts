import { Router } from 'express';
import { criarAdm, criarEmpresa, listarEmpresas, salvarEmpresa } from './empresas.controller';
import { criarUsuario, definirSenhaUsuario, listarUsuarios, salvarAcessoCargo, salvarUsuario } from '../usuarios/usuarios.controller';

const router = Router();

router.get('/', listarEmpresas);
router.post('/', criarEmpresa);
router.put('/:id', salvarEmpresa);
router.post('/:id/adm', criarAdm);
// Usuários e cargos de qualquer empresa, pelo master (as mesmas regras de Configurações › Usuários)
router.get('/:empresa/usuarios', listarUsuarios);
router.post('/:empresa/usuarios', criarUsuario);
router.put('/:empresa/usuarios/cargos/:id/acesso', salvarAcessoCargo);
router.put('/:empresa/usuarios/:id', salvarUsuario);
router.put('/:empresa/usuarios/:id/senha', definirSenhaUsuario);

export default router;
