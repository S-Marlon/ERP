import { Router } from 'express';
import {
  contaDoCliente, estornarRecebimento, listarBaixas, listarTitulos, receberDaConta, receberTitulo, resumoReceber, salvarBoleto, salvarCredito, situacaoCliente,
} from './receber.controller';

// Contas a receber no modelo novo. Montado em /api/financeiro/receber
const router = Router();

router.get('/', listarTitulos);
router.get('/resumo', resumoReceber);
router.get('/clientes/:idCliente', situacaoCliente);
router.put('/clientes/:idCliente/credito', salvarCredito);
router.get('/clientes/:idCliente/conta', contaDoCliente);
router.post('/clientes/:idCliente/receber', receberDaConta);
router.post('/baixas/:idBaixa/estornar', estornarRecebimento);
router.put('/:idTitulo/boleto', salvarBoleto);
router.get('/:idTitulo/baixas', listarBaixas);
router.post('/:idTitulo/baixas', receberTitulo);

export default router;
