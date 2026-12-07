import { Router, Request, Response } from 'express';
import { atualizarCliente, getClientes, createCliente, historicoDoCliente, resumoParceiros } from './clientes/clientes.controller';
import {
  atualizarFornecedor,
  classificarFornecedor,
  detalheFornecedor,
  getFornecedores,
  obterOuCriarFornecedorPorCnpj,
  verificarFornecedorPorCnpj
} from './fornecedores/fornecedorController';

const router = Router();

router.get('/', (req: Request, res: Response) => {
  return res.json({ success: true, message: 'Módulo de Parceiros funcionando!' });
});

router.get('/resumo', resumoParceiros);                    // quantos clientes e fornecedores (painel de Parceiros)

// --- Clientes ---
router.get('/clientes', getClientes);
router.post('/clientes', createCliente);
router.put('/clientes/:id', atualizarCliente);
router.get('/clientes/:id/vendas', historicoDoCliente);   // vendas, orçamentos e notas do cliente

// --- Fornecedores (Centralizados em Parceiros) ---
router.get('/fornecedores/verificar', verificarFornecedorPorCnpj); // GET /api/parceiros/fornecedores/verificar?cnpj=...
router.get('/fornecedores', getFornecedores);                    // GET /api/parceiros/fornecedores
router.post('/fornecedores', obterOuCriarFornecedorPorCnpj);     // POST /api/parceiros/fornecedores
router.get('/fornecedores/:id', detalheFornecedor);               // cadastro + notas, contas a pagar e produtos
router.put('/fornecedores/:id', atualizarFornecedor);
router.put('/fornecedores/:id/classificacao', classificarFornecedor); // regular, ocasional ou e-commerce

export default router;