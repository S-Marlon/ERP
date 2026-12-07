# Conformidade das telas — roteiro

Esta pasta guarda o **padrão do sistema** para as telas e o que está fora dele. Os detalhes que todo mundo esquece
ficam escritos uma vez: ao mexer numa tela, ela é conferida, e o que estiver fora vira **pendência da tela**. O dono
do sistema decide se aplicamos o padrão ou registramos uma **exceção** para aquela tela, com o motivo.

| Arquivo | O que é |
|---|---|
| `README.md` | Este roteiro: como fazer cada tipo de análise |
| `regras.md` | O checklist: regras detectadas pelo verificador e regras conferidas olhando a tela |
| `excecoes.json` | Exceções aprovadas: tela + regra + motivo (com data) |
| `pendencias.md` | Relatório gerado pelo verificador (não editar à mão) |

O código do verificador fica em `Front/App/scripts/conformidade/` (`regras.ts` com teste, `verificar.ts`).

## 1. Ao alterar uma tela (sempre)

1. Rodar o verificador na tela ou na pasta que foi mexida (em `Front/App`):
   `npx tsx scripts/conformidade/verificar.ts src/areas/<area>/<tela ou pasta>`
2. Conferir as **regras manuais** de `regras.md` que se aplicam ao que foi mexido (ex.: tela nova de exclusão → níveis
   de exclusão; envio de arquivo → vários de uma vez).
3. No fim da resposta, um bloco **Conformidade** com as pendências daquela tela: o que é novo (introduzido agora) e o
   que já existia.
4. **Não corrigir sem o usuário pedir.** Ele decide, regra por regra:
   - **aplicar** → corrigir a tela;
   - **exceção** → registrar em `excecoes.json` com o motivo e a data;
   - **depois** → fica como pendência (aparece no relatório).
5. O que for **feito novo já nasce no padrão** (não precisa perguntar).

## 2. Relatório geral (quando pedido)

1. `npx tsx scripts/conformidade/verificar.ts --relatorio` → atualiza `pendencias.md`.
2. Resumir ao usuário: total por regra, as telas com mais pendências e as exceções que podem sair.
3. Sugerir a ordem de correção: primeiro as **mecânicas** (troca de nome de propriedade do antd 6, `console.log`),
   que dá para fazer em bloco com risco baixo; depois as que mudam o comportamento (arrastar, confirmações), tela a tela.

## 3. Criar ou mudar uma regra

- **Detectável no código:** acrescentar em `REGRAS` (`Front/App/scripts/conformidade/regras.ts`) com teste em
  `regras.test.ts`. Antes, medir os alarmes falsos no sistema inteiro: regra que acusa muito o que está certo
  atrapalha mais do que ajuda (melhor deixar manual).
- **Só olhando:** acrescentar em `REGRAS_MANUAIS` (mesmo arquivo, para aceitar exceção) e na tabela de `regras.md`.
- Rodar `--relatorio` de novo e contar ao usuário quantas telas a regra nova pegou.

## Formato do bloco "Conformidade" na resposta

```
Conformidade (src/areas/patrimonio):
- novo: nenhuma
- já existia: ICONE_COM_DICA (1) — botão de recarregar sem dica, linha 380
Aplico, deixo como exceção ou fica para depois?
```
