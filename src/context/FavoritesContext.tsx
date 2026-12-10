import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  doc, 
  getDocs 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';

export interface ToggleFavoriteResult {
  success: boolean;
  isFavorite: boolean;
  isGuest: boolean;
  error?: string;
}

interface FavoritesContextType {
  favorites: string[]; // product IDs
  toggleFavorite: (productId: string) => Promise<ToggleFavoriteResult>;
  isFavorite: (productId: string) => boolean;
  favoritesCount: number;
  loading: boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'miriz_favorites_guest_v1';

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Sync favorites when user changes (authenticated vs guest)
  useEffect(() => {
    if (user) {
      setLoading(true);

      // 1. One-time check to migrate any guest favorites from localStorage to Firestore
      const guestSaved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (guestSaved) {
        try {
          const guestFavs: string[] = JSON.parse(guestSaved);
          if (Array.isArray(guestFavs) && guestFavs.length > 0) {
            // Write guest items asynchronously into user's Firestore favorites
            Promise.all(
              guestFavs.map((pId) =>
                setDoc(doc(db, 'favorites', `${user.uid}_${pId}`), {
                  userId: user.uid,
                  productId: pId,
                  createdAt: new Date().toISOString()
                }).catch((err) => {
                  console.warn('Failed migrating guest favorite:', pId, err);
                })
              )
            ).finally(() => {
              localStorage.removeItem(LOCAL_STORAGE_KEY);
            });
          } else {
            localStorage.removeItem(LOCAL_STORAGE_KEY);
          }
        } catch (e) {
          console.warn('Error parsing guest favorites for migration:', e);
          localStorage.removeItem(LOCAL_STORAGE_KEY);
        }
      }

      // 2. Real-time listener for authenticated user favorites
      const q = query(collection(db, 'favorites'), where('userId', '==', user.uid));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const userFavs: string[] = [];
          snapshot.forEach((d) => {
            const data = d.data();
            if (data?.productId && typeof data.productId === 'string') {
              userFavs.push(data.productId);
            }
          });
          setFavorites(userFavs);
          setLoading(false);
        },
        (error) => {
          console.error('Error in favorites onSnapshot listener:', error);
          try {
            handleFirestoreError(error, OperationType.GET, 'favorites');
          } catch {
            // handled
          }
          setLoading(false);
        }
      );

      return () => {
        unsubscribe();
      };
    } else {
      // User is logged out / visitor
      // Requirement: When logging out, clear previous user's favorites from screen immediately
      setFavorites([]);
      setLoading(false);

      // Load visitor favorites from local storage if present
      try {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setFavorites(parsed);
          }
        }
      } catch {
        setFavorites([]);
      }
    }
  }, [user]);

  const toggleFavorite = async (productId: string): Promise<ToggleFavoriteResult> => {
    const isCurrentlyFav = favorites.includes(productId);

    if (user) {
      const favDocRef = doc(db, 'favorites', `${user.uid}_${productId}`);

      if (isCurrentlyFav) {
        // Attempt to remove favorite from Firestore
        try {
          await deleteDoc(favDocRef);
          // Realtime onSnapshot will update the favorites array, but update immediately for responsiveness
          setFavorites((prev) => prev.filter((id) => id !== productId));
          return { success: true, isFavorite: false, isGuest: false };
        } catch (err: any) {
          console.error('Error removing favorite in Firestore:', err);
          try {
            handleFirestoreError(err, OperationType.DELETE, `favorites/${user.uid}_${productId}`);
          } catch {
            // Error logged in standard structured format
          }
          return {
            success: false,
            isFavorite: true,
            isGuest: false,
            error: 'No se pudo eliminar de tus favoritos. Verifica tu conexión o permisos.'
          };
        }
      } else {
        // Attempt to add favorite to Firestore
        try {
          await setDoc(favDocRef, {
            userId: user.uid,
            productId,
            createdAt: new Date().toISOString()
          });
          // Realtime onSnapshot will update the favorites array, but update immediately for responsiveness
          setFavorites((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
          return { success: true, isFavorite: true, isGuest: false };
        } catch (err: any) {
          console.error('Error adding favorite in Firestore:', err);
          try {
            handleFirestoreError(err, OperationType.WRITE, `favorites/${user.uid}_${productId}`);
          } catch {
            // Error logged in standard structured format
          }
          return {
            success: false,
            isFavorite: false,
            isGuest: false,
            error: 'No se pudo guardar en tus favoritos. Verifica tu conexión o permisos.'
          };
        }
      }
    } else {
      // Guest visitor mode: store safely in localStorage without errors
      const nextFavs = isCurrentlyFav
        ? favorites.filter((id) => id !== productId)
        : [...favorites, productId];

      setFavorites(nextFavs);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextFavs));
      } catch (e) {
        console.warn('Could not save guest favorite in localStorage:', e);
      }

      return {
        success: true,
        isFavorite: !isCurrentlyFav,
        isGuest: true
      };
    }
  };

  const isFavorite = (productId: string) => favorites.includes(productId);

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
        favoritesCount: favorites.length,
        loading
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
};
