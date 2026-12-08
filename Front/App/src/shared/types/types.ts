

export interface Product {
    id: string;
    sku: string;
    name: string;
    pictureUrl: string;
    category: string;
    stock: number;
    status: 'Ativo' | 'Inativo' | 'Baixo Estoque';
    price: number;
    // Adicionei estas como opcionais caso você ainda use o cálculo de margem
    costPrice?: number; 
    markup?: number;
    // e-commerce/logistics
    pictureUrl?: string;
    weight?: number;
    length?: number;
    height?: number;
    width?: number;
    seoTitle?: string;
    descriptionHtml?: string;
    syncEcommerce?: boolean;
}

// types/CartItem.ts

export interface CartItem {
  id: string;           // ID do item no carrinho
  productId: string;    // ID do produto referenciado
  name: string;         // Nome do produto (salvo para histórico)
  category: string;         // Nome do produto (salvo para histórico)
    sku: string;

  price: number;        // Preço unitário no momento da compra
  quantity: number;     // Quantidade no carrinho
  total: number;        // Preço total (price * quantity)
}

export interface ServiceProduct {
    id: string;
    sku: string;
    name: string;
    category: string;
    price: number;
}
