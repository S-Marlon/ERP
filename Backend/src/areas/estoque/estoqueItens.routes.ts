import { Router } from 'express';
import { lancarAjustes, listarMovimentos, listarSaldos, salvarParametros, transferirEstoque } from './estoqueItens.controller';
import { etiquetasDesatualizadas, registrarImpressas } from './etiquetas/etiquetasGondola.controller';
import {
  atualizarArea, cancelarLista, criarArea, detalheLista, excluirArea, gerarLista, gerarListaPorFiltro, lancarLista, listarListas, painelInventario, pedirConferencia,
  previaFiltro,
  retirarPedidoConferencia, salvarConfig,
} from './inventario/inventario.controller';
import { curvaAbcItens, ondeFocarRelatorio } from './curvaAbc/curvaAbc.controller';
import { gravarDecisaoCompra, marcarAtributoEquivalencia, relatorioEquivalencias } from './curvaAbc/equivalencias.controller';

// Estoque no modelo novo (itens_core). Montado em /api/estoque, antes das rotas legadas.
const router = Router();

router.get('/saldos', listarSaldos);
router.get('/movimentos', listarMovimentos);
router.post('/ajustes', lancarAjustes);
router.put('/itens/:idItem/parametros', salvarParametros);
router.post('/transferencias', transferirEstoque);
// Etiquetas de gôndola: última etiqueta impressa e as que ficaram com preço antigo
router.post('/etiquetas/impressas', registrarImpressas);
router.get('/etiquetas/desatualizadas', etiquetasDesatualizadas);

// Curva ABC: venda, lucro e estoque parado por item, XYZ, parados e novos
router.get('/curva-abc', curvaAbcItens);
router.get('/curva-abc/onde-focar', ondeFocarRelatorio);
// Marcas e equivalentes: quem vende e quem trava entre itens que servem para a mesma coisa; decisão de compra do item
router.get('/equivalencias', relatorioEquivalencias);
router.put('/equivalencias/atributos/:id', marcarAtributoEquivalencia);
router.put('/itens/:idItem/decisao-compra', gravarDecisaoCompra);

// Inventário rotativo: lista do dia por área, folha impressa, lançamento da contagem
router.get('/inventario', painelInventario);
router.post('/inventario/listas', gerarLista);
router.get('/inventario/filtro', previaFiltro);
router.post('/inventario/listas/filtro', gerarListaPorFiltro);
router.get('/inventario/listas', listarListas);
router.get('/inventario/listas/:id', detalheLista);
router.post('/inventario/listas/:id/lancar', lancarLista);
router.post('/inventario/listas/:id/cancelar', cancelarLista);
router.post('/inventario/pedidos', pedirConferencia);
router.delete('/inventario/pedidos/:idItem', retirarPedidoConferencia);
router.put('/inventario/config', salvarConfig);
router.post('/inventario/areas', criarArea);
router.put('/inventario/areas/:id', atualizarArea);
router.delete('/inventario/areas/:id', excluirArea);

export default router;
