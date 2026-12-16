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
2. Fila de vendas: venda offline com código único (UUID) gravada no navegador, comprovante na hora, envio automático em
   ordem quando volta; coluna nova na tabela de vendas para não duplicar (script SQL para o dono aprovar). Fiado offline
   imprime as duas vias para assinar.
3. Caixa offline (sangria/suprimento na fila), cliente rápido offline e bloqueio do fechamento com fila pendente.
4. NFC-e em contingência (depende do certificado A1).

## Regras combinadas para a venda offline (etapa 2)
- Vale o preço que o cliente pagou; estoque pode ficar negativo (marca para conferir); a venda entra no caixa aberto
  na hora em que foi feita; o caixa não fecha com venda na fila.
- Só online: devolução, cancelamento, pedido faturado, Mercado Livre, relatórios.
