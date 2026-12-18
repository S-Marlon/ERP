# PDV offline (modo de contingência)

Objetivo (dono, 2026-12-16): quando cair a internet (o banco é remoto, na HostGator) ou o backend, a venda no balcão
não para. O sistema cai pouco; é só para manter a operação.

## Cenário da loja
- Dois computadores vendem: o do escritório e o da frente de balcão. O front roda local nos dois.
- Formas que precisam funcionar offline: dinheiro, cartão (maquininha) e Pix. Fiado também, mas imprime **duas vias**
  da lista de itens com espaço para assinatura (uma fica com o cliente, outra guardada na loja).
- NFC-e só online por enquanto; contingência offline (tpEmis 9, transmitir em 24 h) depois do certificado A1.

## Como funciona
O PDV guarda no navegador (IndexedDB `erp-pdv`) uma cópia do que precisa para vender e, sem conexão, usa a cópia.
Cada computador tem a sua cópia e a sua fila.

## Etapas
1. **Feita (2026-12-16):** `GET /api/saude` (o servidor alcança o banco? 503 se não), `GET /api/vendas/pdv/pacote-offline`
   (itens no formato do detalhe com unidades e faixas + texto da busca + clientes + categorias, ~1,1 MB), vigia a cada
   20 s (`offline/conexaoStore.ts`), cópia baixada ao abrir o PDV e quando passa de 10 min, faixa "modo offline" e busca
   de itens, detalhe, clientes, marcas e categorias na cópia (`offline/buscaOffline.ts`, com teste).
2. **Feita (2026-12-16):** fila de vendas. Sem conexão (ou quando o envio cai), a venda vai para a fila do navegador
   (`offline/filaStore.ts`, regras puras em `offline/filaVendas.ts`) com código UUID, hora e operador, e o preço que o
   cliente pagou em cada linha. Comprovante sai na hora com o número OFF-XXXXXXXX; fiado imprime duas vias com os itens
   e espaço para assinar. A cada verificação com o servidor respondendo, a fila sobe em ordem (`POST /pdv/vendas` com
   `offline: { codigo, feitaEm }`). Colunas novas em `vendas_pedidos` (script rodado pelo dono em 2026-12-16):
   `codigo_offline` (único por loja: envio repetido devolve a mesma venda), `feita_em` (hora real) e `conferir_offline`.
   O servidor não recusa o que a venda online recusaria (estoque, limite do fiado, desconto sem senha, abaixo do custo):
   grava e anota em `conferir_offline` (regras em `pdv/vendaOffline.ts`). Recusa de verdade (ex.: caixa fechado) fica na
   fila com o erro; a faixa do PDV mostra a fila, o que subiu e o que conferir. O caixa não fecha com venda na fila
   deste computador. Sinal (adiantamento) não vale offline.
3. **Feita (2026-12-18).** Cliente rápido offline: fica só neste computador (id negativo) e sobe junto com a venda;
   o mesmo telefone não duplica. Sangria/suprimento offline: entram na mesma fila das vendas e sobem para o caixa aberto
   com `codigo_offline`/`feita_em`/`conferir_offline` em `vendas_caixas_movimentos` (envio repetido não lança de novo);
   sem motivo ou acima do dinheiro esperado não é recusado, fica anotado para conferir.
4. NFC-e em contingência (depende do certificado A1).

## Regras combinadas para a venda offline (etapa 2)
- Vale o preço que o cliente pagou; estoque pode ficar negativo (marca para conferir); a venda entra no caixa aberto
  na hora em que foi feita; o caixa não fecha com venda na fila.
- Só online: devolução, cancelamento, pedido faturado, Mercado Livre, relatórios.
