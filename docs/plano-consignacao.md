# Plano: mercadoria de outra loja (consignação / comissão)

**Situação:** a loja vai se juntar com outra. Os produtos da outra loja ficam no nosso espaço e nós vendemos.
- **O estoque não é nosso.** Ao vender, ganhamos uma comissão; o restante é da outra loja.
- **Nós operamos:** entrada de NF, inventário, preço na prateleira e venda no PDV.
- **Precisamos separar sempre o que é nosso e o que é do parceiro**, para fechar o dia com clareza e prestar contas.

Este documento é o plano. **Feito (2026-11-29):** etapas 1, 2 e 2b (Estoque › Consignação). As demais ainda não. As decisões em aberto estão na seção 2.

---

## 1. Ideia central: todo saldo e todo movimento têm um dono

Hoje o estoque tem duas dimensões: **item × depósito** (VENDA, ALMOXARIFADO, PATRIMONIO). Entra uma terceira: o **dono**.
- **Loja própria:** sem parceiro. É o padrão e cobre tudo o que existe hoje.
- **Parceiro X:** a outra loja, ou outras no futuro.

**Como guardar sem quebrar o que existe** (são cerca de 80 consultas que leem `estoque_saldos_itens` no depósito VENDA):
- `estoque_saldos_itens` continua sendo o **saldo físico total** da prateleira. O PDV, o catálogo, as etiquetas e o Mercado Livre continuam lendo dali.
- Uma tabela nova guarda **a parte de cada parceiro**: item × depósito × parceiro, com a quantidade.
  - **O que é nosso = total − soma dos parceiros.** Não precisa de uma terceira tabela.
- `estoque_movimentos` ganha a coluna **`id_parceiro`**: vazia quando é nosso, preenchida quando é do parceiro. Toda entrada, venda, devolução, ajuste e inventário passa a dizer de quem era a mercadoria.

**Por que não criar um depósito "CONSIGNADO" nem duplicar o SKU:**
- **Depósito:** o PDV só enxerga o depósito VENDA. Um depósito à parte deixaria a mercadoria do parceiro fora da venda.
- **SKU duplicado:** o mesmo rolamento 6202 pode existir das duas lojas. Dois SKUs confundem a busca, a etiqueta e o anúncio.

Assim continua **um produto só**, com o saldo aberto em "nosso: 3 · Loja X: 5".

---

## 1.1 O que já foi combinado (2026-11-29)

### Ganho e preço
- **Comissão:** **8% do que entra de fato** (ver "Base da comissão" abaixo). A cada R$ 10.000 recebidos de itens do parceiro, R$ 800 são nossos e R$ 9.200 vão para ele.
  - O que protege o parceiro é um **preço mínimo de venda**.
- **Preço dos itens do parceiro:**
  - É feito **pelo nosso sistema**: a nota entra aqui, e o preço sai do custo dele com a margem que ele quer (por volta de 30%).
  - A margem é definida para o parceiro inteiro (um agrupador: "tudo do parceiro com 30%"), com a possibilidade de exceção por categoria.
  - O preço mínimo vem da margem mínima do parceiro.

### Perdas e acerto
- **Perda ou diferença:** não há regra combinada. O sistema **só registra e mostra no relatório** (itens e valores). O acerto é feito fora do sistema.
- **Acerto:** **mensal**, por enquanto. A frequência fica configurável.

### Divisão das linhas entre as lojas
- **Ainda em discussão.** A ideia é cada loja ficar com algumas linhas:
  - os **óleos** ficam conosco, e os óleos dele passam para nós;
  - as **bombas** passam a ser dele, e nós só ganhamos a comissão.
- **O dono passa a ser definido pela linha (categoria).**
- **Mercadoria que muda de dono:** é feita uma **transferência de titularidade**, com um **relatório de compensação**. Esse relatório mostra quanto foi para cada lado e a diferença a ser compensada em dinheiro ou de outro modo.

### Mercado Livre
- **Fica para depois.** Provavelmente com o mesmo modelo.

### Base da comissão (combinado em 2026-11-29)
- **É o que entra de fato:** o valor recebido, **já sem a taxa do cartão** e **com o frete**, quando houver.
  - Venda de R$ 11 mil que fecha em R$ 10 mil com desconto: a comissão é sobre R$ 10 mil.
  - Venda de R$ 10 mil que vai a R$ 11 mil com frete: a comissão é sobre R$ 11 mil.
  - Venda de R$ 5 mil no cartão que cai R$ 4.700 na conta: a comissão é sobre R$ 4.700. Nós ficamos com R$ 376 e o parceiro com R$ 4.324.
  - Assim, **a taxa é dividida na mesma proporção**: o parceiro paga 92% dela e nós 8%.
- **Venda com itens dos dois donos:** o desconto, o frete e a taxa são rateados pelas linhas, proporcionalmente ao valor de cada uma. Só a parte do parceiro entra na base.
- **Venda a prazo:** a comissão e o repasse são calculados sobre o que o cliente **efetivamente pagou**. Entram no acerto do mês em que o dinheiro entrou. *(a confirmar)*

### Troca de dono e preço
- **Valor da troca de dono:** o **custo de entrada** (o da nota).
- **Preço:** o parceiro tem independência para definir o preço de venda dos itens dele.
  - O preço pode ser item a item ou pela margem padrão dele.
  - Os 30% são só o atalho.

### Dono das linhas
- **O dono é definido pela categoria.**
  - Provavelmente as **partes de poços** ficam com o parceiro.
  - **Mecânica hidráulica, ferramentas etc.** ficam conosco.
- **Subcategorias:** uma subcategoria herda o dono da categoria de cima, a menos que tenha um dono próprio.
- **Atenção:** essas "partes de poços" são produtos da loja. Não têm relação com o módulo Obras de poços, que é um sistema à parte.

### Ainda em aberto
- **Modelo fiscal:** pendente com o contador (seção 2, item 1).

## 2. Decisões que precisam ser tomadas antes (com o parceiro e o contador)

1. **Modelo jurídico e fiscal.** É a decisão mais importante, porque muda a nota fiscal e o faturamento. Ver a seção 4.
   - **(a) Consignação mercantil:** a mercadoria vem com NF de remessa em consignação. **Nós** emitimos a nota de venda ao cliente. Depois acertamos com o parceiro.
     - O valor **inteiro** da venda conta como faturamento nosso.
   - **(b) Intermediação (comissão):** a mercadoria continua sendo do parceiro e a venda é **dele** (a nota sai em nome dele). Nós recebemos só a **comissão**, como serviço.
     - **Só a comissão** conta como faturamento nosso.
   - ⚠ **Se a empresa for MEI** (o cadastro fiscal mostra CRT 4), o limite anual de faturamento é baixo. No modelo (a) as vendas do parceiro entram nesse limite e podem estourá-lo. **Conversar com o contador antes de começar.**
2. **Como se calcula o ganho:**
   - **(a) Comissão em %** sobre o valor vendido (por exemplo, 15%), igual para tudo ou por categoria.
   - **(b) Preço de repasse por item:** o parceiro diz "este eu quero R$ 40" e o que vendermos acima disso é nosso.
   - O sistema pode aceitar os dois: % padrão e repasse fixo quando houver.
3. **Desconto dado no balcão:** quem paga?
   - Sai só da nossa comissão,
   - ou é dividido proporcionalmente,
   - ou o parceiro precisa autorizar acima de certo percentual.
4. **Taxa de cartão e de PIX:** é descontada antes de calcular a comissão ou fica por nossa conta?
5. **Quem fica com a perda** (sumiço, quebra, diferença de inventário):
   - nós, porque a guarda é nossa;
   - o parceiro;
   - ou depende do caso.
6. **Item que as duas lojas têm (o mesmo SKU):** ao vender, de quem sai primeiro?
   - **Sugestão:** primeiro o nosso, porque é dinheiro parado nosso.
   - Alternativas: primeiro o do parceiro, ou o operador escolhe.
7. **Acerto (prestação de contas):**
   - **Frequência:** diária, semanal ou mensal.
   - **Forma:** como pagamos o parceiro (PIX ou abatimento).
   - **Vendas a prazo e no cartão:** o parceiro recebe só quando o dinheiro entrar, ou logo na venda.
8. **Preço:** quem define o preço de venda dos itens do parceiro? Nós, com a nossa regra de margem, ou a tabela dele?
9. **Mercado Livre:** vamos anunciar os produtos do parceiro também? Se sim, com a trava de prejuízo usando o repasse como custo.

---

## 3. Etapas

Cada etapa pode ser usada sozinha antes da próxima. Cada uma terá o seu script de banco, que será enviado para aprovação.

### Etapa 1: Parceiros e acordo
- **Cadastro do parceiro** (a outra loja): nome, CNPJ, contato, chave PIX para o acerto e se está ativo.
- **Acordo:**
  - **comissão de 8%** (configurável);
  - **margem padrão de 30%** para formar o preço;
  - **margem mínima**, que define o preço mínimo;
  - **acerto mensal** (configurável).
- Tela em **Configurações › Parceiros de consignação**.

### Etapa 2: Estoque por dono
- A tabela da parte do parceiro e o `id_parceiro` nos movimentos, como descrito na seção 1.
- **Carga inicial:** um "recebimento de mercadoria do parceiro", que pode ser feito de dois jeitos:
  - por **contagem**: um inventário de recebimento, item a item, com o valor de repasse;
  - pela **NF de remessa** do parceiro: o XML, na etapa 3.
- **Telas:**
  - saldo do produto aberto por dono;
  - filtro "só do parceiro / só nosso" no estoque;
  - um selo **"Loja X"** na busca do PDV e no catálogo.
- **Valor do estoque:** o painel separa o **estoque nosso (R$)** do **estoque em consignação (R$)**. O que é do parceiro não entra no nosso patrimônio.
- **Devolução ao parceiro:** saída "retorno ao parceiro", com um documento para ele assinar.

### Etapa 2b: Divisão das linhas e troca de dono
- **Dono por linha:** cada categoria pode ter um dono ("Bombas → Parceiro X").
  - Categoria sem dono é nossa.
  - É o dono padrão da entrada de NF e da carga inicial.
- **Transferência de titularidade:**
  - **Escolha:** uma categoria ou uma lista de itens.
  - **Movimento:** cada item vira um movimento "troca de dono".
    - A quantidade sai de um dono e entra no outro.
    - A mercadoria **não sai da prateleira**.
    - O movimento guarda o valor (custo de entrada).
  - **Direção:**
    - nossas bombas passam a ser do parceiro;
    - os óleos dele passam a ser nossos.
- **Relatório de compensação:**
  - **O que lista:** o que foi transferido em cada direção, item a item, com quantidade e valor.
  - **O saldo:** "passamos R$ X, recebemos R$ Y, diferença R$ Z a favor de ...".
  - **Formato:** tela e PDF, no nosso modelo de documento.
- **Daí em diante:** o que entra da linha do parceiro (pela NF dele) já entra como dele.

### Etapa 3: Entrada de NF com dono (feita em 2026-11-29: o dono vale para a nota inteira)
- Na conferência da nota (staging), uma escolha **"Esta nota é de: Loja própria / Parceiro X"**:
  - valendo para a nota inteira;
  - ou linha a linha, se uma nota misturar os dois donos.
- **Nota do parceiro:**
  - a entrada vai para a parte dele;
  - **não gera conta a pagar nossa**: a compra é dele;
  - o custo dele vira só uma referência, porque o nosso "custo" é o repasse.
- A nota pode vir **endereçada ao CNPJ do parceiro**. A conferência precisa aceitar isso sem acusar erro de destinatário.
- O CFOP de remessa em consignação (1917) já sugere o parceiro automaticamente.

### Etapa 4: Venda com dono (feita em 2026-11-29: PDV, entrega de pedido faturado, Mercado Livre (base = o que o ML paga, desde 2026-11-30), cancelamento e devolução; ajuste de venda com parte do parceiro bloqueado; a devolução volta primeiro para o parceiro)
- **Baixa:** ao fechar a venda, cada linha é baixada por dono, conforme a decisão 6. Se o nosso saldo acabar, o resto sai do parceiro.
- **Registro por linha** (tabela nova), para cada parte que era do parceiro:
  - a quantidade e o valor vendido;
  - o desconto rateado;
  - a taxa;
  - **a comissão** (o nosso ganho);
  - **o repasse** (o que devemos ao parceiro).
- **Lucro:** o "custo" da parte do parceiro é o repasse. O lucro da venda, o resultado do pedido e o painel de vendas passam a mostrar a comissão como ganho, sem contar o valor cheio como se fosse nosso.
- **Desconto e preço:** a negociação e a trava de margem mínima usam o repasse como custo. Assim, um desconto que coma a nossa comissão inteira pede autorização.
- **Devolução de venda:**
  - a mercadoria volta para o dono certo;
  - a comissão e o repasse daquela linha são estornados.
- **Orçamentos e pedidos faturados:** seguem a mesma regra quando viram venda.

### Etapa 5: Fechamento do dia e prestação de contas (feita em 2026-11-29: quadro no caixa; repasse na conta quando o dinheiro entra, a prazo quando o cliente paga; prestação de contas do mês com impressão)
- **No fechamento do caixa**, um quadro novo: **"Vendido do parceiro hoje"**, com o total vendido, a nossa comissão e o repasse devido.
  - O dinheiro na gaveta continua um só. O quadro mostra **quanto dele não é nosso**.
- **Conta a pagar ao parceiro:**
  - os repasses vão se acumulando numa conta a pagar ao parceiro;
  - em cada acerto essa conta é paga, e a forma depende da decisão 7.
- **Relatório de prestação de contas** (tela e PDF, no nosso modelo de documento), para um período, com:
  - os itens vendidos: data, venda, quantidade, valor, desconto, comissão e repasse;
  - as devoluções;
  - a mercadoria recebida e a devolvida ao parceiro;
  - o **saldo em estoque do parceiro** no fim do período, em quantidade e em valor;
  - as diferenças de inventário e quem as absorveu;
  - o **total a repassar**, os acertos já pagos e o saldo.
- **Conferência:** o parceiro pode conferir item a item, e o saldo dele fecha: recebido − vendido − devolvido ± ajustes = estoque atual.

### Etapa 6: Inventário com dono (feita em 2026-11-29: inventário rotativo, ajuste manual por contagem/entrada/saída, consumo interno e transferência; diferenças da parte dele na prestação de contas)
- **A contagem continua física:** conta-se o que está na prateleira.
- **Diferença em item de um dono só:** vai para esse dono.
- **Item misto:** a diferença é distribuída pela regra da decisão 5. Por padrão, a falta sai do nosso saldo primeiro, porque a guarda é nossa. O operador pode trocar.
- **Registro:** cada ajuste fica com o dono anotado e entra no relatório de prestação de contas.

### Etapa 7: Fiscal e canais (depende da decisão 1)
- **Consignação mercantil:**
  - **Venda ao cliente:** a nota é nossa, com CFOP 5113/5114 (venda de mercadoria recebida em consignação).
  - **Acerto:** no acerto, o parceiro emite a nota de venda para nós referente ao que foi vendido.
  - **Devolução ao parceiro:** CFOP 5918/6918.
  - O espelho de NF e as notas de saída passam a escolher o CFOP pelo dono do item.
- **Intermediação:**
  - **Venda ao cliente:** a nota ao cliente é emitida no CNPJ do parceiro. Hoje o sistema emite só com o nosso CNPJ, então esse caso precisa de estudo à parte.
  - **Comissão:** é nossa receita de serviço, com nota de serviço para o parceiro.
- **Mercado Livre:** se for anunciar os itens do parceiro, o custo do anúncio passa a ser o repasse, e a trava de prejuízo vale da mesma forma.

---

### Etapa 8: Acesso do parceiro (feita em 2026-12-28, 1ª parte)
O parceiro cuida sozinho dos produtos dele, que continuam na nossa prateleira e são vendidos no nosso balcão. A loja só
ganha a comissão: se ele vende por 10 ou por 15, tanto faz para nós (decisão do dono).
- **Usuário do parceiro:** em Configurações › Usuários, o ADM liga um usuário a um parceiro (`sistema_usuarios.id_parceiro`).
  Escolhido no computador, o sistema mostra só **Meus produtos** (`/parceiro`). O servidor fecha o resto da loja para ele
  (`travaDoParceiro.ts`: não grava nada fora do acesso; não lê vendas, financeiro, compras, notas nem os outros parceiros).
  Na troca de usuário, ele só vê os usuários do mesmo parceiro e os que têm senha, e não tem "Sair".
- **Produtos dele:** a linha é dele (marcada no item ou pela categoria) ou ele tem saldo no item.
- **Preço:** ele define o preço de venda. A gravação é a precificação de sempre, com o custo da loja = **repasse**
  (preço × (1 − comissão)); assim a margem da loja nesses itens é sempre a comissão.
- **Custo de compra:** o dele (`estoque_consignacao_saldos.custo_medio`), só para ele ver quanto sobra.
- **Ajuste e contagem:** entrada, saída ou contagem (quantidade na prateleira) pelo ajuste de sempre. Motivo obrigatório.
  Entrada e saída lançadas por ele vão sempre na parte dele (`doParceiro` em `dividirAjuste`, desde 2026-12-29; antes a
  entrada ia para a loja e a saída tirava primeiro do nosso); a saída não passa do que é dele. A contagem divide pelo dono.
- **Prestação de contas:** a mesma da loja, só para consulta, com impressão.
- **Auditoria:** preço, custo, ajuste e contagem gravam em `sistema_auditoria` quem mudou, o antes e o depois; a aba
  Histórico mostra. A loja vê o mesmo histórico na tela de Consignação, aba **Histórico do parceiro**
  (`GET /api/estoque/consignacao/parceiros/:id/auditoria`, componente `portal/HistoricoDoParceiro.tsx`).
- **Pela empresa do parceiro (2026-12-29):** o parceiro que também é empresa do ERP fica ligado a ela
  (`estoque_consignacao_parceiros.id_empresa_parceira`; JS Poços (jurandir) → empresa 3). Todos os usuários ativos da empresa
  dele veem "Produtos consignados" no menu e usam a mesma tela, com os dados da loja (o `contexto` do portal troca o tenant) e
  o nome deles na auditoria. Assim a JS não entra na Atimang; o usuário "JS Poços" da Atimang deixa de ser preciso.
- **Item novo e dados do item (2026-12-29):** botão "Novo produto": nome, categoria (padrão: a da linha dele), unidade,
  preço, custo de compra e a quantidade que trouxe. Vai para o catálogo da loja com o SKU na sequência dos dele
  (`proximoSkuParceiro`: JS-214 → JS-215), marcado como dele (`estoque_consignacao_itens`) e no PDV; a quantidade entra
  como contagem de 0 (a sobra vai para a parte do dono da linha). Na linha de cada produto, "Nome, categoria e foto": muda o
  nome e a categoria e envia a foto principal (o envio do catálogo; a anterior vai para a galeria). Auditoria: CADASTRO,
  DADOS (nome/categoria, com os nomes) e FOTO.
- **Falta (próximas partes):** entrada de NF pelo parceiro (o dono ainda não decidiu se ele aprova a nota sozinho).

## 4. Riscos e cuidados
- **Fiscal (o maior risco):** o modelo errado pode gerar faturamento que não é nosso (limite do MEI) ou nota no CNPJ errado. O contador precisa definir isso antes da etapa 4 entrar em uso.
- **Sem dono, é nosso:** tudo o que existe hoje continua sendo "loja própria" sem nenhuma mudança. Não há migração de dados.
- **Mistura física:** se o mesmo item das duas lojas fica na mesma gaveta, o sistema separa por quantidade, não por peça. Se o parceiro quiser identificar peça por peça, usar uma etiqueta com o selo dele (a etiqueta já existe e ganha o selo).
- **Caixa único:** o dinheiro do parceiro passa pelo nosso caixa. O relatório da etapa 5 é o que dá a clareza; sem ele não se deve começar a vender.

## 5. Ordem sugerida
- **Etapas 1 e 2:** dá para receber a mercadoria e conferir com o parceiro.
- **Etapa 3:** se as notas vierem por XML.
- **Etapas 4 e 5 juntas:** vender sem a prestação de contas não deve acontecer.
- **Etapa 6.**
- **Etapa 7:** conforme o contador.

Até as etapas 4 e 5 estarem prontas, **não vender** os itens do parceiro pelo sistema, ou vendê-los anotando à parte.
