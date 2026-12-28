import { Router } from 'express';
import {
  atualizarParceiro, buscarItens, contaDoParceiro, prestacaoDeContas, criarParceiro, estornarAcerto, posicaoPorDono, registrarAcerto, definirDonoLinha, devolverAoParceiro, estoqueDoParceiro, listarLinhas,
  listarParceiros, listarTrocas, receberMercadoria, registrarTroca, trocaSugerida,
} from './consignacao.controller';
import { ajustarEstoqueParceiro, auditoriaDoParceiro, auditoriaParceiroNaLoja, meusProdutos, prestacaoDoParceiro, salvarPrecosParceiro } from './portal.controller';

// Consignação: mercadoria do parceiro na nossa prateleira. Montado em /api/estoque/consignacao.
const router = Router();

router.get('/parceiros', listarParceiros);
router.post('/parceiros', criarParceiro);
router.put('/parceiros/:id', atualizarParceiro);
router.get('/linhas', listarLinhas);
router.put('/linhas/:idCategoria', definirDonoLinha);
router.get('/itens', buscarItens);
router.get('/parceiros/:id/estoque', estoqueDoParceiro);
router.post('/parceiros/:id/recebimentos', receberMercadoria);
router.post('/parceiros/:id/retornos', devolverAoParceiro);
router.get('/parceiros/:id/troca-sugerida', trocaSugerida);
router.get('/parceiros/:id/trocas', listarTrocas);
router.post('/parceiros/:id/trocas', registrarTroca);
router.get('/parceiros/:id/conta', contaDoParceiro);
router.post('/parceiros/:id/acertos', registrarAcerto);
router.put('/acertos/:idAcerto/estornar', estornarAcerto);
router.get('/posicao', posicaoPorDono);
router.get('/parceiros/:id/prestacao', prestacaoDeContas);
router.get('/parceiros/:id/auditoria', auditoriaParceiroNaLoja);

// Acesso do parceiro (usuário ligado a um parceiro): só os produtos dele
router.get('/portal', meusProdutos);
router.post('/portal/precos', salvarPrecosParceiro);
router.post('/portal/ajustes', ajustarEstoqueParceiro);
router.get('/portal/auditoria', auditoriaDoParceiro);
router.get('/portal/prestacao', prestacaoDoParceiro);

export default router;
