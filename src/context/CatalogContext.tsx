/**
 * MIRIZ v8 · Fase B — Catálogo para toda la app.
 *
 * Fuente del catálogo de la tienda:
 *  • «firestore»: settings/catalog.source == "firestore" (importación inicial completada).
 *    Se leen solo productos activos o sin stock (consulta filtrada) y en tiempo real.
 *  • «respaldo»: sin esa marca, o si Firestore no responde. Se usa data/products.ts, igual
 *    que antes de la Fase B (o la última copia de Firestore guardada en este navegador si
 *    la lectura falla después de haber funcionado).
 *
 * Mientras llega la primera respuesta se muestra la última copia guardada en este navegador
 * (o el archivo), para que la tienda nunca quede vacía ni parpadee al cargar.
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_PRODUCTS } from '../data/products';
import type { Product } from '../types/index';
import {
  PUBLIC_STATUSES,
  subscribeAllProducts,
  subscribeCatalogSettings,
  subscribePublicProducts
} from '../services/catalogService';

export type CatalogSource = 'cargando' | 'firestore' | 'respaldo';
export type FallbackReason = 'sin-importar' | 'error' | null;

interface CatalogContextType {
  /** Productos visibles en la tienda (activos y sin stock). */
  products: Product[];
  /** De dónde salen ahora mismo esos productos. */
  source: CatalogSource;
  /** Por qué se usa el respaldo (si aplica). */
  fallbackReason: FallbackReason;
  /** true/false cuando ya se sabe si el catálogo fue importado; null mientras se consulta. */
  isImported: boolean | null;
  getProduct: (id: string | null | undefined) => Product | undefined;
}

const CatalogContext = createContext<CatalogContextType | undefined>(undefined);

const CACHE_KEY = 'miriz_catalog_cache_v1';
const publicOnly = (list: Product[]) => list.filter((p) => PUBLIC_STATUSES.includes(p.status));
const FILE_CATALOG = publicOnly(INITIAL_PRODUCTS);

const readCache = (): Product[] | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.products) ? (parsed.products as Product[]) : null;
  } catch {
    return null;
  }
};
const writeCache = (products: Product[] | null) => {
  try {
    if (products) localStorage.setItem(CACHE_KEY, JSON.stringify({ products, savedAt: Date.now() }));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    /* almacenamiento no disponible: no es necesario */
  }
};

export const CatalogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>(() => readCache() ?? FILE_CATALOG);
  const [source, setSource] = useState<CatalogSource>('cargando');
  const [fallbackReason, setFallbackReason] = useState<FallbackReason>(null);
  const [isImported, setIsImported] = useState<boolean | null>(null);
  const sourceRef = useRef<CatalogSource>('cargando');
  sourceRef.current = source;

  // 1) ¿El catálogo ya fue importado a Firestore?
  useEffect(() => {
    const fallbackToCacheOrFile = () => {
      const cached = readCache();
      setProducts(cached ?? FILE_CATALOG);
      setSource('respaldo');
      setFallbackReason('error');
    };
    // Si Firestore no responde en 8 s, la tienda usa el respaldo (y sigue escuchando).
    const timer = window.setTimeout(() => {
      if (sourceRef.current === 'cargando') fallbackToCacheOrFile();
    }, 8000);
    const unsub = subscribeCatalogSettings(
      (imported) => setIsImported(imported),
      (err) => {
        console.warn('[MIRIZ] No se pudo leer settings/catalog; se usa el catálogo de respaldo.', err);
        setIsImported(null);
        fallbackToCacheOrFile();
      }
    );
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  // 2) Según la marca: Firestore (consulta filtrada) o archivo
  useEffect(() => {
    if (isImported === null) return;
    if (!isImported) {
      setProducts(FILE_CATALOG);
      setSource('respaldo');
      setFallbackReason('sin-importar');
      writeCache(null);
      return;
    }
    const unsub = subscribePublicProducts(
      (list) => {
        setProducts(list);
        setSource('firestore');
        setFallbackReason(null);
        writeCache(list);
      },
      (err) => {
        console.warn('[MIRIZ] No se pudo leer products; se usa el catálogo de respaldo.', err);
        const cached = readCache();
        setProducts(cached ?? FILE_CATALOG);
        setSource('respaldo');
        setFallbackReason('error');
      }
    );
    return unsub;
  }, [isImported]);

  const value = useMemo<CatalogContextType>(
    () => ({
      products,
      source,
      fallbackReason,
      isImported,
      getProduct: (id) => (id ? products.find((p) => p.id === id) : undefined)
    }),
    [products, source, fallbackReason, isImported]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
};

export const useCatalog = () => {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used within a CatalogProvider');
  return ctx;
};

/**
 * Catálogo COMPLETO para el portal (incluye borradores). Solo se suscribe mientras
 * `enabled` es true (portal abierto y catálogo importado). Las reglas exigen isAdmin().
 */
export const useAdminCatalog = (enabled: boolean) => {
  const [all, setAll] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    setError(null);
    const unsub = subscribeAllProducts(
      (list) => setAll(list),
      (err: any) => setError(err?.code === 'permission-denied'
        ? 'Firestore no permite leer el catálogo completo con esta cuenta. Revisa que las reglas de la Fase B estén publicadas.'
        : err?.message || 'No se pudo leer el catálogo.')
    );
    return unsub;
  }, [enabled]);
  return { all, error };
};
