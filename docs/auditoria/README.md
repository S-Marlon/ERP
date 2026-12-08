# Auditoria de código (débito técnico)

A conformidade (`docs/conformidade/`) confere **as telas** (o que o operador vê). A auditoria confere **o código por
dentro**: o que sobrou de quando o importante era "botar para funcionar" e agora deixa o sistema mais pesado, repetido
ou incoerente consigo mesmo. Nomes técnicos: *código morto* (dead code), *duplicação* (DRY: não se repita),
*padronização* e *desempenho*. A correção é a *refatoração*: mudar o código sem mudar o que o sistema faz.

## Como rodar (em `Front/App`)
| O quê | Comando |
|---|---|
| Resumo no terminal (front e backend) | `npx tsx scripts/auditoria/auditar.ts` |
| Relatório completo (`relatorio.md`) | `npx tsx scripts/auditoria/auditar.ts --relatorio` |
| Teste das regras da auditoria | `npx tsx scripts/auditoria/auditoria.test.ts` |
| Tamanho do pacote do front | `npx vite build` (o aviso de "chunk" maior que 500 kB é o que interessa) |

O script só lê; não corrige nada. Regras em `scripts/auditoria/auditoria.ts` (puras, com teste).

## O que cada item quer dizer e como tratar
| Item | O que é | Como tratar |
|---|---|---|
| **Arquivo órfão** | Ninguém importa (a partir de `main.tsx`/`server.ts`, testes e scripts). | Conferir se não é tela que deveria estar no menu; senão apagar (o git guarda). |
| **Export morto** | Exportado e não usado em lugar nenhum, nem no próprio arquivo. | Apagar. |
| **Export só interno** | Exportado, mas só o próprio arquivo usa. | Baixa prioridade: tirar o `export` quando mexer no arquivo. |
| **Função igual em vários arquivos** | Mesmo código (sem contar espaços) em arquivos diferentes. | Uma vai para `shared/` (front) ou `infra/` (backend) e as outras importam. |
| **Mesmo nome em 3+ arquivos** | Helper reescrito (`brl`, `tenantDe`, `esc`...), às vezes com diferença sutil. | Unificar; se a diferença for de propósito, dar nomes diferentes. |
| **Bloco copiado** | 10+ linhas iguais em arquivos diferentes. | Componente ou função comum. |
| **Padrões feitos à mão** | `fetch` na tela, dinheiro formatado à mão, `window.open` para imprimir, `localStorage` solto, `console.log`, `any`, erro 500 genérico. | Usar o jeito padrão do sistema (tabela abaixo). |
| **Arquivo grande** | 700+ linhas. | Dividir quando a tela for alterada (componentes + regras puras). |

### Jeito padrão (o que o código novo usa)
| Assunto | Padrão |
|---|---|
| Chamar o backend | `xApi.ts` da área (tipos, mensagens de erro); a tela não usa `fetch` |
| Mostrar dinheiro, %, data, escapar HTML (front) | `shared/utils/formatar.ts`: `brl`, `brlOuTraco`, `brl0`, `brl4`, `brlTexto` (WhatsApp/PDF), `pct`, `pct0`, `hojeIso`, `dataBr`, `esc` |
| Loja, operador e arredondamento (backend) | `infra/requisicao.ts` (`tenantDe`, `operadorDe`) e `infra/numeros.ts` (`r2`, `r4`, `f4`, `nulo`) |
| Imprimir | `imprimirHtml` (`shared/core/impressao/saida.ts`): abre a impressão direto, sem aba nova |
| Paginação/ordenação de tabela | `usePaginacao`, `ordenarTexto/Numero/Data` (`shared/core/tabelas/`) |
| Campos de formulário | kit `shared/formularios/` |
| Erro no backend | classe `ErroXxx` com status e mensagem para o operador |

## Plano em etapas (combinado com o dono; uma etapa por vez, cada uma com seus commits)
A ordem vai do mais seguro (só apaga o que ninguém usa) para o que mexe em muitas telas.

1. **Limpeza sem risco**: apagar os arquivos órfãos e os exports mortos; tirar `console.log`; os tipos do PDV que
   existem em dobro (`pdv/types/index.ts` × `cart.types.ts`/`sale.types.ts`/`product.types.ts`).
2. **Helpers únicos**
   - front: `shared/utils/formatar.ts` (`brl`, `brl0`, `pct`, `hoje`, `esc`...), trocando as cópias;
   - backend: `infra/requisicao.ts` (`tenantDe`, `operadorDe`, `responderErro`, `r2/r4`, `texto/nulo`).

   É troca mecânica, com teste do helper.
3. **Cliente HTTP único no front**: um `pedir()` em `shared/api/` (endereço, JSON, mensagem de erro, aviso "reinicie
   o backend") no lugar dos `pedir/requisitar/corpo` repetidos; depois tirar o `fetch` de dentro das telas.
4. **Desempenho**: carregar as telas sob demanda (`React.lazy` nas rotas). Hoje o front abre tudo num arquivo de
   ~3,8 MB (1,2 MB comprimido); com as rotas sob demanda, a primeira tela baixa só o que usa.
5. **Aos poucos, junto com a conformidade**: impressão por `imprimirHtml`, `localStorage` com leitura validada,
   erro 500 → `ErroXxx`, `any` → tipo, arquivos grandes divididos. Só nas telas que forem mexidas.

Ao terminar uma etapa: rodar `--relatorio` de novo e conferir que os números caíram (o relatório é a foto do momento).
