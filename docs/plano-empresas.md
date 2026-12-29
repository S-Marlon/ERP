# Plano: várias empresas no mesmo sistema (tenant)

Situação: **proposta para discutir com o dono** (2026-12-23). Nada disso está no código nem no banco. O dono pediu
para planejar e discutir antes de pôr em prática, porque muda pontos centrais do sistema.

## O que o dono quer
- **Três empresas** no **mesmo servidor e no mesmo banco** (o MySQL da HostGator), separadas pelo `tenant_id`
  (o dono confirmou em 2026-12-23):

  | Empresa | O que usa |
  |---|---|
  | **Atimang** (a loja de hoje, tenant 1) | Tudo o que já existe: PDV, catálogo, estoque, entrada de NF, ML, financeiro... |
  | **Mac Poços** | Os módulos "padrão" (financeiro, RH, frota) e as obras de poços, **sem** a parte de loja. **Herda os dados de poços de hoje** |
  | **JS Poços** | O mesmo que a Mac Poços. **Começa do zero** |
- A parte de loja (PDV, catálogo, estoque, entrada de NF, Mercado Livre) é a maior parte do sistema e fica só na Atimang.
- O cuidado principal: **nada de uma empresa aparecer para a outra**.

## Como está hoje (levantado em 2026-12-23)

### O que já ajuda
- **Banco:** das **171 tabelas**, **151 já têm `tenant_id`**. Todas as linhas estão com tenant 1 (ex.: 1.421 itens em `itens_core`).
- **Código:** o tenant da requisição sai de um lugar só, `tenantDe(req)` em `Backend/src/infra/requisicao.ts`, chamado
  517 vezes em 97 arquivos. No dia do login só essa função muda.
- **Módulos:** já ligam e desligam por empresa (`sistema_modulos` tem `tenant_id`).
- **Usuários:** `sistema_usuarios` e `sistema_cargos` já existem com `tenant_id` (perfil do balcão, sem PIN, dezembro de 2026).
- **Chaves únicas novas:** já levam o tenant (ex.: `uk_sistema_usuarios_tenant_login`).

### O que impede hoje
1. **Não há login.**
   - `tenantDe` aceita o tenant que vier na chamada (`?tenant_id=`, cabeçalho `x-tenant-id` ou corpo) e usa 1 se não vier nada.
   - Qualquer um na rede trocaria de empresa só mudando o endereço.
   - **Com duas empresas, o tenant tem que vir do usuário logado e de mais nenhum lugar.**
2. **Consultas por id sem o tenant.**
   - **226 de 542** consultas `WHERE id_xxx = ?` não citam o tenant na mesma linha.
   - Muitas são seguras: atualizam algo que já foi conferido antes na mesma função. Outras abrem um registro só pelo id.
   - Exemplo: `GET /moveis/:id` de outra empresa responderia, porque o id é numérico e sequencial.
   - Precisa de uma auditoria arquivo por arquivo, com um script que liste as suspeitas, como a auditoria de código.
3. **20 tabelas sem `tenant_id`.**
   - **Legado da loja**: `produtos`, `produtos_fornecedores`, `produtos_imagens`, `produtos_precos_historico`, `estoque_saldos`,
     `estoque_movimentacoes`, `compras`, `compras_itens`, `compras_core_nota_itens`, `categorias`, `marcas`, `fornecedores`,
     `alertas_precos`, `vendas`, `usuarios`.
     A empresa de poços não usa nada disso: basta a loja continuar sendo a única que enxerga essas tabelas.
   - **Precisam de tenant**: `logs_alteracoes`, `pessoas_documentos`, `fiscal_documentos_eventos`,
     `modulo_hidraulica_pocos_agenda_equipamentos`, `modulo_hidraulica_pocos_agenda_equipe`.
     As de poços são as mais importantes, porque a empresa nova vai usá-las.
4. **21 chaves únicas sem o tenant.**
   - Com duas empresas, a segunda receberia "já existe" ao cadastrar o mesmo valor que a primeira já tem.
   - As que importam:
     - `pessoas_tags.uq_tag_nome`
     - `modulo_hidraulica_pocos_dispositivos.uk_pocos_disp_identificador`
     - `fornecedores.cnpj`/`sigla` (legado)
     - `categorias.idx_nome_categoria` (legado)
   - As que são filhas de uma linha que já tem tenant estão certas, por exemplo `(id_movel, linha, coluna, andar)`.
5. **Coisas do computador e do servidor que valem para "a" empresa.**
   - **Certificado A1, CSC e token fiscal ficam no `.env`** (`FISCAL_CERTIFICADO_*`, `FISCAL_CSC_TOKEN`). Cada empresa tem CNPJ e certificado próprios.
   - **Fotos e documentos:** ficam em `Backend/uploads/itens/...`, sem separar por empresa.
   - **Preferências gravadas no navegador** (planta da armazenagem, perfil do computador, fila de etiquetas) não sabem
     de empresa. Num computador que entra nas duas, uma misturaria com a outra.
   - **Scripts avulsos** (`Backend/src/scripts/migracao*.ts`) usam `TENANT = 1` fixo.
6. **O "núcleo" hoje é a loja.**
   - Vendas, catálogo, estoque e compras são núcleo, com menu e rotas sempre ligados. Só os módulos ligam e desligam.
   - Para a empresa de poços não ver a loja, o núcleo precisa ser dividido.

## Proposta

### 1. Empresas e login (base de tudo)
- **Tabela nova `sistema_empresas`:**
  - campos: id (= tenant), razão social, nome fantasia, CNPJ, situação e quais pacotes usa (ver item 3);
  - a loja atual vira a empresa 1, sem mudar nenhum dado.
- **Usuário em mais de uma empresa:** `sistema_usuarios_lojas`, já previsto no `plano-usuarios.md`. Vira `sistema_usuarios_empresas`.
  - Você (dono) entra nas duas e escolhe a empresa no topo da tela.
  - O funcionário de uma empresa só vê a dele.
- **Login obrigatório antes da segunda empresa entrar.** São as etapas 1 e 3 do `plano-usuarios.md`:
  - `tenantDe(req)` passa a ler **só da sessão**;
  - `?tenant_id` e `x-tenant-id` deixam de valer;
  - o backend recusa chamada sem sessão (etapa 5 daquele plano).
  - Sem isso, separar por tenant não protege nada.
- **Trocar de empresa:** troca a sessão e recarrega a tela, para não ficar dado da outra empresa na memória.

### 2. Fechar os vazamentos
- **Auditoria de tenant:**
  - script em `Backend/src/scripts/` que lista toda consulta por id sem `tenant_id` na mesma função;
  - corrigir área por área: `WHERE id = ? AND tenant_id = ?`, ou conferir o dono na primeira consulta da função;
  - entra no checklist de conformidade do backend, para o código novo já nascer certo.
- **Teste de integração por área:** cria um registro na empresa de poço e confere que a Atimang não lê, não altera e não
  exclui. Usa o mesmo método de sempre: transação no banco real e rollback.
- **Script SQL** (fluxo de sempre, com justificativa de cada linha):
  - `tenant_id` nas 5 tabelas que a empresa nova usa;
  - as chaves únicas que importam passam a incluir o tenant;
  - **o legado da loja fica como está**: só a empresa 1 enxerga essas telas.
- **Arquivos:** fotos novas em `uploads/<tenant>/...`. As antigas ficam onde estão, porque já são da empresa 1.
  - Servir `/uploads` só para quem é da empresa do arquivo (hoje é público na rede).
- **Navegador:** as chaves do `localStorage` ganham o tenant no nome (`erp.<tenant>.armazenagem.planta`), com leitura
  da chave antiga para a empresa 1.

### 3. Pacotes por empresa (a mudança mais funda)
- Dividir o que hoje é núcleo em **pacotes que a empresa liga ou desliga**, como os módulos, mas sem virar módulo:
  - o código continua onde está;
  - só o menu, as rotas e a tela inicial passam a respeitar o pacote.

  | Pacote | Áreas | Atimang | Mac e JS Poços |
  |---|---|---|---|
  | **Base** (sempre ligado) | Sistema (usuários, cargos, empresa), Início, Parceiros (pessoas), Financeiro (receber, pagar, resultado), Patrimônio | sim | sim |
  | **Loja** | Vendas/PDV/caixa, Catálogo, Estoque/armazenagem, Compras/entrada de NF, Etiquetas | sim | não |
  | **Fiscal** | NFC-e/NF-e de venda; **NFS-e** de serviço (nova, para as obras) | NFC-e/NF-e | NFS-e |
  | **RH** (novo, **depois**) | Funcionários de verdade (a tela de exemplo vira real), ponto, folha simples | depois | depois |
  | Módulos (como hoje) | ML, Rolamentos, Montagens, Frota, Obras de poços | os de hoje | Frota, Obras de poços |
- **Regra nova:** um pacote desligado não pode quebrar nada, igual aos módulos.
  - Exemplo: o Financeiro não pode depender de existir caixa do PDV para abrir.
  - Hoje há ligações assim, e a auditoria acharia todas: o "receber" mostra vendas fiadas, o resultado soma vendas.

### 4. O módulo de poços muda de papel
- Hoje a regra é que **Obras de poços é um sistema à parte**: não lê nem grava caixa, financeiro, `pessoas_*` ou estoque da loja.
- Isso foi feito para **proteger a loja**: era outro negócio dentro da empresa da loja.
- Para a empresa de poços, as obras **são o negócio**. É provável que ela queira:
  - **clientes**: os clientes das obras como pessoas do sistema, com o mesmo cadastro do financeiro;
  - **cobrança**: as parcelas das obras no contas a receber padrão, ou continuar com a cobrança própria do módulo;
  - **materiais**: material das obras com estoque próprio, ou só a lista de materiais por obra como hoje.
- Com o tenant separando as empresas, juntar o módulo ao financeiro da empresa de poços **não mexe na loja**: a regra
  de isolamento passaria a valer entre empresas, não entre módulos.
- **Decidido (2026-12-23):** a empresa de poços usa o **financeiro padrão** (receber, pagar, caixa, resultado), e o
  Financeiro ganha uma **aba Poços** para o que é próprio de uma empresa de poços (parcelas por etapa da obra, sinal,
  aditivos, resultado por obra). Na prática:
  - as parcelas das obras viram contas a receber padrão, marcadas com a obra;
  - a cobrança própria do módulo (`cobranca.ts`, cópia das regras do receber) deixa de existir aos poucos;
  - os clientes das obras passam para o cadastro de pessoas da empresa;
  - a aba Poços aparece no Financeiro só para quem tem o módulo de poços ligado (ponto de extensão, como o `pdv` e o
    `entradaNf`: o núcleo não importa o módulo).
- Isso muda a regra "Obras de poços é um sistema à parte" do `CLAUDE.md` e do `plano-obras-pocos.md`. A regra nova:
  **o isolamento é entre empresas** (tenant), não entre o módulo e o financeiro. Atualizar os dois quando a etapa começar.

### 5. Etapas (ordem combinada em 2026-12-23)
Gradual: o dono ainda vai mexer na infraestrutura antes de integrar as empresas de poço. **A Mac e a JS ficam sem uso
(sistema "virgem") por enquanto**; cada etapa sai quando ele pedir.

0. **Backup do banco** (pedido pelo dono). **Feito em 2026-12-23:** Configurações › Backup do banco.
   - Roda **quando o dono pedir** ("Fazer backup agora"), no notebook dele, que não fica sempre ligado. A Central de
     Notificações lembra quando passar de 7 dias (crítico a partir de 14 ou se nunca foi feito).
   - Copia o banco inteiro (tabelas, views, triggers; as 4 rotinas do legado ficam de fora porque o usuário do banco
     não lê o código delas e o sistema não as usa) para `erp-AAAA-MM-DD_HHMM.sql.gz`, confere se o arquivo terminou e
     copia as fotos novas de `Backend/uploads` para a subpasta `fotos`. Guarda 6 meses (os 3 mais novos sempre).
   - Pasta: "Backups ERP" na pasta do usuário do Windows, ou `BACKUP_DIR` no `.env` (o servidor local de backups,
     quando existir). O registro de cada backup fica em `sistema_backups`.
   - Teste de restauração: importar o arquivo num banco novo e vazio pelo phpMyAdmin (passo a passo na tela).
1. **Usuários e login:** etapas 1, 3 e 5 do `plano-usuarios.md`, ainda com uma empresa só.
   Até lá fica a **troca simples de usuário**: clicar em "Trocar" no topo e escolher o nome, sem senha. Já existia
   desde 2026-12-17; ganhou o "Trocar" visível no topo em 2026-12-23.
   Quando funcionar, a Atimang passa a exigir login. É o maior passo, e ele vale mesmo sem as outras empresas.
2. **`sistema_empresas`, troca de empresa e `tenantDe` lendo da sessão.**
   - Você é o **master**: entra em todas as empresas, cria empresas e define os ADMs de cada uma.
   - O ADM de uma empresa administra só a dele. Os usuários veem só a empresa deles.
   - Por enquanto só o master vê as empresas juntas (para a integração e os ajustes).
   - **Configurações › Empresas (2026-12-23):** o master cria e edita empresas (nome, razão social, CNPJ, pacote,
     ativa/inativa) e cria ADMs. Empresa nova nasce com os cargos da Atimang e um usuário ADM; a empresa aberta e a
     última ativa não podem ser inativadas. Sem login, qualquer um abre a tela (com o login, só o master).
   - **Adiantado em 2026-12-23 (troca sem senha, para o dono testar usuários nas empresas):**
     - tabela `sistema_empresas` (1 Atimang, 2 Mac Poços, 3 JS Poços) e `GET /api/sistema/empresas` com os usuários
       de todas (sem login, todos veem a lista; com login só o master verá);
     - o "Trocar" do topo lista os usuários separados por empresa; escolher alguém de outra empresa troca a empresa e
       recarrega a tela. A logo e o nome da empresa ficam no alto do menu lateral (logotipo e nome fantasia de
       Configurações › Dados da Empresa, que já são por empresa no navegador);
     - clicar na logo/nome do menu lateral troca só a empresa (lista com a quantidade de usuários de cada uma); o usuário
       escolhido sai, porque é de uma empresa só (fica o nome do perfil até escolher alguém);
     - a empresa fica no navegador (`erp:empresa-atual`) e vai ao backend no cabeçalho `x-tenant-id` (só pelo `pedir`);
       `tenantDe` lê primeiro o cabeçalho (as telas antigas mandam `?tenant_id=1` fixo);
     - no navegador, cada empresa tem as suas chaves (`t<id>:...`; a Atimang continua com as de sempre; usuário,
       estação e a própria empresa são do computador) e o banco offline do PDV (`erp-pdv-<id>`);
     - **ainda vaza** (etapa 3): as 66 chamadas diretas do ML, as ~40 leituras diretas de tenant no catálogo/compras,
       as consultas por id sem tenant, links de imagem/PDF abertos direto. As empresas de poço ainda veem o menu da
       loja (pacotes = etapa 4).
3. **Auditoria de tenant e correções**, com testes de "uma empresa não vê a outra" por área.
   **Feita em 2026-12-23:**
   - Todo o backend lê a empresa só por `tenantDe(req)` (cabeçalho primeiro). Eram 30 leituras diretas no catálogo
     e nas compras, que olhavam primeiro o `?tenant_id=1` fixo das telas antigas.
   - Consultas por código (id) sem filtro de empresa: das 309, 249 conferem a empresa antes (o registro pai é
     carregado com `tenant_id`) e as do módulo de poços buscam filhos de obra/aparelho já conferidos. Corrigidas 4:
     lote da nota pela chave de acesso, item do staging, fornecedor da compra inteligente e a lista de marcas da
     Precificação.
   - **Auditoria automática:** `npx ts-node src/scripts/auditoriaEmpresas.ts 2` (em `Backend/`) chama as 163 rotas
     GET sem parâmetro como a empresa 2 (sem dados), numa transação desfeita no fim e sem chamadas externas, e lista as
     que devolvem registros. Resultado de 2026-12-23: só zeros, configuração padrão e cadastros globais de propósito
     (dados públicos do mapa de poços, lista de empresas, módulos), menos `/estoque/products` (apagada).
   - **Fica de fora, de propósito:**
     - `/estoque/products` e o resto de `estoqueLegado.routes.ts` liam as tabelas antigas sem `tenant_id`
       (`produtos`, `fornecedores`...). Nenhuma tela usava; **apagadas em 2026-12-23** a pedido do dono. Desde então
       nenhum código do servidor lê essas tabelas (só os scripts avulsos de migração em `src/scripts/`).
     - Módulo ML: as 66 chamadas diretas não levam a empresa e caem sempre na Atimang. Está desligado na Mac e na JS
       (módulo desligado responde 403), então não vaza; converter para `pedir` quando o dono retomar o ML.
     - Arquivos enviados (`/uploads`) são da instalação, não da empresa; quem tem o endereço abre o arquivo.
   - Rodar a auditoria de novo depois de mexer em listas, como a JS (empresa 3): a Mac já tem os dados de poços.
4. **Pacotes:** menu, rotas e tela inicial por empresa; soltar as ligações do Financeiro com o PDV.
   **Menu, rotas e tela inicial feitos em 2026-12-23:** coluna `sistema_empresas.pacote` (LOJA = tudo; SERVICOS =
   sem vendas/PDV, catálogo, estoque, compras, Início da loja, fundos de reposição e faturamento). Regra em
   `Front/App/src/shared/core/empresa/pacotes.ts` (com teste): esconde do menu e da busca de telas, bloqueia a rota
   digitada e abre no Início (desde 2026-12-29, com o cartão Poços em destaque; ver `docs/plano-inicio.md`). Os módulos continuam por
   `sistema_modulos`. Como no Balcão, é só no front: a trava no backend vem com as permissões.
   Falta: soltar as ligações do Financeiro com o PDV (ex.: Contas a Receber abre venda e caixa).
5. **Arquivos, navegador e certificado por empresa** (certificado em `Backend/certificado/<tenant>/`, senha cifrada por
   empresa, cada uma com o seu A1).
6. **Criar a Mac Poços e a JS Poços** com os pacotes delas.
   - Passar os dados de poços da Atimang para a Mac: script que troca o `tenant_id` das tabelas do módulo, com a
     contagem conferida antes e depois.
   - Desligar o módulo de poços na Atimang.
   - A JS começa vazia.
   **Feito em 2026-12-23:** o dono rodou o script (backup antes): 84 linhas de 31 tabelas `modulo_hidraulica_pocos_*`
   passaram de tenant 1 para 2 (conferido: tenant 1 = 0, tenant 2 = 84) e `HIDRAULICA_POCOS` foi desligado na
   Atimang. Auditoria rodada como JS (empresa 3): nada da Mac aparece. A partir daqui, rodar a auditoria com a 3.
   Preferências/rascunhos do módulo guardados no navegador ficaram nas chaves da Atimang (não migram).
7. **Obras no financeiro padrão + aba Poços** no Financeiro (item 4 acima).
   **Passo 1 feito em 2026-12-23 (sem mudar o banco):** Financeiro › **Poços (obras)** (`/financeiro/pocos`, só com o
   módulo ligado, entra pelo `registroModulos.tsx` no grupo do Financeiro) mostra o a receber das parcelas (vencido,
   hoje/a vencer, sem prazo) com botão Receber (o mesmo receber da obra), os recebimentos do período por forma e o
   resultado por obra. O Painel (entradas do mês) e o Resultado do mês (linha "Obras de poços (recebido)", na receita)
   somam o recebido das obras pelo gancho `financeiro` do `Backend/src/modulos/registro.ts` (`receitasDosModulos`):
   o núcleo não importa o módulo. O Resultado conta o recebido (caixa), não o faturado. Conferido no banco: Mac
   nov/26 R$ 36.000 e dez/26 R$ 9.000; Atimang sem a linha. A cobrança continua no módulo.
   **Passo 2 feito em 2026-12-23** (script rodado pelo dono, backup antes): as parcelas das obras são contas a receber
   padrão (`origem = 'HIDRAULICA_POCOS'`, `id_origem` = obra, `tipo_origem` = SINAL/SALDO) e os recebimentos são as
   baixas delas; 9 contas (R$ 55.000, R$ 45.000 pagos) e 8 baixas da Mac passadas. Os clientes das obras viraram
   pessoas da empresa (8 na Mac) e a tabela do módulo ficou com os dados de contrato, ligada por `id_pessoa`; salvar o
   cliente na obra atualiza a pessoa. Obra sem cliente usa o "Cliente de obra (sem cadastro)" de cada empresa
   (`_config.id_pessoa_generica`). Decidido pelo dono: na empresa de serviços (sem caixa) o recebimento entra direto
   (a loja continua exigindo o caixa aberto); cheque e boleto viraram formas do financeiro padrão. O código do módulo
   lê pelas "visões" de `parcelasObra.ts` e recebe/estorna pelas funções do núcleo (`registrarBaixa`/`registrarEstorno`).
   O Painel separa no detalhe o que veio das obras (já está nos recebimentos); o Resultado mantém a linha das obras.
   As antigas `modulo_hidraulica_pocos_parcelas`/`_recebimentos` foram apagadas em 2026-12-28.
8. **NFS-e (nota de serviço) das empresas de poço**, pronta para quando houver o A1 de cada uma: emissão, cancelamento,
   PDF/XML e envio ao cliente, atrás do `<ExigeCertificado>` como as outras funções fiscais.
   - **Padrão nacional:** a Mac e a JS são MEI, e o MEI é obrigado a emitir no **padrão nacional da NFS-e** desde
     setembro de 2023, seja qual for a cidade (Atibaia-SP não muda nada). Fonte: Nota Técnica 2023.001 da NFS-e
     Nacional e o portal gov.br/nfse (conferido em 2026-12-23).
   - **Pelo sistema = API do Emissor Nacional:** precisa do credenciamento da empresa no Painel do Contribuinte e de
     certificado ICP-Brasil (e-CNPJ A1 ou A3) para assinar. Sem certificado, o MEI só emite à mão pelo site ou pelo
     aplicativo NFS-e Mobile (login gov.br prata/ouro). Por isso o botão fica bloqueado até o A1 de cada empresa.
   - **Mensagens em JSON** (manual das APIs do Emissor Público Nacional, versão 1.2 de outubro de 2025).
   - **MEI:** o ISS já vai no DAS mensal, então a nota não calcula imposto; o que muda é o código do serviço
     (perfuração de poço, instalação de bomba, manutenção, limpeza, análise de água: confirmar os códigos com a
     primeira nota emitida à mão ou com o contador).
   - Recurso novo em `recursosCertificado.ts` (área SAÍDA), como as outras funções que dependem do A1.
9. **Segundo plano:** RH (funcionários, ponto, folha) e pessoas que trabalham em mais de uma empresa.

## Decisões (2026-12-23)
| # | Assunto | Decisão |
|---|---|---|
| — | Empresas | Atimang (tenant 1, loja com PDV), **Mac Poços** (herda os dados de poços de hoje) e **JS Poços** (nova, vazia) |
| — | Até o login | Troca simples de usuário, sem senha |
| 1 | Obras e financeiro | Financeiro padrão + aba Poços no Financeiro para o que é específico |
| 2 | Poços na Atimang | Desliga depois que os dados forem para a Mac |
| 3 | JS na Atimang | A consignação da JS (itens JS-001 a JS-210 e o acerto) continua na Atimang como está |
| 4 | Mac × JS | Nada compartilhado no sistema (na prática dividem, mas cada uma registra o seu) |
| 5 | RH | Segundo plano |
| 6 | Nota fiscal | Fazer o módulo de emissão (NFS-e), pronto para quando tiverem o A1 |
| 7 | Administração | O dono é o master; pode definir ADMs em cada empresa |
| 8 | Pessoas em mais de uma empresa | Segundo plano, como o RH |
| 9 | Ver empresas juntas | Só o master, por enquanto; usuários veem só a própria empresa |
| 10 | Frota | Cada empresa com os seus veículos no sistema |
| 11 | Servidor e backup | Continua na HostGator; incluir backup automático (etapa 0) |
| 12 | Prazo | Gradual; Mac e JS sem uso por enquanto |
| 13 | Cidade da NFS-e | Atibaia-SP (não muda nada: MEI usa o padrão nacional) |
| 14 | Regime | Mac e JS são MEI |
| 15 | Serviços da nota | Perfuração de poço, instalação de bomba, manutenção, limpeza, análise de água |
| 16 | Onde guardar o backup | Ainda não decidido: o dono pensa em montar um servidor local de backups |
| 17 | Backup até o servidor existir | No notebook do dono, com botão "Fazer backup agora" e lembrete (o notebook não fica sempre ligado) |
| 18 | Histórico do backup | 6 meses |

## Perguntas em aberto (numeradas)
Nenhuma no momento (as do backup foram respondidas em 2026-12-23).
