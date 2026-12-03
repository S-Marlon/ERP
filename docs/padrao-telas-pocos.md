# Padrão das telas do módulo de poços

Toda tela nova ou revisada do módulo `HIDRAULICA_POCOS` segue esta linha, com as peças de
`Front/App/src/modulos/hidraulica/pocos/uiPocos.tsx`. O modelo é o formulário "Dados da obra" e a obra aberta.
Objetivo: telas iguais entre si, de leitura rápida, elegantes e compactas.

## Visual (aprovado na Central em 2026-12-03)
- **Azul petróleo** (`#0e7490`), fundo `#eef1f5`, cartões brancos com canto 12 e sombra leve, números tabulares.
- A página (`ObrasPocosPagina.tsx`) monta o esqueleto de todas as telas: **topo escuro** (`CabecalhoPocos.tsx`: marca,
  menu do módulo e busca) → **faixa escura** (na Central, o resumo do dia, os indicadores e os acessos rápidos; nas outras,
  a trilha, o título do grupo e as abas) → conteúdo **subindo por cima da faixa** (na Central, três colunas; nas outras,
  uma folha clara com a tela).
- Estilos em `temaPocos.css` (tudo dentro de `.pocos-tema`, classes `p-*`); tema antd do módulo em `TEMA_POCOS`
  (fonte 15, controles 36). Letra e espaçamentos um pouco maiores que o padrão do ERP, a pedido do usuário.
- Regras da Central (o que fazer por urgência, equipe e máquinas de hoje) em `centralHoje.ts`, com teste.
- Tela aberta (obra) põe o próprio cabeçalho na faixa com `NaFaixa` (`faixaPocos.tsx`): quem e onde, etapas, números e
  as partes como abas. Fichas (cliente e poço) usam a moldura `FichaVisual.tsx` na gaveta, com a mesma lógica.
- Vistas internas de uma tela (Atendimento, Documentos, Monitoramento, Plano, período do Resultado) ficam como abas na faixa
  com `AbasNaFaixa`; os números principais, com `NumerosNaFaixa` (`faixaPocos.tsx`). Avisos usam `CaixaAvisos`, não `Alert`;
  explicação sem ação vira `Nota` (texto cinza com filete) e números de uma parte viram `Blocos` (no lugar do `Statistic`;
  valem também dentro de modal e gaveta).

## Regras
1. **Lista à esquerda, trabalho à direita.** Tela com várias seções usa `ListaEtapas` à esquerda (nível, ✓ quando completa,
   resumo de uma linha, número de pendências) e mostra só a seção escolhida à direita.
2. **Título de seção** com `TituloSecao`: nome em 16 px, etiqueta de nível (obrigatório / recomendado / opcional) e uma frase
   cinza dizendo para que a seção serve. O que a seção oferece (ex.: chave "no relatório") vai à direita do título.
3. **Campo** com `CampoForm`: rótulo em cima (* quando obrigatório), o campo e a explicação curta embaixo só quando ajuda.
4. **Listas** com `BarraFiltros` (busca e filtros à esquerda, ações à direita) e a tabela num cartão com o número de linhas no título.
5. **Um botão principal por tela.** Ações secundárias em botões simples; as raras (voltar etapa, cancelar, arquivo) no menu "Mais".
   Barra de ações compacta com `BarraAcoes` (estado à esquerda, botões à direita).
6. **Números** em `QuadroValores` (uma coluna, rótulo cinza) e contas montadas linha a linha com `LinhaConta`.
   Cartões grandes de estatística só na Central e no Painel.
7. **Avisos só quando pedem ação**, em `CaixaAvisos`, cada um com o botão que resolve (laranja = conferir, vermelho = importante).
   Informação que não pede ação vai em texto cinza, não em caixa colorida.
8. **Compacto:** área com `AreaPocos` (até 1760 px, centralizada, margem lateral de 12 px), espaçamentos de 8 / 12 / 16 px, componentes `size="small"`.
9. **Cliente e lugar primeiro:** em listas e cabeçalhos, o cliente em destaque e o poço com bairro e cidade logo abaixo; o serviço por último.

## Telas já no padrão
- Obra aberta: partes da obra em `ListaEtapas` (agrupadas em Venda / Execução / Fechamento), `TituloSecao` em cada parte,
  "Valores e datas" em `QuadroValores`, conferência do poço em `CaixaAvisos`.
- Dados da obra (passo a passo com `ListaEtapas` e `TituloSecao numero`).
- Relatório técnico (dentro da obra e avulso): seções à esquerda, a escolhida à direita com a chave "no impresso",
  `BarraAcoes` com um só botão principal (Imprimir) e o resto em "Mais".
- Sinal e cobrança: a conta do saldo em `LinhaConta` (sem os cartões de estatística, que repetiam a conta).
- Fichas do cliente e do poço: cabeçalho com o cliente e o lugar, avisos em `CaixaAvisos`, as partes da ficha em
  `ListaETrabalho` (lista à esquerda com os números embaixo em `QuadroValores`, a parte escolhida à direita com `TituloSecao`).
- Clientes e poços: uma tela só no lugar das abas Clientes, Poços e Mapa (lista de clientes com os poços embaixo à
  esquerda, mapa com os poços da lista à direita; um clica e o outro acompanha).
- Listas (Obras e orçamentos, A receber, Materiais e Clientes e poços): `BarraFiltros` em cima (busca e filtro à
  esquerda, ações à direita); a contagem/total de cada situação vai no próprio filtro, sem cartões grandes.
- Central: `BarraAcoes` no topo, os atalhos do dia como cartões (é a tela de painel) e os totais dos contratos no título do quadro.
- Atendimento (contatos com `BarraFiltros` e atrasados em `CaixaAvisos`; indicadores em `QuadroValores` ao lado da tabela),
  Agenda e Manutenção (`BarraFiltros`, avisos com "Abrir"), Documentos de uma obra (`ListaEtapas`) e Configuração
  (`ListaETrabalho` com as seções e o que falta em cada uma). Cadastros (lead, compromisso, equipe, equipamento) com `CampoForm`.

## Ainda fora do padrão (próximas fases)
- Telas da obra por dentro (custos, cobrança, materiais, orçamento): ainda com `Alert` e `Statistic` antigos.
