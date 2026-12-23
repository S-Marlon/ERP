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
- Prateleira (combinado em 2026-12-08, substitui "torre = rosca, andar = forma"): nível = bitola da mangueira
  (#01 = 3/16 + 1/4 + 5/16, #02 = 3/8, #03 = 1/2, #04 = 5/8, #05 = 3/4, #06 = 1", #07 = 1.1/4", #08 = 1.1/2", #09 = 2";
  acima de 2", anexo); 8 gavetinhas por torre; torre =
  forma (macho, fêmea reta, 45°, 90°); gavetas de cima para baixo pela mangueira e depois pela rosca (HFJ0403, 0404,
  0504, 0604, 0804, 0505, 0605, 0805). Torre cheia (gavetas por torre do móvel) continua ao lado.
  Torre compartilhada (pedido do dono em 2026-12-09, "fica muito espaço vazio"): a forma seguinte entra na mesma torre
  se couber inteira no que sobra dela; se não couber, abre torre nova (forma de 1 ou 2 gavetas não fica numa torre
  sozinha). As 10 prateleiras planejadas foram remontadas: 355 → 209 torres, mesmas gavetas, nada de fora.
- Largura (2026-12-09): a gavetinha tem ~20 cm, então cabem **5 torres por nível** num módulo de 92 cm. **Bin (nº 3,
  9 × 14 × 7 cm) só nas estantes próprias de bins (as 12×9); na prateleira de aço, só torres de gavetinhas** (o dono
  desfez a estante JIC de bins 30×10 que não existe). Para caber: **cotovelo até 3/8" não é volumoso** (vai para os bins
  da estante da rosca; o tee continua volumoso) e o **banjo vai para os bins** da estante de terminais sem rosca (26,
  com as 42 vagas do catálogo): a BSP caiu de 7 para 5 torres no nível 1. A prateleira só de adaptadores também forma
  par com uma estante de bins da mesma rosca, se existir. Ainda passam de 5: adaptadores JIC (10 10 10 7 7 5) e bitolas
  grandes (7 no nível 1). **Torres por nível** fica no móvel (`por_linha`, que na prateleira de terminais e adaptadores
  vale como torres por nível; sem script): 5 em todas e 10 na de adaptadores JIC, que ocupa **2 módulos** de 92 cm
  (pedido do dono). O mapa avisa o nível que passar; a planta desenha os módulos (`modulosDasTorres`). A montagem
  quebra o nível que passa: **a bitola continua no nível de baixo** ("(cont.)"); bitolas grandes ficou 5 2 5 3.
  Na planta cada móvel tem um número grande (o mesmo da lista "Onde está cada móvel"); clicar na lista destaca o móvel.
- Frente da loja (2026-12-09): as três estantes de bins 12×9 ficam na frente. A 26 virou **Estante bujões e tampões
  (12x9)** (pelo nome, `ehMovelDeTampoes`): bujão/tampão até 1" de todas as roscas (52 peças, 56 bins livres); o de
  1.1/4"+ continua na de bitolas grandes e o DIN (linha nova, só vagas) na prateleira DIN. Os terminais de linha pequena
  (JIS/Komatsu, DKO pesada, diversos) e o banjo foram para a **Prateleira terminais de linha pequena** (#43, gavetinhas,
  4 5 2 2 2 1 1 torres). Estante de bins tem uma face só: não vira ilha nem meia ilha (cartão e planta).
- Especiais (sextavado duplo, 90° longa, inox) não entram na prateleira comum: vão para uma prateleira com "especiais"
  no nome (só eles) ou para os bins.
- Catálogo de referência (`catalogoReferencia.ts`, JIC da Hylik conferido em 2026-12-08, sem as linhas especiais e
  interlock): o que a loja não tem vira vaga reservada com o código e o nome ("Hylik HFJ0805 · Fêmea reta JIC 3/4 ×
  mang. 5/16 — a comprar"), refeita a cada montagem; quando o item é cadastrado, ocupa a vaga pela forma, rosca e
  mangueira. Simulação com o cadastro: 77 terminais JIC, 68 na prateleira, 9 no anexo e 39 vagas do catálogo.
- BSP no mesmo formato (Hylik BSPP 60°, 95 referências): rosca nominal (HFB0604 = rosca 3/8" × mangueira 1/4"), 1/8"
  entra na #01 e a 90° compacta é a 5ª torre. Simulação: 42 terminais BSP, todos na prateleira, e 44 vagas do catálogo.
  Os 4 "BSP JIC" do cadastro eram BSP JIS (assento 30°): nome corrigido e vão para a prateleira JIS.
- ORFS no mesmo formato (Hylik, 78 referências; rosca pela tabela da ORFS: HFP0604 = 11/16" × mangueira 1/4").
- Móveis criados em 2026-12-08 (PLANEJADO, 8 gavetinhas por torre): Prateleira jic (77 itens, 52 vagas), Prateleira
  BSP (38 itens, 58 vagas), Prateleira ORFS (44 itens, 34 vagas) e Prateleira NPT (20 itens, 8 vagas; a Hylik só tem
  macho e a fêmea fixa HFF0204 — o HFF0504 ficou de fora porque a página dele está com dados trocados).
- JIS 30° em duas prateleiras (pedido do dono): Prateleira JIS BSP (rosca `JIS_BSP`: BSP com "JIS" no nome; 4 itens,
  18 vagas) e Prateleira JIS métrico (rosca `JIS_METRICA`: atributo `rosca_metrica_jis`, Komatsu; 11 itens, 46 vagas;
  a rosca métrica conta como 100 + mm para ordenar). O métrico 60° multiseal (HFMB) e o métrico plano (HFMP) ainda sem
  prateleira.
- DKO (métrico DIN 24°) em duas prateleiras (pedido do dono): Prateleira DKO leve (`DKO_L`, 23 itens, 71 vagas) e
  Prateleira DKO pesada (`DKO_S`, 7 itens, 69 vagas). Terminal de rosca métrica com DKO/DIN/"SÉRIE L|S" no nome vai para
  a linha pela "SÉRIE" (vale mais que "LINHA LEVE/PESADA", que o cadastro tem trocado nos 100FDS). A ponta de tubo DIN
  2353 da Hylik (HPL/HPL90, sem porca e anilha) entra como macho e macho 90° (forma nova `MACHO_90`), depois dos machos
  com rosca; tubo de 6 a 12 mm na leve. O terminal "métrico ponta lisa - tubo X mm" do cadastro é essa peça: entra como
  macho na DKO leve (tubo 6–12, 15, 18, 22, 28, 35) ou pesada (os outros), no lugar da vaga HPL dele (27 itens na leve).
- Terminais sem rosca (2026-12-08): Prateleira de terminais diversos (rosca `DIVERSOS`, móvel 16, 15 itens desde que o flange saiu, sem
  catálogo). Recebe o terminal sem rosca ou de rosca sem prateleira própria. Formas novas e torres nesta ordem:
  (o flange SAE foi para a prateleira de flanges em 2026-12-09), `EMENDA` (emenda dupla),
  `SALVA_VIDA` (fêmea para solda em tubo, pelo tubo) e o UNF 45° em macho / fêmea reta / fêmea 90°. O atributo Ângulo
  vale mais que o nome (o "45°" do UNF 45° é o do assento). Mangueira em rolo e capa de prensagem têm o atributo
  Mangueira, mas não são terminais: nenhum móvel de terminais aceita.

- Adaptadores nas estantes de bins (2026-12-08, pedido do dono: priorizar as EF82). Adaptador de duas roscas fica num
  lugar só, na estante da rosca principal (ordem JIC > ORFS > ORB > NPT > BSP > métrica: JIC × NPT na JIC, ORB × ORFS
  na ORFS). A estante e o anexo podem juntar roscas (`rosca` = "ORFS,ORB,METRICA"). Estantes com as mesmas roscas formam
  uma **sequência** pela ordem do móvel: a seguinte continua de onde a anterior parou, e o anexo da mesma rosca fica com
  o que não coube em nenhuma. Rosca métrica do adaptador conta como 100 + mm (M16 depois do −32).
  **Uma gaveta por adaptador** (combinado em 2026-12-09): toda peça entra numa gaveta nº 3 (o dono mediu: cabem 4
  niples de 1", 2 de 2.1/2" ou um tee de 1"); o que passar da gaveta fica na caixa do fornecedor como reserva e repõe a
  gaveta quando baixar. O dono tem 3 estantes 12×9 de gavetas nº 3 (12 linhas de 9) e vai comprar EF82.
  **Vagas do catálogo nos adaptadores** (2026-12-09): o catálogo de adaptadores standard da Hylik tem 80 famílias; entram
  só as 32 que casam com uma família da loja (`catalogoAdaptadores.ts`, 653 códigos lidos das tabelas do site, cada
  família ligada ao nome do item no cadastro). Filtro (`referenciaAdaptadores.ts`): a família que a loja já tem, a faixa
  de tamanho dela (da menor à maior peça) e a combinação de roscas e medidas que falta. Deu 169 vagas (JIC 124, NPT 29,
  ORFS 9, BSP 7). Na gaveta, dentro da bitola: forma → peça de uma rosca antes das mistas → família → medida da outra
  ponta → item antes da vaga. A estante também recebe vaga do catálogo (a gaveta física volta a ficar livre e a vaga é
  refeita a cada montagem; na sequência de estantes a vaga segue junto com os itens).
  Móveis (PLANEJADO; o dono deixou escolher estante ou prateleira caso a caso): **Prateleira adaptadores JIC**
  (gavetinhas, 8 por torre, 167 itens + 124 vagas, 9 níveis), **Estante adaptadores NPT (12×9)** (54 + 29, sobram 25)
  e **Estante adaptadores BSP, ORFS, ORB e métrica 1 e 2 (12×9)** em sequência (82 + 16, sobram ~100 na 2ª para
  crescer). A EF82 não é mais necessária.
- **Móvel misto por linha** (2026-12-09, ideia do dono): o móvel guarda terminais e adaptadores da mesma linha juntos
  (conteúdo `MISTO`). Na prateleira, o nível é a bitola (terminal pela mangueira, adaptador pelo lado da rosca do
  móvel: o dash da rosca casa com o da mangueira) e as torres vêm na ordem terminais → adaptadores. A prateleira também
  pode ter mais de uma linha (`SAE61,SAE62`): na torre, uma linha depois da outra.
- **Flange SAE** (2026-12-09): o flange deixou de ser "diversos" e virou linha (`SAE61` = cód. 61 / 3000 psi, `SAE62` =
  cód. 62 / 6000), pelo tamanho entre parênteses no nome ("38.1 MM (3/4\")" → −12). Formas `FLANGE` (reto),
  `FLANGE_45` e `FLANGE_90`. O 9000 lbs (Super Cat) continua nos diversos. O adaptador de flange vai para o móvel do
  flange (o flange vem antes do JIC na prioridade). **Prateleira de flanges SAE** (móvel 30, misto, 8 por torre):
  17 terminais da loja + 69 vagas de terminais Hylik (HFL1/HFL2 reto, 45° e 90°; o 90° longo fica de fora) + 36 vagas
  de adaptadores JIC/ORFS × flange (família de **linha nova**: entra inteira, sem o filtro da faixa da loja).
- **Linhas que a loja não tem** (levantamento de 2026-12-09, todas PLANEJADO e só com vagas):
  - **Prateleira métrica 60°, plana e ORB** (móvel 31, terminais, `METRICA,METPLANA,ORB`): fêmea métrica 60° multiseal
    (HFMB, 30), métrica plana (HFMP, 40; rosca nova `METPLANA`, o nome com "métrica plana"/"sede plana" troca a
    métrica por ela), macho ORB (HMO, 11) e banjo métrico (HO, 22): 103 vagas.
  - **Banjo** (forma nova `BANJO`, "banjo" ou "olhal" no nome): o BSP (HOB, 20) vai como torre nova na Prateleira BSP.
  - **Prateleira adaptadores DIN (tubo)** (móvel 32, `DKO_L,DKO_S`): só o básico para tubulação (união, redução,
    joelho, cruzeta, porca, anilha, bujão, reto métrico × macho BSP; séries leve e pesada, sem a super leve): 153
    vagas, um nível por rosca métrica (M12 … M52; a rosca métrica não tem o limite de 2" da prateleira). A DIN vem antes
    da NPT e da BSP na prioridade. O resto da linha DIN (~690 códigos) fica de fora até a loja trabalhar com tubo.
  - **Conversores** macho JIC × fêmea giratória (ORFS 8, BSP 9, DKO L 10, DKO S 10, JIS métrico 11, JIS BSP 6 = 54):
    a Hylik não vende; vaga "Conversor CV-…" (fornecedor a escolher) na Prateleira adaptadores JIC (o JIC é a rosca
    principal). O JIC das linhas métricas vai pelo tubo (DKO) ou pela mangueira do catálogo (JIS).
  - Ficaram de fora: interlock (só com mangueira 4SH/R13), flange 9000 (Super Cat) e o 90° longo.
- **NPT dividido** (2026-12-09, pedido do dono: "parte das conexões na estante e o resto na prateleira"): a Prateleira
  NPT (11) virou mista. Quando a estante de adaptadores tem uma prateleira mista da mesma rosca como **par**, o adaptador
  **volumoso** (cotovelo, tee ou acima de 1") fica na prateleira e o resto nos bins (`ehVolumoso`/`ficaNoMovelDoPar`).
  Ficou: prateleira com 20 terminais + 19 adaptadores e 25 vagas; estante NPT 12×9 com 35 + 12 vagas e 61 gavetas
  livres. No mesmo dia o dono pediu o mesmo no BSP e no ORFS: as Prateleiras BSP (9) e ORFS (10) viraram mistas e o
  par vale pela rosca principal da peça (o ORB e a métrica, sem prateleira mista, ficam inteiros na estante). Ficou:
  BSP 44 itens, ORFS 53 + 41 vagas, estante BSP/ORFS/ORB/métrica 1 com 67 + 9 e 32 livres, a estante 2 toda livre.
- **Espaço vazio** (2026-12-09, o dono escolheu as sugestões 1 e 3, sem script de banco):
  - **Estante sem rosca = linhas sem móvel próprio**: o móvel sem rosca (terminais ou adaptadores) fica com as peças das
    linhas que não têm outro móvel ativo. A Estante 2 (26) virou "Estante terminais de linha pequena (12×9)" e recebeu
    os 37 terminais de diversos, JIS BSP, JIS métrico e DKO pesada; essas 4 prateleiras (12, 13, 15, 16) foram
    desativadas e as vagas do catálogo delas saíram (a peça comprada depois ganha uma gaveta livre; sobram 71).
  - **Prateleira bitolas grandes** (pelo nome, como a de especiais; `BITOLA_GRANDE` = −20): de 1.1/4" para cima as peças
    das linhas dela vão para ela, e as outras prateleiras dessas linhas ficam até 1". A "Prateleira bitolas grandes
    (1.1/4" a 2")" (móvel 35, misto, JIC/BSP/ORFS/NPT) ficou com 25 itens e 63 vagas em 3 níveis; as prateleiras JIC,
    BSP, ORFS, NPT e a de adaptadores JIC passaram a ter 6 níveis. Adaptador vai pela bitola do lado da rosca principal.
- **Planta** (aba de Armazenagem, 2026-12-09): esquema 2D, vista de cima, para planejar a posição física dos móveis na
  sala. Cada móvel ocupa módulos de estante de aço de 92 cm: parede 30 cm (uma frente), ilha dupla face 40 cm (o
  mesmo móvel nos dois lados) ou meia ilha 20 cm (dois móveis de costas formam a ilha de 40; pedido do dono em
  2026-12-09); a altura de 200 não entra. A ilha de 40 aparece com face A e face B separadas pelas costas; duas meias
  ilhas encostadas de costas (frentes opostas) ganham o contorno "ilha 40 cm = junção de #a + #b"; meia ilha sem par
  tem aviso. Arrasta (de 5 em 5 cm),
  gira de 90 em 90°, a linha grossa marca a frente (lado do corredor); sobreposto ou fora da sala fica vermelho; imprime
  com a tabela das distâncias às paredes. Regras em `plantaRegras.ts`. **Por enquanto salva no navegador**
  (localStorage); gravar no banco precisa de colunas no móvel (script a combinar).
  No cartão do móvel (aba Móveis), o móvel que é ilha na planta mostra cada nível dividido ao meio: a primeira metade
  das torres é a face A, o resto a face B (ímpar: a sobra fica na A), separadas pela linha das costas, com a etiqueta
  "ilha dupla face". Meia ilha mostra de qual face é e com qual móvel forma a ilha (`faceNaPlanta`, `dividirFaces`).
  O tipo (parede, ilha, meia ilha) também se escolhe no próprio cartão do móvel ("Na sala:"); grava na mesma planta.
  **Corredor e objetos da sala** (2026-12-15: o dono montou um corredor de um lado começando com 6 prateleiras e as
  três estantes de bins ficam perto da máquina): o cartão "Corredor" enfileira os móveis escolhidos, na ordem, de
  costas para uma parede (começando a N cm do canto); "Objetos da sala" acrescenta máquina, balcão, porta ou outro
  (blocos cinza hachurados, arrasta, muda nome/tamanho, gira) e a máquina tem o atalho "Pôr as estantes de bins ao
  lado". Móvel em cima de um objeto conta como problema. Os objetos vão no mesmo salvo do navegador
  (`corredorNaParede`, `aoLadoDoObjeto`, `novoObjeto`).
  Distribuição combinada no mesmo dia (pelo que mais entra por NF-e em 12 meses, já que as vendas no sistema ainda são
  poucas): corredor = JIC terminais (módulo 1), adaptadores JIC (2 e 3), BSP (4), ORFS (5), NPT (6); as três estantes
  de bins "perto da máquina" (1 NPT, 2 BSP/ORFS/ORB/métrica, 3 bujões e tampões). Gravado no "Onde fica" de cada
  móvel; o cartão Corredor da planta já começa com os móveis cujo "Onde fica" começa por "Corredor", na ordem do número.
  Faltam prateleiras para: terminais de linha pequena, DKO leve, bitolas grandes, flanges SAE e rolamentos (com
  estoque) e, sem estoque (só vagas do catálogo), métrica 60°/plana/ORB e adaptadores DIN.
  **Torres sobre os bins** (2026-12-15): em cima de cada estante de bins cabem 5 torres grandes de 8 gavetas (ou 6
  pequenas de 10; o dono escolheu as grandes). Móvel com nome começando por "Torres" é de **nível único**
  (`ehMovelDeNivelUnico`): as bitolas seguem uma depois da outra nas mesmas torres (a forma entra na torre se couber
  inteira), o que passar das torres fica de fora e as vagas do catálogo não entram. Criados: "Torres sobre os bins 1 ·
  terminais de linha pequena" (44, 37 de 40 gavetas) e "Torres sobre os bins 2 · DKO leve" (45, 27 de 40); as
  prateleiras 43 e 14 foram desativadas. Em cima dos bins 3 fica livre para a futura seção de lavadoras (o dono não
  quer misturar). As torres não aparecem na planta (não ocupam chão). Faltam prateleiras de aço só para bitolas
  grandes e flanges SAE (+ rolamentos; métrica e DIN só têm vagas).
  **Sem misturar formas à toa** (2026-12-15, o dono viu macho e fêmea na mesma torre na JIC): cada forma tem a sua
  torre; duas formas só dividem uma torre quando o nível não cabe nas torres dele, e só quantas torres faltarem (antes
  juntava sempre que a forma cabia inteira). Nas torres sobre os bins, a torre é a forma e as gavetas descem pela
  bitola; se assim não couber (linha pequena: muitas formas para 40 gavetas), as bitolas seguem uma depois da outra.
  Remontadas no mesmo dia: torres mistas JIC 8→0, BSP 8→1, ORFS 9→3, NPT 3→0, flanges 7→0, DKO leve 4→0; ficam
  misturadas só onde falta torre (ORFS #01–#03, BSP #03, bitolas grandes, DIN, linha pequena).
  Clicar num móvel na planta (no desenho ou na lista) mostra embaixo a **disposição das gavetas** (o mesmo mapa do
  cartão do móvel, só para ver); a estante de bins mostra junto as torres de cima (ligadas pelo "bins N" do Onde fica).
  **NPT junto** (2026-12-15, ideia do dono): a Estante adaptadores NPT (24, bins 1) foi desativada e todos os
  adaptadores NPT foram para a Prateleira NPT (11), sem mudar código: sem a estante par, a divisão volumoso × bins
  não vale e a prateleira mista fica com tudo. Ficou 62 itens em 96 gavetas, 6 níveis, 5 torres por nível, nada de
  fora (só o nível #01 junta duas formas numa torre). A estante de bins 1 ficou livre (as torres da linha pequena
  continuam em cima dela).
  **Três estantes de bins de novo** (2026-12-18, dono): bins 1 (24) virou **Estante adaptadores JIC** e bins 3 (26)
  virou **Estante bujões, tampões e adaptadores NPT** (móvel de bujões com rosca: os bujões de todas as roscas e, da
  rosca dele, os adaptadores como num móvel comum). Regra nova da estante com par (`cortarPelaEstante`/`ficaPeloCorte`):
  os adaptadores pequenos da rosca do par entram nos bins **pela bitola, da menor para a maior, enquanto couberem
  inteiras**; a peça que existe vem antes da vaga do catálogo (vaga sem bin não é reservada); o que passa do corte fica
  na prateleira. Ficou: adaptadores JIC 98 peças nos bins (+1 vaga, 9 livres) e a prateleira 29 de 257 para 96 gavetas
  (35 furos); bujões 52 + NPT pequenos 22 (+12 vagas, 22 livres) e a Prateleira NPT 71 gavetas (38 furos); BSP (9) e
  ORFS (10) remontadas sem mudança (32 e 38 furos), estante 25 com 50 bins livres.
  **Junta as parecidas** (2026-12-18, o dono no print da ORFS 1/2": "macho e fêmea um sobre o outro?"): quando o nível
  tem mais formas que torres, a junção não pega mais o primeiro par que cabe (`formasQueJuntam`): conexão com conexão
  (cotovelo + tee) e fêmea com fêmea primeiro, terminal com conexão depois, macho com fêmea só em último caso; no
  empate, a dupla que deixa a torre mais baixa. BSP 32 → 28 furos, ORFS 38 → 33; nenhuma prateleira mistura macho e
  fêmea (só as torres de nível único sobre os bins 1, quase cheias).
  **Vaga do terminal de 2" no bin nº 8** (2026-12-18, o dono conferiu a BSP 2" na Multiconexões): a vaga do catálogo do
  terminal de mangueira 2" passa a ficar reservada no bin nº 8 do pé (a das conexões grandes continua sem vaga); se a
  prateleira passar da altura, ela é a primeira a sair. BSP 28 → 31 furos (4 vagas), flanges SAE 29 → 34 (9), JIC e
  NPT sem mudar a altura (já tinham bin nº 8). ORFS não tem mangueira 2" (nem Hylik nem Multiconexões; a rosca 2"-12
  é da mangueira 1.1/2", no nível do bin nº 5).
  **Todos os bujões na estante deles + ORFS da Multiconexões** (2026-12-18, dono): bujão/tampão de qualquer bitola fica
  na estante de bujões (26), inclusive os de 1.1/4" para cima que estavam no bin nº 8 das prateleiras, e não é cortado
  pela bitola junto com os adaptadores NPT. Estante 26: 81 itens (+7 tampões NPT), 15 bins livres; ORFS 33 → 30 furos.
  O catálogo ganhou as 2 ORFS que só a Multiconexões tem (145FO-08-10 e 190FO-12-08), como vaga "a comprar". As vagas
  −20/−24 da BSP e da ORFS ficam: a loja vai comprar.
  **Macho/fêmea e fotos no mapa** (2026-12-21, dono: "cadê os retos macho × macho, fêmea × macho"): a gaveta do
  adaptador mostra os lados pelo nome (`ladosDoNome`: "R M×F", "RED M×M", "tubo×M"), na ordem da medida do rótulo. A
  chave "Fotos nas gavetas" (guardada no navegador) põe a foto do item ou, sem ela, a 1ª da família; a dica mostra maior.
  **Modelo por modelo, na ordem do dono** (2026-12-21, dono: "um modelo que eu defina a prioridade… todos os niple
  macho × macho antes de trocar; a redução macho × macho é niple"). Modelo = família do catálogo de adaptadores (o
  "Niple duplo JIC" já junta as reduções) ou, sem família, o nome sem a medida (`modeloDoItem`). Decisões dele:
  - uma lista por linha (rosca), na tabela `estoque_armazenagem_modelos` (tela "Ordem dos adaptadores"); a estante e a
    prateleira da linha seguem a mesma lista; sem lista, a ordem padrão (forma, combinação de roscas, nome);
  - modelo primeiro, depois bitola: na estante os modelos seguem um depois do outro de linha em linha, sem buraco; na
    prateleira continua um nível por bitola e cada torre é um modelo (terminais seguem por forma);
  - todas as variações do catálogo dos modelos que a loja trabalha viram vaga (antes só a faixa de tamanho da loja); o
    que não couber nos bins vai para a prateleira da linha, e a vaga de adaptador não sai por altura (pode passar dos 38
    furos). Simulação: estante JIC 106 itens + 2 vagas, cheia; prateleira de adaptadores JIC 43 itens + 262 vagas, 56 furos.
  - 2026-12-22 (dono: "vaga do topo passa na frente"): a estante com par enche pela ordem dos modelos, itens e vagas
    juntos, até os bins acabarem (antes: corte pela bitola, item sempre antes da vaga); a prateleira fica com o que a
    estante não guardou. Reto e redução de qualquer medida (niples grandes, NPT × JIC 2"…) ficam nos bins; tee e
    cotovelo grandes continuam na prateleira. Com a lista da JIC como estava (BSP × JIC e conversores logo depois dos
    primeiros), a estante JIC ficaria com 44 itens + 64 vagas: o dono vai ajustar a ordem antes de gravar.
  **Altura em furos** (2026-12-15, o dono contou): a coluna da prateleira de aço tem 40 furos; cada bandeja ocupa 1 e
  cada gaveta da torre mais alta do nível ocupa 1. Embaixo cabem dois bins nº 8 (até conexões de 2") em 5 furos.
  O mapa do móvel mostra "Altura: X de 40 furos" e os furos de cada nível (`furosDaPrateleira`). Na conta de hoje
  passam de 40: adaptadores JIC (54 por módulo), NPT (43) e flanges (42); a JIC dá 35 (sem lugar para os bins nº 8).
  **Bins nº 8 no pé** (2026-12-15, o dono: "prefiro usar para peças grandes"): modelo de gaveta "Bin nº 8" (pelo nome,
  `ehBin8`). Na prateleira de uma linha, as peças de 1.1/4" a 2" vão para o último nível, os 2 bins nº 8 lado a lado
  (várias peças por bin, divididas ao meio pela bitola: o bin 1 com as menores); as vagas do catálogo dessas bitolas
  não entram. O nível dos bins conta 5 furos. A Prateleira bitolas grandes (35) foi desativada e as 25 peças foram para
  o pé das linhas: JIC 9, adaptadores JIC 12, NPT 3, ORFS 1. Furos depois: JIC 40, BSP 32, ORFS 39, flanges 24;
  ainda passam: adaptadores JIC 59, NPT 48 (e a DIN, só de vagas, 73).
  No mesmo dia o dono corrigiu: o bin nº 8 é para **conexões** (adaptadores) grandes; **terminal fica nas gavetinhas
  até 2"**. E a regra passou a respeitar a altura: na prateleira de aço (torres por nível e gavetas por torre
  definidas), se um nível por bitola passa de 40 furos, junta bitolas vizinhas no mesmo nível (a junção que mais
  economiza, uma por vez) até caber; se nem assim couber, tira as vagas do catálogo a partir da bitola maior (as peças
  ficam); se nem assim, fica um nível por bitola e o mapa avisa (`furosDoPlano`). Aplicado só na JIC (pedido do dono):
  77 peças em 6 níveis, 40 de 40 furos — #01 (3/16–5/16), #02 (3/8), #03 (1/2 + 5/8), #04 (3/4 + 1"),
  #05 (1.1/4 + 1.1/2), #06 (2"); saíram as vagas do catálogo de 2".
  Correção do dono (mesmo dia): conexão de 2" não cabe na gavetinha de 1 furo, só no bin nº 8 — o **terminal de 2"**
  (`TERMINAL_SO_NO_BIN` = −32) também vai para o bin; terminal até 1.1/2" fica na gavetinha. A junção de bitolas não
  pode transbordar para um nível "(cont.)"; quando só assim caberia, saem as vagas do catálogo das bitolas maiores.
  JIC remontada: #01 (3/16–5/16), #02 (3/8), #03 (1/2 + 5/8), #04 (3/4 + 1" + 1.1/4), #05 (1.1/2), bins nº 8 (2");
  40 de 40 furos, 77 peças, sem as vagas de 1.1/2" e parte das de 1.1/4".
  Os bins nº 8 ficam **um em cima do outro**: 1 caixa ocupa 3 furos, 2 caixas 5 (`furosDosBins8`). A regra usa uma
  caixa enquanto couber (`PECAS_POR_BIN_8` = 6, suposição até o dono conferir) e a segunda embaixo da primeira.
  JIC remontada de novo: #01 (3/16–5/16), #02 (3/8), #03 (1/2 + 5/8), #04 (3/4 + 1"), #05 (1.1/4 + 1.1/2),
  1 caixa com o 2"; 40 de 40 furos, 77 peças, 116 gavetas.
  **Furos de limpeza:** os 2 furos de baixo ficam livres para limpar embaixo da prateleira, então a regra usa **38**
  (`FUROS_COLUNA` 40 − `FUROS_LIMPEZA` 2); a coluna do mapa mostra os 2 de baixo riscados ("limpeza"). JIC remontada:
  38 de 38 — #01, #02 (3/8), #03 (1/2 + 5/8), #04 (3/4 + 1" + 1.1/4), #05 (1.1/2), 1 caixa com o 2"; 77 peças.
  **Bandeja fechando o topo:** acima da bandeja de cima ainda cabem caixas, então a prateleira sempre fecha com uma
  bandeja no topo e a torre do nível de cima fica em cima dela, fora da coluna ("o céu é o limite"; ali vão as torres
  pequenas). O nível de cima conta só 1 furo (a bandeja); o mapa desenha as gavetas dele acima da coluna, tracejadas.
  JIC remontada: 38 de 38 em 9 níveis (−3/−4/−5 juntas no topo, depois uma bitola por nível até 1.1/2, 1 caixa com o 2");
  126 gavetas (77 peças + 49 vagas), antes 112.
  **Terminal de 1.1/2" na gaveta bin nº 5:** o −24 não fica na gavetinha; vai para a gaveta bin nº 5 (modelo
  "Gaveta bin nº 5", achado pelo nome): a caixa ocupa **2 furos**, cabem **5 lado a lado** na bandeja e **várias peças**
  em cada. Uma caixa por forma (macho, fêmea reta, 45°, 90°…); com mais de 5 formas, as vizinhas dividem caixa. O nível
  é só dele (não junta com outra bitola): bandeja + 2 = 3 furos. JIC remontada: 37 de 38, o −24 em 4 caixas (2 peças + 6
  vagas do catálogo), 126 gavetas.
  **Torre grande nos níveis de 3/4" e 1":** modelo "Gaveta da torre grande" (recipiente 5, achado pelo nome): mesma
  largura da torre média (5 por bandeja), gaveta mais alta — 3 gavetas em 4 furos, 4 em 5 (`furosDaTorreGrande` =
  arredonda para cima 1,25 por gaveta). Nível de torre grande não junta com nível de gavetinha média nem de bins nº 5,
  mas −12 e −16 podem juntar entre si. JIC remontada: separados dariam 40 furos, então −12 + −16 ficaram num nível só
  (torres de até 8 gavetas grandes = 10 furos); 38 de 38, 126 gavetas.
  **Ajuste do dono no mesmo dia:** torre grande uma bitola por nível (3/4" num, 1" no outro; nunca juntam) e o 1.1/4"
  (−20) também vai para a gaveta bin nº 5. JIC remontada: 36 de 38; −20 e −24 separados dariam 39, então dividem o
  nível dos bins nº 5 (4 caixas, uma por forma, com as duas bitolas dentro).
  **Torres livres antes de juntar bitolas:** quando a prateleira não cabe nos 38 furos, primeiro a regra usa as torres que
  sobram na bandeja (5 por bandeja, uma por forma): a forma mais alta do nível se divide em torres lado a lado, sem
  misturar formas, o nível que mais economiza primeiro. Só se ainda faltar furo é que junta bitolas e, depois, tira
  vagas. JIC remontada: a fêmea reta de 3/4" (5 gavetas grandes) virou 3 + 2, o nível caiu de 8 para 5 furos e o 1.1/4"
  e o 1.1/2" ficaram em níveis próprios de bins nº 5; 37 de 38, 9 níveis, 126 gavetas.
  O mapa da prateleira mostra a **coluna de furos** ao lado (40 quadradinhos de cima para baixo: azul = gaveta da
  torre, cinza = bandeja, amarelo = bin nº 8 do pé, tracejado = livre; o que passa de 40 com contorno vermelho) e o
  resumo "X de 40 furos preenchidos" por tipo (`colunaDeFuros`); o nível dos bins nº 8 fica com fundo amarelo e
  contorno tracejado. As torres em cima dos bins não mostram a coluna.

## Etapas
1. Script das tabelas — rodado em 2026-12-05.
2. Regra pura com teste (`Backend/src/areas/estoque/armazenagem/armazenagem.ts`) — feito.
3. Telas (Estoque › Armazenagem): móveis, mapa visual, montar pela regra com prévia, gaveta (item, vaga reservada,
   livre, bloqueada, quantos cabem), vagas a preencher, modelos de gaveta — feito. Etiquetas: a fazer.
4. Endereço no PDV: já aparece (lê `localizacao`). Entrada de NF ("guardar em…") e inventário seguindo o móvel: a fazer.

## Achados na primeira simulação (banco real, 2026-12-05)
- Terminais JIC: 77 itens, 9 níveis (1/4" a 2"), cabem todos numa prateleira.
- Adaptadores com JIC de algum lado: 167 itens; uma EF82 (82 gavetas) guarda só até o −8 (1/2"). Precisa decidir:
  duas EF82, ou separar (ex.: EF82 só JIC×JIC e ORB×JIC; cotovelos e tees em outro móvel). **Resolvido em 2026-12-08:** prateleira para a JIC e as 3 estantes 12×9 para as outras roscas, com as vagas do catálogo (ver acima).

- 2026-12-22: niple JIC 24-20 e 32-24 da Lenz (ADMJMJ, catálogo LENZ-MANGUEIRAS-4) como vaga na mesma família do niple da Hylik, para fechar a sequência dos grandes; o 32-20 e as reduções médias (12-06, 16-08, 16-10) ficaram de fora por escolha do dono.
- 2026-12-22: botão "Imprimir cola" no cartão do móvel (colaArmazenagem.ts): A4 deitado com o desenho do móvel (endereço, forma, medida, SKU e quadradinho de cada gaveta; vaga com o código e a medida; fotos se estiverem ligadas no mapa) e a lista na ordem da arrumação. A estante 12×9 cabe numa folha.
- 2026-12-23: botão "Etiquetas" no cartão do móvel (etiquetasGavetas.ts + EtiquetasGavetasModal.tsx): folha A4 de adesivo (Pimaco A4351 38,2×21,2 · 65, A4356 63,5×25,4 · 33 ou personalizada), só gavetas com item, medida + SKU + endereço; escolhe as linhas, pula as já usadas da folha começada, ajuste fino em mm e folha de teste com os contornos. Folha e ajuste ficam no navegador.
