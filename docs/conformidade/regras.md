# Checklist de conformidade das telas

Roteiro de uso em `README.md`. Exceções em `excecoes.json`. Os códigos são os mesmos do verificador e das exceções.

## Regras que o verificador detecta

| Código | Regra | Como corrigir |
|---|---|---|
| `ARQUIVO_ARRASTAR` | Envio de arquivo aceita arrastar e soltar | `Upload.Dragger` ou área de soltar (como `entradaNf/fila/SoltarXml`) |
| `CAMPO_DO_KIT` | Número, dinheiro e quantidade com o kit de formulários | `CampoDinheiro`, `CampoQuantidade`, `CampoPercentual`, `CampoNumero` |
| `ANTD6` | Propriedades do antd 6 | `destroyOnHidden`, `variant="borderless"`, `titlePlacement`, `styles={{ body }}`, `popupMatchSelectWidth`, `items` |
| `ICONE_COM_DICA` | Botão só com ícone tem dica | `<Tooltip title="O que faz">` (ou Popconfirm com título) |
| `NAVEGAR_SEM_RECARREGAR` | Link interno sem recarregar a página | `navigate('/rota')` em vez de `href="/rota"` |
| `CONFIRMACAO_DO_SISTEMA` | Confirmações e avisos do sistema | `Popconfirm`/`Modal.confirm`, `message`/`notification` (sem `alert`, `confirm`, SweetAlert) |
| `SEM_CONSOLE_LOG` | Sem `console.log` esquecido | remover, ou `console.error` quando for erro |
| `ENDERECO_DO_BACKEND` | Endereço do backend só pelo config | `API_URL` de `shared/api/config.ts` |
| `CHAMADA_PELO_CLIENTE` | Tela chama o backend pela API da área, que usa o cliente único (sem `fetch` na tela) | função no `xApi.ts` da área com `pedir<T>(url, init, 'Erro ao ...')`; a tela mostra `e.message` no `catch` (ver "Mensagens de erro" abaixo) |
| `SEM_DADOS_DE_EXEMPLO` | Sem dados de exemplo fixos | buscar do backend; senão "—" e Tag "Dados de exemplo" |
| `TABELA_PAGINACAO_DO_SISTEMA` | Paginação da tabela pela preferência do sistema (em cima/embaixo, itens por página, total) | `const paginacao = usePaginacao()` → `<Table pagination={paginacao} size={useTamanhoTabela()}>` (`shared/core/tabelas`); `pagination={false}` só em lista curta ou que precisa ficar inteira |

## Mensagens de erro (padrão do sistema)

O operador precisa saber **o que aconteceu e o que fazer**, sem termo técnico. A mensagem nasce num lugar só e passa
inteira até a tela:

```
backend: regra de negócio → ErroXxx(status, mensagem)   catch → responderErro(res, e, 'Erro ao ...')   (infra/erros.ts)
front:   xApi.ts → pedir<T>(url, init, 'Erro ao ...')   (shared/api/cliente.ts)   tela: catch (e) → message.error(e.message)
```

| Situação | O que o operador lê | Quem monta |
|---|---|---|
| Backend desligado ou sem rede | "Sem conexão com o servidor: confira se o backend está ligado." | `pedir` |
| Rota nova que o backend ainda não conhece | "Rota não encontrada: reinicie o backend (rs)." | `pedir` |
| Regra de negócio recusou | a mensagem da regra ("Caixa fechado: abra o caixa para vender.") | `ErroXxx` no backend |
| Cadastro repetido | a mensagem da tela (`duplicado`) ou "Já existe um cadastro com esses dados (valor repetido)." (409) | `responderErro` |
| Registro em uso por outro | "Não dá para apagar: o registro está em uso em outro lugar do sistema." (409) | `responderErro` |
| Item ligado que sumiu | "Um item ligado a este registro não existe mais. Recarregue a tela e tente de novo." (400) | `responderErro` |
| Duas pessoas mexendo ao mesmo tempo | "O registro estava sendo alterado em outra tela ao mesmo tempo. Tente de novo." (409) | `responderErro` |
| Script do banco não rodado | "Erro ao … O banco está sem uma tabela ou coluna nova: confira se o último script do banco foi rodado." | `responderErro` |
| Banco fora do ar | "Sem conexão com o banco de dados (servidor fora do ar ou internet caiu). Tente de novo em instantes." (503) | `responderErro` |
| Erro inesperado | "Erro ao …" (texto padrão da chamada); o detalhe técnico vai só para o console do backend | `responderErro` |

Regras:
- **Backend:** no `catch`, sempre `responderErro(res, e, 'Erro ao <ação>.')`; nunca `res.status(500).json(...)` à mão. Regra
  de negócio lança `ErroXxx` com status (400/404/409/422) e frase para o operador.
- **Front (API):** toda chamada pelo `pedir` com o texto padrão `'Erro ao <ação>.'`. Erro que traz mais que a mensagem
  (lista de motivos, análise, cliente existente) usa a fábrica de erro do `pedir` (4º parâmetro), sem ler a resposta à mão.
- **Front (tela):** `catch (e) { message.error(e.message) }` — o texto fixo no `catch` esconde o motivo que o backend mandou.
  Texto fixo só para o que não vem do backend (copiar para a área de transferência, abrir arquivo local).
- **Falha não é "vazio":** quando a consulta falha, a tela diz que falhou; não mostra lista vazia nem "não cadastrado"
  (isso leva a cadastrar de novo). Exceção: aviso opcional que não atrapalha o trabalho (pode ficar em silêncio).
- Frase curta, em português do balcão, com o próximo passo quando houver ("abra o caixa", "reinicie o backend (rs)").

## Regras conferidas olhando a tela

### Segurança do dado

| Código | Regra |
|---|---|
| `EXCLUSAO_POR_NIVEL` | Exclusão confirmada conforme o nível (abaixo) |
| `PREVIA_ANTES_DE_LOTE` | Ação em lote mostra a prévia (quantos e quais) antes de aplicar, como o "Montar pela regra" da Armazenagem |
| `SOMENTE_LEITURA_EXPLICA` | Registro fechado (aprovado, importado, cancelado) diz por que não dá para editar e onde mexer |
| `QUEM_E_QUANDO` | Ação que muda dado importante grava o operador e a data |
| `NAO_PERDE_TRABALHO` | Trabalho em andamento não se perde ao trocar de tela ou recarregar (rascunho salvo) |
| `CERTIFICADO_A1` | Função que fala com a SEFAZ usa `<ExigeCertificado>` (ver `docs/plano-certificado-a1.md`) |

#### Níveis de exclusão

| Nível | Quando | Como confirmar |
|---|---|---|
| **1 · Simples** | Some só aquilo, sem histórico e sem efeito em outra tela: linha de formulário, rascunho, filtro salvo, vaga reservada | `Popconfirm` dizendo o que sai ("Tirar este item da lista?") |
| **2 · Delicada** | Cadastro com histórico ou ligado a outras telas, ou vários de uma vez: item do catálogo, cliente, móvel montado, lote de itens | Modal com o **impacto** ("vai tirar 12 itens; 3 têm vendas") + **segunda confirmação** (marcar "Entendi" ou digitar o nome/número) + botão vermelho. Depois, mensagem dizendo o que foi feito. Exemplo: `catalogo/skus/ExclusaoItensModal` |
| **3 · Não se exclui** | O que já mexeu em estoque, caixa, financeiro ou nota fiscal: venda concluída, entrada aprovada, movimento, pagamento, nota emitida | Não tem "excluir": tem **estornar/cancelar com motivo**, e o registro fica no histórico (ou inativar) |

Na dúvida entre dois níveis, usar o mais alto.

### Operação

| Código | Regra |
|---|---|
| `VARIOS_DE_UMA_VEZ` | Quando o trabalho vem em lote (XML, fotos, itens), dá para escolher vários de uma vez (fila, ação em lote) |
| `BOTAO_CARREGANDO` | Botão que chama o backend mostra "carregando" e não aceita clique duplo |
| `PROGRESSO_EM_TAREFA_LONGA` | Tarefa demorada mostra progresso e não trava a tela |
| `FOCO_E_TECLADO` | Formulário rápido abre com o foco no 1º campo; Enter salva, Esc fecha |
| `FILTROS_LEMBRADOS` | Lista com filtros guarda os filtros ao voltar para ela |
| `BUSCA_EM_LISTA_LONGA` | Lista que cresce tem busca e/ou filtro |
| `ATALHO_ENTRE_TELAS` | Tela que depende de outra tem botão para ir até ela (ex.: Patrimônio → Entrada de NF) |
| `IMPRIMIR_EXPORTAR` | Lista que vai para o papel ou para o contador tem imprimir e/ou CSV |
| `CABE_NO_BALCAO` | A tela funciona em 1366×768 sem rolagem para o lado |
| `KIT_DE_TELA` | Tela de área (lista, painel, relatório) usa o esqueleto `<Tela>` de `shared/components/tela/Tela.tsx`: faixa com o grupo do menu, título, explicação curta, ações à direita, abas (vistas da tela) e os números principais (o que filtra é clicável e fica marcado); o conteúdo vai em cartões. Telas já no kit: Financeiro (todas), Patrimônio e Vendas (menos o PDV, que é tela de operação) |

#### Tabelas

Padrão definido em Configurações › Preferências do Sistema › Tabelas (paginação em cima/embaixo, itens por página, total,
tabela compacta). Código em `Front/App/src/shared/core/tabelas/`.

| Código | Regra |
|---|---|
| `TABELA_PAGINACAO_DO_SISTEMA` | (detectada) paginação pela preferência do sistema, com `usePaginacao()` |
| `TABELA_ORDENAVEL` | Colunas de texto, número, data e situação ordenam ao clicar no título: `sorter: ordenarTexto(l => l.nome)`, `ordenarNumero`, `ordenarData` (acentos não atrapalham; vazio fica no fim). Coluna de ação não precisa |
| `TABELA_FILTROS` | Coluna com poucos valores (situação, tipo, destino) tem filtro no título (`filters`); lista que cresce tem busca (`BUSCA_EM_LISTA_LONGA`) e os filtros são lembrados (`FILTROS_LEMBRADOS`) |

### Comunicação

| Código | Regra |
|---|---|
| `LISTA_VAZIA_EXPLICA` | Lista vazia diz por que está vazia e qual o próximo passo |
| `ERRO_CLARO` | Erro do backend chega ao operador com o motivo, em português, no padrão de mensagens (abaixo) |
| `TERMOS_DO_BALCAO` | Textos na língua do operador; termo técnico (staging, NSU, CFOP) vem com explicação |
| `NUMERO_COM_ORIGEM` | Total ou indicador diz de onde vem (tooltip com a conta ou o período) |
| `DATA_E_DINHEIRO` | Datas DD/MM/AAAA (formatadas no SQL) e dinheiro em R$ com 2 casas |
| `DOCUMENTOS_DO_KIT` | CPF/CNPJ, telefone, CEP e UF com os campos do kit (`CampoCpfCnpj`, `CampoTelefone`, `CampoCep`, `CampoUf`) |
