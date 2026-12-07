# Conformidade das telas (padrão do sistema)

Os detalhes que todo mundo esquece, escritos uma vez. Ao mexer numa tela, ela é conferida contra esta lista. O que
estiver fora vira **pendência da tela**: o dono do sistema decide se aplicamos o padrão ou se registramos uma
**exceção** para aquela tela (com o motivo).

- **Verificador** (rodar em `Front/App`):
  - `npx tsx scripts/conformidade/verificar.ts <arquivo ou pasta>`: detalhe da tela que estamos mexendo.
  - `npx tsx scripts/conformidade/verificar.ts`: resumo do sistema.
  - `--relatorio`: grava `docs/conformidade-pendencias.md`.
- **Exceções:** `Front/App/scripts/conformidade/excecoes.json`, no formato `{ "src/.../Tela.tsx": { "CODIGO": "motivo (data)" } }`.
  O relatório lista as exceções que podem sair (a tela já ficou no padrão).
- **Regra nova:** detectável → `scripts/conformidade/regras.ts` (com teste); manual → `REGRAS_MANUAIS` e a tabela abaixo.

## Regras que o verificador detecta

| Código | Regra | Como corrigir |
|---|---|---|
| `ARQUIVO_ARRASTAR` | Envio de arquivo aceita arrastar e soltar | `Upload.Dragger` ou área de soltar (como `entradaNf/fila/SoltarXml`) |
| `CAMPO_DO_KIT` | Número, dinheiro e quantidade com o kit de formulários | `CampoDinheiro`, `CampoQuantidade`, `CampoPercentual`, `CampoNumero` |
| `ANTD6` | Propriedades do antd 6 | `destroyOnHidden`, `variant="borderless"`, `titlePlacement`, `styles={{ body }}`, `popupMatchSelectWidth`, `items` |
| `NAVEGAR_SEM_RECARREGAR` | Link interno sem recarregar a página | `navigate('/rota')` em vez de `href="/rota"` |
| `CONFIRMACAO_DO_SISTEMA` | Confirmações e avisos do sistema | `Popconfirm`/`Modal.confirm`, `message`/`notification` (sem `alert`, `confirm`, SweetAlert) |
| `SEM_CONSOLE_LOG` | Sem `console.log` esquecido | remover, ou `console.error` quando for erro |
| `ENDERECO_DO_BACKEND` | Endereço do backend só pelo config | `API_URL` de `shared/api/config.ts` |
| `SEM_DADOS_DE_EXEMPLO` | Sem dados de exemplo fixos | buscar do backend; senão "—" e Tag "Dados de exemplo" |

## Regras conferidas olhando a tela

| Código | Regra |
|---|---|
| `VARIOS_DE_UMA_VEZ` | Quando o trabalho vem em lote (XML, fotos, itens), dá para escolher vários de uma vez (fila, ação em lote) |
| `BOTAO_CARREGANDO` | Botão que chama o backend mostra "carregando" e não aceita clique duplo |
| `ICONE_COM_DICA` | Botão só com ícone tem Tooltip dizendo o que faz |
| `CONFIRMA_O_QUE_APAGA` | Excluir, cancelar ou descartar pede confirmação e diz o que acontece |
| `LISTA_VAZIA_EXPLICA` | Lista vazia diz por que está vazia e qual o próximo passo |
| `ERRO_CLARO` | Erro do backend aparece em português; rota 404 diz "reinicie o backend (rs)" |
| `DATA_E_DINHEIRO` | Datas DD/MM/AAAA (formatadas no SQL) e dinheiro em R$ com 2 casas |
| `DOCUMENTOS_DO_KIT` | CPF/CNPJ, telefone, CEP e UF com os campos do kit (`CampoCpfCnpj`, `CampoTelefone`, `CampoCep`, `CampoUf`) |
| `CERTIFICADO_A1` | Função que fala com a SEFAZ usa `<ExigeCertificado>` (ver `docs/plano-certificado-a1.md`) |
| `NAO_PERDE_TRABALHO` | Trabalho em andamento não se perde ao trocar de tela ou recarregar (rascunho salvo) |
| `ATALHO_ENTRE_TELAS` | Tela que depende de outra tem botão para ir até ela (ex.: Patrimônio → Entrada de NF) |
| `BUSCA_EM_LISTA_LONGA` | Lista que cresce tem busca e/ou filtro |
