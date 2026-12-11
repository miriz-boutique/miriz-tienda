import React, { useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminSessionProvider } from './context/AdminSessionContext';
import { CatalogProvider, useCatalog } from './context/CatalogContext';
import { CartProvider } from './context/CartContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { Home } from './pages/Home';
import { Collections } from './pages/Collections';
import { ProductDetail } from './pages/ProductDetail';
import { FittingRoomTeaser } from './pages/FittingRoomTeaser';
import { Reviews } from './pages/Reviews';
import { AboutUs } from './pages/AboutUs';
import { AccountPage } from './pages/AccountPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { AdminPreview } from './pages/AdminPreview';
import { CheckoutPage } from './pages/CheckoutPage';
import { ComplaintBookPage } from './pages/ComplaintBookPage';
import { NEW_ACCESSORIES_V2_PRODUCTS } from './data/catalogExpansion';
import {
  ACCESSORIES_V1_PRODUCT_IDS,
  doesProductNeedPhotoSync,
  doesProductNeedXlSync,
  hideAccessoriesV1Products,
  importAccessoriesV2Expansion,
  PHOTO_SYNC_TARGETS,
  syncExistingCatalogPhotos,
  syncGarmentXlStock
} from './services/catalogService';
import { Check } from 'lucide-react';

const ACC_V1_AUTO_HIDE_KEY = 'miriz_acc_v1_auto_hidden_v1';

const MainContent: React.FC = () => {
  const { currentPage, toast, showToast, dismissToast } = useNavigation();
  const { user, isAdmin } = useAuth();
  const { products, source, isImported } = useCatalog();
  const autoSyncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !isAdmin || isImported !== true || source !== 'firestore') return;
    if (autoSyncedUidRef.current === user.uid) return;

    const needsPhotos = PHOTO_SYNC_TARGETS.some((target) => {
      const cur = products.find((p) => p.id === target.id);
      return Boolean(cur && doesProductNeedPhotoSync(cur, target));
    });
    const missingV2 = NEW_ACCESSORIES_V2_PRODUCTS.some((np) => !products.some((p) => p.id === np.id));
    const needsXlStock = products.some((p) => doesProductNeedXlSync(p));
    let alreadyAutoHidAccV1 = false;
    try {
      alreadyAutoHidAccV1 = localStorage.getItem(ACC_V1_AUTO_HIDE_KEY) === '1';
    } catch {
      alreadyAutoHidAccV1 = false;
    }
    const shouldHideAccV1 =
      !alreadyAutoHidAccV1 &&
      products.some((p) => ACCESSORIES_V1_PRODUCT_IDS.includes(p.id) && p.status !== 'borrador');

    if (!needsPhotos && !missingV2 && !shouldHideAccV1 && !needsXlStock) {
      autoSyncedUidRef.current = user.uid;
      return;
    }

    let cancelled = false;
    const runAutoCatalogSync = async () => {
      try {
        const token = await user.getIdTokenResult(false);
        const authTimeMs = Date.parse(token.authTime);
        if (!Number.isFinite(authTimeMs) || Date.now() - authTimeMs > 28 * 60 * 1000) {
          return;
        }
        autoSyncedUidRef.current = user.uid;
        let updatedCount = 0;
        let createdCount = 0;
        let hiddenCount = 0;
        let xlUpdatedCount = 0;
        if (needsPhotos) {
          const r = await syncExistingCatalogPhotos(user.uid);
          updatedCount = r.updatedIds.length;
        }
        if (!cancelled && missingV2) {
          const r = await importAccessoriesV2Expansion(user.uid);
          createdCount = r.createdIds.length;
        }
        if (!cancelled && shouldHideAccV1) {
          const r = await hideAccessoriesV1Products(user.uid);
          hiddenCount = r.updated;
          try {
            localStorage.setItem(ACC_V1_AUTO_HIDE_KEY, '1');
          } catch {
            /* ignore storage errors */
          }
        }
        if (!cancelled && needsXlStock) {
          const r = await syncGarmentXlStock(user.uid);
          xlUpdatedCount = r.updatedIds.length;
        }
        if (!cancelled && (updatedCount > 0 || createdCount > 0 || hiddenCount > 0 || xlUpdatedCount > 0)) {
          showToast(
            `Catálogo actualizado: ${updatedCount} foto(s), ${createdCount} accesorio(s) nuevo(s), ${hiddenCount} oculto(s) y ${xlUpdatedCount} con talla XL.`
          );
        }
      } catch (err) {
        console.warn('[MIRIZ] Auto-sincronización de catálogo omitida:', err);
      }
    };
    void runAutoCatalogSync();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, isImported, source, products, showToast]);

  const toastView = toast && (
    <div
      className="fixed bottom-4 sm:bottom-6 right-4 left-4 sm:left-auto z-[65] bg-[#102B50] text-[#FAF8F5] px-4 py-3 rounded-xl shadow-lg border border-white/20 flex items-center justify-between sm:justify-start gap-3 text-xs font-medium animate-fade-in max-w-sm sm:max-w-md ml-auto"
      role="status"
      aria-live="polite"
      data-testid="global-toast"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-5 h-5 rounded-full bg-[#F5DCE5] text-[#102B50] flex items-center justify-center flex-shrink-0">
          <Check className="w-3 h-3 stroke-2" />
        </span>
        <span className="line-clamp-2 sm:whitespace-normal">{toast.message}</span>
      </div>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            const fn = toast.onAction;
            dismissToast();
            fn?.();
          }}
          className="px-2.5 py-1 rounded-md bg-[#F5DCE5] text-[#102B50] font-semibold hover:bg-white transition-colors shrink-0 cursor-pointer"
          data-testid="toast-action"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );

  // MIRIZ v7: el Portal administrativo es una experiencia independiente, sin el menú,
  // el pie de página ni el carrito de la tienda.
  if (currentPage === 'admin') {
    return (
      <div className="min-h-screen bg-[#F3F1EC] text-[#102B50]">
        <AdminPreview />
        {toastView}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#102B50]">
      <Navbar />

      <main className="flex-1">
        {currentPage === 'inicio' && <Home />}
        {currentPage === 'colecciones' && <Collections />}
        {currentPage === 'producto' && <ProductDetail />}
        {currentPage === 'probador' && <FittingRoomTeaser />}
        {currentPage === 'resenas' && <Reviews />}
        {currentPage === 'sobre-nosotras' && <AboutUs />}
        {currentPage === 'mi-cuenta' && <AccountPage />}
        {currentPage === 'favoritos' && <FavoritesPage />}
        {currentPage === 'checkout' && <CheckoutPage />}
        {currentPage === 'libro-reclamaciones' && <ComplaintBookPage />}
      </main>

      <Footer />
      <CartDrawer />

      {/* Global Toast Notification */}
      {toastView}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AdminSessionProvider>
      <CatalogProvider>
      <NavigationProvider>
        <CartProvider>
          <FavoritesProvider>
            <MainContent />
          </FavoritesProvider>
        </CartProvider>
      </NavigationProvider>
      </CatalogProvider>
      </AdminSessionProvider>
    </AuthProvider>
  );
}
