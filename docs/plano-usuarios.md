# Plano: usuários, cargos e permissões

Situação: **proposta para o dono aprovar**. Nada disso está no código nem no banco ainda. Depois de aprovado, sai o
script SQL (fluxo de sempre) e a implementação em etapas.

## Como é hoje
- **Sem login.** Qualquer computador que abre o sistema faz tudo.
- **Operador:** é o nome do perfil, guardado no navegador (Configurações › Meu Perfil), ou "ADM". Qualquer pessoa troca o nome.
- **Cargo:** é só um texto no perfil e não libera nem bloqueia nada.
- **Autorização:** uma **senha única** para todos (Vendas › Regras de venda, guardada com hash). É pedida em:
  - desconto acima do limite;
  - venda abaixo da margem mínima;
  - diferença grande no inventário rotativo.

  Não se sabe **quem** autorizou, só que alguém sabia a senha.
- **Funcionários** (Parceiros): tela com dados de exemplo.
- **Backend:** aceita qualquer chamada da rede da loja (`cors()` aberto, sem token).

## Perfil do computador (feito em 2026-12-16, antes do login)
- **Configurações › Este computador:** perfil **Completo** (todas as telas) ou **Balcão** (só as telas marcadas; padrão:
  PDV, Vendas do dia, Orçamentos, Consulta de saldo, Clientes). Fica no navegador daquele computador (`localStorage`), sem banco.
- No balcão, as outras telas somem do menu, da busca e das Configurações; abrir pelo endereço mostra "Tela não liberada".
  O Início leva ao PDV. Meu Perfil, Ajuda e Este computador aparecem sempre.
- A **senha de autorização** libera tudo por 30 minutos (cadeado na barra lateral; `POST /api/vendas/configuracoes/conferir-senha`).
  Mudar o perfil de um balcão exige liberar antes.
- É só esconder (o backend não barra). Com o login, o que a pessoa vê = o que o **cargo** permite **dentro** do que o
  computador mostra. Código: `Front/App/src/shared/core/estacao/`.

## Senha para escolher o usuário (feito em 2026-12-28, antes do login)
- Em **Configurações › Usuários**, botão **Senha** em cada usuário: põe, troca ou tira (trocar e tirar pedem a atual).
  Fica em `sistema_usuarios.senha_hash` (scrypt, a mesma função da senha de autorização).
- Usuário com senha (cadeado na lista do topo) só é escolhido com ela, conferida no servidor
  (`POST /api/sistema/usuarios/:id/conferir-senha`); sem internet não dá para escolhê-lo. Os outros trocam com um clique.
- **Só o ADM** escolhido troca de empresa (os outros veem na lista só os usuários da empresa aberta), cadastra e muda
  usuários, senhas e empresas. O front manda o usuário escolhido no cabeçalho `x-usuario-id` (`shared/api/cliente.ts`) e o
  backend confere com `exigirAdm` (`areas/sistema/usuarios/usuarios.controller.ts`); empresa sem ADM ativo fica livre.
  O ADM troca a senha de outro usuário sem a atual; a própria, só com a atual.
- É uma trava de uso, não um login: o cabeçalho pode ser forjado por quem entende do assunto, e "Sair" volta ao nome do
  perfil (que não é ADM). Em 2026-12-28 os três ADM (Atimang, Mac, JS) ficaram com senha; criados "Usuário JS" (Gerente)
  e "Balcão" (Vendedor, para o balcão da Atimang).

## Cargo só PDV e caixa (feito em 2026-12-28, antes do login)
- `sistema_cargos.acesso` (`COMPLETO` ou `PDV`), marcado pelo ADM em Configurações › Usuários › Cargos; o cargo ADM nunca fica só PDV.
  Na Atimang, Vendedor e Caixa ficaram só PDV (o usuário "Balcão" é Vendedor).
- Menu, busca de telas e rotas: só o PDV (o painel do caixa fica dentro dele), em qualquer computador; a senha do computador de
  balcão não libera mais que isso. A troca de usuário só vai para outro "só PDV" ou para quem tem senha, e o "Sair" some.
- Servidor: a trava do parceiro (`travaDoParceiro.ts`) também confere o cargo; `acessoDoPdv.ts` libera só as gravações do PDV e do
  caixa (venda, cancelamento, ajuste, devolução, orçamento/suspensa, cliente rápido, sinal, caixa, fiado na conta do cliente,
  senha de autorização) e fecha as leituras de gestão (financeiro, compras, fiscal, patrimônio, painéis, histórico de caixas).

## Master: usuários de todas as empresas (feito em 2026-12-29, antes do login)
- **Master = o ADM da empresa principal (1, Atimang), escolhido estando nela** (`exigirMaster` em
  `Backend/src/areas/sistema/usuarios/usuarios.controller.ts`; `useEhMaster` no front).
- Em Configurações › Empresas, o botão **Usuários** de cada empresa abre a mesma tela de Configurações › Usuários:
  cadastrar, editar, desativar, pôr/trocar/tirar senha e o "só PDV e caixa" dos cargos, em qualquer empresa sem entrar nela.
  Rotas `/api/sistema/empresas/:empresa/usuarios...` (as mesmas regras: último ADM, senha atual só para a própria).
- Cadastrar/editar empresas e criar ADM passou a ser só do master (antes: o ADM de qualquer empresa).
- Dentro de cada empresa, o ADM dela continua mexendo nos usuários dela em Configurações › Usuários.
- O parceiro de consignação do usuário só se escolhe estando na empresa dele (a lista de parceiros é da empresa aberta).

## Ideia geral
| Conceito | O que é |
|---|---|
| **Usuário** | Uma pessoa que entra no sistema: login, senha e um **PIN** curto para autorizar no balcão. Pode estar ligado a um funcionário. |
| **Cargo** | Um conjunto de permissões com um **nível** (hierarquia), por exemplo ADM 100 › Gerente 80 › Financeiro/Comprador 60 › Caixa/Vendedor/Estoquista 40. |
| **Permissão** | Um código `area.assunto.acao`, por exemplo `vendas.desconto.acima_limite`. Liga ou desliga uma tela, um botão ou uma ação. |
| **Autorização** | A ação que o cargo do operador não pode fazer sozinho: alguém com a permissão digita **usuário + PIN** na hora, e fica registrado quem autorizou. Substitui a senha única. |

### Hierarquia (quem manda em quem)
- Só cria ou edita usuário quem tem `sistema.usuarios` e **nível maior** que o do cargo do usuário. O gerente cria caixa, mas não cria ADM.
- Autorização respeita a permissão, não só o nível. O gerente autoriza desconto, mas, se o cargo dele não tiver
  `financeiro.pagar`, não autoriza pagamento.
- O ADM tem tudo e não pode ficar sem pelo menos um usuário ativo, para a loja não se trancar para fora.

### Permissões declaradas no código (pensado para módulos)
- Cada área e **cada módulo plugável** declara as suas permissões no próprio registro, junto das rotas e do menu:
  `registro.ts` no backend e `registroModulos.tsx` no front.
- Um módulo novo já nasce com as permissões dele. Módulo desligado = permissões escondidas na tela de cargos.
- O núcleo continua sem importar módulo: a tela de cargos lê a lista do registro.

Exemplo do catálogo inicial (para conferir, não é a lista final):

| Área | Permissões |
|---|---|
| Vendas | `vendas.pdv.vender`, `vendas.desconto.acima_limite` (autoriza), `vendas.margem.abaixo_minima` (autoriza), `vendas.venda.cancelar`, `vendas.devolucao`, `vendas.caixa.abrir_fechar`, `vendas.caixa.sangria`, `vendas.regras.editar` |
| Catálogo | `catalogo.ver`, `catalogo.editar`, `catalogo.preco.alterar` |
| Estoque | `estoque.ver`, `estoque.ajustar`, `estoque.inventario.divergencia` (autoriza) |
| Compras | `compras.entrada.conferir`, `compras.entrada.aprovar` (entra no estoque), `compras.pedidos` |
| Financeiro | `financeiro.ver`, `financeiro.receber`, `financeiro.pagar`, `financeiro.resultado` (lucro e margem) |
| Fiscal | `fiscal.emitir`, `fiscal.cancelar` |
| Sistema | `sistema.usuarios`, `sistema.cargos`, `sistema.modulos`, `sistema.configuracoes` |
| Módulos | cada um declara as suas, por exemplo `ml.anuncios.publicar`, `pocos.obras.editar`, `frota.abastecer` |

### Quem barra o quê
- **Backend é quem barra:** um `exige('vendas.venda.cancelar')` na rota responde 403 com a mensagem "Seu cargo não
  permite: cancelar venda". Sem isso, esconder botão não protege nada.
- **Front só esconde ou desabilita:**
  - `<ExigePermissao permissao="...">` no botão, como o `<ExigeCertificado>` que já existe, com a dica "Peça a um gerente";
  - `usePermissao()`;
  - menu filtrado, como já acontece com os módulos.
- **Operador da requisição:** `operadorDe(req)` e `tenantDe(req)` passam a vir do usuário logado. Por isso foram
  centralizados em `Backend/src/infra/requisicao.ts` (etapa 2 da auditoria): no dia do login só esse arquivo muda,
  e as ~90 telas que gravam "operador" passam a gravar o usuário de verdade sem mexer nelas.

## Login no balcão (praticidade)
- **Entrar:** login e senha uma vez por dia. A sessão fica no computador, num cookie seguro, e vence no fim do expediente.
- **Trocar de operador no PDV:** "trocar operador" com PIN, sem fechar o sistema (caixa compartilhado).
- **Autorizar:** a janela atual de senha passa a pedir **usuário + PIN** de quem tem a permissão.
- **Senha e PIN:** guardados com hash (scrypt, que já vem no Node, sem biblioteca nova); nunca em texto.

## Tabelas propostas (o script sai depois da aprovação)
Seguem o padrão `sistema_*` (já existe `sistema_modulos`).

| Tabela | Para quê |
|---|---|
| `sistema_usuarios` | login, nome, hash da senha, hash do PIN, id do cargo, ativo, pessoa/funcionário (opcional), último acesso |
| `sistema_cargos` | nome, nível, ativo (cargos iniciais numa carga opcional) |
| `sistema_cargos_permissoes` | cargo × código da permissão (o catálogo vem do código, a escolha fica no banco) |
| `sistema_usuarios_lojas` | em quais lojas (tenant) o usuário entra; prepara o multi-loja |
| `sistema_sessoes` | sessões abertas (token com hash, validade, computador), para sair de todos e ver quem está dentro |
| `sistema_autorizacoes` | quem pediu, quem autorizou, a permissão, o motivo e o valor: o histórico que hoje não existe |

## Etapas
1. **Base sem obrigar login:** tabelas, cadastro de usuários e cargos (Configurações), e o catálogo de permissões nas
   áreas e módulos. O sistema continua funcionando sem login (modo atual = usuário ADM).
2. **Autorização por usuário + PIN:** substitui a senha única nos três lugares de hoje e grava `sistema_autorizacoes`.
3. **Login:** tela de entrada, sessão, `operadorDe/tenantDe` lendo do usuário; um interruptor "exigir login" em
   Configurações, para ligar quando os usuários estiverem cadastrados.
4. **Permissões nas telas e rotas:** menu filtrado, `<ExigePermissao>` nos botões e `exige()` nas rotas, área por área
   (entra no checklist de conformidade: botão sensível com permissão).
5. **Fechar a rede:** com login obrigatório, o backend recusa chamada sem sessão (o `cors()` aberto deixa de importar).

## Perguntas para o dono
1. Quais cargos a loja tem hoje? A lista acima (ADM, Gerente, Financeiro, Comprador, Caixa, Vendedor, Estoquista) serve?
2. Cada funcionário terá o próprio usuário, ou há um usuário por caixa/computador?
3. No PDV, trocar de operador com PIN, ou cada um no seu computador?
4. Usuário ligado ao cadastro de Funcionários (a tela de exemplo vira a de verdade), ou só nome e login por enquanto?
5. Mais de uma loja (tenant) no horizonte próximo?
