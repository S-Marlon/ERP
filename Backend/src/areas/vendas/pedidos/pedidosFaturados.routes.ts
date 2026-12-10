import { Router } from 'express';
import {
  atualizarParcelaPedido, atualizarPedidoFaturado, cancelarPedidoFaturado, criarPedidoFaturado, detalhePedidoFaturado, entregarPedido,
  faturarPedido, listarPedidosFaturados,
} from './pedidosFaturados.controller';
import { anexarAoPedido, apagarAnexoPedido, listarAnexosPedido } from './anexosPedido.controller';

// Pedidos faturados (venda para empresa, entrega depois). Montado em /api/vendas/pedidos-faturados
const router = Router();
router.get('/', listarPedidosFaturados);
router.post('/', criarPedidoFaturado);
router.get('/:id', detalhePedidoFaturado);
router.put('/:id', atualizarPedidoFaturado);
router.post('/:id/faturar', faturarPedido);
router.put('/:id/parcelas/:idTitulo', atualizarParcelaPedido);
router.post('/:id/entregar', entregarPedido);
router.post('/:id/cancelar', cancelarPedidoFaturado);
router.get('/:id/anexos', listarAnexosPedido);
router.post('/:id/anexos', anexarAoPedido);
router.delete('/:id/anexos/:idAnexo', apagarAnexoPedido);
export default router;
