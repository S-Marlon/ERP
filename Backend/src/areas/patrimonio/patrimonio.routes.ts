import { Router } from 'express';
import {
  atualizarAtivo, criarAtivo, detalheAtivo, excluirAtivo, excluirAvaliacao, importarDoDeposito, novaAvaliacao, painelPatrimonio,
} from './patrimonio.controller';

// Patrimônio: bens da empresa e avaliações. Montado em /api/patrimonio.
const router = Router();

router.get('/', painelPatrimonio);
router.post('/ativos', criarAtivo);
router.get('/ativos/:id', detalheAtivo);
router.put('/ativos/:id', atualizarAtivo);
router.delete('/ativos/:id', excluirAtivo);
router.post('/ativos/:id/avaliacoes', novaAvaliacao);
router.delete('/avaliacoes/:id', excluirAvaliacao);
router.post('/importar-deposito', importarDoDeposito);

export default router;
