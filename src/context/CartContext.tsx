import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CartItem, Product, ClothingSize } from '../types';
import { useAuth } from './AuthContext';

interface CartContextType {
  items: CartItem[];
  addToCart: (product: Product, color: { name: string; hex: string }, size: ClothingSize, quantity?: number) => void;
  removeFromCart: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  replaceItems: (items: CartItem[]) => void;
  cartCount: number;
  subtotal: number;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (isOpen: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const GUEST_STORAGE_KEY = 'miriz_cart_guest_v1';

/**
 * MIRIZ C1: Firestore no acepta valores `undefined`. Los productos del catálogo de Firestore
 * pueden traer campos opcionales vacíos (por ejemplo, medidas en accesorios), así que se limpian
 * antes de guardar el carrito.
 */
const toFirestoreItems = (items: CartItem[]): CartItem[] => JSON.parse(JSON.stringify(items));

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  // MIRIZ C1: el carrito de la cuenta se guarda en Firestore SOLO después de cargarlo.
  // Antes, al iniciar sesión (o al recargar con sesión abierta), el guardado podía ejecutarse
  // antes que la carga y reemplazar el carrito guardado por el carrito local.
  const syncedUidRef = useRef<string | null>(null);
  const uid = user?.uid ?? null;

  // Cargar y combinar al iniciar sesión / cambiar de cuenta
  useEffect(() => {
    let isMounted = true;

    if (!uid) {
      // Al cerrar sesión, el carrito de la cuenta no pasa al carrito de visitante.
      if (syncedUidRef.current) {
        syncedUidRef.current = null;
        setItems([]);
      }
      return;
    }

    syncedUidRef.current = null; // bloquear el guardado hasta terminar la carga

    async function syncCartWithFirestore(currentUid: string) {
      try {
        const cartDocRef = doc(db, 'carts', currentUid);
        const snap = await getDoc(cartDocRef);
        const firestoreItems: CartItem[] = snap.exists() ? ((snap.data()?.items || []) as CartItem[]) : [];

        // Combinar con el carrito de visitante (productos, colores, tallas y cantidades)
        const merged: CartItem[] = firestoreItems.map((i) => ({ ...i }));
        let guestItems: CartItem[] = [];
        try {
          const guestSaved = localStorage.getItem(GUEST_STORAGE_KEY);
          guestItems = guestSaved ? JSON.parse(guestSaved) : [];
        } catch (e) {
          console.warn('Error reading guest cart', e);
        }
        for (const guestItem of guestItems) {
          const existingIndex = merged.findIndex((i) => i.id === guestItem.id);
          if (existingIndex >= 0) {
            const variant = merged[existingIndex].product.variants?.find(
              (v) =>
                v.colorName.toLowerCase() === merged[existingIndex].selectedColor.name.toLowerCase() &&
                v.size === merged[existingIndex].selectedSize
            );
            const maxStock = variant?.stock || 20;
            merged[existingIndex].quantity = Math.min(merged[existingIndex].quantity + guestItem.quantity, maxStock);
          } else {
            merged.push(guestItem);
          }
        }

        if (!isMounted) return;
        try {
          localStorage.removeItem(GUEST_STORAGE_KEY);
        } catch {
          /* no disponible */
        }
        syncedUidRef.current = currentUid;
        setItems(merged);
        await setDoc(cartDocRef, { userId: currentUid, items: toFirestoreItems(merged), updatedAt: new Date().toISOString() });
      } catch (error) {
        // Si no se pudo leer, NO se guarda nada para no sobrescribir el carrito de la cuenta.
        console.error('Error syncing cart with Firestore:', error);
      }
    }

    syncCartWithFirestore(uid);

    return () => {
      isMounted = false;
    };
  }, [uid]);

  // Guardar cuando cambian los productos
  useEffect(() => {
    if (uid) {
      if (syncedUidRef.current !== uid) return; // todavía cargando: no sobrescribir
      const cartDocRef = doc(db, 'carts', uid);
      setDoc(cartDocRef, {
        userId: uid,
        items: toFirestoreItems(items),
        updatedAt: new Date().toISOString()
      }).catch((e) => console.warn('Could not persist cart in Firestore', e));
    } else {
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(items));
      } catch (e) {
        console.warn('Could not save cart to localStorage', e);
      }
    }
  }, [items, uid]);

  const addToCart = (
    product: Product,
    color: { name: string; hex: string },
    size: ClothingSize,
    quantity = 1
  ) => {
    setItems((prev) => {
      const lineId = `${product.id}_${color.name}_${size}`;
      const existing = prev.find((item) => item.id === lineId);

      const variant = product.variants.find(
        (v) => v.colorName.toLowerCase() === color.name.toLowerCase() && v.size === size
      );
      const maxStock = variant ? variant.stock : 10;
      const unitPrice = variant ? variant.price : product.basePrice;

      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, maxStock);
        return prev.map((item) =>
          item.id === lineId ? { ...item, quantity: nextQty } : item
        );
      } else {
        const newQty = Math.min(quantity, maxStock);
        return [
          ...prev,
          {
            id: lineId,
            product,
            selectedColor: color,
            selectedSize: size,
            quantity: newQty,
            unitPrice
          }
        ];
      }
    });

    setIsCartDrawerOpen(true);
  };

  const removeFromCart = (itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const variant = item.product.variants.find(
            (v) =>
              v.colorName.toLowerCase() === item.selectedColor.name.toLowerCase() &&
              v.size === item.selectedSize
          );
          const maxStock = variant ? variant.stock : 20;
          return { ...item, quantity: Math.min(quantity, maxStock) };
        }
        return item;
      })
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  /** MIRIZ C1: reemplaza el carrito por su versión revalidada (precios y cantidades vigentes). */
  const replaceItems = (next: CartItem[]) => {
    setItems(next);
  };

  const cartCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        replaceItems,
        cartCount,
        subtotal,
        isCartDrawerOpen,
        setIsCartDrawerOpen
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
