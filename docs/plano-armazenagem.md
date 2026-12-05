# Armazenagem (Estoque › Armazenagem) — plano

Combinado com o dono em 2026-12-05. Começa pelos **terminais e adaptadores hidráulicos** (inclui os de carro e de
lavadora); o resto da loja continua com o texto livre `estoque_saldos_itens.localizacao`.

## Regras de arrumação (decididas)
- **Terminal prensável vai em prateleira**, com gavetinhas empilháveis (torres de níveis que se tiram e põem). Cada
  prateleira é **exclusiva de uma rosca** (JIC, BSP, NPT, ORFS…): o sistema recusa item de outra rosca.
- **Estante de bins** (EF82, painel Vonder) fica com os **adaptadores** e pode misturar, desde que coerente: estante por
  rosca, recebe tudo que tem aquela rosca de um lado (ex.: JIC×JIC, ORB×JIC, JIC×NPT, tees e cotovelos JIC).
- **Linha = medida dash** (−4, −6, −8…), crescendo de cima para baixo. Terminal: dash da mangueira; adaptador: dash da
  rosca do móvel (na redução, o lado maior). O nível −6 é o mesmo em todo móvel (mangueira 3/8" = JIC 9/16").
- **Colunas numa ordem fixa** guardada no móvel:
  - terminais: macho, fêmea reta, fêmea 45°, fêmea 90° (BSP acrescenta 90° compacta);
  - adaptadores: reto, redução, cotovelo 90°, cotovelo 45°, tee, tampão.
- **Vaga reservada**: gaveta guardada para item que ainda não está no cadastro (ex.: "NPT M/M 2 × 1.1/2 — a comprar").
  Aparece tracejada no mapa e na lista "Vagas a preencher"; quando o item for cadastrado, o sistema encaixa pela rosca,
  dash e forma.
- **O que não cabe** vai para um móvel do tipo ANEXO da mesma rosca (caixa no chão, na parede), com endereço oficial.
- Medidas da peça são opcionais: servem só para avisar que não cabe; dá para informar direto a capacidade da gaveta.
- Móvel PLANEJADO serve para simular antes de comprar (ex.: a EF82: 3 linhas de 15 gavetas nº 3, 3 de 10 nº 5, 1 de 7 nº 7).

## Estrutura
- `estoque_armazenagem_recipientes`: modelos de gaveta/bin.
- `estoque_armazenagem_moveis`: prateleira, estante ou anexo, com rosca, conteúdo, exclusividade e ordem das formas.
- `estoque_armazenagem_posicoes`: cada gaveta (linha, coluna, andar da pilha) com item, vaga reservada ou livre.
- Tabela dash ↔ medida de cada rosca: regra pura com teste (`Backend/src/areas/estoque/armazenagem/`), sem tabela.
- Ao endereçar um item, o código do endereço também vai para `estoque_saldos_itens.localizacao` (PDV e inventário
  continuam lendo de lá).

## Etapas
1. Script das tabelas (aguardando o dono rodar).
2. Regra pura (dash, ordem das formas, montar pela regra, simulação, vagas) com teste.
3. Telas: móveis e mapa visual, montar pela regra (prévia antes de gravar), vagas a preencher, etiquetas.
4. Endereço no PDV e na entrada de NF ("guardar em…"); inventário rotativo seguindo o móvel.
