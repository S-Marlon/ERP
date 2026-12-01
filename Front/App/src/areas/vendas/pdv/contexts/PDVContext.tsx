// contexts/PDVContext.tsx
import React, { createContext, useContext, ReactNode, useEffect, useState } from 'react';
import { buscarGrupoDoCliente } from '../services/gruposPrecoPdvApi';
import type { GrupoPrecoLinha } from '../utils/grupoPrecoPdv';
import { useCart } from '../hooks/useCart';
import { usePDVState, ClientePdv } from '../hooks/usePDVState';
import { useFilters } from '../hooks/useFilters';
import { useSalePreparation } from '../hooks/useSalePreparation';
import { CartItem, idItemDaLinha } from '../types/cart.types';
import { VendaPayload } from '../types/sale.types';
import type { KitPendente } from '../components/KitConfiguradorModal';
import type { EscolhaKitPdv } from '../utils/kitPdv';

interface OSData {
  equipment?: string;
  application?: string;
  gauge?: string;
  laborType?: string;
  laborValue?: number;
}

interface PDVContextType {
  // Cart
  cart: CartItem[];
  addToCart: (item: CartItem) => Promise<void>;
  updateQuantity: (id: string | number, value: number | string) => void;
  changeUnit: (id: string | number, idUnidade: number) => void;
  removeItem: (id: string | number) => void;
  applyIndividualDiscount: (id: string | number, newPrice: number) => void;
  clearCart: () => void;
  carregarItens: (
    linhas: Array<{ idItem: number; nome: string; quantidade: number; idUnidade: number | null; precoFixo?: number; precoTabelaFixa?: number; unidadeBase?: boolean; componentes?: EscolhaKitPdv[] }>,
    opcoes?: { acrescentar?: boolean }
  ) => Promise<string[]>;
  // Kit configurável
  kitPendente: KitPendente | null;
  confirmarKit: (escolhas: EscolhaKitPdv[]) => void;
  cancelarKit: () => void;
  editarKit: (id: string | number) => void;
  aplicarAtacado: (id: string | number, aplicar: boolean, quantidade?: number) => void;
  aplicarGruposPreco: (grupo: { nome: string } | null, itens: Record<number, Omit<GrupoPrecoLinha, 'nome'>>) => void;
  /** Grupo de preço do cliente da venda (preço profissional); null = sem grupo */
  grupoPrecoCliente: { idGrupo: number; nome: string } | null;

  // PDV State
  estagio: 'SELECAO' | 'PAGAMENTO';
  setEstagio: (estagio: 'SELECAO' | 'PAGAMENTO') => void;
  cliente: string;
  setCliente: (cliente: string) => void;
  clienteId: number | null;
  clienteDocumento: string;
  selecionarCliente: (c: ClientePdv | null) => void;
  identificadorCliente: string;
  setIdentificadorCliente: (id: string) => void;
  mostrarModalCliente: boolean;
  setMostrarModalCliente: (show: boolean) => void;
  confirmarCliente: () => void;

  // OS
  osItems: CartItem[];
  setOsItems: (items: CartItem[]) => void;
  osServices: CartItem[];
  setOsServices: (services: CartItem[]) => void;
  osData: OSData;
  setOsData: (data: OSData) => void;

  // Filters
  filters: Record<string, unknown>;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  minPrice: string;
  setMinPrice: (price: string) => void;
  maxPrice: string;
  setMaxPrice: (price: string) => void;
  minStock: string;
  setMinStock: (stock: string) => void;
  status: string;
  setStatus: (status: string) => void;
  brand: string;
  setBrand: (brand: string) => void;
  sortOrder: string;
  setSortOrder: (order: string) => void;
  onlyInStock: boolean;
  setOnlyInStock: (inStock: boolean) => void;
  onlyActive: boolean;
  setOnlyActive: (active: boolean) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  itemsPerPage: number;
  setItemsPerPage: (limit: number) => void;
  handleResetFilters: () => void;

  // Sale Preparation
  saleData: VendaPayload | null;
  isSaleValid: boolean;
  prepareForSubmission: () => void;
}

const PDVContext = createContext<PDVContextType | null>(null);

export const PDVProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const cartHook = useCart();
  const pdvStateHook = usePDVState();
  const filtersHook = useFilters();
  const { saleData, isValid: isSaleValid, prepareForSubmission } = useSalePreparation(cartHook.cart, pdvStateHook.cliente);

  // Preço profissional: cliente de um grupo de preço leva os itens das regras pelo preço do grupo
  // (recarrega quando muda o cliente ou os itens do carrinho; o servidor confere ao gravar)
  const [grupoPrecoCliente, setGrupoPrecoCliente] = useState<{ idGrupo: number; nome: string } | null>(null);
  const idsCarrinho = [...new Set(cartHook.cart.filter(i => i.type !== 'service' && i.type !== 'os').map(i => idItemDaLinha(i)))].sort((a, b) => a - b).join(',');
  const { aplicarGruposPreco } = cartHook;
  useEffect(() => {
    const idCliente = pdvStateHook.clienteId;
    if (!idCliente) { setGrupoPrecoCliente(null); aplicarGruposPreco(null, {}); return; }
    let ativo = true;
    buscarGrupoDoCliente(idCliente, idsCarrinho ? idsCarrinho.split(',').map(Number) : [])
      .then(r => { if (!ativo) return; setGrupoPrecoCliente(r.grupo); aplicarGruposPreco(r.grupo, r.itens); })
      .catch(() => { if (ativo) setGrupoPrecoCliente(null); });
    return () => { ativo = false; };
  }, [pdvStateHook.clienteId, idsCarrinho, aplicarGruposPreco]);

  const value: PDVContextType = {
    ...cartHook,
    ...pdvStateHook,
    ...filtersHook,
    grupoPrecoCliente,
    saleData,
    isSaleValid,
    prepareForSubmission
  };

  return <PDVContext.Provider value={value}>{children}</PDVContext.Provider>;
};

export const usePDV = () => {
  const context = useContext(PDVContext);
  if (!context) {
    throw new Error('usePDV must be used within a PDVProvider');
  }
  return context;
};