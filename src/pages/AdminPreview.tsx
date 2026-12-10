import React, { useEffect, useRef, useState } from 'react';
import { Box, Clock, KeyRound, Plus, Database, AlertTriangle } from 'lucide-react';
import { 
  Package, 
  Ruler, 
  ShoppingBag, 
  Star, 
  RotateCcw, 
  Layers, 
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Lock,
  LayoutDashboard,
  LogOut,
  Info
} from 'lucide-react';
import { INITIAL_PRODUCTS } from '../data/products';
import { useNavigation } from '../context/NavigationContext';
import { useAuth } from '../context/AuthContext';
import { useAdminSession, ADMIN_SESSION_MINUTES, RENEW_WARNING_MS } from '../context/AdminSessionContext';
import { TechnicalFittingRoom } from '../components/admin/TechnicalFittingRoom';
import { OrdersAdmin } from '../components/admin/OrdersAdmin'; // MIRIZ C1
import { CasesAdmin, ReviewsAdmin } from '../components/admin/SupportAdmin';
// MIRIZ v8 (Fase B): catálogo en Firestore
import { useCatalog, useAdminCatalog } from '../context/CatalogContext';
import { ProductEditor, StatusBadge, emptyProduct } from '../components/admin/ProductEditor';
import { MeasurementsEditor, alignRows } from '../components/admin/MeasurementsEditor';
import {
  createProduct,
  updateProduct,
  updateMeasurements,
  importInitialCatalog,
  importCatalogExpansion,
  importAccessoriesExpansion,
  hideLegacyProducts,
  hideAccessoriesV1Products,
  updateBolsoProduct,
  syncExistingCatalogPhotos,
  importAccessoriesV2Expansion,
  PHOTO_SYNC_TARGETS,
  doesProductNeedPhotoSync,
  doesProductNeedXlSync,
  syncGarmentXlStock,
  LEGACY_PRODUCT_IDS,
  ACCESSORIES_V1_PRODUCT_IDS,
  validateProduct,
  validateMeasurements,
  describeFirestoreError,
  nextProductId,
  withCurrentMeasurements,
  resolveFitReview, // MIRIZ M1.2
  MEASURE_FIELDS
} from '../services/catalogService';
import {
  NEW_CATALOG_PRODUCTS,
  NEW_ACCESSORIES_PRODUCTS,
  NEW_ACCESSORIES_V2_PRODUCTS
} from '../data/catalogExpansion';
import type { Product, ProductMeasurements } from '../types/index';

// ===== MIRIZ v7: confirmación de identidad (Firebase) para entrar al portal =====
const ConfirmIdentityPanel: React.FC<{ reason: 'entrada' | 'expired' | 'exited' | 'renovar'; onDone?: () => void; onCancel?: () => void }> = ({ reason, onDone, onCancel }) => {
  const { user, authProviders } = useAuth();
  const { confirmIdentity } = useAdminSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasPassword = authProviders.includes('password');
  const hasGoogle = authProviders.includes('google.com');

  const run = async (method: 'password' | 'google') => {
    setBusy(true);
    setError(null);
    try {
      await confirmIdentity(method, method === 'password' ? password : undefined);
      setPassword('');
      onDone?.();
    } catch (e: any) {
      setError(e?.message || 'No se pudo confirmar tu identidad.');
    } finally {
      setBusy(false);
    }
  };

  const title = reason === 'expired' ? 'Tu acceso administrativo venció' : reason === 'renovar' ? 'Renovar acceso' : 'Confirma tu identidad';
  const text =
    reason === 'expired'
      ? `Pasaron ${ADMIN_SESSION_MINUTES} minutos desde tu última confirmación. Confírmala de nuevo para continuar; tu sesión en la tienda sigue abierta.`
      : reason === 'renovar'
      ? `Confirma tu identidad para extender el acceso otros ${ADMIN_SESSION_MINUTES} minutos.`
      : `Por seguridad, el portal pide confirmar tu identidad con Firebase. El acceso dura ${ADMIN_SESSION_MINUTES} minutos desde esta confirmación.`;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="w-12 h-12 rounded-full bg-[#102B50] text-[#F5DCE5] flex items-center justify-center">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102B50]">{title}</h2>
        <p className="text-sm text-gray-600 leading-relaxed">{text}</p>
        <p className="text-xs text-gray-500">Cuenta: <span className="font-mono text-[#102B50]">{user?.email}</span></p>
      </div>

      {hasPassword && (
        <form
          onSubmit={(e) => { e.preventDefault(); if (!busy) run('password'); }}
          className="space-y-3"
        >
          <label htmlFor="admin-reauth-password" className="block text-xs font-semibold uppercase tracking-wider text-[#102B50]">
            Contraseña de tu cuenta
          </label>
          <input
            id="admin-reauth-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full text-base sm:text-sm px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:border-[#102B50] bg-[#FAF8F5] text-[#102B50]"
          />
          <button
            type="submit"
            disabled={busy || !password}
            className="w-full h-11 bg-[#102B50] text-[#FAF8F5] rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-[#1D4375] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Confirmando…' : 'Confirmar y entrar'}
          </button>
        </form>
      )}

      {hasGoogle && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run('google')}
          className="w-full h-11 bg-white border border-gray-200 text-[#102B50] rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Confirmando…' : 'Confirmar con Google'}
        </button>
      )}

      {!hasPassword && !hasGoogle && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          Esta cuenta usa un método de acceso que el portal aún no admite para confirmar la identidad.
        </p>
      )}

      {error && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      {onCancel && (
        <button type="button" onClick={onCancel} className="w-full text-xs text-gray-500 hover:text-[#102B50] underline cursor-pointer">
          Cancelar
        </button>
      )}
    </div>
  );
};

// Estado honesto de cada módulo (no presentar como conectado lo que aún no lo está)
const ModuleStatus: React.FC<{ kind: 'lectura' | 'pendiente' | 'ok'; children: React.ReactNode }> = ({ kind, children }) => (
  <div className={`flex items-start gap-2 p-3 rounded-xl border text-xs leading-relaxed ${
    kind === 'lectura' ? 'bg-sky-50 border-sky-200 text-sky-900' : kind === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
  }`}>
    <Info className="w-4 h-4 flex-shrink-0 mt-px" />
    <span>{children}</span>
  </div>
);

const formatClock = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

interface PendingAction {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => void;
}

const formatRemaining = (ms: number) => {
  const m = Math.floor(ms / 60000);
  return m >= 1 ? `${m} min` : 'menos de 1 min';
};

export const AdminPreview: React.FC = () => {
  const { navigateTo } = useNavigation();
  const { user, isAdmin, loading } = useAuth();
  const { isPortalActive, remainingMs, lockReason, exitPortal, tokenAuthTimeMs } = useAdminSession();

  // ===== MIRIZ v8 (Fase B): catálogo en Firestore =====
  const { isImported, source: storeSource, fallbackReason } = useCatalog();
  const adminCatalogOn = Boolean(isAdmin && isPortalActive && isImported === true);
  const { all: adminAll, error: adminCatalogError } = useAdminCatalog(adminCatalogOn);
  const portalCatalog: Product[] = isImported === true ? adminAll ?? [] : INITIAL_PRODUCTS;

  // Borradores de edición: viven aquí (no dentro de los formularios) para que NO se
  // pierdan si el acceso vence y el portal se bloquea mientras se edita.
  const [productDraft, setProductDraft] = useState<{ value: Product; original: Product | null } | null>(null);
  const [productErrors, setProductErrors] = useState<string[]>([]);
  const [productNotice, setProductNotice] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [measureDraft, setMeasureDraft] = useState<{
    productId: string;
    value: ProductMeasurements | null;
    original: ProductMeasurements | null;
  } | null>(null);
  const [measureErrors, setMeasureErrors] = useState<string[]>([]);
  const [measureNotice, setMeasureNotice] = useState<string | null>(null);
  const [savingMeasure, setSavingMeasure] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [importState, setImportState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [expansionState, setExpansionState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [accessoriesState, setAccessoriesState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [hideLegacyState, setHideLegacyState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [bolsoUpdateState, setBolsoUpdateState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [photoSyncState, setPhotoSyncState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [accessoriesV2State, setAccessoriesV2State] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [hideAccV1State, setHideAccV1State] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });
  const [xlSyncState, setXlSyncState] = useState<{ busy: boolean; progress: string | null; error: string | null; done: string | null }>({
    busy: false,
    progress: null,
    error: null,
    done: null
  });

  const autoPhotoSyncRanRef = useRef(false);
  const autoAccessoriesV2RanRef = useRef(false);
  const autoHideAccV1RanRef = useRef(false);
  const autoXlSyncRanRef = useRef(false);

  // Otra cuenta en este navegador → se descartan los borradores
  useEffect(() => {
    setProductDraft(null);
    setMeasureDraft(null);
    setProductErrors([]);
    setMeasureErrors([]);
    autoPhotoSyncRanRef.current = false;
    autoAccessoriesV2RanRef.current = false;
    autoHideAccV1RanRef.current = false;
    autoXlSyncRanRef.current = false;
  }, [user?.uid]);

  const productDirty = productDraft
    ? productDraft.original === null || JSON.stringify(productDraft.value) !== JSON.stringify(productDraft.original)
    : false;
  const measureDirty = measureDraft ? JSON.stringify(measureDraft.value) !== JSON.stringify(measureDraft.original) : false;

  const guard = (dirty: boolean, what: string, run: () => void) => {
    if (!dirty) return run();
    setPendingAction({
      title: 'Tienes cambios sin guardar',
      message: `Si continúas, se descartarán los cambios sin guardar de ${what}.`,
      confirmLabel: 'Descartar y continuar',
      run
    });
  };

  const openProduct = (p: Product) =>
    guard(productDirty, `«${productDraft?.value.name || 'el producto'}»`, () => {
      setProductDraft({ value: clone(p), original: p });
      setProductErrors([]);
      setProductNotice(null);
    });
  const newProduct = () =>
    guard(productDirty, `«${productDraft?.value.name || 'el producto'}»`, () => {
      setProductDraft({ value: emptyProduct(nextProductId(adminAll ?? [])), original: null });
      setProductErrors([]);
      setProductNotice(null);
    });
  const discardProduct = () =>
    guard(productDirty, 'este producto', () => {
      setProductDraft((d) => (d && d.original ? { value: clone(d.original), original: d.original } : null));
      setProductErrors([]);
      setProductNotice(null);
    });
  const saveProduct = async () => {
    if (!productDraft || !user) return;
    const { value } = productDraft;
    const latest = adminAll?.find((p) => p.id === value.id);
    const { fitReset } = withCurrentMeasurements(value, latest);
    // MIRIZ M1.2: si la prenda tiene medidas validadas y este cambio afecta la orientación de tallas
    // (sus tallas o su tejido principal), se avisa antes de guardar: volverá a «Pendiente de validación».
    if (fitReset.length) {
      setPendingAction({
        title: 'La validación de medidas volverá a «Pendiente»',
        message: `«${value.name}» tiene sus medidas validadas para la orientación de tallas. Si guardas, volverá a «Pendiente de validación» porque cambió: ${fitReset.join(', ')}. Sus medidas, variantes, precios y existencias no se pierden.`,
        confirmLabel: 'Guardar de todos modos',
        run: () => void doSaveProduct()
      });
      return;
    }
    await doSaveProduct();
  };
  const doSaveProduct = async () => {
    if (!productDraft || !user) return;
    const { value, original } = productDraft;
    const latest = adminAll?.find((p) => p.id === value.id);
    const { product, removeMeasurements, fitReset } = withCurrentMeasurements(value, latest);
    const errs = validateProduct(product, adminAll ?? []);
    setProductNotice(null);
    if (errs.length) {
      setProductErrors(errs);
      return;
    }
    setSavingProduct(true);
    setProductErrors([]);
    try {
      // Flujo de pedidos: se conserva el stock que cambió por compras o cancelaciones mientras se editaba.
      let stockNote = '';
      let savedProduct = product;
      if (original === null) await createProduct(product, user.uid);
      else {
        const r = await updateProduct(product, user.uid, { removeMeasurements, baseline: original });
        savedProduct = { ...product, variants: r.variants };
        if (r.adjusted.length) stockNote = ` Hubo compras o cancelaciones mientras editabas; existencias guardadas: ${r.adjusted.join(', ')}.`;
      }
      const saved = clone(savedProduct);
      if (ACCESSORIES_V1_PRODUCT_IDS.includes(saved.id) && saved.status !== 'borrador') {
        try {
          localStorage.setItem('miriz_acc_v1_auto_hidden_v1', '1');
        } catch {
          /* ignore storage errors */
        }
      }
      setProductDraft({ value: saved, original: saved });
      setProductNotice(
        original === null
          ? 'Producto creado en Firestore.'
          : `Cambios guardados en Firestore.${fitReset.length ? ` La validación de medidas volvió a «Pendiente» (cambió: ${fitReset.join(', ')}).` : ''}${stockNote}`
      );
    } catch (e) {
      setProductErrors([describeFirestoreError(e)]);
    } finally {
      setSavingProduct(false);
    }
  };

  const openMeasures = (p: Product) =>
    guard(measureDirty, `las medidas de «${portalCatalog.find((x) => x.id === measureDraft?.productId)?.name || 'la prenda'}»`, () => {
      const m = p.measurements ? alignRows(clone(p.measurements), p) : null;
      setMeasureDraft({ productId: p.id, value: m, original: m });
      setMeasureErrors([]);
      setMeasureNotice(null);
    });
  const discardMeasures = () =>
    guard(measureDirty, 'esta tabla de medidas', () => {
      setMeasureDraft((d) => (d ? { ...d, value: d.original ? clone(d.original) : null } : null));
      setMeasureErrors([]);
      setMeasureNotice(null);
    });
  const saveMeasures = async () => {
    if (!measureDraft?.value || !user) return;
    const product = adminAll?.find((p) => p.id === measureDraft.productId);
    if (!product) return;
    const draftToSave: ProductMeasurements = {
      ...measureDraft.value,
      productId: product.id,
      // las filas sin ninguna medida no se guardan
      measurementsBySize: measureDraft.value.measurementsBySize.filter((r) => MEASURE_FIELDS.some((f) => r[f] !== undefined))
    };
    // MIRIZ M1.2: una validación nueva se registra con la administradora y la fecha (texto ISO); si la prenda
    // estaba validada y cambió algo que influye en la orientación de tallas, vuelve a «Pendiente».
    const { measurements: toSave, reset, validatedNow } = resolveFitReview(product.measurements, draftToSave, product.mainFabric, product.mainFabric, {
      uid: user.uid,
      nowIso: new Date().toISOString()
    });
    const errs = validateMeasurements(toSave, product);
    setMeasureNotice(null);
    if (errs.length) {
      setMeasureErrors(errs);
      return;
    }
    setSavingMeasure(true);
    setMeasureErrors([]);
    try {
      await updateMeasurements(product.id, toSave, user.uid);
      const aligned = alignRows(clone(toSave), product);
      setMeasureDraft({ productId: product.id, value: aligned, original: aligned });
      setMeasureNotice(
        reset.length
          ? `Medidas guardadas en Firestore. La validación volvió a «Pendiente» porque cambió: ${reset.join(', ')}.`
          : validatedNow
            ? 'Medidas guardadas en Firestore. La prenda quedó «Validada» para la futura orientación de tallas.'
            : 'Medidas guardadas en Firestore.'
      );
    } catch (e) {
      setMeasureErrors([describeFirestoreError(e)]);
    } finally {
      setSavingMeasure(false);
    }
  };

  const askImport = () =>
    setPendingAction({
      title: 'Importar catálogo inicial',
      message:
        'Se copiarán a Firestore los 12 productos del archivo data/products.ts con sus mismos IDs (solo los que falten; no se sobrescribe nada). Cuando la copia esté completa y verificada, la tienda empezará a leer el catálogo desde Firestore.',
      confirmLabel: 'Importar',
      run: () => void runImport()
    });
  const runImport = async () => {
    if (!user) return;
    setImportState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await importInitialCatalog(user.uid, (msg) => setImportState((st) => ({ ...st, progress: msg })));
      setImportState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.created} productos creados${r.alreadyPresent ? ` y ${r.alreadyPresent} que ya estaban` : ''}. La tienda ahora usa el catálogo de Firestore.`
      });
    } catch (e) {
      const code = (e as any)?.code || '';
      const msg =
        code === 'permission-denied'
          ? 'Firestore rechazó la importación. Revisa que las reglas de la Fase B estén publicadas y que tu acceso siga vigente.'
          : code === 'unavailable' || code === 'deadline-exceeded'
            ? 'No hay conexión con Firestore.'
            : (e as any)?.message || 'No se pudo importar.';
      setImportState({
        busy: false,
        progress: null,
        error: `${msg} La importación quedó incompleta y la tienda sigue usando el archivo. Pulsa «Reintentar importación»: los productos ya copiados se omiten.`,
        done: null
      });
    } finally {
      setImportState((st) => ({ ...st, busy: false }));
    }
  };
  const runCatalogExpansion = async () => {
    if (!user) return;
    setExpansionState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await importCatalogExpansion(user.uid, (msg) => setExpansionState((st) => ({ ...st, progress: msg })));
      setExpansionState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.created} productos nuevos creados en Firestore${r.alreadyPresent ? ` (${r.alreadyPresent} ya existían)` : ''}.`
      });
    } catch (e) {
      setExpansionState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runAccessoriesExpansion = async () => {
    if (!user) return;
    setAccessoriesState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await importAccessoriesExpansion(user.uid, (msg) => setAccessoriesState((st) => ({ ...st, progress: msg })));
      setAccessoriesState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.created} accesorios nuevos creados en Firestore${r.alreadyPresent ? ` (${r.alreadyPresent} ya existían)` : ''}.`
      });
    } catch (e) {
      setAccessoriesState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runHideLegacyProducts = async () => {
    if (!user) return;
    setHideLegacyState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await hideLegacyProducts(user.uid, (msg) => setHideLegacyState((st) => ({ ...st, progress: msg })));
      setHideLegacyState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.updated} productos antiguos pasaron a «Borrador»${r.alreadyHidden ? ` (${r.alreadyHidden} ya estaban ocultos)` : ''}.`
      });
    } catch (e) {
      setHideLegacyState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runUpdateBolso = async () => {
    if (!user) return;
    setBolsoUpdateState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await updateBolsoProduct(user.uid, (msg) => setBolsoUpdateState((st) => ({ ...st, progress: msg })));
      setBolsoUpdateState({
        busy: false,
        progress: null,
        error: null,
        done: r.updated
          ? 'Listo: prod-020 (Bolso Azul MIRIZ) quedó actualizado en Firestore con material «Cuerina».'
          : 'prod-020 (Bolso Azul MIRIZ) ya tenía el material «Cuerina» y la descripción actualizada en Firestore.'
      });
    } catch (e) {
      setBolsoUpdateState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runPhotoSync = async () => {
    if (!user) return;
    setPhotoSyncState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await syncExistingCatalogPhotos(user.uid, (msg) => setPhotoSyncState((st) => ({ ...st, progress: msg })));
      setPhotoSyncState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.updatedIds.length} producto(s) actualizados (${r.updatedIds.join(', ') || 'ninguno'})${r.alreadySyncedIds.length ? ` · ${r.alreadySyncedIds.length} ya al día` : ''}${r.notFoundIds.length ? ` · No encontrados: ${r.notFoundIds.join(', ')}` : ''}.`
      });
    } catch (e) {
      setPhotoSyncState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runAccessoriesV2 = async () => {
    if (!user) return;
    setAccessoriesV2State({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await importAccessoriesV2Expansion(user.uid, (msg) => setAccessoriesV2State((st) => ({ ...st, progress: msg })));
      setAccessoriesV2State({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.createdIds.length} accesorios nuevos publicados (${r.createdIds.join(', ') || 'ninguno'})${r.alreadyPresentIds.length ? ` · ${r.alreadyPresentIds.length} ya existían` : ''}.`
      });
    } catch (e) {
      setAccessoriesV2State({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runHideAccessoriesV1 = async () => {
    if (!user) return;
    setHideAccV1State({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await hideAccessoriesV1Products(user.uid, (msg) => setHideAccV1State((st) => ({ ...st, progress: msg })));
      try {
        localStorage.setItem('miriz_acc_v1_auto_hidden_v1', '1');
      } catch {
        /* ignore storage errors */
      }
      setHideAccV1State({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.updated} accesorio(s) pasaron a «Borrador» (prod-020 a prod-023)${r.alreadyHidden ? ` (${r.alreadyHidden} ya estaban ocultos)` : ''}.`
      });
    } catch (e) {
      setHideAccV1State({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const runXlSync = async () => {
    if (!user) return;
    setXlSyncState({ busy: true, progress: 'Preparando…', error: null, done: null });
    try {
      const r = await syncGarmentXlStock(user.uid, (msg) => setXlSyncState((st) => ({ ...st, progress: msg })));
      setXlSyncState({
        busy: false,
        progress: null,
        error: null,
        done: `Listo: ${r.updatedIds.length} prenda(s) actualizadas con stock XL (${r.updatedIds.join(', ') || 'ninguna'})${r.alreadySyncedIds.length ? ` · ${r.alreadySyncedIds.length} ya al día` : ''}.`
      });
    } catch (e) {
      setXlSyncState({
        busy: false,
        progress: null,
        error: describeFirestoreError(e),
        done: null
      });
    }
  };
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'productos' | 'medidas' | 'pedidos' | 'resenas' | 'devoluciones' | 'tecnico'
  >('dashboard');

  useEffect(() => {
    if (!user || !isAdmin || !isPortalActive || isImported !== true || adminAll === null) return;
    const needsPhotos = PHOTO_SYNC_TARGETS.some((target) => {
      const cur = adminAll.find((p) => p.id === target.id);
      return Boolean(cur && doesProductNeedPhotoSync(cur, target));
    });
    const missingV2 = NEW_ACCESSORIES_V2_PRODUCTS.some((np) => !adminAll.some((ap) => ap.id === np.id));
    const needsXlStock = adminAll.some((p) => doesProductNeedXlSync(p));
    let alreadyAutoHidAccV1 = false;
    try {
      alreadyAutoHidAccV1 = localStorage.getItem('miriz_acc_v1_auto_hidden_v1') === '1';
    } catch {
      alreadyAutoHidAccV1 = false;
    }
    const hasVisibleAccV1 =
      !alreadyAutoHidAccV1 &&
      adminAll.some((p) => ACCESSORIES_V1_PRODUCT_IDS.includes(p.id) && p.status !== 'borrador');

    const runPortalAutoTasks = async () => {
      if (needsPhotos && !photoSyncState.busy && !autoPhotoSyncRanRef.current) {
        autoPhotoSyncRanRef.current = true;
        await runPhotoSync();
      }
      if (missingV2 && !accessoriesV2State.busy && !autoAccessoriesV2RanRef.current) {
        autoAccessoriesV2RanRef.current = true;
        await runAccessoriesV2();
      }
      if (hasVisibleAccV1 && !hideAccV1State.busy && !autoHideAccV1RanRef.current) {
        autoHideAccV1RanRef.current = true;
        await runHideAccessoriesV1();
      }
      if (needsXlStock && !xlSyncState.busy && !autoXlSyncRanRef.current) {
        autoXlSyncRanRef.current = true;
        await runXlSync();
      }
    };
    void runPortalAutoTasks();
  }, [user, isAdmin, isPortalActive, isImported, adminAll]);
  const [isRenewOpen, setIsRenewOpen] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState(INITIAL_PRODUCTS[0]);

  // Loading state
  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center">
        <div className="inline-block w-8 h-8 border-2 border-[#102B50] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs text-gray-500 font-medium">Verificando credenciales de acceso...</p>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ACCESS CONTROL: IF NOT AN AUTHORIZED ADMINISTRATOR
  // -------------------------------------------------------------
  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20">
        <div className="bg-white rounded-2xl border border-[#E9E9EC] p-8 sm:p-12 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8 stroke-1.5" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold tracking-widest uppercase text-red-600 bg-red-50 px-2.5 py-1 rounded">
              Acceso Restringido
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50]">
              Portal Administrativo Protegido
            </h1>
            <p className="text-sm text-gray-600 max-w-lg mx-auto leading-relaxed">
              Este entorno está reservado exclusivamente para la administración interna de MIRIZ. Las cuentas registradas en la tienda web son de tipo <strong>Cliente</strong> y no disponen de privilegios administrativos.
            </p>
          </div>

          {/* Account status inspection */}
          <div className="bg-[#FAF8F5] p-4 rounded-xl border border-[#E9E9EC] text-xs text-left max-w-md mx-auto space-y-1.5">
            <div className="font-semibold text-[#102B50] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>Estado de la sesión actual:</span>
            </div>
            {user ? (
              <div className="text-gray-600 space-y-0.5 pt-1">
                <div>· Correo conectado: <span className="font-mono text-[#102B50]">{user.email}</span></div>
                <div>· Rol de cuenta: <strong className="text-[#102B50]">Cliente</strong></div>
                <div>· Autorización en /admins: <span className="text-red-600 font-semibold">No autorizada</span></div>
              </div>
            ) : (
              <p className="text-gray-500 pt-1">
                No has iniciado sesión. Para compras y seguimiento de tus pedidos, ingresa a tu cuenta de cliente.
              </p>
            )}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
            <button
              onClick={() => navigateTo('inicio')}
              className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
            >
              Volver a la tienda
            </button>
            <button
              onClick={() => navigateTo('mi-cuenta')}
              className="px-6 py-2.5 bg-white border border-[#E9E9EC] text-[#102B50] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Ir a Mi Cuenta (Cliente)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MIRIZ v7: ADMINISTRADORA SIN CONFIRMACIÓN VIGENTE → confirmar identidad
  // -------------------------------------------------------------
  if (!isPortalActive) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9E9EC] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <span className="font-editorial text-xl font-semibold tracking-[0.2em] text-[#102B50]">MIRIZ</span>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#0B1F3A] text-[#F5DCE5]">Administración</span>
          </div>
          <ConfirmIdentityPanel reason={lockReason === 'expired' ? 'expired' : lockReason === 'exited' ? 'exited' : 'entrada'} />
          <button
            type="button"
            onClick={() => navigateTo('mi-cuenta')}
            className="w-full text-xs text-gray-500 hover:text-[#102B50] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver a la tienda
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MIRIZ v8: piezas del catálogo (Fase B)
  // -------------------------------------------------------------
  const publishedCount = portalCatalog.filter((p) => p.status !== 'borrador').length;
  const draftCount = portalCatalog.length - publishedCount;

  const importPanel = (
    <div className="bg-white rounded-2xl border border-[#E9E9EC] p-5 shadow-xs space-y-3" data-testid="import-panel">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center flex-shrink-0">
          <Database className="w-5 h-5 text-[#102B50]" />
        </div>
        <div className="space-y-1">
          <h3 className="font-editorial text-lg font-semibold text-[#102B50]">Importar catálogo inicial</h3>
          <p className="text-xs text-gray-600 leading-relaxed">
            La tienda todavía muestra el catálogo del archivo de la aplicación (<code>data/products.ts</code>). Para editar productos,
            primero se copian los 12 productos actuales a Firestore con sus mismos IDs. Solo se crean los que falten y no se
            sobrescribe nada. La tienda cambia a Firestore únicamente cuando la copia termina completa y verificada.
          </p>
        </div>
      </div>
      {importState.progress && <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{importState.progress}</p>}
      {importState.error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
          {importState.error}
        </p>
      )}
      <button
        type="button"
        onClick={askImport}
        disabled={importState.busy || isImported === null}
        className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50"
      >
        {importState.busy ? 'Importando…' : importState.error ? 'Reintentar importación' : 'Importar catálogo inicial'}
      </button>
    </div>
  );

  const productList = (mode: 'productos' | 'medidas') => {
    const items = mode === 'medidas' ? portalCatalog.filter((p) => p.category === 'Prendas') : portalCatalog;
    const activeId = mode === 'medidas' ? measureDraft?.productId : productDraft?.value.id;
    return (
      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3 gap-2">
          <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
            {mode === 'medidas' ? 'Prendas' : 'Productos'}
          </h3>
          {mode === 'productos' ? (
            <button
              type="button"
              onClick={newProduct}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#102B50] text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nuevo producto
            </button>
          ) : (
            <span className="text-[11px] text-gray-400 font-mono">{items.length}</span>
          )}
        </div>
        {adminAll === null && !adminCatalogError && <p className="text-xs text-gray-400 py-4 text-center">Cargando catálogo de Firestore…</p>}
        {adminCatalogError && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{adminCatalogError}</p>}
        <div className="divide-y divide-gray-100 max-h-[560px] overflow-y-auto">
          {items.map((prod) => (
            <button
              type="button"
              key={prod.id}
              onClick={() => (mode === 'medidas' ? openMeasures(prod) : openProduct(prod))}
              className={`w-full text-left p-2.5 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                activeId === prod.id ? 'bg-[#FAF8F5] ring-1 ring-[#102B50]/20' : 'hover:bg-gray-50'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {prod.images[0] ? (
                  <img src={prod.images[0]} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0 bg-gray-50" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                ) : (
                  <span className="w-10 h-10 rounded bg-gray-100 flex-shrink-0" />
                )}
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#102B50] truncate">{prod.name || 'Sin nombre'}</span>
                  <span className="block text-[11px] text-gray-500">
                    {prod.subcategory} · <span className="font-mono">{prod.id}</span>
                  </span>
                </span>
              </span>
              <span className="text-right flex-shrink-0 space-y-0.5">
                {mode === 'medidas' ? (
                  <>
                    <span className={`block text-[10px] font-semibold ${prod.measurements ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {prod.measurements ? 'Con tabla' : 'Sin tabla'}
                    </span>
                    {/* MIRIZ M1.2: estado de la revisión para la orientación de tallas */}
                    {prod.measurements && (
                      <span data-testid={`fit-badge-${prod.id}`} className={`block text-[10px] font-semibold ${prod.measurements.fitReview?.status === 'validado' ? 'text-emerald-700' : 'text-gray-500'}`}>
                        {prod.measurements.fitReview?.status === 'validado' ? '✓ Validado' : '⏳ Pendiente'}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="block text-xs font-mono font-bold text-[#102B50]">S/ {prod.basePrice.toFixed(2)}</span>
                )}
                <StatusBadge status={prod.status} />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const measureProduct = measureDraft ? portalCatalog.find((p) => p.id === measureDraft.productId) : undefined;

  // -------------------------------------------------------------
  // AUTHORIZED ADMINISTRATOR ENVIRONMENT (Section 4)
  // -------------------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

      {/* MIRIZ v7: encabezado propio del portal (sin navegación comercial) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0B1F3A] text-[#FAF8F5] rounded-2xl px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="font-editorial text-2xl font-semibold tracking-[0.2em]">MIRIZ</span>
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#F5DCE5] text-[#0B1F3A]">Administración</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
              remainingMs <= RENEW_WARNING_MS ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white/10 text-white border-white/20'
            }`}
            title="Tiempo restante desde tu última confirmación de identidad"
          >
            <Clock className="w-3.5 h-3.5" /> Acceso: {formatRemaining(remainingMs)}
          </span>
          {remainingMs <= RENEW_WARNING_MS && (
            <button type="button" onClick={() => setIsRenewOpen(true)} className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#F5DCE5] text-[#0B1F3A] cursor-pointer">
              Renovar acceso
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('inicio')}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-white/30 hover:bg-white/10 cursor-pointer"
            title="La sesión administrativa sigue abierta mientras no venza"
          >
            Volver a la tienda
          </button>
          <button
            type="button"
            onClick={() => { exitPortal(); navigateTo('mi-cuenta'); }}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white text-[#0B1F3A] hover:bg-[#FAF8F5] cursor-pointer inline-flex items-center gap-1.5"
            title="Cierra solo el acceso administrativo; tu sesión de la tienda sigue abierta"
          >
            <LogOut className="w-3.5 h-3.5" /> Salir del portal
          </button>
        </div>
      </div>

      {isRenewOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl">
            <ConfirmIdentityPanel reason="renovar" onDone={() => setIsRenewOpen(false)} onCancel={() => setIsRenewOpen(false)} />
          </div>
        </div>
      )}

      {/* MIRIZ v8: confirmaciones propias (las ventanas nativas del navegador se bloquean en AI Studio) */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-semibold text-[#102B50]">{pendingAction.title}</h3>
                <p className="text-xs text-gray-600 leading-relaxed">{pendingAction.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPendingAction(null)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] cursor-pointer">
                Volver
              </button>
              <button
                type="button"
                onClick={() => { const a = pendingAction; setPendingAction(null); a.run(); }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white cursor-pointer"
              >
                {pendingAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Layout: Sidebar + Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* Lateral Admin Navigation strictly per Section 4 */}
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-[#E9E9EC] p-3 shadow-xs space-y-1">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Dashboard</span>
          </button>

          <button
            onClick={() => setActiveTab('productos')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'productos'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Productos</span>
          </button>

          <button
            onClick={() => setActiveTab('medidas')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'medidas'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <Ruler className="w-4 h-4" />
            <span>Medidas de prendas</span>
          </button>

          <button
            onClick={() => setActiveTab('pedidos')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'pedidos'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Pedidos</span>
          </button>

          <button
            onClick={() => setActiveTab('resenas')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'resenas'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>Reseñas</span>
          </button>

          <button
            onClick={() => setActiveTab('devoluciones')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'devoluciones'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Devoluciones</span>
          </button>

          <div className="pt-2 mt-2 border-t border-gray-100" />
          <button
            onClick={() => setActiveTab('tecnico')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'tecnico'
                ? 'bg-[#102B50] text-white shadow-xs'
                : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Probador técnico</span>
          </button>
        </aside>

        {/* Admin Content Area */}
        <main className="lg:col-span-9 space-y-6">

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-1 shadow-xs">
                  <span className="text-xs text-gray-500 font-medium">Total de productos</span>
                  <div className="font-mono text-2xl font-bold text-[#102B50]">
                    {portalCatalog.length}
                  </div>
                  <span className="text-[11px] text-emerald-600">
                    {isImported === true ? `${publishedCount} publicados · ${draftCount} borradores` : 'Archivo de respaldo'}
                  </span>
                </div>

                <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-1 shadow-xs">
                  <span className="text-xs text-gray-500 font-medium">Prendas con medidas</span>
                  <div className="font-mono text-2xl font-bold text-[#102B50]">
                    {portalCatalog.filter((p) => p.measurements).length}
                  </div>
                  <span className="text-[11px] text-[#102B50]/70">Polos y tops en cm</span>
                </div>

                <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-1 shadow-xs">
                  <span className="text-xs text-gray-500 font-medium">Modelos 3D compatibles</span>
                  <div className="font-mono text-2xl font-bold text-[#102B50]">
                    {portalCatalog.filter((p) => p.asset3D?.available3D).length}
                  </div>
                  <span className="text-[11px] text-blue-600">Listos para Probador</span>
                </div>

                <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-1 shadow-xs">
                  <span className="text-xs text-gray-500 font-medium">Variantes totales</span>
                  <div className="font-mono text-2xl font-bold text-[#102B50]">
                    {portalCatalog.reduce((acc, p) => acc + p.variants.length, 0)}
                  </div>
                  <span className="text-[11px] text-gray-500">Tallas y colores</span>
                </div>
              </div>

              <div className="p-6 bg-white rounded-2xl border border-[#E9E9EC] space-y-3">
                <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                  Bienvenida al Panel Administrativo de MIRIZ
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Desde aquí gestionas el catálogo (productos, precios, existencias, fotos y tablas de medidas) y usas el Probador técnico para trabajar con los modelos 3D.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-3" data-testid="catalog-status">
              {isImported === true ? (
                <ModuleStatus kind="ok">
                  <b>Catálogo: Firestore.</b> La tienda muestra los productos activos y sin stock de Firestore; los borradores solo se ven aquí.
                  {storeSource === 'respaldo' && fallbackReason === 'error' && (
                    <> <b>Aviso:</b> en este navegador la lectura pública falló y la tienda está usando su copia de respaldo.</>
                  )}
                </ModuleStatus>
              ) : isImported === false ? (
                <ModuleStatus kind="lectura">
                  <b>Catálogo: archivo de respaldo.</b> Las cifras salen de <code>data/products.ts</code>, igual que la tienda. Importa el catálogo inicial para poder editarlo.
                </ModuleStatus>
              ) : (
                <ModuleStatus kind="pendiente">
                  <b>Consultando la fuente del catálogo…</b>{' '}
                  {fallbackReason === 'error' && 'No se pudo leer settings/catalog: revisa la conexión y que las reglas de la Fase B estén publicadas.'}
                </ModuleStatus>
              )}
              <ModuleStatus kind="pendiente">
                <b>Pedidos: activos (C1).</b> Antes de crear un pedido se revalidan precio, stock y estado con el catálogo, y al confirmarlo
                se vuelve a verificar y se descuenta el stock. Pagos en modo demostración: no se procesan cobros ni se guardan datos de pago.
              </ModuleStatus>
              {tokenAuthTimeMs !== null && (
                <p className="text-[11px] text-gray-500" data-testid="token-window">
                  Identidad confirmada a las <b>{formatClock(tokenAuthTimeMs)}</b> según el token de Firebase (<code>auth_time</code>).
                  Firestore aceptará cambios del portal hasta las <b>{formatClock(tokenAuthTimeMs + ADMIN_SESSION_MINUTES * 60000)}</b> (hora del servidor);
                  el portal se bloquea 1 minuto antes.
                </p>
              )}
            </div>
          )}

          {activeTab === 'dashboard' && isImported === false && importPanel}

          {/* Resultado de la importación (el panel desaparece al activarse Firestore) */}
          {importState.done && ['dashboard', 'productos', 'medidas'].includes(activeTab) && (
            <ModuleStatus kind="ok">{importState.done}</ModuleStatus>
          )}

          {(activeTab === 'productos' || activeTab === 'medidas') && isImported !== true && (
            <>
              <ModuleStatus kind="lectura">
                <b>Solo lectura hasta importar el catálogo.</b> Estos datos vienen del archivo de la aplicación. Después de la importación inicial
                podrás crear y editar productos, colores, tallas, precios, existencias, fotos y medidas.
              </ModuleStatus>
              {isImported === false && importPanel}
            </>
          )}

          {/* MIRIZ v8: PRODUCTOS (editor) */}
          {activeTab === 'productos' && isImported === true && (
            <div className="space-y-4">
              {(() => {
                const missingExpansion = adminAll
                  ? NEW_CATALOG_PRODUCTS.filter((np) => !adminAll.some((ap) => ap.id === np.id))
                  : [];
                const missingAccessories = adminAll
                  ? NEW_ACCESSORIES_PRODUCTS.filter((np) => !adminAll.some((ap) => ap.id === np.id))
                  : [];
                const legacyVisible = adminAll
                  ? adminAll.filter((p) => LEGACY_PRODUCT_IDS.includes(p.id) && p.status !== 'borrador')
                  : [];
                const bolsoTarget = NEW_ACCESSORIES_PRODUCTS.find((p) => p.id === 'prod-020');
                const bolsoCurrent = adminAll?.find((p) => p.id === 'prod-020');
                const needsBolsoUpdate = Boolean(
                  bolsoTarget &&
                    bolsoCurrent &&
                    (bolsoCurrent.mainFabric !== bolsoTarget.mainFabric ||
                      bolsoCurrent.description !== bolsoTarget.description)
                );
                const showExpansion = missingExpansion.length > 0 || Boolean(expansionState.done || expansionState.error);
                const showAccessories = missingAccessories.length > 0 || Boolean(accessoriesState.done || accessoriesState.error);
                const showHideLegacy = legacyVisible.length > 0 || Boolean(hideLegacyState.done || hideLegacyState.error);
                const showBolsoUpdate = needsBolsoUpdate || Boolean(bolsoUpdateState.done || bolsoUpdateState.error);
                const needsPhotoSync = adminAll
                  ? PHOTO_SYNC_TARGETS.filter((target) => {
                      const cur = adminAll.find((p) => p.id === target.id);
                      return Boolean(cur && doesProductNeedPhotoSync(cur, target));
                    })
                  : [];
                const missingAccessoriesV2 = adminAll
                  ? NEW_ACCESSORIES_V2_PRODUCTS.filter((np) => !adminAll.some((ap) => ap.id === np.id))
                  : [];
                const accV1Visible = adminAll
                  ? adminAll.filter((p) => ACCESSORIES_V1_PRODUCT_IDS.includes(p.id) && p.status !== 'borrador')
                  : [];
                const needsXlSync = adminAll ? adminAll.filter((p) => doesProductNeedXlSync(p)) : [];
                const showPhotoSync = needsPhotoSync.length > 0 || Boolean(photoSyncState.done || photoSyncState.error);
                const showAccessoriesV2 = missingAccessoriesV2.length > 0 || Boolean(accessoriesV2State.done || accessoriesV2State.error);
                const showHideAccV1 = accV1Visible.length > 0 || Boolean(hideAccV1State.done || hideAccV1State.error);
                const showXlSync = needsXlSync.length > 0 || Boolean(xlSyncState.done || xlSyncState.error);
                if (!showExpansion && !showAccessories && !showHideLegacy && !showBolsoUpdate && !showPhotoSync && !showAccessoriesV2 && !showHideAccV1 && !showXlSync) return null;
                return (
                  <div className="space-y-3">
                    {showExpansion && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {missingExpansion.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Nuevos productos preparados ({missingExpansion.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Se crearán solo los {missingExpansion.length} productos faltantes con estado activo, sin modificar ni borrar prod-001 a prod-013.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={expansionState.busy}
                              onClick={() => void runCatalogExpansion()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {expansionState.busy ? 'Creando…' : `Publicar ${missingExpansion.length} productos nuevos`}
                            </button>
                          </div>
                        )}
                        {expansionState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{expansionState.progress}</p>
                        )}
                        {expansionState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {expansionState.error}
                          </p>
                        )}
                        {expansionState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {expansionState.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showAccessories && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {missingAccessories.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Nuevos accesorios preparados ({missingAccessories.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Crea en Firestore los {missingAccessories.length} accesorios faltantes (bolso, aretes, collar y pulsera) con estado activo.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={accessoriesState.busy}
                              onClick={() => void runAccessoriesExpansion()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {accessoriesState.busy ? 'Publicando…' : 'Publicar 4 accesorios'}
                            </button>
                          </div>
                        )}
                        {accessoriesState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{accessoriesState.progress}</p>
                        )}
                        {accessoriesState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {accessoriesState.error}
                          </p>
                        )}
                        {accessoriesState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {accessoriesState.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showHideLegacy && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {legacyVisible.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Productos antiguos visibles ({legacyVisible.length})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Pasa prod-001 a prod-013 a estado «borrador» (ocultos en la tienda) sin borrar ningún documento.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={hideLegacyState.busy}
                              onClick={() => void runHideLegacyProducts()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#102B50] text-[#102B50] bg-[#FAF8F5] hover:bg-[#F5DCE5]/40 cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {hideLegacyState.busy ? 'Ocultando…' : 'Ocultar productos antiguos'}
                            </button>
                          </div>
                        )}
                        {hideLegacyState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{hideLegacyState.progress}</p>
                        )}
                        {hideLegacyState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {hideLegacyState.error}
                          </p>
                        )}
                        {hideLegacyState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {hideLegacyState.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showBolsoUpdate && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {needsBolsoUpdate && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Actualizar material de Bolso Azul MIRIZ (prod-020)
                              </h3>
                              <p className="text-xs text-gray-600">
                                Cambia el material principal a «Cuerina» y actualiza la descripción en Firestore.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={bolsoUpdateState.busy}
                              onClick={() => void runUpdateBolso()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {bolsoUpdateState.busy ? 'Actualizando…' : 'Actualizar bolso'}
                            </button>
                          </div>
                        )}
                        {bolsoUpdateState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{bolsoUpdateState.progress}</p>
                        )}
                        {bolsoUpdateState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {bolsoUpdateState.error}
                          </p>
                        )}
                        {bolsoUpdateState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {bolsoUpdateState.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showPhotoSync && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {needsPhotoSync.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Actualizar fotos del catálogo ({needsPhotoSync.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Reemplaza las fotos principales (_1) y de galería (_2) en Firestore, y agrega la variante Plateado a prod-021.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={photoSyncState.busy}
                              onClick={() => void runPhotoSync()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {photoSyncState.busy ? 'Actualizando…' : 'Actualizar fotos del catálogo'}
                            </button>
                          </div>
                        )}
                        {photoSyncState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{photoSyncState.progress}</p>
                        )}
                        {photoSyncState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {photoSyncState.error}
                          </p>
                        )}
                        {photoSyncState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {photoSyncState.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showAccessoriesV2 && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {missingAccessoriesV2.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Nuevos accesorios preparados ({missingAccessoriesV2.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Crea en Firestore los {missingAccessoriesV2.length} accesorios nuevos (Bolso Media Luna, Bolso Baguette, Aretes y Pinzas) en categoría Accesorios.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={accessoriesV2State.busy}
                              onClick={() => void runAccessoriesV2()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {accessoriesV2State.busy ? 'Publicando…' : `Publicar ${missingAccessoriesV2.length} accesorios nuevos`}
                            </button>
                          </div>
                        )}
                        {accessoriesV2State.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{accessoriesV2State.progress}</p>
                        )}
                        {accessoriesV2State.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {accessoriesV2State.error}
                          </p>
                        )}
                        {accessoriesV2State.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {accessoriesV2State.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showHideAccV1 && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {accV1Visible.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Ocultar 4 accesorios anteriores ({accV1Visible.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Pasa prod-020 a prod-023 a estado «borrador» (ocultos en la tienda pública, sin borrarlos para poder reactivarlos luego).
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={hideAccV1State.busy}
                              onClick={() => void runHideAccessoriesV1()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#102B50] text-[#102B50] bg-[#FAF8F5] hover:bg-[#F5DCE5]/40 cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {hideAccV1State.busy ? 'Ocultando…' : 'Ocultar 4 accesorios'}
                            </button>
                          </div>
                        )}
                        {hideAccV1State.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{hideAccV1State.progress}</p>
                        )}
                        {hideAccV1State.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {hideAccV1State.error}
                          </p>
                        )}
                        {hideAccV1State.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {hideAccV1State.done}
                          </p>
                        )}
                      </div>
                    )}

                    {showXlSync && (
                      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-2.5">
                        {needsXlSync.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                                Habilitar talla XL con stock 5 ({needsXlSync.map((p) => p.id).join(', ')})
                              </h3>
                              <p className="text-xs text-gray-600">
                                Agrega la variante XL (5 unidades) en todos los colores de las prendas de talla S a L sin modificar otro stock.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={xlSyncState.busy}
                              onClick={() => void runXlSync()}
                              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50 flex-shrink-0"
                            >
                              {xlSyncState.busy ? 'Actualizando…' : 'Habilitar talla XL'}
                            </button>
                          </div>
                        )}
                        {xlSyncState.progress && (
                          <p className="text-xs text-[#102B50] bg-[#FAF8F5] rounded-lg px-3 py-2">{xlSyncState.progress}</p>
                        )}
                        {xlSyncState.error && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 whitespace-pre-line" role="alert">
                            {xlSyncState.error}
                          </p>
                        )}
                        {xlSyncState.done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            {xlSyncState.done}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-4">{productList('productos')}</div>
                <div className="xl:col-span-8">
                  {productDraft ? (
                    <ProductEditor
                      value={productDraft.value}
                      isNew={productDraft.original === null}
                      dirty={productDirty}
                      saving={savingProduct}
                      errors={productErrors}
                      notice={productNotice}
                      onChange={(value) => { setProductDraft((d) => (d ? { ...d, value } : d)); setProductNotice(null); }}
                      onSave={() => void saveProduct()}
                      onDiscard={discardProduct}
                    />
                  ) : (
                    <div className="bg-white rounded-2xl border border-[#E9E9EC] p-10 text-center text-xs text-gray-500">
                      Elige un producto de la lista o crea uno nuevo. Los productos nuevos empiezan como <b>borrador</b> (ocultos en la tienda).
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MIRIZ v8: MEDIDAS DE PRENDAS (editor) */}
          {activeTab === 'medidas' && isImported === true && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-4">{productList('medidas')}</div>
              <div className="xl:col-span-8">
                {measureDraft && measureProduct ? (
                  <MeasurementsEditor
                    product={measureProduct}
                    value={measureDraft.value}
                    original={measureDraft.original}
                    dirty={measureDirty}
                    saving={savingMeasure}
                    errors={measureErrors}
                    notice={measureNotice}
                    onChange={(value) => { setMeasureDraft((d) => (d ? { ...d, value } : d)); setMeasureNotice(null); }}
                    onSave={() => void saveMeasures()}
                    onDiscard={discardMeasures}
                  />
                ) : (
                  <div className="bg-white rounded-2xl border border-[#E9E9EC] p-10 text-center text-xs text-gray-500">
                    Elige una prenda para ver o editar su tabla de medidas por talla.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2 & 3 (antes de importar): PRODUCTOS Y MEDIDAS en solo lectura */}
          {(activeTab === 'productos' || activeTab === 'medidas') && isImported !== true && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

              {/* Product List */}
              <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E9E9EC] p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                    Productos del catálogo
                  </h3>
                  <span className="text-xs text-gray-400 font-mono">
                    {INITIAL_PRODUCTS.length} activos
                  </span>
                </div>

                <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
                  {INITIAL_PRODUCTS.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => setSelectedProduct(prod)}
                      className={`p-3 rounded-lg flex items-center justify-between transition-colors cursor-pointer ${
                        selectedProduct.id === prod.id
                          ? 'bg-[#FAF8F5] border border-[#102B50]/20'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={prod.images[0]}
                          alt={prod.name}
                          className="w-10 h-10 rounded object-cover flex-shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-[#102B50] truncate">
                            {prod.name}
                          </h4>
                          <span className="text-[11px] text-gray-500">
                            {prod.category} · {prod.subcategory}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-[#102B50] block">
                          S/ {prod.basePrice.toFixed(2)}
                        </span>
                        <span className="text-[10px] text-emerald-600">Activo</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Measurement Sheet */}
              <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E9E9EC] p-6 shadow-xs space-y-5">
                <div className="border-b border-gray-100 pb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase font-semibold tracking-wider text-gray-400">
                      Ficha Técnica de Medidas
                    </span>
                    <span className="text-xs font-mono font-medium text-[#102B50] bg-[#FAF8F5] px-2.5 py-1 rounded border border-[#E9E9EC]">
                      SKU: {selectedProduct.id}
                    </span>
                  </div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#102B50] mt-1">
                    {selectedProduct.name}
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Tejido: {selectedProduct.mainFabric}
                  </p>
                </div>

                {selectedProduct.measurements ? (
                  <div className="space-y-4">
                    <div className="p-3 bg-[#FAF8F5] rounded-xl text-xs space-y-1">
                      <div><strong>Tipo de medición: </strong>Contorno completo de la prenda en cm.</div>
                      <div><strong>Tejido: </strong>{selectedProduct.measurements.fabricType}</div>
                      <div><strong>Ajuste y elasticidad: </strong>{selectedProduct.measurements.elasticityNotes}</div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FAF8F5] text-[#102B50] border-b border-[#E9E9EC]">
                            <th className="p-2.5 font-semibold">Talla</th>
                            <th className="p-2.5 font-semibold">Busto (cm)</th>
                            <th className="p-2.5 font-semibold">Cintura (cm)</th>
                            <th className="p-2.5 font-semibold">Hombro (cm)</th>
                            <th className="p-2.5 font-semibold">Largo (cm)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E9E9EC]">
                          {selectedProduct.measurements.measurementsBySize.map((row) => (
                            <tr key={row.size}>
                              <td className="p-2.5 font-mono font-bold">{row.size}</td>
                              <td className="p-2.5 font-mono">{row.bustCm}</td>
                              <td className="p-2.5 font-mono">{row.waistCm}</td>
                              <td className="p-2.5 font-mono">{row.shoulderCm}</td>
                              <td className="p-2.5 font-mono">{row.totalLengthCm}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-gray-400 space-y-2">
                    <Package className="w-8 h-8 mx-auto opacity-50" />
                    <p>Este producto no requiere tabla de medidas corporales por ser un accesorio.</p>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 4: PEDIDOS */}
          {/* MIRIZ C1: PEDIDOS (gestión real) */}
          {activeTab === 'pedidos' && <OrdersAdmin />}

          {/* TAB 5: RESEÑAS */}
          {activeTab === 'resenas' && <ReviewsAdmin />}

          {/* TAB 6: DEVOLUCIONES */}
          {activeTab === 'devoluciones' && <CasesAdmin />}

          {/* MIRIZ v7: herramientas 3D trasladadas desde la tienda */}
          {activeTab === 'tecnico' && <TechnicalFittingRoom products={isImported === true && adminAll ? adminAll : undefined} />}

        </main>

      </div>

    </div>
  );
};
