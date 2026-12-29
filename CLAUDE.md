# ERP — guia do projeto (para devs e IA)

ERP de loja (hidráulica, transmissão, ferragens): catálogo/PIM, entrada de NF-e, estoque, PDV/vendas, caixa,
financeiro (receber/pagar), nota fiscal de saída e módulos plugáveis por loja. Todo o sistema é em **português**
(código de negócio, mensagens, commits).

## Como rodar
| O quê | Onde | Comando |
|---|---|---|
| Instalar num computador (Node 18+, bibliotecas, `.env`, atalho "ERP" na área de trabalho) | raiz | `instalar.bat` (pode rodar de novo após `git pull`; desligue o sistema antes) |
| Ligar / desligar backend + front e abrir o navegador | raiz | `iniciar.bat` / `parar.bat` |
| Backend (Express + MySQL 5.7, porta 3001) | `Backend/` | `npm run dev` (nodemon, recarrega sozinho) |
| Front (React 18 + antd 6 + Vite, porta 5173) | `Front/App/` | `npm run dev` |
| Typecheck backend | `Backend/` | `npx tsc --noEmit -p .` (só deve sobrar o erro antigo de `src/scripts/stock-audit.ts`) |
| Typecheck front | `Front/App/` | `npx tsc --noEmit -p tsconfig.app.json` (há erros antigos; não aumente) |
| Build de produção | `Front/App/` | `npx vite build` |
| Teste backend | `Backend/` | `npx ts-node caminho/arquivo.test.ts` (alguns exportam `runXxxTests()`) |
| Teste front | `Front/App/` | `npx tsx caminho/arquivo.test.ts` |
| Auditoria de código (código morto, duplicação, padrões) | `Front/App/` | `npx tsx scripts/auditoria/auditar.ts` (`--relatorio` grava `docs/auditoria/relatorio.md`; rodada de limpeza: `docs/auditoria/roteiro-limpeza.md`) |

Não há framework de teste: cada `*.test.ts` usa `assert` próprio e imprime `nome: ok`. Regras de negócio ficam em
arquivos puros (sem banco) ao lado do controller, sempre com teste.

Teste de integração no banco real: abrir uma conexão, `beginTransaction`, trocar `pool.getConnection/execute/query`
por essa conexão (commit/rollback viram no-op), chamar os controllers com `req/res` falsos e dar **rollback** no fim.

## Regras combinadas com o dono do sistema (obrigatórias)
- **Banco:** toda mudança de estrutura vira um **script SQL enviado ao usuário** com uma justificativa curta de cada
  alteração; ele aprova e roda no phpMyAdmin. Nunca alterar a estrutura direto. Seguir o padrão de nomes do banco.
- **Nomes de tabela:** `area_assunto_*` (ex.: `vendas_caixas`, `financeiro_contas_pagar`, `fiscal_documentos`).
  Módulo plugável: `modulo_<area>_<assunto>_*` e código `AREA_ASSUNTO` (ex.: `TRANSMISSAO_ROLAMENTOS`).
- **MySQL sem `STRICT_TRANS_TABLES`:** texto maior que a coluna é cortado em silêncio. Respeite os tamanhos
  (ex.: `vendas_caixas_movimentos.tipo` varchar(20)).
- **Sem login por enquanto:** o operador é o nome do perfil (Configurações › Meu Perfil) ou `ADM`. Loja (tenant) padrão 1.
- **Tabelas legadas de estoque** (`produtos`, `estoque_saldos`, `estoque_movimentacoes`) continuam em uso;
  código novo usa `estoque_movimentos` + `estoque_saldos_itens`.
- **Estoque só entra de verdade na aprovação da nota (staging).** O SKU raiz (`itens_core.sku`, IT-000123) fica oculto;
  o operador vê o SKU customizado.
- **Módulo plugável** liga/desliga por loja e não pode quebrar nada desligado. O núcleo nunca importa um módulo;
  o contato é só pelo registro (`Backend/src/modulos/registro.ts` e `Front/App/src/modulos/registroModulos.tsx`)
  e pelos pontos de extensão (`pdv`, `entradaNf`, `pdvRealce` = ordem/etiqueta dos produtos na lista do PDV, `inicio` = cartões da tela Início).
- **Módulo Obras de poços (`HIDRAULICA_POCOS`) usa o financeiro e as pessoas da empresa dele** (Mac/JS Poços; o
  isolamento é entre empresas, pelo tenant): as parcelas são contas a receber padrão (`origem = 'HIDRAULICA_POCOS'`,
  `id_origem` = obra) e os recebimentos são as baixas delas; o cliente da obra é uma pessoa (`pessoas_*`, ligada por
  `id_pessoa`) e a tabela do módulo guarda os dados de contrato. Ver `modulos/hidraulica/pocos/parcelasObra.ts`.
  Materiais, equipe e estoque continuam do próprio módulo (não usar o estoque da loja). Ver `docs/plano-obras-pocos.md`.
- **Acesso do parceiro de consignação:** usuário ligado a um parceiro (`sistema_usuarios.id_parceiro`) só usa Meus produtos
  (`/parceiro`, `estoque/consignacao/portal.controller.ts`); `areas/sistema/usuarios/travaDoParceiro.ts` fecha o resto no
  servidor. Rota nova que o parceiro precise usar entra em `acessoDoParceiro.ts`. Toda mudança dele vai para `sistema_auditoria`.
  Parceiro que também é empresa do ERP (`estoque_consignacao_parceiros.id_empresa_parceira`, ex.: JS Poços): todos os usuários
  dela abrem a mesma tela de dentro da empresa deles (menu "Produtos consignados"), com os dados da loja, sem entrar nela.
- **Cargo só PDV e caixa** (`sistema_cargos.acesso = 'PDV'`, marcado em Configurações › Usuários › Cargos): o usuário dele vê só
  o PDV em qualquer computador e o servidor recusa o resto (`areas/sistema/usuarios/acessoDoPdv.ts`, na mesma trava do parceiro).
  Chamada nova que o PDV ou o painel do caixa passe a fazer (gravação, ou leitura de financeiro/compras/fiscal) entra em `acessoDoPdv.ts`.
- **Tela Início (`/`) personalizável, de todas as empresas:** cartões do núcleo (`areas/inicio/cartoesNucleo.tsx`) e dos módulos
  (campo `inicio` no `registroModulos.tsx`); cada usuário escolhe, ordena e destaca, e o ADM grava o padrão da empresa
  (`sistema_inicio_layouts`). Módulo novo com algo a avisar ganha um cartão. Ver `docs/plano-inicio.md`.
- **Integração com canais (ML) é de mão dupla:** o que o canal calcula (frete, tarifa, "você recebe") o ERP **lê do canal**
  para o anúncio publicado; a conta própria do ERP é só para o que ainda não está lá. Regra de custo do canal fica numa função
  pura com teste e a data em que foi conferida com o painel. Ver `docs/incidentes/2026-10-16-frete-ml-divergente.md`.
  O que já foi conferido (e com qual fonte: painel > API > assistente do ML) fica em `docs/ml-regras-conferidas.md`.
- **Trava de prejuízo no ML:** linha de anúncio não fica ativa vendendo com prejuízo (lucro < 0; margem baixa pode).
  O operador é recusado ao publicar, reativar ou mudar preço/ajuste/tipo/frete grátis; a sincronização pausa sozinha a
  que cair em prejuízo e reativa a que ela pausou quando volta a dar lucro. Regra em `mercadolivre/travaPrejuizo.ts`.
- **Certificado digital A1:** função que precisa do certificado (SEFAZ) usa `<ExigeCertificado recurso="...">` no botão e
  um recurso em `shared/core/certificado/recursosCertificado.ts` (marcar `PRONTO` quando feita). Senha e `.pfx` só no
  `.env`/`Backend/certificado/`. Ver `docs/plano-certificado-a1.md`.
- **Conformidade das telas:** tudo em `docs/conformidade/` (o `README.md` é o roteiro). Ao alterar uma tela, rodar
  `npx tsx scripts/conformidade/verificar.ts <arquivo ou pasta>` (em `Front/App`), conferir as regras manuais de
  `regras.md` (inclusive o padrão de mensagens de erro) e informar as pendências no fim; **não corrigir sem o usuário pedir** (ele aplica ou registra exceção em
  `docs/conformidade/excecoes.json`). O que for feito novo já nasce no padrão.
- Pergunta do usuário ("é só uma dúvida") se responde sem mexer no código.
- Commits no padrão `tipo(area): descrição` em português (`feat`, `fix`, `chore`), um assunto por commit.

## Scripts de banco (como entregar)
- **Fluxo:** propor o desenho → mandar o script com "Por que precisa" em poucas palavras → esperar o usuário dizer
  que rodou → só então depender da estrutura nova. Dizer quando o código depende do script e se rodá-lo muda dados.
  Cargas iniciais (`INSERT IGNORE`) vão num bloco separado e opcional. Senhas e tokens ficam no `.env`, nunca no banco.
- **Antes de escrever FK, conferir o tipo real da coluna de destino** (dump do phpMyAdmin ou `INFORMATION_SCHEMA`).
  Os tipos variam: `itens_core.id_item` e tabelas novas são `bigint(20)`; `fornecedores.id_fornecedor`, pessoas,
  `importacoes_lotes` e `importacao_produtos_staging` são `int(11)`. Tipo diferente = erro **#1215**.
- **Armadilhas que já deram erro:** FK com `ON DELETE CASCADE` numa coluna usada por coluna gerada `STORED` (#1215);
  `UNIQUE` com coluna NULL não impede duplicata (usar coluna gerada `IFNULL(col, 0) STORED` na chave única).
- **Modelo de tabela** (padrão das tabelas recentes):
  ```sql
  -- 1) O que é e por que existe (um comentário por bloco do script)
  CREATE TABLE `area_assunto` (
    `id_entidade` bigint(20) NOT NULL AUTO_INCREMENT,
    `tenant_id` bigint(20) NOT NULL,
    `id_item` bigint(20) NOT NULL COMMENT 'FK para itens_core',
    `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ABERTO' COMMENT 'ABERTO, PAGO, CANCELADO',
    `valor` decimal(18,4) NOT NULL,            -- dinheiro 18,4 · percentual 6,4 · fator de conversão 18,6
    `operador` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ADM',
    `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id_entidade`),
    KEY `idx_area_assunto_tenant_status` (`tenant_id`, `status`),
    KEY `fk_area_assunto_item` (`id_item`),
    CONSTRAINT `fk_area_assunto_item` FOREIGN KEY (`id_item`) REFERENCES `itens_core` (`id_item`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Descrição curta da tabela';
  ```
  Valores fixos (status, forma, tipo) são `varchar` com as opções no `COMMENT`, não `ENUM`. Nomes de índice:
  `idx_`, `uk_`, `fk_` + tabela abreviada + campo. Coluna nova: `ALTER TABLE ... ADD COLUMN ... AFTER <coluna>`,
  com `NULL`/`DEFAULT` que não mude as linhas existentes.

## Padrões de código
- **Backend por área:** `x.routes.ts` (rotas) · `x.controller.ts` (HTTP + banco) · `x.ts` (regras puras) ·
  `x.test.ts`. Controllers usam `tenantDe(req)`, `operadorDe(req)` e uma classe `ErroXxx` com status HTTP.
  Datas que voltam para o front saem formatadas no SQL (`DATE_FORMAT`) para não deslocar fuso.
- **Front por área:** página(s) + `xApi.ts` (fetch, tipos, mensagens de erro) + regras puras testáveis.
  Estado compartilhado com `useSyncExternalStore` (ex.: `caixaStore`, `modulosStore`).
- **Rotas do núcleo** em `app/AppLayout.tsx` com `const Tela = tela(() => import(...))` (carrega sob demanda); só a tela
  inicial entra direto. Módulos fazem o mesmo no `registroModulos.tsx`.
- antd 6: `destroyOnHidden`, `styles={{ body: ... }}`, `popupMatchSelectWidth`; ícones de `@ant-design/icons`.
- Dinheiro: arredondar por linha antes de somar; `decimal(18,4)` no banco.
- **Kit do núcleo (áreas e módulos usam; não redefinir na tela):** front `shared/utils/formatar.ts` (`brl`, `brlOuTraco`,
  `brl0`, `brl4`, `brlTexto` para WhatsApp/PDF, `pct`, `hojeIso` — nunca `toISOString` para "hoje", `dataBr`, `esc`);
  backend `infra/requisicao.ts` (`tenantDe`, `operadorDe`: no dia do login só eles mudam), `infra/numeros.ts` (`r2`, `r4`, `f4`, `nulo`)
  e `infra/erros.ts` (`responderErro(res, e, 'Erro ao ...', { duplicado })` no `catch`: traduz ErroXxx e os erros do banco; nunca `res.status(500)` à mão).
  Front: `shared/api/cliente.ts` (`pedir`, `json`, `ErroApi`) para chamar o backend.
- **Kit de tela (front):** `shared/components/tela/Tela.tsx` (`<Tela titulo subtitulo acoes abas numeros>`) é o esqueleto das
  telas de área: faixa escura com título, ações, abas e números principais, conteúdo em cartões, cor do tema da empresa.
  Tela nova ou reformada usa o kit em vez de `Title` + `Row` de `Statistic`. Já no kit: Financeiro, Patrimônio e Vendas (menos o PDV).
- **Formulários (front):** usar o kit de `shared/formularios/` em vez de `Input`/`InputNumber`/máscara própria:
  `CampoCpfCnpj`, `CampoTelefone`, `CampoCep` (preenche pelo ViaCEP), `CampoUf` (guardam só os números; regras
  `regraCpf`, `regraCnpj()`, `regraTelefone`, `regraCep`; mostrar com `formatarDocumento`/`formatarTelefone`/`formatarCep`)
  e `CampoDinheiro`, `CampoQuantidade`, `CampoPercentual`, `CampoNumero` (vírgula decimal, aceita colar "1.234,56"),
  `CampoData`/`FORMATOS_DATA` (digita a data sem barras). Backend: `areas/parceiros/documentos.ts` e `cnpj.ts`
  (CPF/CNPJ, telefone e CEP gravados só com números e conferidos no cadastro manual).

## Estrutura de pastas
Backend e front seguem a mesma divisão por área de negócio:

```
Backend/src/
  server.ts, rotas.ts      entrada do servidor e montagem de todas as rotas
  areas/<area>/            rotas, controllers, regras puras e testes de cada área
  modulos/                 módulos plugáveis (registro.ts + <area>/<assunto>/)
  infra/db.ts              pool do MySQL
  scripts/                 auditorias e testes avulsos (fora do nodemon)
Front/App/src/
  main.tsx                 entrada do Vite (+ index.css, forms.css globais)
  app/                     App, AppLayout (rotas e menu) e layout/
  areas/<area>/            telas + xApi.ts + regras puras de cada área
  modulos/                 módulos plugáveis (registroModulos.tsx + <area>/<assunto>/)
  shared/                  api/config.ts (API_URL), components, context, core, utils, types
docs/                      planos e decisões; docs/legado guarda material antigo
```

## Mapa das áreas
| Área | Backend (`Backend/src/`) | Front (`Front/App/src/`) | Tabelas principais |
|---|---|---|---|
| Vendas (PDV, caixa, orçamentos, negociação, pedidos faturados, devoluções, taxas, regras, painel) | `areas/vendas` | `areas/vendas` (`pdv`, `caixa`, `orcamentos`, `negociacao`, `pedidos`, `taxas`, `regras`, `painel`, `vendasDoDia`) | `vendas_*` |
| Notas fiscais de saída (NFC-e/NF-e) | `areas/fiscal` | `areas/fiscal/notasSaida` | `fiscal_*` |
| Financeiro (receber, pagar, fundos de reposição) | `areas/financeiro` | `areas/financeiro` (`reservas`…) | `financeiro_*` |
| Entrada de NF (staging) | `areas/compras` | `areas/compras/entradaNf`, `areas/compras/notasEntrada` | `importacoes_lotes`, `importacao_produtos_staging` |
| Catálogo / PIM | `areas/catalogo` | `areas/catalogo` (`skus`, `familias`, `categorias`, `atributos`, `marcas`, `precos`, `staging`…) | `itens_core`, `comercial_*`, `atributos_*` |
| Estoque (saldo, movimentos, inventário rotativo) | `areas/estoque` | `areas/estoque` (`inventario`…) | `estoque_movimentos`, `estoque_saldos_itens`, `estoque_inventario*` |
| Parceiros (clientes, fornecedores) | `areas/parceiros` | `areas/parceiros` (`fornecedores`), `areas/clientes` | `pessoas_*` |
| Módulo Hidráulica · Montagens | `modulos/hidraulica/montagens` | `modulos/hidraulica/montagens` | `modulo_hidraulica_montagens_*` |
| Módulo Transmissão · Rolamentos | `modulos/transmissao/rolamentos` | `modulos/transmissao/rolamentos` | `modulo_transmissao_rolamentos_*` |
| Módulo E-commerce · Mercado Livre (tela `/ecommerce`) | `modulos/ecommerce/mercadolivre` | `modulos/ecommerce/mercadolivre` | `modulo_ecommerce_mercadolivre_*` |
| Módulo Logística · Gestor de frotas (em etapas, ver `docs/plano-frota.md`) | `modulos/logistica/frota` | `modulos/logistica/frota` | `modulo_logistica_frota_*` |
| Módulo Hidráulica · Obras de poços (cobrança no financeiro da empresa, ver `docs/plano-obras-pocos.md`) | `modulos/hidraulica/pocos` | `modulos/hidraulica/pocos` | `modulo_hidraulica_pocos_*` |

Arquivo novo vai para a área dele; o que é usado por várias áreas vai para `shared/` (front). Nomes de pasta em
minúsculo/camelCase. Imports são relativos; o endereço do backend vem só de `shared/api/config.ts`.

Planos e decisões: `docs/` (`plano-vendas.md`, `entrada-nf.md`, `plano-usuarios.md`, `plano-inicio.md`). Auditoria de código: `docs/auditoria/`. Padrão das telas: `docs/conformidade/`. Relatórios de erro: `docs/incidentes/AAAA-MM-DD-assunto.md`.

## Pendências conhecidas (não "consertar" sem combinar)
- Tenant fixo em 1 (sem login).
- Telas com dados de exemplo fixos (Financeiro › Faturamento, Emissão Faturado, Funcionários, modal antigo
  de novo produto do catálogo).
- Erros de TypeScript antigos no front (concentrados em telas legadas).
- Mercado Livre fora do cliente único: `modulos/ecommerce/mercadolivre/mercadoLivreApi.ts` ainda chama `fetch` direto
  (66 chamadas). O dono vai mexer no ML mais para frente; converter para `pedir` só quando ele retomar
  (ver "O que falta" em `docs/auditoria/historico.md`).
