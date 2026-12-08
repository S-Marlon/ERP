// Ponto único de importação dos tipos do PDV: cada assunto fica no seu arquivo e aqui só se repassa (sem cópia).
//   cart.types.ts     itens do carrinho (produto, serviço, OS)
//   sale.types.ts     venda, pagamento da venda e OS
//   product.types.ts  produto e árvore de categorias da lista do PDV
//   models.ts         estruturas da OS e configuração do PDV
export * from './models';
export * from './cart.types';
export * from './sale.types';
export * from './product.types';
