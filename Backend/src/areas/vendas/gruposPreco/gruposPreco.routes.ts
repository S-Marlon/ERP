// Preço profissional (grupos de preço). Montado em /api/vendas/grupos-preco
import { Router } from 'express';
import {
  clientesDoGrupo, definirGrupoDoCliente, excluirGrupo, grupoAtualDoCliente, grupoDoClienteParaPdv, listarGrupos, opcoesGrupos, salvarGrupo,
} from './gruposPreco.controller';

const router = Router();

router.get('/', listarGrupos);
router.get('/opcoes', opcoesGrupos);
router.get('/cliente/:idCliente', grupoDoClienteParaPdv);
router.get('/clientes/:idPessoa', grupoAtualDoCliente);
router.put('/clientes/:idPessoa', definirGrupoDoCliente);
router.post('/', salvarGrupo);
router.put('/:id', salvarGrupo);
router.delete('/:id', excluirGrupo);
router.get('/:id/clientes', clientesDoGrupo);

export default router;
