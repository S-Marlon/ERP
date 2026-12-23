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
7. **Criar a Mac Poços e a JS Poços** com os pacotes delas; passar os dados de poços da Atimang para a Mac (script que troca o `tenant_id`, conferido antes e depois), os usuários, e conferir com dados de teste antes de entregar.
8. **RH e as mudanças no módulo de poços**, conforme o que for decidido na etapa 1.

## Perguntas para discutir
Respondidas em 2026-12-23: são três empresas (Atimang com o PDV, Mac Poços e JS Poços); os dados de poços de hoje vão
para a **Mac Poços**; a **JS Poços** começa sem nada. Até o login com senha, fica a troca simples de usuário.

Em aberto (numeradas para responder pelo número):

1. **Obras e financeiro:** na Mac e na JS, as obras passam a usar o financeiro padrão (contas a receber, contas a pagar,
   caixa) e o cadastro de pessoas, ou continuam com a cobrança e os clientes próprios do módulo de poços?
2. **Poços na Atimang:** depois que os dados forem para a Mac, a Atimang desliga o módulo de poços?
3. **JS Poços na Atimang:** hoje a JS aparece na Atimang como parceira de consignação (os 210 itens JS-001 a JS-210 e o
   acerto). Isso continua como está, na Atimang, mesmo com a JS sendo uma empresa no sistema?
4. **O que a Mac e a JS dividem:** equipe, equipamentos da agenda, caminhões, materiais? Quais, ou nada?
5. **RH primeiro:** o que as empresas de poço precisam antes? Cadastro de funcionários, ponto, folha/pagamentos,
   adiantamentos/vales, EPI/uniforme ou férias. Pode responder em ordem de prioridade.
6. **Nota fiscal:** a Mac e a JS emitem nota? De serviço (NFS-e: de qual cidade?) ou de venda (NF-e)? Cada uma tem o
   próprio certificado A1?
7. **Quem administra:** só você cria empresas e usuários (um ADM acima de todas), ou cada empresa tem o seu ADM?
8. **Pessoas em mais de uma empresa:** além de você, alguém trabalha em mais de uma (contador, funcionário que atende a
   Mac e a JS)?
9. **Ver juntas:** você quer um resultado que some empresas (as duas de poço, ou as três), ou sempre cada uma separada?
10. **Frota:** os veículos são de qual empresa? Algum é usado por mais de uma?
11. **Servidor e backup:** continua tudo na HostGator? Posso incluir no plano um backup automático do banco antes de
    entrar a segunda empresa?
12. **Prazo:** quando a JS Poços precisa começar a usar? Isso define a ordem das etapas.
