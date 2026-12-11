import React, { createContext, useContext, useState, useCallback } from 'react';
import { MainCategory, SubCategory } from '../types';

export type AccountSection = 'pedidos' | 'avatares' | 'favoritos' | 'datos' | 'devoluciones';

export type DeepLinkAction = 'resena' | 'problema' | 'ayuda' | 'pedidos';

export type PageRoute = 
  | 'inicio' 
  | 'colecciones' 
  | 'producto' 
  | 'probador' 
  | 'resenas' 
  | 'sobre-nosotras' 
  | 'mi-cuenta'
  | 'favoritos'
  | 'admin'
  | 'checkout' // MIRIZ C1: finalizar compra
  | 'libro-reclamaciones'; // Libro de Reclamaciones (demostración académica)

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface NavigationContextType {
  currentPage: PageRoute;
  selectedProductId: string | null;
  categoryFilter: MainCategory | null;
  subcategoryFilter: SubCategory | null;
  searchQuery: string;
  accountSection: AccountSection;
  setAccountSection: (section: AccountSection) => void;
  pendingDeepLink: DeepLinkAction | null;
  clearPendingDeepLink: () => void;
  /** MIRIZ v3: color y talla elegidos en la ficha para "Probar en mi avatar" */
  tryOnSelection: { productId: string; colorName?: string; size?: string } | null;
  navigateTo: (
    page: PageRoute, 
    options?: { 
      productId?: string; 
      category?: MainCategory | null; 
      subcategory?: SubCategory | null;
      searchQuery?: string;
      colorName?: string;
      size?: string;
      accountSection?: AccountSection;
    }
  ) => void;
  setSearchQuery: (query: string) => void;
  toast: ToastState | null;
  showToast: (msg: string, options?: ToastOptions) => void;
  dismissToast: () => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

const parseDeepLink = (): DeepLinkAction | null => {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('ir');
  if (!raw) return null;
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (normalized === 'resena' || normalized === 'problema' || normalized === 'ayuda' || normalized === 'pedidos') {
    return normalized;
  }
  return null;
};

const getInitialPage = (): PageRoute => {
  if (typeof window === 'undefined') return 'inicio';
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path === '/admin' || hash === '#admin' || hash === '#/admin' || params.get('page') === 'admin') {
    return 'admin';
  }
  if (parseDeepLink()) {
    return 'mi-cuenta';
  }
  return 'inicio';
};

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPage, setCurrentPage] = useState<PageRoute>(getInitialPage);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<MainCategory | null>(null);
  const [subcategoryFilter, setSubcategoryFilter] = useState<SubCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [accountSection, setAccountSection] = useState<AccountSection>('pedidos');
  const [pendingDeepLink, setPendingDeepLink] = useState<DeepLinkAction | null>(parseDeepLink);
  const [tryOnSelection, setTryOnSelection] = useState<
    { productId: string; colorName?: string; size?: string } | null
  >(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastIdRef = React.useRef(0);
  const toastTimerRef = React.useRef<number | null>(null);

  const clearPendingDeepLink = useCallback(() => {
    setPendingDeepLink(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('ir')) {
        url.searchParams.delete('ir');
        const nextSearch = url.searchParams.toString();
        const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    }
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((msg: string, options?: ToastOptions) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = ++toastIdRef.current;
    setToast({
      id,
      message: msg,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction
    });
    const duration = options?.durationMs ?? (options?.actionLabel ? 4200 : 3000);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimerRef.current = null;
    }, duration);
  }, []);

  const navigateTo = useCallback(
    (
      page: PageRoute,
      options?: {
        productId?: string;
        category?: MainCategory | null;
        subcategory?: SubCategory | null;
        searchQuery?: string;
        colorName?: string;
        size?: string;
        accountSection?: AccountSection;
      }
    ) => {
      setCurrentPage(page);
      if (options?.accountSection !== undefined) {
        setAccountSection(options.accountSection);
      }
      if (options?.productId !== undefined) {
        setSelectedProductId(options.productId);
        // Se conserva en memoria mientras dure la visita (también tras iniciar sesión)
        if (options.colorName || options.size) {
          setTryOnSelection({ productId: options.productId, colorName: options.colorName, size: options.size });
        }
      }
      if (options?.category !== undefined) {
        setCategoryFilter(options.category);
      }
      if (options?.subcategory !== undefined) {
        setSubcategoryFilter(options.subcategory);
      }
      if (options?.searchQuery !== undefined) {
        setSearchQuery(options.searchQuery);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  return (
    <NavigationContext.Provider
      value={{
        currentPage,
        selectedProductId,
        categoryFilter,
        subcategoryFilter,
        searchQuery,
        accountSection,
        setAccountSection,
        pendingDeepLink,
        clearPendingDeepLink,
        tryOnSelection,
        navigateTo,
        setSearchQuery,
        toast,
        showToast,
        dismissToast
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
};

export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
};
