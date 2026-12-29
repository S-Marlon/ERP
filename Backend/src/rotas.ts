import express from 'express';
import fiscalRoutes from './areas/fiscal/fiscal.routes';
import financeiroRoutes from './areas/financeiro/resumo.routes';
import catalogoRoutes from './areas/catalogo/catalogo.routes';
import parceirosRoutes from './areas/parceiros/parceiros.routes';
import comprasRoutes from './areas/compras/compras.routes'
import vendasRoutes from './areas/vendas/vendas.routes';
import inicioRoutes from './areas/inicio/inicio.routes';
import estoqueItensRoutes from './areas/estoque/estoqueItens.routes';
import consignacaoRoutes from './areas/estoque/consignacao/consignacao.routes';
import usuariosRoutes from './areas/sistema/usuarios/usuarios.routes';
import backupRoutes from './areas/sistema/backup/backup.routes';
import empresasRoutes from './areas/sistema/empresas/empresas.routes';
import inicioLayoutRoutes from './areas/sistema/inicio/inicio.routes';
import armazenagemRoutes from './areas/estoque/armazenagem/armazenagem.routes';
import patrimonioRoutes from './areas/patrimonio/patrimonio.routes';
import receberRoutes from './areas/financeiro/receber/receber.routes';
import pagarRoutes from './areas/financeiro/pagar/pagar.routes';
import reservasRoutes from './areas/financeiro/reservas/reservas.routes';
import { painelFinanceiro } from './areas/financeiro/painel/painelFinanceiro.controller';
import categoriasFinanceiroRoutes from './areas/financeiro/categorias.routes';
import { resultadoDosMeses } from './areas/financeiro/resultado/resultadoMes.controller';
// Módulos plugáveis (cada um liga/desliga por loja em sistema_modulos)
import modulosRoutes from './modulos/registro';
import { Router, Request, Response } from 'express';
import pool from './infra/db';
import { travaDoParceiro } from './areas/sistema/usuarios/travaDoParceiro';


const router = express.Router();

// Usuário de parceiro de consignação: só o acesso dele (Meus produtos); o resto da loja fica fechado (acessoDoParceiro.ts)
router.use(travaDoParceiro);

// Saúde: o PDV pergunta a cada pouco se o servidor alcança o banco (remoto); sem banco, ele entra no modo offline.
router.get('/saude', async (_req: Request, res: Response) => {
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, falha) => setTimeout(() => falha(new Error('O banco não respondeu.')), 4000)),
    ]);
    return res.json({ ok: true, banco: true });
  } catch {
    return res.status(503).json({ ok: false, banco: false, error: 'Sem conexão com o banco de dados.' });
  }
});

router.get('/', (req: Request, res: Response) => {
  return res.json({ success: true, message: 'Teste isolado de parceiros funcionando!' });
});

// Estoque (modelo novo: saldos, movimentos, ajustes)
// Consignação: mercadoria do parceiro na nossa prateleira (dono de cada saldo)
router.use('/estoque/consignacao', consignacaoRoutes);
router.use('/estoque/armazenagem', armazenagemRoutes);
router.use('/patrimonio', patrimonioRoutes);
router.use('/estoque', estoqueItensRoutes);
router.use('/fiscal', fiscalRoutes);
// Contas a receber no modelo novo antes das rotas legadas do financeiro
router.use('/financeiro/receber', receberRoutes);
router.use('/financeiro/pagar', pagarRoutes);
router.use('/financeiro/reservas', reservasRoutes);
router.get('/financeiro/painel', painelFinanceiro);
router.get('/financeiro/resultado', resultadoDosMeses);
router.use('/financeiro/categorias', categoriasFinanceiroRoutes);
router.use('/financeiro', financeiroRoutes);
router.use('/catalogo', catalogoRoutes);
router.use('/parceiros', parceirosRoutes); // Adicione esta linha para incluir as rotas de parceiros
router.use('/compras' , comprasRoutes)
// PDV e vendas no modelo novo (itens_core)
router.use('/vendas', vendasRoutes);
router.use('/inicio', inicioRoutes);
router.use('/sistema/usuarios', usuariosRoutes);
router.use('/sistema/backup', backupRoutes);
router.use('/sistema/empresas', empresasRoutes);
router.use('/sistema/inicio', inicioLayoutRoutes);
// /sistema/modulos e /modulos/<area>/<assunto>
router.use(modulosRoutes);

export default router;
