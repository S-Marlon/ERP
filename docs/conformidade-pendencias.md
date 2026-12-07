# Pendências de conformidade das telas

Gerado por `npx tsx scripts/conformidade/verificar.ts --relatorio` (Front/App). Checklist: `docs/conformidade-telas.md`. Exceções: `Front/App/scripts/conformidade/excecoes.json`.

272 telas verificadas · 45 com pendência · 1 exceção(ões) registrada(s)

| Regra | Telas | Ocorrências |
|---|---|---|
| ARQUIVO_ARRASTAR — Envio de arquivo aceita arrastar e soltar | 14 | 14 |
| CAMPO_DO_KIT — Número, dinheiro e quantidade com o kit de formulários | 1 | 4 |
| ANTD6 — Propriedades do antd 6 (sem as antigas) | 30 | 86 |
| NAVEGAR_SEM_RECARREGAR — Links internos sem recarregar a página | 1 | 1 |
| CONFIRMACAO_DO_SISTEMA — Confirmações e avisos no padrão do sistema | 5 | 5 |
| SEM_CONSOLE_LOG — Sem console.log esquecido | 1 | 1 |
| ENDERECO_DO_BACKEND — Endereço do backend só pelo config | 0 | 0 |
| SEM_DADOS_DE_EXEMPLO — Sem dados de exemplo fixos | 0 | 0 |

## Por tela

- `src/areas/catalogo/familias/FamilyManager.tsx`: ANTD6 (3), CONFIRMACAO_DO_SISTEMA (1)
- `src/areas/catalogo/marcas/MarcasPage.tsx`: ARQUIVO_ARRASTAR (1), ANTD6 (3)
- `src/areas/clientes/Pedidos.tsx`: ARQUIVO_ARRASTAR (1), ANTD6 (5)
- `src/areas/compras/ListaComprasExport.tsx`: ARQUIVO_ARRASTAR (1), ANTD6 (2)
- `src/areas/parceiros/Clientes.tsx`: ANTD6 (13), CONFIRMACAO_DO_SISTEMA (1)
- `src/areas/parceiros/FuncionariosPage.tsx`: ANTD6 (9), NAVEGAR_SEM_RECARREGAR (1)
- `src/areas/vendas/vendasDoDia/VendasDoDia.tsx`: ANTD6 (1), CONFIRMACAO_DO_SISTEMA (1)
- `src/areas/catalogo/atributos/GlobalAttributeManager.tsx`: CONFIRMACAO_DO_SISTEMA (1)
- `src/areas/catalogo/familias/components/ModalVinculoAtributos.tsx`: ANTD6 (1)
- `src/areas/catalogo/familias/FamiliaIdentidadeCard.tsx`: ANTD6 (1)
- `src/areas/catalogo/familias/FamilyManagementPanel.tsx`: ANTD6 (1)
- `src/areas/catalogo/familias/ListaFamiliasAtivas.tsx`: CONFIRMACAO_DO_SISTEMA (1)
- `src/areas/catalogo/imagens/editor/EditorImagemModal.tsx`: ARQUIVO_ARRASTAR (1)
- `src/areas/catalogo/pendencias/PendenciasPim.tsx`: ANTD6 (1)
- `src/areas/catalogo/precos/ProductCommercialSalesConfig.tsx`: ANTD6 (1)
- `src/areas/catalogo/precos/ProductPricingModule.tsx`: ANTD6 (1)
- `src/areas/catalogo/skus/AnexosCard.tsx`: ANTD6 (1)
- `src/areas/catalogo/skus/FichaTecnicaCard.tsx`: ANTD6 (2)
- `src/areas/catalogo/skus/ProductDetailsDrawer.tsx`: ANTD6 (8)
- `src/areas/compras/EmissaoFaturado.tsx`: ANTD6 (2)
- `src/areas/compras/entradaNf/itens/ItemsConference.tsx`: ANTD6 (2)
- `src/areas/compras/entradaNf/itens/ModaisLote.tsx`: ANTD6 (2)
- `src/areas/compras/entradaNf/itens/ProductMappingModal.tsx`: ANTD6 (1)
- `src/areas/compras/entradaNf/nfeCards/NfeCards.tsx`: ANTD6 (3)
- `src/areas/compras/entradaNf/RevisaoFinalModal.tsx`: ANTD6 (1)
- `src/areas/compras/entradaNf/StockEntryForm.tsx`: ANTD6 (2)
- `src/areas/compras/entradaNf/StockEntryHeader.tsx`: ANTD6 (1)
- `src/areas/compras/entradaNf/SupplierModal.tsx`: ANTD6 (3)
- `src/areas/compras/entradaNf/xml/LeitorXML.tsx`: ARQUIVO_ARRASTAR (1)
- `src/areas/estoque/relatorios/Relatorios.tsx`: ANTD6 (3)
- `src/areas/estoque/saldo/SaldoEstoque.tsx`: ANTD6 (4)
- `src/areas/financeiro/ModalNovoPedido.tsx`: SEM_CONSOLE_LOG (1)
- `src/areas/financeiro/VendasFaturamento.tsx`: ANTD6 (6)
- `src/areas/parceiros/ParceirosDashboard.tsx`: ANTD6 (2)
- `src/areas/vendas/resultado/ResultadoPedidoModal.tsx`: ANTD6 (1)
- `src/modulos/ecommerce/mercadolivre/editor/AbaItens.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/ecommerce/mercadolivre/GeradorMedidasModal.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/ConfigPocos.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/ConjuntoPoco.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/DocumentosObra.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/MonitoramentoPocos.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/ProcessoObra.tsx`: ARQUIVO_ARRASTAR (1)
- `src/modulos/hidraulica/pocos/RelatorioPocoPage.tsx`: ARQUIVO_ARRASTAR (1)
- `src/shared/components/EnviarFotoPopover.tsx`: ARQUIVO_ARRASTAR (1)
- `src/shared/formularios/CamposNumero.tsx`: CAMPO_DO_KIT (4)
