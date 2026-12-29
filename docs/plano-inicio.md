# Tela Início personalizável

Feito em 2026-12-29. A tela `/` é o Início de **todas** as empresas (antes: central do dia na loja; central de poços
ou painel financeiro nas empresas de serviço).

## Como funciona
- **Cartões:** cada um mostra um resumo e tem "Abrir" para a tela completa. Do núcleo (`Front/App/src/areas/inicio/cartoesNucleo.tsx`):
  Tarefas do dia (loja; a central do dia completa foi para `/inicio/tarefas`), Vendas e caixa de hoje (loja), Financeiro,
  Produtos consignados (empresa parceira de consignação) e Atalhos. Dos módulos, pelo registro (`inicio` em
  `modulos/registroModulos.tsx`): Poços, Frota, Montagens e Mercado Livre. Módulo desligado = cartão some.
- **Personalizar:** ligar/desligar, ordem, tamanho (destaque = linha inteira, normal = meia, compacto = um terço) e as telas
  dos Atalhos. "Guardar para mim" grava o do usuário; o ADM tem "Guardar como padrão da empresa"; "Voltar ao padrão" apaga o do usuário.
- **Prioridade:** usuário > padrão da empresa > padrão do código (loja: Tarefas em destaque; poços: Poços em destaque).
  Cartão novo (módulo ligado depois) entra no fim, visível. Regras puras em `areas/inicio/layoutInicio.ts` (com teste).
- **Banco:** `sistema_inicio_layouts` (uma linha por usuário; `id_usuario` NULL = padrão da empresa), layout em JSON.
  Backend em `Backend/src/areas/sistema/inicio/` (`/api/sistema/inicio/layout`). Sem a tabela a tela funciona com o padrão.

## Cartão novo
1. Componente que recebe `{ tamanho, atalhos }` e usa o kit `areas/inicio/kitCartaoInicio.tsx` (`useCarga`, `ConteudoCartao`,
   `NumerosCartao`, `LinhaCartao`, `linhasDoTamanho`).
2. Núcleo: entrada em `CARTOES_NUCLEO`. Módulo: entrada em `inicio` do módulo no registro, com o componente em `lazy`.
3. `id` em MAIÚSCULAS (é o que fica gravado no layout); `ordem` e `tamanho` dão o padrão; `pacotes` ou `condicao` limitam onde aparece.
