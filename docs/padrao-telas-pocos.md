# Padrão das telas do módulo de poços

Toda tela nova ou revisada do módulo `HIDRAULICA_POCOS` segue esta linha, com as peças de
`Front/App/src/modulos/hidraulica/pocos/uiPocos.tsx`. O modelo é o formulário "Dados da obra" e a obra aberta.
Objetivo: telas iguais entre si, de leitura rápida, elegantes e compactas.

## Regras
1. **Lista à esquerda, trabalho à direita.** Tela com várias seções usa `ListaEtapas` à esquerda (nível, ✓ quando completa,
   resumo de uma linha, número de pendências) e mostra só a seção escolhida à direita.
2. **Título de seção** com `TituloSecao`: nome em 16 px, etiqueta de nível (obrigatório / recomendado / opcional) e uma frase
   cinza dizendo para que a seção serve. O que a seção oferece (ex.: chave "no relatório") vai à direita do título.
3. **Campo** com `CampoForm`: rótulo em cima (* quando obrigatório), o campo e a explicação curta embaixo só quando ajuda.
4. **Um botão principal por tela.** Ações secundárias em botões simples; as raras (voltar etapa, cancelar, arquivo) no menu "Mais".
   Barra de ações compacta com `BarraAcoes` (estado à esquerda, botões à direita).
5. **Números** em `QuadroValores` (uma coluna, rótulo cinza) e contas montadas linha a linha com `LinhaConta`.
   Cartões grandes de estatística só na Central e no Painel.
6. **Avisos só quando pedem ação**, em `CaixaAvisos`, cada um com o botão que resolve (laranja = conferir, vermelho = importante).
   Informação que não pede ação vai em texto cinza, não em caixa colorida.
7. **Compacto:** área com `AreaPocos` (até 1360 px, centralizada), espaçamentos de 8 / 12 / 16 px, componentes `size="small"`.
8. **Cliente e lugar primeiro:** em listas e cabeçalhos, o cliente em destaque e o poço com bairro e cidade logo abaixo; o serviço por último.

## Telas já no padrão
- Obra aberta (cabeçalho, partes da obra, valores e datas, conferência do poço), Dados da obra, relatório técnico dentro da obra.
