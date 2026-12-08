# Auditoria de código: histórico (antes × depois)

Uma linha por etapa, com os números do resumo de `relatorio.md` (rodar `npx tsx scripts/auditoria/auditar.ts --relatorio`
em `Front/App` ao fechar cada etapa e acrescentar a coluna). A primeira coluna é a linha de base (commit `45f187c`).

| | Antes (base) | Etapa 1: limpeza | Etapa 2: kit do núcleo | Etapa 3: cliente HTTP | Etapa 5 (lote 1) | Etapa 5 (lote 2) | Etapa 5 (lote 3) | Etapa 5 (lote 4) | Etapa 5 (lote 5) | Etapa 5 (lote 6) |
|---|---|---|---|---|---|---|---|---|---|---|
| **Front** · arquivos | 641 | 631 | 635 (+kit e testes) | 635 (+kit e teste) | 635 | 635 | 641 (+6 de API) | 641 | 641 | 641 |
| Arquivos órfãos | 10 (1.452 linhas) | **0** | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Exports mortos | 74 | **8** | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 8 |
| Funções iguais em arquivos diferentes | 51 grupos | 49 | **37** | **33** | **28** | 28 | **26** | **23** | **22** | 22 |
| Mesmo nome em 3+ arquivos | 45 | 45 | **41** | 41 | **39** | 39 | **38** | 38 | 38 | 38 |
| Blocos copiados (10+ linhas) | 17 (260 linhas) | **9 (106)** | 9 (106) | 9 (106) | 9 (106) | 9 (106) | 9 (106) | 9 (106) | 9 (106) | 9 (106) |
| Dinheiro formatado à mão | 139 em 107 arquivos | 139 | **46 em 23** | 46 em 23 | **39 em 16** | 39 em 16 | 39 em 16 | 39 em 16 | 39 em 16 | 39 em 16 |
| `fetch` fora do arquivo de API (lote 3: fora do cliente único) | 89 em 35 | 80 em 33 | 80 em 33 | 80 em 33 | 80 em 33 | 80 em 33 | **228 em 30** ¹ | **142 em 22** | **100 em 8** | **66 em 1** (só ML) |
| Impressão com aba nova | 24 em 19 | 24 | 24 | 24 | **6** (só documentos) | 6 | 6 | 6 | 6 | 6 |
| `localStorage` solto | 49 em 20 | 49 | 49 | 49 | 49 | 49 | 49 | 49 | 49 | 49 |
| `console.log` | 6 | **0** | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `any` | 472 | 447 | 447 | 450 | 450 | 450 | 455 | 484 ² | 496 | 507 |
| Erros do typecheck (`tsc`) | 72 | **47** | 47 | 47 | 47 | 47 | 47 | 47 | 47 | 47 |
| **Backend** · arquivos | 400 | 400 | 403 (+kit e teste) | 403 | 403 | 405 (+kit e teste) | 405 | 405 | 405 | 405 |
| Exports mortos | 15 | **1** | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Funções iguais em arquivos diferentes | 21 grupos | 21 | **16** | 16 | 16 | 17 | 17 | 17 | 17 | 17 |
| Mesmo nome em 3+ arquivos | 47 | 47 | **41** | 41 | 41 | **40** | 40 | 40 | 40 | 40 |
| Cópias de `tenantDe`/`operadorDe` | 94 | 94 | **1** | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Erro 500 genérico | 167 | 166 | 166 | 166 | 166 | **0** | 0 | 0 | 0 | 0 |
| `any` | 2.716 | 2.714 | 2.714 | 2.714 | 2.714 | **2.682** | 2.682 | 2.682 | 2.682 | 2.682 |
| Erros do typecheck (`tsc`) | 1 (antigo) | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |

Notas:
- **Etapa 1:** −1.452 linhas de arquivos órfãos e −861 linhas de exports mortos.
- **Etapa 2:** 178 cópias no backend e 142 no front trocadas pelo kit.
  - Corrigiu de quebra o "hoje" de duas telas, que usava UTC e virava o dia seguinte depois das 21h.
  - O arredondamento `r2` passou a ser um só, com EPSILON: 1,005 → 1,01. Antes, parte das telas dava 1,00.
- **Etapa 3:** 24 cópias de `pedir`/`requisitar` (fetch + JSON + erro) viraram uma chamada ao kit `shared/api/cliente`
  (−132 linhas). Toda chamada agora tem a mesma mensagem para "sem conexão" e "reinicie o backend"; as áreas com erro
  próprio (inventário, pedidos, negociação, atributos) continuam com ele. Quando houver login, a sessão entra só no kit.
- **Etapa 5 (lote 1):** cupom da Elgin, impressão do carrinho do PDV e relatório do monitoramento de poços imprimem
  sem abrir pop-up (`imprimirHtml`); 12 cópias de `brl`, `esc`, `hojeIso` e `escaparHtml` viraram o kit. A regra de
  "impressão com aba nova" passou a contar só a janela em branco: link de WhatsApp e mapa não é impressão, e os 6 que
  sobram são documentos para ver e salvar em PDF (espelho da nota, orçamento e contrato, documentos dos poços).
- **Etapa 5 (lote 2):** kit `infra/erros.ts` (`responderErro`, regra pura `traduzirErro` com teste) no lugar de 34
  `responderErro` locais e de 130 respostas 500 soltas nos `catch`. Além da regra de negócio (classes ErroXxx), o operador
  passa a ler o motivo dos erros do banco: cadastro repetido (409, com a mensagem própria da tela quando há), registro em uso
  (409), item ligado que sumiu (400), alteração ao mesmo tempo (409), script do banco não rodado (500 com aviso) e banco fora
  do ar (503). "Funções iguais" subiu 1 porque as duas telas de atributos têm o mesmo repasse de uma linha.
- **Etapa 5 (lote 3):** as telas e as lojas de estado compartilhado deixaram de chamar o backend direto: tudo passa
  pelo cliente único (`pedir`), dentro de arquivos de API da área (novos: `catalogo/catalogoApi`, `catalogo/precos/precosApi`,
  `catalogo/marcas/marcasApi`, `vendas/regras/regrasVendaApi`, `vendas/painel/painelVendasApi`, `compras/.../donoNotaApi`).
  ¹ A regra mudou neste lote: antes contava só `fetch` em tela (80 em 33); agora conta todo `fetch` fora do cliente único,
  porque é ele que vai levar a sessão do login. Pela regra nova, antes do lote eram **267 em 56 arquivos**. O que sobra
  está nos arquivos de API antigos (Mercado Livre 66, famílias 26, os 4 `*service.ts` 33...) e na tela de staging.
- **Etapa 5 (lote 4):** 92 chamadas dos arquivos de API antigos (os 4 `*service.ts`, famílias, kits, duplicados,
  consignação, compras) passaram para o `pedir`; saíram 9 leitores locais (`handleResponse`, `lerResposta`, `ler`).
  ² O `any` subiu porque os leitores antigos devolviam `any` sem escrever; agora está escrito na chamada (`pedir<any>`),
  o que deixa à vista onde falta tipo. Ficaram de fora: Mercado Livre (66), compra inteligente (mensagem própria de
  tabela faltando), atributos e início (têm `pedir` próprio) e a tela de staging.
- **Etapa 5 (lote 5):** 42 chamadas dos arquivos de API menores (estoque, etiquetas, curva ABC, notas de entrada,
  fornecedores, compras, configurador de vendas, pendências do PIM, painel e resultado financeiro, PDV) passaram para o
  `pedir`; saíram os leitores `lerErro` (2) e o `tratar` virou uma camada fina sobre o `pedir`. Ficaram de fora, por
  terem tratamento próprio: aprovar o lote (vai com a tela de staging), verificar e cadastrar fornecedor e o cliente
  rápido do PDV (usa o cliente devolvido no 409). Sobram 100 em 8 arquivos, 66 deles no Mercado Livre.
- **Etapa 5 (lote 6):** a tela de staging (aprovação da NF), a aprovação do lote, a compra inteligente, os
  atributos, o início e os 3 casos especiais do lote 5 passaram para o `pedir`: fora do Mercado Livre, nenhuma chamada ao
  backend escapa do cliente único. O kit ganhou um 4º parâmetro na fábrica de erro (a resposta inteira), para os erros que
  trazem outro campo além de `detalhes`: a análise do pente-fino na recusa da aprovação (422) e o cliente que já tem o
  telefone no cadastro rápido do PDV (409). Mudança de comportamento: a verificação do fornecedor na entrada de NF passa a
  avisar quando o servidor falha, em vez de responder "não cadastrado" (o que levava a cadastrar de novo).
- O que sobra em "funções iguais" e "mesmo nome" são variações de propósito (com parâmetro de casas, exportadas, ou
  porcentagem que já vem em %) e helpers que entram nas próximas etapas (`pedir`, `responderErro`).

## Desempenho (etapa 4: telas sob demanda)

Medido com `npx vite build` no mesmo código, antes e depois de trocar os imports das telas do núcleo por `lazy`
(`src/app/AppLayout.tsx`, função `tela`). "Primeira abertura" = o que o navegador baixa para abrir o sistema.

| | Antes | Depois |
|---|---|---|
| Primeira abertura (JS) | 3.724 kB · **1.137 kB gzip** | 1.313 kB · **422 kB gzip** (−63%) |
| Arquivos JS no build | 27 | 219 (cada tela no seu) |
| Tempo do build | 41 s | 20 s |

O que ainda pesa na primeira abertura: React, antd, o layout (menu, cabeçalho, painéis do caixa) e a Central do Dia.
Cada outra tela é baixada na primeira vez que o operador a abre (alguns kB a centenas de kB) e fica em cache.

## O que falta (combinado com o dono)

- **Mercado Livre no cliente único** (adiado em 2026-12-08, o dono vai mexer no ML mais para frente):
  `modulos/ecommerce/mercadolivre/mercadoLivreApi.ts` tem 66 `fetch` diretos, as únicas chamadas ao backend fora do
  `pedir`. Cuidado ao converter: publicação, preço e trava de prejuízo no canal. Depois disso a regra "fetch fora do
  cliente" deve ficar em 0 (só ficam de fora de propósito o ViaCEP e o `dataUrl` do editor de imagem).
- `localStorage` direto na tela (49 em 20 arquivos): próximo lote da etapa 5.
