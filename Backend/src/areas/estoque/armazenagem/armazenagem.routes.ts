import { Router } from 'express';
import {
  atualizarMovel, criarMovel, detalheMovel, excluirGaveta, excluirMovel, listarModelos, montarMovel, painelArmazenagem, salvarGaveta, salvarModelos, salvarRecipiente,
} from './armazenagem.controller';

// Armazenagem dos terminais e adaptadores (móveis, gavetas e montagem pela regra). Montado em /api/estoque/armazenagem.
const router = Router();

router.get('/', painelArmazenagem);
router.post('/moveis', criarMovel);
router.get('/moveis/:id', detalheMovel);
router.put('/moveis/:id', atualizarMovel);
router.delete('/moveis/:id', excluirMovel);
router.post('/moveis/:id/montar', montarMovel);
router.put('/moveis/:id/gaveta', salvarGaveta);
router.delete('/gavetas/:id', excluirGaveta);
// ordem dos modelos de adaptador de cada linha (estante e prateleira da linha arrumam modelo por modelo nela)
router.get('/modelos', listarModelos);
router.put('/modelos', salvarModelos);
router.post('/recipientes', salvarRecipiente);
router.put('/recipientes/:id', salvarRecipiente);

export default router;
