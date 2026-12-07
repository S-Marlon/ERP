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

## Rolamentos (combinado em 2026-12-07)
- **Uma caixa por código**: todas as versões do 6202 (marcas, vedações) no mesmo endereço. Rolamento = família do
  catálogo "Rolamento <código>"; a armazenagem só lê o catálogo, não depende do módulo Rolamentos.
- Cada móvel de rolamentos escolhe o **arranjo** dos níveis: por **série** (miniaturas, 60, 62, 63, 68, 69, 160,
  302, UC…; dentro do nível, do menor furo ao maior), por **furo** (todos os de 15 mm juntos) ou **código corrido**
  (quebra o nível pela quantidade de caixas). Dá para trocar e montar de novo.
- **Séries do móvel**: filtram e ordenam os níveis ("MINI, 60, 62, 68+69"; o + junta no mesmo nível). Assim as séries
  pequenas vão num móvel de gavetinhas (empilhadas em torres de N) e o resto na prateleira, nas caixas originais
  lado a lado.
- Série e furo saem do código (6202 → série 62, furo 15; 608 → miniaturas, furo 8; UC205-16 → furo 1").
- Estrutura (script rodado em 2026-12-07): `estoque_armazenagem_moveis.arranjo/series/por_linha/por_torre` e
  `estoque_armazenagem_posicoes.id_familia` (a caixa aponta para a família; o endereço vai para todas as versões).

## Estrutura
- `estoque_armazenagem_recipientes`: modelos de gaveta/bin.
- `estoque_armazenagem_moveis`: prateleira, estante ou anexo, com rosca, conteúdo, exclusividade e ordem das formas.
- `estoque_armazenagem_posicoes`: cada gaveta (linha, coluna, andar da pilha) com item, vaga reservada ou livre.
- Tabela dash ↔ medida de cada rosca: regra pura com teste (`Backend/src/areas/estoque/armazenagem/`), sem tabela.
- Ao endereçar um item, o código do endereço também vai para `estoque_saldos_itens.localizacao` (PDV e inventário
  continuam lendo de lá).

## Como a regra lê o cadastro
- Terminal = item com o atributo **Mangueira** (`terminal_mangueira`); adaptador = sem ele.
- Roscas pelos atributos `rosca_<tipo>` e `rosca_<tipo>_2` (os dois lados do adaptador); dash pela tabela da rosca
  (JIC/ORB UNF, ORFS própria, NPT/BSP nominal). Métrica (DKO, JIS) ainda sem tabela de dash: fica de fora da montagem.
- Forma pelo nome (MACHO, FÊMEA … RETA/45°/90°, COMPACTO; NIPLE/ADAPTADOR, REDUÇÃO, COTOVELO, TEE, BUJÃO) e pelo
  atributo Ângulo.
- Prateleira: torre = medida da rosca do terminal (ex.: no nível 1/4", torres 7/16 · 1/2 · 9/16), andar = forma.

## Etapas
1. Script das tabelas — rodado em 2026-12-05.
2. Regra pura com teste (`Backend/src/areas/estoque/armazenagem/armazenagem.ts`) — feito.
3. Telas (Estoque › Armazenagem): móveis, mapa visual, montar pela regra com prévia, gaveta (item, vaga reservada,
   livre, bloqueada, quantos cabem), vagas a preencher, modelos de gaveta — feito. Etiquetas: a fazer.
4. Endereço no PDV: já aparece (lê `localizacao`). Entrada de NF ("guardar em…") e inventário seguindo o móvel: a fazer.

## Achados na primeira simulação (banco real, 2026-12-05)
- Terminais JIC: 77 itens, 9 níveis (1/4" a 2"), cabem todos numa prateleira.
- Adaptadores com JIC de algum lado: 167 itens; uma EF82 (82 gavetas) guarda só até o −8 (1/2"). Precisa decidir:
  duas EF82, ou separar (ex.: EF82 só JIC×JIC e ORB×JIC; cotovelos e tees em outro móvel).
