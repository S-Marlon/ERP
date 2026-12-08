# Roteiro da limpeza do sistema (repetível)

Como fazer uma rodada de limpeza do código, do mesmo jeito da primeira (dezembro de 2026, etapas 1 a 5 em
`historico.md`). O objetivo é o sistema ficar **coerente consigo mesmo**: um jeito só de chamar o backend, de mostrar
erro, de formatar dinheiro, de imprimir. Para o operador, nada muda de lugar; o que muda é que tudo se comporta igual.

Limpeza é **refatoração**: mudar o código sem mudar o que o sistema faz. Quando uma troca muda o comportamento (mesmo
para melhor), isso é dito no relatório ao dono, e a troca fica num commit separado se for grande.

## Quando fazer

- Quando a auditoria mostrar número subindo (rodar o resumo de vez em quando: `npx tsx scripts/auditoria/auditar.ts`).
- Antes de começar um módulo grande, para ele nascer em cima do kit, e não copiando código antigo.
- Ao terminar um período de "fazer funcionar rápido" (muita tela nova em pouco tempo).
- Aos poucos: toda vez que uma tela for alterada, ela já sai no padrão do que foi mexido (conformidade + kit).

## Princípios

1. **Medir antes e depois.** Sem número não dá para saber se melhorou. Cada lote vira uma coluna em `historico.md`.
2. **Lotes pequenos, um assunto por lote.** O dono testa e diz "segue" antes do próximo. Um lote que dá problema
   volta inteiro com `git revert`.
3. **Do mais seguro para o mais arriscado** (ordem abaixo). Tela que mexe em estoque, caixa, financeiro, nota fiscal
   ou canal (Mercado Livre) vai num lote só dela, com cuidado redobrado.
4. **O que tem comportamento especial fica de fora e é anotado.** É melhor deixar 3 chamadas para o lote seguinte do
   que mudar sem querer o que a tela faz (ex.: o cadastro rápido do PDV usa o cliente que volta no erro 409).
5. **Não mexer no que foi combinado como pendência** (CLAUDE.md, "Pendências conhecidas": login/tenant, telas com dados
   de exemplo, Mercado Livre) nem na estrutura do banco (isso é script SQL aprovado pelo dono).
6. **O módulo Obras de poços é isolado**: pode usar o kit do núcleo, mas não passa a ler nada da loja.

## Ordem dos tipos de limpeza (do menos para o mais arriscado)

| # | Tipo | Exemplo da primeira rodada | Risco |
|---|---|---|---|
| 1 | Apagar o que ninguém usa | 10 arquivos órfãos (1.452 linhas), 66 exports mortos, `console.log` | Quase nenhum (o git guarda) |
| 2 | Helpers únicos (kit) | `brl`, `hojeIso`, `esc` no front; `tenantDe`, `operadorDe`, `r2` no backend | Baixo: troca mecânica, com teste do helper |
| 3 | Um jeito só para cada assunto | cliente HTTP único (`pedir`), erros do backend (`responderErro`), impressão (`imprimirHtml`) | Médio: muda mensagens; testar as telas |
| 4 | Desempenho | telas sob demanda (`lazy`): primeira abertura de 1.137 → 422 kB | Médio: conferir que toda tela abre |
| 5 | Aos poucos | `localStorage` com leitura validada, `any` → tipo, arquivos grandes divididos | Varia: só nas telas que forem mexidas |

## Passo a passo de um lote

### 1. Medir (em `Front/App`)
- `npx tsx scripts/auditoria/auditar.ts --relatorio`: grava `relatorio.md` e mostra os números do resumo.
- `npx tsc --noEmit -p tsconfig.app.json`: anotar quantos erros há (a limpeza não pode aumentar). Rodar em segundo plano,
  gravando num arquivo, porque ele demora e pesa.
- No backend: `npx tsc --noEmit -p .` (só o erro antigo de `stock-audit.ts`).
- Para desempenho: `npx vite build` (tamanho da primeira abertura e tempo do build).

### 2. Escolher o lote
- Pelo relatório, pegar um assunto e uma fatia (ex.: "os arquivos de API menores", "a tela de staging").
- Listar os pontos e separar os que têm **comportamento especial** (lê um campo a mais do erro, cai em silêncio quando
  falha, confere o tipo da resposta). Esses vão à mão ou ficam para depois, anotados.

### 3. Fazer
- Troca repetida em muitos arquivos: um script temporário (codemod com a API do TypeScript ou Python), rodado primeiro
  "a seco" para conferir o que vai trocar. **O script nunca entra no commit** (fica na pasta temporária).
- O resto à mão, arquivo por arquivo.
- O que o kit não cobre: primeiro melhorar o kit (com teste), depois usar. Ex.: a fábrica de erro do `pedir` ganhou a
  resposta inteira para o erro 422 da aprovação do lote levar a análise.

### 4. Conferir
- `tsc` do front e do backend: no máximo o mesmo número de antes, e nenhum erro nos arquivos mexidos.
- Todos os testes: `for f in $(git ls-files 'src/**/*.test.ts'); do npx tsx "$f"; done` (front) e os do backend.
- Conformidade nas telas mexidas: `npx tsx scripts/conformidade/verificar.ts <arquivos>`. As pendências são **informadas**,
  não corrigidas sem o dono pedir.
- Ler o `git diff` inteiro antes do commit.

### 5. Registrar
- Rodar `--relatorio` de novo e acrescentar a coluna do lote em `historico.md`, com uma nota: o que mudou, o que ficou de
  fora e por quê, e qualquer mudança de comportamento.
- Dois commits: `refactor(area): ...` (o código) e `chore(auditoria): histórico ...` (os números).
- O que foi adiado de propósito vai para "O que falta" em `historico.md` (e, se for combinado com o dono, para as
  pendências do CLAUDE.md).

### 6. Contar ao dono
- O que mudou **para o operador** (mensagens, telas, impressão), não só para o código.
- **O que testar**, tela por tela, e se o backend precisa ser reiniciado (`rs`).
- O que ficou de fora e qual seria o próximo lote.

## Armadilhas que já aconteceram

| Armadilha | Como evitar |
|---|---|
| Arquivo com quebra de linha do Windows (CRLF) ganhou linhas LF misturadas | O script lê e grava preservando a quebra do arquivo |
| Codemod apagou uma função exportada que outro arquivo usava | Rodar a seco e conferir; o `tsc` pega (17 erros na hora) |
| `return pedir(...)` dentro de `try/catch` não cai no `catch` | Usar `return await pedir(...)` |
| `pedir(...)` sem tipo devolve `unknown` e quebra o `tsc` | Escrever o tipo (`pedir<Tipo>`, ou `pedir<any>` para deixar à vista) |
| Expressão regular não pegou tipo com `;` dentro (`Promise<{ a: X; b: Y }>`) | Contar quantas trocou e conferir o que sobrou com `grep` |
| Erro que trazia um campo a mais (análise, cliente existente) perdeu o campo | Usar a fábrica de erro do `pedir` (recebe a resposta inteira) |
| Falha do servidor virava "não cadastrado" e a tela oferecia cadastrar de novo | Falha é erro, não "vazio" (padrão de mensagens em `docs/conformidade/regras.md`) |
| Backend rodando a versão antiga (nodemon não recarregou) | Conferir a hora do processo na porta 3001; pedir `rs` |

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| Regras da auditoria (o que é contado) | `Front/App/scripts/auditoria/auditoria.ts` (com teste) e `auditar.ts` |
| Números de cada rodada | `docs/auditoria/historico.md` |
| Foto do momento (lista completa) | `docs/auditoria/relatorio.md` |
| O que cada item quer dizer e o jeito padrão | `docs/auditoria/README.md` |
| Padrão das telas e das mensagens de erro | `docs/conformidade/regras.md` |
| Kit do núcleo | front `shared/` (`api/cliente.ts`, `utils/formatar.ts`, `formularios/`, `core/impressao`, `core/tabelas`); backend `infra/` (`requisicao.ts`, `numeros.ts`, `erros.ts`) |
