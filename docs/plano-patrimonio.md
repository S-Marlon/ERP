# Patrimônio (Financeiro › Patrimônio) — plano

Combinado com o dono em 2026-12-07. Motivo: **transporte e junção de empresas** — cada bem guarda de quem veio
(`proprietario`) e quanto valia na data, para separar no futuro se precisar.

## Decisões
- Só **bens da empresa** (máquinas e ferramentas, móveis e expositores, informática, instalações). Dezenas de bens.
- **Produtos à venda não entram**: os do outro lado serão contados item por item no **inventário de estoque** (assunto à parte).
- **Veículos não entram** (ficam no Gestor de frotas). Equipamento do módulo de Poços também não (sistema à parte).
- Sem plaqueta/etiqueta por enquanto; o número `PAT-0001` existe para o dia em que quiser.
- Um bem por linha, ou um lote igual (ex.: 6 cadeiras) com quantidade; o valor da avaliação é do lote.

## Estrutura (script rodado em 2026-12-07)
- `patrimonio_ativos`: o bem (descrição, categoria, marca/modelo, série, quantidade, local, estado, situação,
  proprietário, origem, aquisição, ligação com o item ATV de NF, baixa).
- `patrimonio_ativos_avaliacoes`: cada avaliação com data, critério, fonte e motivo; nunca sobrescreve. O valor atual
  é o da mais recente.

## Regras (`Backend/src/areas/patrimonio/patrimonio.ts`, com teste)
- Sugestão de valor = preço de um novo hoje × quantidade × fator do estado (novo 1 · bom 0,8 · regular 0,6 · ruim 0,35)
  × fator da idade (linha reta pela vida útil: 10 anos; informática 5), sem cair abaixo de 20%. Sem data de compra,
  só o estado. É sugestão: quem avalia aceita ou ajusta.
- Baixa (vendido, descartado, devolvido ao sócio) pede data e motivo; excluir é só para cadastro errado.
- "Trazer do depósito Patrimônio": cria a ficha dos itens que vieram de NF como ativo, com o custo da nota como
  primeira avaliação (critério NF). O estoque não muda.

## Telas
Lista com total e total por proprietário (clicar filtra), levantamento rápido (um bem atrás do outro; local,
proprietário e categoria ficam para o próximo), ficha com o histórico de avaliações e a calculadora da sugestão, e a
relação de bens para imprimir, agrupada por proprietário e com linhas de assinatura (anexo da junção).

## A fazer
- Foto do bem (a coluna `foto` já existe; falta o envio).
- Nota fiscal com item ativo criar a ficha sozinha na aprovação (hoje usa o botão "Trazer do depósito").
