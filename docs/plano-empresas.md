# Plano: várias empresas no mesmo sistema (tenant)

Situação: **proposta para discutir com o dono** (2026-12-23). Nada disso está no código nem no banco. O dono pediu
para planejar e discutir antes de pôr em prática, porque muda pontos centrais do sistema.

## O que o dono quer
- **Três empresas** no **mesmo servidor e no mesmo banco** (o MySQL da HostGator), separadas pelo `tenant_id`
  (o dono confirmou em 2026-12-23):

  | Empresa | O que usa |
  |---|---|
  | **Atimang** (a loja de hoje, tenant 1) | Tudo o que já existe: PDV, catálogo, estoque, entrada de NF, ML, financeiro... |
  | **Poços A** | Os módulos "padrão" (financeiro, RH, frota) e as obras de poços, **sem** a parte de loja |
  | **Poços B** | O mesmo que a Poços A |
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

  | Pacote | Áreas | Atimang | Poços A e B |
  |---|---|---|---|
  | **Base** (sempre ligado) | Sistema (usuários, cargos, empresa), Início, Parceiros (pessoas), Financeiro (receber, pagar, resultado), Patrimônio | sim | sim |
  | **Loja** | Vendas/PDV/caixa, Catálogo, Estoque/armazenagem, Compras/entrada de NF, Etiquetas | sim | não |
  | **Fiscal** | NFC-e/NF-e de venda (e, no futuro, NFS-e de serviço) | sim | a discutir |
  | **RH** (novo) | Funcionários de verdade (a tela de exemplo vira real), ponto, folha simples | a discutir | sim |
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
- **É a decisão mais importante para discutir**, porque muda o `plano-obras-pocos.md` e a regra do `CLAUDE.md`.

### 5. Etapas (ordem sugerida)
1. **Discutir este plano** e as perguntas abaixo. Nada antes disso.
2. **Usuários e login:** etapas 1, 3 e 5 do `plano-usuarios.md`, ainda com uma empresa só.
   Até lá (combinado em 2026-12-23) fica a **troca simples de usuário**: clicar em "Trocar" no topo e escolher o nome,
   sem senha. Já existia desde 2026-12-17; ganhou o "Trocar" visível no topo.
   Quando funcionar, a loja passa a exigir login. É o maior passo, e ele vale mesmo sem a segunda empresa.
3. **`sistema_empresas`, troca de empresa e `tenantDe` lendo da sessão.**
4. **Auditoria de tenant e correções**, com testes de "a empresa 1 não vê a 2" por área.
5. **Pacotes:** menu, rotas e tela inicial por empresa; soltar as ligações do Financeiro com o PDV.
6. **Arquivos, navegador e certificado por empresa** (certificado em `Backend/certificado/<tenant>/`, senha cifrada por empresa).
7. **Criar as empresas de poço (2 e 3)** com os pacotes delas, os usuários, e conferir com dados de teste antes de entregar.
8. **RH e as mudanças no módulo de poços**, conforme o que for decidido na etapa 1.

## Perguntas para discutir
1. **Poços e financeiro:** na empresa de poços, as obras usam o financeiro padrão (receber/pagar/caixa) e o cadastro de
   pessoas, ou continuam com a cobrança e os clientes próprios do módulo?
2. **Os dados de poços que já estão aqui** (cadastrados na Atimang, tenant 1): o dono contou que serão **duas empresas
   de poço** e que a Atimang fica com o PDV. Falta saber: as obras, clientes e cobranças de hoje são de qual das duas
   (ou parte de cada)? A mudança é um script que troca o `tenant_id` das linhas do módulo, conferido antes e depois.
   A Atimang continua com o módulo de poços ligado ou desliga?
9. **Entre as duas de poços:** elas dividem algo (equipe, equipamentos da agenda, caminhões da frota, materiais), ou
   cada uma tem tudo separado? Se dividem, é preciso decidir como registrar o uso de um recurso pela outra empresa.
3. **RH:** o que a empresa de poços precisa primeiro (cadastro de funcionários, ponto, folha, adiantamentos, EPI)?
4. **Fiscal das empresas de poço:** elas emitem nota? De serviço (NFS-e, que depende da prefeitura) ou de venda (NF-e)?
5. **Quem administra:** só você cria empresas e usuários (um "super ADM" acima das duas), ou cada empresa tem o seu ADM?
6. **Frota:** os veículos são de uma empresa só, ou há veículo usado pelas duas? Se for usado pelas duas, é preciso decidir de quem é a despesa.
7. **Visão das duas juntas:** você quer um resultado/financeiro que some as duas empresas, ou cada uma sempre separada?
8. **Servidor:** a HostGator aguenta as duas (hoje já é lenta com muitas gravações)? Vale pensar em backup
   automático do banco antes de ter duas empresas nele.
