/**
 * MIRIZ v8 · Fase B — Catálogo en Firestore.
 *
 * Colecciones:
 *  - products/{productId}: un documento por producto, con el mismo formato que `Product`
 *    (variantes, medidas y datos 3D dentro del producto).
 *  - settings/catalog: marca { source: "firestore", importedAt, importedBy } que se escribe
 *    SOLO cuando la importación inicial terminó y se verificó. Sin esa marca la tienda usa
 *    el archivo data/products.ts (respaldo), exactamente como antes de la Fase B.
 *
 * Seguridad: la tienda consulta SIEMPRE con el filtro status in ['activo','sin_stock']
 * (no confía en que las reglas filtren). Todas las escrituras exigen en las reglas
 * isRecentAdmin() (administradora con identidad confirmada hace menos de 30 min).
 * No existe borrado: un producto se retira con el estado «borrador».
 */
import {
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  getDocFromServer,
  onSnapshot,
  query,
  where,
  writeBatch,
  setDoc,
  updateDoc,
  runTransaction,
  deleteField,
  serverTimestamp,
  type DocumentData,
  type Unsubscribe
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { INITIAL_PRODUCTS } from '../data/products';
import {
  NEW_CATALOG_PRODUCTS,
  NEW_ACCESSORIES_PRODUCTS,
  NEW_ACCESSORIES_V2_PRODUCTS
} from '../data/catalogExpansion';
import {
  FIT_TYPE_OPTIONS,
  STRETCH_OPTIONS,
  CONFIDENCE_OPTIONS,
  SOURCE_OPTIONS,
  COMPARABLE_ZONES,
  FIT_LIMITS
} from '../config/garmentFit'; // MIRIZ M1.2
import type {
  FitType,
  StretchLevel,
  FitConfidence,
  FitSource,
  ComparableZone,
  Product,
  ProductMeasurements,
  ProductMeasurementRow,
  MainCategory,
  SubCategory,
  ClothingSize,
  ProductVariant
} from '../types/index';

export const PRODUCTS_COLLECTION = 'products';
export const PUBLIC_STATUSES: Product['status'][] = ['activo', 'sin_stock'];
export const ALL_STATUSES: Product['status'][] = ['activo', 'sin_stock', 'borrador'];
export const ALL_SIZES: ClothingSize[] = ['XS', 'S', 'M', 'L', 'XL', 'Única'];
export const CATEGORIES: MainCategory[] = ['Prendas', 'Bolsos de tela', 'Bisutería', 'Accesorios'];
export const SUBCATEGORIES_BY_CATEGORY: Record<MainCategory, SubCategory[]> = {
  Prendas: ['Polos', 'Tops', 'Poleras', 'Blusas', 'Chompas', 'Pantalones', 'Faldas', 'Shorts'],
  'Bolsos de tela': ['Pequeños', 'Grandes'],
  Bisutería: ['Collares', 'Gargantillas', 'Pulseras', 'Aretes'],
  Accesorios: ['Bolsos', 'Aretes', 'Pinzas']
};
/** Límites compartidos con firestore.rules (isValidProduct). */
export const LIMITS = { name: 120, price: 10000, images: 12, colors: 20, sizes: 6, variants: 120, stock: 100000 };

const settingsRef = () => doc(db, 'settings', 'catalog');
const productRef = (id: string) => doc(db, PRODUCTS_COLLECTION, id);

// ---------------------------------------------------------------------------
// Conversión Firestore ⇄ Product
// ---------------------------------------------------------------------------
const toIso = (v: any): string | undefined => {
  if (!v) return undefined;
  if (typeof v === 'string') return v;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  return undefined;
};

/** Quita los `undefined` (Firestore no los acepta) sin tocar los valores especiales. */
const clean = <T,>(value: T): T => {
  if (Array.isArray(value)) return value.map((v) => clean(v)) as unknown as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) out[k] = clean(v);
    });
    return out as T;
  }
  return value;
};

const sanitizeColorImages = (raw: unknown): Record<string, string[]> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([rawKey, val]) => {
    const key = rawKey.trim();
    if (!key || !Array.isArray(val)) return;
    const urls = val
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
      .slice(0, LIMITS.images);
    if (urls.length > 0) out[key] = urls;
  });
  return Object.keys(out).length > 0 ? out : undefined;
};

/** Documento de Firestore → Product (la app sigue viendo `createdAt` como texto). */
export const fromFirestore = (id: string, d: DocumentData): Product => {
  const colorImages = sanitizeColorImages(d.colorImages);
  return {
    id,
    name: d.name ?? '',
    category: d.category,
    subcategory: d.subcategory,
    description: d.description ?? '',
    mainFabric: d.mainFabric ?? '',
    decorativeMaterials: Array.isArray(d.decorativeMaterials) ? d.decorativeMaterials : [],
    basePrice: typeof d.basePrice === 'number' ? d.basePrice : 0,
    images: Array.isArray(d.images) ? d.images : [],
    ...(colorImages ? { colorImages } : {}),
    colors: Array.isArray(d.colors) ? d.colors : [],
    sizes: Array.isArray(d.sizes) ? d.sizes : [],
    variants: Array.isArray(d.variants) ? d.variants : [],
    measurements: d.measurements ?? undefined,
    asset3D: d.asset3D ?? undefined,
    status: d.status,
    isFeatured: Boolean(d.isFeatured),
    // «Más recientes» en Colecciones ordena por esta fecha: se conserva la del catálogo
    // original (catalogDate) y, si no existe, la de creación en Firestore.
    createdAt: d.catalogDate || toIso(d.createdAt) || '',
    updatedAt: toIso(d.updatedAt),
    updatedBy: d.updatedBy
  };
};

const byId = (a: Product, b: Product) => a.id.localeCompare(b.id, 'es', { numeric: true });

/** Campos que el portal puede editar en Firestore (asset3D, id, createdAt y catalogDate no se tocan). */
export const toFirestorePayload = (p: Product) => {
  const colorImages = sanitizeColorImages(p.colorImages);
  return clean({
    name: p.name.trim(),
    category: p.category,
    subcategory: p.subcategory,
    description: p.description.trim(),
    mainFabric: p.mainFabric.trim(),
    decorativeMaterials: p.decorativeMaterials.map((m) => m.trim()).filter(Boolean),
    basePrice: p.basePrice,
    images: p.images.map((u) => u.trim()),
    ...(colorImages ? { colorImages } : {}),
    colors: p.colors.map((c) => ({ name: c.name.trim(), hex: c.hex })),
    sizes: p.sizes,
    variants: p.variants.map((v) => ({ ...v, productId: p.id, sku: v.sku.trim() })),
    status: p.status,
    isFeatured: Boolean(p.isFeatured),
    ...(p.measurements ? { measurements: { ...p.measurements, productId: p.id } } : {})
  });
};

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------------------------------------------------------------------------
// Lectura (suscripciones en tiempo real)
// ---------------------------------------------------------------------------

/**
 * Marca de fuente del catálogo. Llama a onValue(true|false) solo con datos confirmados
 * por el servidor cuando el documento no existe (un «no existe» leído de la caché local
 * sin conexión no se toma como definitivo).
 */
export const subscribeCatalogSettings = (
  onValue: (imported: boolean) => void,
  onError: (e: unknown) => void
): Unsubscribe =>
  onSnapshot(
    settingsRef(),
    { includeMetadataChanges: true },
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      if (snap.exists()) {
        onValue(snap.data()?.source === 'firestore');
      } else if (!fromCache) {
        onValue(false);
      }
    },
    onError
  );

/** Catálogo público de la tienda: consulta SIEMPRE filtrada por estado. */
export const subscribePublicProducts = (
  onValue: (products: Product[]) => void,
  onError: (e: unknown) => void
): Unsubscribe =>
  onSnapshot(
    query(collection(db, PRODUCTS_COLLECTION), where('status', 'in', PUBLIC_STATUSES)),
    (snap) => onValue(snap.docs.map((d) => fromFirestore(d.id, d.data())).sort(byId)),
    onError
  );

/** Catálogo completo (incluye borradores). Solo administradoras: las reglas lo exigen. */
export const subscribeAllProducts = (
  onValue: (products: Product[]) => void,
  onError: (e: unknown) => void
): Unsubscribe =>
  onSnapshot(
    collection(db, PRODUCTS_COLLECTION),
    (snap) => onValue(snap.docs.map((d) => fromFirestore(d.id, d.data())).sort(byId)),
    onError
  );

// ---------------------------------------------------------------------------
// Escritura (todas requieren isRecentAdmin() en firestore.rules)
// ---------------------------------------------------------------------------

/** Siguiente ID libre con el formato del catálogo: prod-013, prod-014… */
export const nextProductId = (all: Product[]): string => {
  const max = all.reduce((acc, p) => {
    const m = /^prod-(\d+)$/.exec(p.id);
    return m ? Math.max(acc, Number(m[1])) : acc;
  }, 0);
  return `prod-${String(max + 1).padStart(3, '0')}`;
};

export const createProduct = async (p: Product, uid: string): Promise<void> => {
  const existing = await getDocFromServer(productRef(p.id));
  if (existing.exists()) throw new Error(`Ya existe un producto con el ID ${p.id}. Vuelve a abrir «Nuevo producto».`);
  await setDoc(productRef(p.id), {
    ...toFirestorePayload(p),
    id: p.id,
    catalogDate: todayYmd(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: uid
  });
};

/**
 * Flujo definitivo de pedidos: el stock cambia SOLO por compras y cancelaciones (servidor) mientras el
 * formulario del portal puede estar abierto. Para no borrar esos movimientos al guardar, el producto se
 * guarda en una transacción y, en cada variante cuyo stock cambió en Firestore desde que se abrió el
 * formulario (`baseline`), se aplica sobre el stock VIGENTE solo la diferencia que hizo la administradora.
 * Ejemplo: abrió con 10, cambió a 12 (+2) y mientras tanto se vendió 1 (Firestore: 9) → se guarda 11.
 * Sin `baseline` se comporta como antes (guarda lo del formulario).
 */
export const mergeStockOnSave = (
  draftVariants: ProductVariant[],
  baselineVariants: ProductVariant[] | undefined,
  currentVariants: ProductVariant[] | undefined
): { variants: ProductVariant[]; adjusted: string[] } => {
  if (!baselineVariants || !currentVariants) return { variants: draftVariants, adjusted: [] };
  const base = new Map(baselineVariants.map((v) => [v.id, v.stock]));
  const current = new Map(currentVariants.map((v) => [v.id, v.stock]));
  const adjusted: string[] = [];
  const variants = draftVariants.map((v) => {
    const b = base.get(v.id);
    const c = current.get(v.id);
    if (typeof b !== 'number' || typeof c !== 'number' || b === c) return v;
    const merged = Math.max(0, c + (v.stock - b));
    adjusted.push(`${v.colorName} ${v.size}: ${merged}`);
    return { ...v, stock: merged };
  });
  return { variants, adjusted };
};

export const updateProduct = async (
  p: Product,
  uid: string,
  options: { removeMeasurements?: boolean; baseline?: Product | null } = {}
): Promise<{ variants: ProductVariant[]; adjusted: string[] }> => {
  const ref = productRef(p.id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const fields = toFirestorePayload(p);
    const current = snap.exists() && Array.isArray(snap.data().variants) ? (snap.data().variants as ProductVariant[]) : undefined;
    const merged = mergeStockOnSave(fields.variants, options.baseline?.variants, current);
    // update no envía id, createdAt, catalogDate ni asset3D: se conservan tal cual.
    tx.update(ref, {
      ...fields,
      variants: merged.variants,
      ...(!fields.colorImages ? { colorImages: deleteField() } : {}),
      ...(options.removeMeasurements ? { measurements: deleteField() } : {}),
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
    return merged;
  });
};

/**
 * Las medidas se editan en su propia pestaña. Al guardar un producto se envía la tabla
 * VIGENTE en Firestore (no la copia que tenía el formulario), sin las tallas que se hayan
 * quitado. Si no queda ninguna medida, la tabla se elimina.
 * MIRIZ M1.2: se conservan todos los campos de calce y elasticidad (spread de la tabla vigente) y, si la
 * prenda estaba «Validado» y cambian sus tallas o su tejido principal, vuelve a «Pendiente» (fitReset).
 */
export const withCurrentMeasurements = (
  draft: Product,
  latest: Product | undefined,
  nowIso: string = new Date().toISOString()
): { product: Product; removeMeasurements: boolean; fitReset: string[] } => {
  const m = latest?.measurements;
  if (!m) return { product: { ...draft, measurements: undefined }, removeMeasurements: false, fitReset: [] };
  const rows = m.measurementsBySize.filter((r) => draft.sizes.includes(r.size));
  const hasValues = rows.some((r) => MEASURE_FIELDS.some((f) => r[f] !== undefined));
  const wasValidated = m.fitReview?.status === 'validado';
  if (!hasValues) {
    return { product: { ...draft, measurements: undefined }, removeMeasurements: true, fitReset: wasValidated ? ['tabla de medidas (se elimina)'] : [] };
  }
  const next: ProductMeasurements = { ...m, measurementsBySize: rows };
  const { measurements, reset } = resolveFitReview(m, next, latest?.mainFabric, draft.mainFabric, { uid: '', nowIso });
  return { product: { ...draft, measurements }, removeMeasurements: false, fitReset: reset };
};

export const updateMeasurements = async (productId: string, m: ProductMeasurements, uid: string): Promise<void> => {
  await updateDoc(productRef(productId), {
    measurements: clean({ ...m, productId }),
    updatedAt: serverTimestamp(),
    updatedBy: uid
  });
};

/** Producto del archivo original → documento nuevo de Firestore (conserva su fecha y su asset3D). */
const seedDocument = (p: Product, uid: string) => ({
  ...toFirestorePayload(p),
  id: p.id,
  ...(p.asset3D ? { asset3D: clean(p.asset3D) } : {}),
  catalogDate: p.createdAt,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  updatedBy: uid
});

export interface ImportResult {
  created: number;
  alreadyPresent: number;
}

/**
 * Importación inicial: copia los productos de data/products.ts que falten (mismos IDs),
 * sin sobrescribir ninguno. Pasos:
 *  1. valida los 12 productos ANTES de escribir nada;
 *  2. escribe en lotes atómicos de 8 (cada lote se guarda completo o no se guarda);
 *  3. verifica en el servidor que estén TODOS;
 *  4. solo entonces escribe settings/catalog (source: "firestore").
 * Si algo falla antes del paso 4, la tienda sigue con el archivo y se puede reintentar:
 * los productos ya creados se omiten.
 */
export const importInitialCatalog = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<ImportResult> => {
  const problems = INITIAL_PRODUCTS.flatMap((p) => validateProduct(p, INITIAL_PRODUCTS).map((e) => `${p.id}: ${e}`));
  if (problems.length) throw new Error(`El catálogo original tiene datos no válidos y no se importó nada.\n${problems.join('\n')}`);

  onProgress?.('Revisando qué productos ya están en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existingIds = new Set(current.docs.map((d) => d.id));
  const missing = INITIAL_PRODUCTS.filter((p) => !existingIds.has(p.id));

  for (let i = 0; i < missing.length; i += 8) {
    const chunk = missing.slice(i, i + 8);
    const batch = writeBatch(db);
    chunk.forEach((p) => batch.set(productRef(p.id), seedDocument(p, uid)));
    onProgress?.(`Guardando productos ${i + 1}–${i + chunk.length} de ${missing.length}…`);
    await batch.commit();
  }

  onProgress?.('Verificando el catálogo en el servidor…');
  const check = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const ids = new Set(check.docs.map((d) => d.id));
  const stillMissing = INITIAL_PRODUCTS.filter((p) => !ids.has(p.id)).map((p) => p.id);
  if (stillMissing.length) {
    throw new Error(`La verificación no encontró: ${stillMissing.join(', ')}. La tienda sigue usando el archivo; vuelve a intentarlo.`);
  }

  onProgress?.('Activando el catálogo de Firestore en la tienda…');
  await setDoc(settingsRef(), { source: 'firestore', importedAt: serverTimestamp(), importedBy: uid });
  return { created: missing.length, alreadyPresent: INITIAL_PRODUCTS.length - missing.length };
};

/**
 * Crea en Firestore los 6 productos nuevos (prod-014 a prod-019) que aún no existan,
 * sin modificar ni eliminar ninguno de los existentes (prod-001 a prod-013).
 */
export const importCatalogExpansion = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<ImportResult> => {
  onProgress?.('Verificando productos existentes en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existing = current.docs.map((d) => fromFirestore(d.id, d.data()));
  const existingIds = new Set(existing.map((p) => p.id));
  const missing = NEW_CATALOG_PRODUCTS.filter((p) => !existingIds.has(p.id));
  if (missing.length === 0) {
    return { created: 0, alreadyPresent: NEW_CATALOG_PRODUCTS.length };
  }

  const allForSkuCheck = [...existing, ...missing];
  const problems = missing.flatMap((p) => validateProduct(p, allForSkuCheck).map((e) => `${p.id}: ${e}`));
  if (problems.length) {
    throw new Error(`Datos no válidos en los productos nuevos:\n${problems.join('\n')}`);
  }

  onProgress?.(`Creando ${missing.length} producto(s) nuevo(s) en Firestore…`);
  const batch = writeBatch(db);
  const dateYmd = todayYmd();
  missing.forEach((p) => {
    batch.set(productRef(p.id), {
      ...toFirestorePayload(p),
      id: p.id,
      catalogDate: dateYmd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  });
  await batch.commit();

  return {
    created: missing.length,
    alreadyPresent: NEW_CATALOG_PRODUCTS.length - missing.length
  };
};

export const LEGACY_PRODUCT_IDS: string[] = Array.from(
  { length: 13 },
  (_, i) => `prod-${String(i + 1).padStart(3, '0')}`
);

/**
 * Crea en Firestore los 4 accesorios nuevos (prod-020 a prod-023) que aún no existan,
 * sin modificar ni borrar ningún producto existente.
 */
export const importAccessoriesExpansion = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<ImportResult> => {
  onProgress?.('Verificando productos existentes en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existing = current.docs.map((d) => fromFirestore(d.id, d.data()));
  const existingIds = new Set(existing.map((p) => p.id));
  const missing = NEW_ACCESSORIES_PRODUCTS.filter((p) => !existingIds.has(p.id));
  if (missing.length === 0) {
    return { created: 0, alreadyPresent: NEW_ACCESSORIES_PRODUCTS.length };
  }

  const allForSkuCheck = [...existing, ...missing];
  const problems = missing.flatMap((p) => validateProduct(p, allForSkuCheck).map((e) => `${p.id}: ${e}`));
  if (problems.length) {
    throw new Error(`Datos no válidos en los accesorios nuevos:\n${problems.join('\n')}`);
  }

  onProgress?.(`Creando ${missing.length} accesorio(s) nuevo(s) en Firestore…`);
  const batch = writeBatch(db);
  const dateYmd = todayYmd();
  missing.forEach((p) => {
    batch.set(productRef(p.id), {
      ...toFirestorePayload(p),
      id: p.id,
      catalogDate: dateYmd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  });
  await batch.commit();

  return {
    created: missing.length,
    alreadyPresent: NEW_ACCESSORIES_PRODUCTS.length - missing.length
  };
};

/**
 * Pasa prod-001 a prod-013 a estado 'borrador' en Firestore (sin borrar ningún documento).
 */
export const hideLegacyProducts = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ updated: number; alreadyHidden: number }> => {
  onProgress?.('Consultando productos antiguos en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const legacySet = new Set(LEGACY_PRODUCT_IDS);
  const legacyDocs = current.docs.filter((d) => legacySet.has(d.id));
  const toHide = legacyDocs.filter((d) => d.data().status !== 'borrador');
  if (toHide.length === 0) {
    return { updated: 0, alreadyHidden: legacyDocs.length };
  }

  onProgress?.(`Ocultando ${toHide.length} producto(s) antiguo(s)…`);
  const batch = writeBatch(db);
  toHide.forEach((d) => {
    batch.update(productRef(d.id), {
      status: 'borrador',
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  });
  await batch.commit();

  return {
    updated: toHide.length,
    alreadyHidden: legacyDocs.length - toHide.length
  };
};

export const ACCESSORIES_V1_PRODUCT_IDS: string[] = ['prod-020', 'prod-021', 'prod-022', 'prod-023'];

/**
 * Pasa prod-020 a prod-023 a estado 'borrador' en Firestore (sin borrarlos)
 * para ocultarlos de la tienda pública y poder reactivarlos luego desde el portal.
 */
export const hideAccessoriesV1Products = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ updated: number; alreadyHidden: number }> => {
  onProgress?.('Consultando prod-020 a prod-023 en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const targetSet = new Set(ACCESSORIES_V1_PRODUCT_IDS);
  const targetDocs = current.docs.filter((d) => targetSet.has(d.id));
  const toHide = targetDocs.filter((d) => d.data().status !== 'borrador');
  if (toHide.length === 0) {
    return { updated: 0, alreadyHidden: targetDocs.length };
  }

  onProgress?.(`Pasando ${toHide.length} accesorio(s) a estado «borrador»…`);
  const batch = writeBatch(db);
  toHide.forEach((d) => {
    batch.update(productRef(d.id), {
      status: 'borrador',
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  });
  await batch.commit();

  return {
    updated: toHide.length,
    alreadyHidden: targetDocs.length - toHide.length
  };
};

/**
 * Actualiza prod-020 (Bolso Azul MIRIZ) en Firestore con mainFabric = 'Cuerina' y su descripción actualizada.
 */
export const updateBolsoProduct = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ updated: boolean }> => {
  const target = NEW_ACCESSORIES_PRODUCTS.find((p) => p.id === 'prod-020');
  if (!target) throw new Error('No se encontró la definición de prod-020.');

  onProgress?.('Consultando Bolso Azul MIRIZ (prod-020) en Firestore…');
  const ref = productRef('prod-020');
  const snap = await getDocFromServer(ref);
  if (!snap.exists()) {
    throw new Error('prod-020 todavía no existe en Firestore. Publica primero los 4 accesorios.');
  }

  const current = snap.data();
  if (current.mainFabric === target.mainFabric && current.description === target.description) {
    return { updated: false };
  }

  onProgress?.('Actualizando material y descripción del bolso en Firestore…');
  await updateDoc(ref, {
    mainFabric: target.mainFabric,
    description: target.description,
    updatedAt: serverTimestamp(),
    updatedBy: uid
  });
  return { updated: true };
};

export const PHOTO_SYNC_TARGETS: Product[] = [...NEW_CATALOG_PRODUCTS, ...NEW_ACCESSORIES_PRODUCTS];

const mergedVariantsForPhotoSync = (cur: Product, target: Product): ProductVariant[] => {
  if (target.id !== 'prod-021') return cur.variants;
  const basePrice = cur.variants[0]?.price || cur.basePrice || target.basePrice;
  return target.variants.map((tv) => {
    const match = cur.variants.find(
      (cv) => cv.colorName.trim().toLowerCase() === tv.colorName.trim().toLowerCase() && cv.size === tv.size
    );
    return match ? { ...match, colorHex: tv.colorHex } : { ...tv, price: basePrice };
  });
};

export const doesProductNeedPhotoSync = (cur: Product, target: Product): boolean => {
  const nextImages = target.images.map((u) => u.trim());
  const nextColorImages = sanitizeColorImages(target.colorImages);
  if (JSON.stringify(cur.images) !== JSON.stringify(nextImages)) return true;
  if (JSON.stringify(cur.colorImages ?? null) !== JSON.stringify(nextColorImages ?? null)) return true;
  if (target.id === 'prod-021') {
    const nextColors = target.colors.map((c) => ({ name: c.name.trim(), hex: c.hex }));
    const nextVariants = mergedVariantsForPhotoSync(cur, target);
    if (JSON.stringify(cur.colors) !== JSON.stringify(nextColors)) return true;
    if (JSON.stringify(cur.variants) !== JSON.stringify(nextVariants)) return true;
  }
  return false;
};

/**
 * Reemplaza en Firestore las fotos de prod-014 a prod-023 (principal _1 y galería _2),
 * y añade la variante Plateado a prod-021 conservando el stock vigente de Dorado.
 */
export const syncExistingCatalogPhotos = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ updatedIds: string[]; alreadySyncedIds: string[]; notFoundIds: string[] }> => {
  onProgress?.('Consultando productos existentes en Firestore…');
  const currentSnap = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existing = currentSnap.docs.map((d) => fromFirestore(d.id, d.data()));
  const byIdMap = new Map(existing.map((p) => [p.id, p]));

  const updatedIds: string[] = [];
  const alreadySyncedIds: string[] = [];
  const notFoundIds: string[] = [];
  const toUpdate: Array<{ id: string; next: Product; patch: Record<string, unknown> }> = [];

  for (const target of PHOTO_SYNC_TARGETS) {
    const cur = byIdMap.get(target.id);
    if (!cur) {
      notFoundIds.push(target.id);
      continue;
    }
    if (!doesProductNeedPhotoSync(cur, target)) {
      alreadySyncedIds.push(target.id);
      continue;
    }
    const nextImages = target.images.map((u) => u.trim());
    const nextColorImages = sanitizeColorImages(target.colorImages);
    const nextColors = target.id === 'prod-021' ? target.colors.map((c) => ({ name: c.name.trim(), hex: c.hex })) : cur.colors;
    const nextVariants = mergedVariantsForPhotoSync(cur, target);
    const merged: Product = {
      ...cur,
      images: nextImages,
      ...(nextColorImages ? { colorImages: nextColorImages } : {}),
      colors: nextColors,
      variants: nextVariants
    };
    const patch: Record<string, unknown> = {
      images: nextImages,
      ...(nextColorImages ? { colorImages: clean(nextColorImages) } : {}),
      ...(target.id === 'prod-021' ? { colors: clean(nextColors), variants: clean(nextVariants) } : {}),
      updatedAt: serverTimestamp(),
      updatedBy: uid
    };
    toUpdate.push({ id: target.id, next: merged, patch });
    updatedIds.push(target.id);
  }

  if (toUpdate.length === 0) {
    return { updatedIds, alreadySyncedIds, notFoundIds };
  }

  const allMerged = existing.map((p) => toUpdate.find((u) => u.id === p.id)?.next ?? p);
  const problems = toUpdate.flatMap((u) => validateProduct(u.next, allMerged).map((e) => `${u.id}: ${e}`));
  if (problems.length) {
    throw new Error(`Datos no válidos al actualizar fotos:\n${problems.join('\n')}`);
  }

  onProgress?.(`Actualizando fotos de ${toUpdate.length} producto(s) en Firestore…`);
  for (let i = 0; i < toUpdate.length; i += 8) {
    const chunk = toUpdate.slice(i, i + 8);
    const batch = writeBatch(db);
    chunk.forEach((u) => batch.update(productRef(u.id), u.patch));
    await batch.commit();
  }

  return { updatedIds, alreadySyncedIds, notFoundIds };
};

/**
 * Crea en Firestore los 6 accesorios nuevos (prod-024 a prod-029) que aún no existan,
 * en categoría Accesorios, con stock inicial y tallas Única (sin botón 3D).
 */
export const importAccessoriesV2Expansion = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ createdIds: string[]; alreadyPresentIds: string[] }> => {
  onProgress?.('Verificando accesorios existentes en Firestore…');
  const current = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existing = current.docs.map((d) => fromFirestore(d.id, d.data()));
  const existingIds = new Set(existing.map((p) => p.id));

  const missing = NEW_ACCESSORIES_V2_PRODUCTS.filter((p) => !existingIds.has(p.id));
  const alreadyPresentIds = NEW_ACCESSORIES_V2_PRODUCTS.filter((p) => existingIds.has(p.id)).map((p) => p.id);
  if (missing.length === 0) {
    return { createdIds: [], alreadyPresentIds };
  }

  const allForSkuCheck = [...existing, ...missing];
  const problems = missing.flatMap((p) => validateProduct(p, allForSkuCheck).map((e) => `${p.id}: ${e}`));
  if (problems.length) {
    throw new Error(`Datos no válidos en los accesorios nuevos:\n${problems.join('\n')}`);
  }

  onProgress?.(`Publicando ${missing.length} accesorio(s) nuevo(s) en Firestore…`);
  const batch = writeBatch(db);
  const dateYmd = todayYmd();
  missing.forEach((p) => {
    batch.set(productRef(p.id), {
      ...toFirestorePayload(p),
      id: p.id,
      catalogDate: dateYmd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  });
  await batch.commit();

  return { createdIds: missing.map((p) => p.id), alreadyPresentIds };
};

const normColor = (name: string) => name.trim().toLowerCase();

export const doesProductNeedXlSync = (p: Product): boolean => {
  if (p.category !== 'Prendas') return false;
  if (!p.sizes.some((s) => s === 'S' || s === 'M' || s === 'L')) return false;
  if (!p.sizes.includes('XL') && p.sizes.length >= LIMITS.sizes) return false;
  if (!p.sizes.includes('XL')) return true;
  return p.colors.some(
    (c) => !p.variants.some((v) => normColor(v.colorName) === normColor(c.name) && v.size === 'XL')
  );
};

/**
 * Agrega la talla XL con stock 5 en todos los colores de las prendas de talla S a L,
 * sin modificar el stock ni las variantes existentes de ninguna otra talla o color.
 */
export const syncGarmentXlStock = async (
  uid: string,
  onProgress?: (msg: string) => void
): Promise<{ updatedIds: string[]; alreadySyncedIds: string[] }> => {
  onProgress?.('Consultando prendas en Firestore para habilitar talla XL…');
  const currentSnap = await getDocsFromServer(collection(db, PRODUCTS_COLLECTION));
  const existing = currentSnap.docs.map((d) => fromFirestore(d.id, d.data()));

  const usedSkus = new Set(existing.flatMap((p) => p.variants.map((v) => v.sku.trim().toUpperCase())));
  const updatedIds: string[] = [];
  const alreadySyncedIds: string[] = [];
  const toUpdate: Array<{ id: string; next: Product; patch: Record<string, unknown> }> = [];

  for (const cur of existing) {
    if (cur.category !== 'Prendas' || !cur.sizes.some((s) => s === 'S' || s === 'M' || s === 'L')) {
      continue;
    }
    if (!doesProductNeedXlSync(cur)) {
      alreadySyncedIds.push(cur.id);
      continue;
    }

    const nextSizes: ClothingSize[] = cur.sizes.includes('XL') ? [...cur.sizes] : [...cur.sizes, 'XL'];
    const nextVariants: ProductVariant[] = [...cur.variants];
    const usedIds = new Set(nextVariants.map((v) => v.id));
    const numPart = cur.id.replace(/^prod-/, '');

    cur.colors.forEach((c, ci) => {
      const hasXl = nextVariants.some((v) => normColor(v.colorName) === normColor(c.name) && v.size === 'XL');
      if (hasXl) return;

      const refVar = cur.variants.find((v) => normColor(v.colorName) === normColor(c.name));
      const price = refVar?.price ?? cur.basePrice;

      let variantId = `v-${numPart}-xl-${ci + 1}`;
      let idCounter = 2;
      while (usedIds.has(variantId)) {
        variantId = `v-${numPart}-xl-${ci + 1}-${idCounter++}`;
      }
      usedIds.add(variantId);

      let baseSku = `${cur.id.toUpperCase()}-C${ci + 1}-XL`;
      if (refVar?.sku) {
        const suffix = `-${refVar.size}`;
        baseSku = refVar.sku.toUpperCase().endsWith(suffix.toUpperCase())
          ? `${refVar.sku.slice(0, -suffix.length)}-XL`
          : `${refVar.sku}-XL`;
      }
      let sku = baseSku;
      let skuCounter = 1;
      while (usedSkus.has(sku.toUpperCase())) {
        sku = `${baseSku}-${skuCounter++}`;
      }
      usedSkus.add(sku.toUpperCase());

      nextVariants.push({
        id: variantId,
        productId: cur.id,
        colorName: c.name.trim(),
        colorHex: c.hex,
        size: 'XL',
        price,
        stock: 5,
        sku
      });
    });

    if (nextVariants.length > LIMITS.variants) {
      continue;
    }

    const nextProduct: Product = {
      ...cur,
      sizes: nextSizes,
      variants: nextVariants
    };
    toUpdate.push({
      id: cur.id,
      next: nextProduct,
      patch: {
        sizes: nextSizes,
        variants: clean(nextVariants),
        updatedAt: serverTimestamp(),
        updatedBy: uid
      }
    });
    updatedIds.push(cur.id);
  }

  if (toUpdate.length === 0) {
    return { updatedIds, alreadySyncedIds };
  }

  const allMerged = existing.map((p) => toUpdate.find((u) => u.id === p.id)?.next ?? p);
  const problems = toUpdate.flatMap((u) => validateProduct(u.next, allMerged).map((e) => `${u.id}: ${e}`));
  if (problems.length) {
    throw new Error(`Datos no válidos al habilitar talla XL:\n${problems.join('\n')}`);
  }

  onProgress?.(`Agregando stock XL a ${toUpdate.length} prenda(s) en Firestore…`);
  for (let i = 0; i < toUpdate.length; i += 8) {
    const chunk = toUpdate.slice(i, i + 8);
    const batch = writeBatch(db);
    chunk.forEach((u) => batch.update(productRef(u.id), u.patch));
    await batch.commit();
  }

  return { updatedIds, alreadySyncedIds };
};

/** Lectura puntual del catálogo completo (solo administradoras). */
export const fetchAllProducts = async (): Promise<Product[]> => {
  const snap = await getDocs(collection(db, PRODUCTS_COLLECTION));
  return snap.docs.map((d) => fromFirestore(d.id, d.data())).sort(byId);
};

// ---------------------------------------------------------------------------
// Validación en la app (las reglas no pueden recorrer listas: aquí se revisa cada variante)
// ---------------------------------------------------------------------------
const isImageUrl = (u: string) => /^https:\/\/\S+$/i.test(u.trim()) || /^\/\S+$/.test(u.trim());
const isHex = (h: string) => /^#[0-9A-Fa-f]{6}$/.test(h);
const isMoney = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= LIMITS.price;

export const validateProduct = (p: Product, all: Product[]): string[] => {
  const e: string[] = [];
  if (!p.name.trim()) e.push('Escribe el nombre.');
  if (p.name.trim().length > LIMITS.name) e.push(`El nombre admite hasta ${LIMITS.name} caracteres.`);
  if (!CATEGORIES.includes(p.category)) e.push('Elige una categoría.');
  else if (!SUBCATEGORIES_BY_CATEGORY[p.category].includes(p.subcategory)) e.push('La subcategoría no corresponde a la categoría.');
  if (!isMoney(p.basePrice)) e.push(`El precio base debe ser mayor que 0 y hasta S/ ${LIMITS.price}.`);
  if (!ALL_STATUSES.includes(p.status)) e.push('Elige un estado.');

  if (p.images.length < 1) e.push('Agrega al menos una foto (URL).');
  if (p.images.length > LIMITS.images) e.push(`Máximo ${LIMITS.images} fotos.`);
  p.images.forEach((u, i) => {
    if (!isImageUrl(u)) e.push(`Foto ${i + 1}: usa una dirección que empiece con https://`);
  });

  if (p.colors.length < 1) e.push('Agrega al menos un color.');
  if (p.colors.length > LIMITS.colors) e.push(`Máximo ${LIMITS.colors} colores.`);
  const colorNames = new Set<string>();
  p.colors.forEach((c, i) => {
    const n = c.name.trim();
    if (!n) e.push(`Color ${i + 1}: escribe su nombre.`);
    else if (colorNames.has(n.toLowerCase())) e.push(`El color «${n}» está repetido.`);
    colorNames.add(n.toLowerCase());
    if (!isHex(c.hex)) e.push(`Color ${n || i + 1}: el código debe tener la forma #RRGGBB.`);
  });

  if (p.colorImages) {
    const entries = Object.entries(p.colorImages);
    if (entries.length > LIMITS.colors) e.push(`Fotos por color: máximo ${LIMITS.colors} colores.`);
    entries.forEach(([colorName, urls]) => {
      const list = (urls || []).map((u) => u.trim()).filter(Boolean);
      if (list.length > LIMITS.images) e.push(`Fotos de ${colorName}: máximo ${LIMITS.images} fotos.`);
      list.forEach((u, idx) => {
        if (!isImageUrl(u)) e.push(`Fotos de ${colorName} (${idx + 1}): usa una dirección que empiece con https://`);
      });
    });
  }

  if (p.sizes.length < 1) e.push('Elige al menos una talla.');
  if (new Set(p.sizes).size !== p.sizes.length || p.sizes.some((s) => !ALL_SIZES.includes(s))) e.push('Revisa las tallas.');

  if (p.variants.length < 1) e.push('Activa al menos una combinación de color y talla.');
  if (p.variants.length > LIMITS.variants) e.push(`Máximo ${LIMITS.variants} variantes.`);
  const combos = new Set<string>();
  const skus = new Set<string>();
  const otherSkus = new Set(
    all.filter((o) => o.id !== p.id).flatMap((o) => o.variants.map((v) => v.sku.trim().toUpperCase()))
  );
  p.variants.forEach((v: ProductVariant) => {
    const label = `${v.colorName} · ${v.size}`;
    const color = p.colors.find((c) => c.name.trim() === v.colorName.trim());
    if (!color) e.push(`${label}: el color ya no existe en el producto.`);
    else if (color.hex.toUpperCase() !== v.colorHex.toUpperCase()) e.push(`${label}: el código de color no coincide.`);
    if (!p.sizes.includes(v.size)) e.push(`${label}: la talla ya no existe en el producto.`);
    const key = `${v.colorName.trim().toLowerCase()}|${v.size}`;
    if (combos.has(key)) e.push(`${label}: combinación repetida.`);
    combos.add(key);
    if (!isMoney(v.price)) e.push(`${label}: el precio debe ser mayor que 0.`);
    if (!Number.isInteger(v.stock) || v.stock < 0 || v.stock > LIMITS.stock) e.push(`${label}: las existencias deben ser un número entero desde 0.`);
    const sku = v.sku.trim().toUpperCase();
    if (!sku) e.push(`${label}: escribe el SKU.`);
    else if (skus.has(sku) || otherSkus.has(sku)) e.push(`${label}: el SKU ${sku} ya se usa.`);
    skus.add(sku);
  });

  if (p.measurements) e.push(...validateMeasurements(p.measurements, p));
  return e;
};

export const MEASURE_FIELDS: (keyof Omit<ProductMeasurementRow, 'size'>)[] = [
  'bustCm',
  'waistCm',
  'hipCm',
  'shoulderCm',
  'totalLengthCm',
  'sleeveLengthCm'
];

export const validateMeasurements = (m: ProductMeasurements, p: Product): string[] => {
  const e: string[] = [];
  if (m.measurementMethod !== 'contorno' && m.measurementMethod !== 'plano') e.push('Medidas: elige el método de medición.');
  if ((m.fabricType || '').length > 120) e.push('Tejido: admite hasta 120 caracteres.');
  if ((m.elasticityNotes || '').length > 400) e.push('Texto para la tienda: admite hasta 400 caracteres.');
  const seen = new Set<string>();
  m.measurementsBySize.forEach((row) => {
    if (!p.sizes.includes(row.size)) e.push(`Medidas: la talla ${row.size} no está en el producto.`);
    if (seen.has(row.size)) e.push(`Medidas: la talla ${row.size} está repetida.`);
    seen.add(row.size);
    MEASURE_FIELDS.forEach((f) => {
      const v = row[f];
      if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 300)) {
        e.push(`Medidas ${row.size}: cada medida debe estar entre 1 y 300 cm.`);
      }
    });
  });
  if (!m.measurementsBySize.some((row) => MEASURE_FIELDS.some((f) => row[f] !== undefined))) {
    e.push('Medidas: completa al menos una medida.');
  }

  // ----- MIRIZ M1.2: calce, elasticidad, composición, zonas y revisión (todo opcional) -----
  if (m.fitType !== undefined && !FIT_TYPES.includes(m.fitType)) e.push('Calce: valor no permitido.');
  if (m.stretchLevel !== undefined && !STRETCH_LEVELS.includes(m.stretchLevel)) e.push('Elasticidad: valor no permitido.');
  if (m.composition !== undefined && (typeof m.composition !== 'string' || m.composition.length > FIT_LIMITS.composition)) {
    e.push(`Composición: admite hasta ${FIT_LIMITS.composition} caracteres.`);
  }
  if (m.technicalNotes !== undefined && (typeof m.technicalNotes !== 'string' || m.technicalNotes.length > FIT_LIMITS.technicalNotes)) {
    e.push(`Notas técnicas: admiten hasta ${FIT_LIMITS.technicalNotes} caracteres.`);
  }
  Object.entries(m.zoneDefinitions || {}).forEach(([z, d]) => {
    if (!ZONES.includes(z as ComparableZone)) e.push('Zonas: zona desconocida.');
    else if (typeof d !== 'string' || d.length > FIT_LIMITS.zoneDefinition) e.push(`Zonas: la descripción de «${ZONE_LABEL[z as ComparableZone]}» admite hasta ${FIT_LIMITS.zoneDefinition} caracteres.`);
  });
  const zones = m.comparableZones || [];
  if (new Set(zones).size !== zones.length) e.push('Zonas: hay una zona repetida.');
  zones.forEach((z) => {
    if (!ZONES.includes(z)) e.push('Zonas: zona desconocida.');
    else e.push(...zoneProblems(m, z));
  });
  const r = m.fitReview;
  if (r !== undefined) {
    if (r.status !== 'pendiente' && r.status !== 'validado') e.push('Validación: estado no permitido.');
    if (r.confidence !== undefined && !CONFIDENCES.includes(r.confidence)) e.push('Validación: nivel de confianza no permitido.');
    if (r.source !== undefined && !SOURCES.includes(r.source)) e.push('Validación: fuente no permitida.');
    if (r.sourceDetail !== undefined && r.sourceDetail.length > FIT_LIMITS.sourceDetail) e.push(`Validación: la fuente admite hasta ${FIT_LIMITS.sourceDetail} caracteres.`);
    if (r.status === 'validado') {
      e.push(...fitReadiness(m).missing.map((x) => `Validación: ${x}`));
      if (!r.confidence) e.push('Validación: elige el nivel de confianza.');
      if (!r.source) e.push('Validación: elige la fuente de la información.');
      if ((r.sourceDetail || '').trim().length < FIT_LIMITS.sourceDetailMin) e.push('Validación: describe la fuente concreta (qué prenda, ficha o proveedor y cuándo).');
    }
  }
  return Array.from(new Set(e));
};

// ---------------------------------------------------------------------------
// MIRIZ M1.2 · Funciones puras de calce y elasticidad (portal, pruebas y, más adelante, M1.3)
// ---------------------------------------------------------------------------
const FIT_TYPES: FitType[] = FIT_TYPE_OPTIONS.map((o) => o.value);
const STRETCH_LEVELS: StretchLevel[] = STRETCH_OPTIONS.map((o) => o.value);
const CONFIDENCES: FitConfidence[] = CONFIDENCE_OPTIONS.map((o) => o.value);
const SOURCES: FitSource[] = SOURCE_OPTIONS.map((o) => o.value);
const ZONES: ComparableZone[] = COMPARABLE_ZONES.map((z) => z.key);
const ZONE_LABEL = Object.fromEntries(COMPARABLE_ZONES.map((z) => [z.key, z.label])) as Record<ComparableZone, string>;

/** Problemas que impiden usar una zona para comparar (D3): datos en TODAS las tallas y qué parte representa. */
export const zoneProblems = (m: ProductMeasurements, z: ComparableZone): string[] => {
  const out: string[] = [];
  const rows = m.measurementsBySize;
  if (!rows.length || rows.some((row) => typeof row[z] !== 'number' || !((row[z] as number) > 0))) {
    out.push(`Zonas: «${ZONE_LABEL[z]}» solo puede usarse si todas las tallas tienen esa medida.`);
  }
  if (!(m.zoneDefinitions?.[z] || '').trim()) out.push(`Zonas: indica qué parte de la prenda representa «${ZONE_LABEL[z]}».`);
  return out;
};

/** Qué falta para que la prenda PUEDA validarse. Completar todo no la valida: hace falta la confirmación explícita. */
export const fitReadiness = (m: ProductMeasurements): { ready: boolean; missing: string[] } => {
  const missing: string[] = [];
  if (!m.fitType) missing.push('elige el calce.');
  if (!m.stretchLevel) missing.push('elige la elasticidad.');
  if (!(m.composition || '').trim()) missing.push('registra la composición verificada.');
  const zones = m.comparableZones || [];
  if (!zones.includes('bustCm')) missing.push('habilita el busto como zona comparable.');
  zones.forEach((z) => zoneProblems(m, z).forEach((x) => missing.push(x.replace(/^Zonas: /, ''))));
  return { ready: missing.length === 0, missing: Array.from(new Set(missing)) };
};

const SIZE_ORDER: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3, XL: 4, 'Única': 5 };
const normRows = (rows: ProductMeasurementRow[] = []) =>
  JSON.stringify(
    [...rows]
      .sort((a, b) => (SIZE_ORDER[a.size] ?? 9) - (SIZE_ORDER[b.size] ?? 9))
      .map((r) => [r.size, ...MEASURE_FIELDS.map((f) => (typeof r[f] === 'number' ? r[f] : null))])
  );
const normZones = (m?: ProductMeasurements) =>
  JSON.stringify({
    zones: [...(m?.comparableZones || [])].sort(),
    defs: ZONES.map((z) => (m?.zoneDefinitions?.[z] || '').trim())
  });

/**
 * Datos que influyen en la orientación de tallas y cambiaron (D4): tabla, método, calce, elasticidad,
 * composición, zonas comparables y el tejido principal del producto.
 */
export const fitChangeReasons = (
  prev: ProductMeasurements | undefined,
  next: ProductMeasurements | undefined,
  prevMainFabric = '',
  nextMainFabric = ''
): string[] => {
  const r: string[] = [];
  if (normRows(prev?.measurementsBySize) !== normRows(next?.measurementsBySize)) r.push('tabla de medidas');
  if ((prev?.measurementMethod || '') !== (next?.measurementMethod || '')) r.push('método de medición');
  if ((prev?.fitType || '') !== (next?.fitType || '')) r.push('calce');
  if ((prev?.stretchLevel || '') !== (next?.stretchLevel || '')) r.push('elasticidad');
  if ((prev?.composition || '').trim() !== (next?.composition || '').trim()) r.push('composición');
  if (normZones(prev) !== normZones(next)) r.push('zonas comparables');
  if ((prevMainFabric || '').trim() !== (nextMainFabric || '').trim()) r.push('tejido principal del producto');
  return r;
};

/**
 * Al guardar (desde Medidas de prendas o desde Productos):
 *  • una validación NUEVA (la administradora la confirmó en este borrador) se registra con su uid y la fecha ISO;
 *  • si la prenda estaba «Validado» y cambió algo que influye en la orientación, vuelve a «Pendiente» con el motivo.
 */
export const resolveFitReview = (
  prev: ProductMeasurements | undefined,
  next: ProductMeasurements,
  prevMainFabric: string | undefined,
  nextMainFabric: string | undefined,
  ctx: { uid: string; nowIso: string }
): { measurements: ProductMeasurements; reset: string[]; validatedNow: boolean } => {
  const before = prev?.fitReview;
  const after = next.fitReview;
  const changedReview = JSON.stringify(before ?? null) !== JSON.stringify(after ?? null);
  if (after?.status === 'validado' && changedReview) {
    const { resetReason: _r, resetAt: _a, ...rest } = after;
    return { measurements: { ...next, fitReview: { ...rest, reviewedBy: ctx.uid || rest.reviewedBy, reviewedAt: ctx.nowIso } }, reset: [], validatedNow: true };
  }
  if (before?.status === 'validado' && after?.status === 'validado' && !changedReview) {
    const reasons = fitChangeReasons(prev, next, prevMainFabric, nextMainFabric);
    if (reasons.length) {
      return {
        measurements: { ...next, fitReview: { ...after, status: 'pendiente', resetReason: `Cambió: ${reasons.join(', ')}`, resetAt: ctx.nowIso } },
        reset: reasons,
        validatedNow: false
      };
    }
  }
  return { measurements: next, reset: [], validatedNow: false };
};

// Composición frente al tejido principal (D2): solo AVISOS, nunca bloquea ni completa nada.
const FIBERS: [RegExp, string][] = [
  [/^algod[oó]n/i, 'algodón'],
  [/^(elastano|elastane|spandex|lycra|licra)/i, 'elastano'],
  [/^poli[eé]ster/i, 'poliéster'],
  [/^(poliamida|nylon|nail[oó]n)/i, 'poliamida'],
  [/^viscosa|^ray[oó]n/i, 'viscosa'],
  [/^lino/i, 'lino'],
  [/^seda/i, 'seda'],
  [/^lana/i, 'lana'],
  [/^modal/i, 'modal']
];
const fiberOf = (w: string) => FIBERS.find(([re]) => re.test(w))?.[1];

/** Lee «95 % algodón, 5 % elastano» o «Algodón Pima 100 %». Devuelve { fibra: % } y las fibras mencionadas sin %. */
export const parseComposition = (text: string): { pct: Record<string, number>; mentioned: string[] } => {
  const words = (text || '').replace(/[(),;/]/g, ' ').split(/\s+/).filter(Boolean);
  const pct: Record<string, number> = {};
  const mentioned = new Set<string>();
  words.forEach((w) => { const f = fiberOf(w); if (f) mentioned.add(f); });
  if (/stretch/i.test(text)) mentioned.add('elastano');
  words.forEach((w, i) => {
    const m = w.match(/^(\d{1,3}(?:[.,]\d+)?)%?$/);
    const hasPct = m && (w.endsWith('%') || words[i + 1] === '%');
    if (!m || !hasPct) return;
    const n = Number(m[1].replace(',', '.'));
    const start = w.endsWith('%') ? i + 1 : i + 2;
    let fiber: string | undefined;
    for (let k = start; k < Math.min(words.length, start + 3) && !fiber; k++) fiber = fiberOf(words[k]);
    for (let k = i - 1; k >= Math.max(0, i - 4) && !fiber; k--) fiber = fiberOf(words[k]);
    if (fiber && pct[fiber] === undefined) pct[fiber] = n;
  });
  return { pct, mentioned: Array.from(mentioned) };
};

export const compositionWarnings = (composition: string | undefined, mainFabric: string | undefined): string[] => {
  const c = (composition || '').trim();
  if (!c) return [];
  const w: string[] = [];
  const pc = parseComposition(c);
  const pf = parseComposition(mainFabric || '');
  const sum = Object.values(pc.pct).reduce((a, b) => a + b, 0);
  if (Object.keys(pc.pct).length && Math.abs(sum - 100) > 0.5) w.push(`La composición suma ${sum} %, no 100 %.`);
  if (Object.keys(pc.pct).length && Object.keys(pf.pct).length) {
    new Set([...Object.keys(pc.pct), ...Object.keys(pf.pct)]).forEach((f) => {
      if (pc.pct[f] !== pf.pct[f]) {
        w.push(`Composición: ${pc.pct[f] ?? 0} % de ${f}; tejido principal del producto: ${pf.pct[f] ?? 0} % de ${f}.`);
      }
    });
  }
  // Fibras mencionadas sin porcentaje en alguno de los dos textos (si ya se comparó el %, no se repite).
  const compared = (f: string) => pc.pct[f] !== undefined && pf.pct[f] !== undefined || (Object.keys(pc.pct).length > 0 && Object.keys(pf.pct).length > 0);
  pf.mentioned.forEach((f) => {
    if (!pc.mentioned.includes(f) && !compared(f)) w.push(`El tejido principal menciona ${f}, pero la composición no.`);
  });
  pc.mentioned.forEach((f) => {
    if (pf.mentioned.length && !pf.mentioned.includes(f) && !compared(f)) w.push(`La composición incluye ${f}, pero el tejido principal no lo menciona.`);
  });
  return Array.from(new Set(w));
};

/** Mensaje claro para errores de Firestore (sin perder los cambios en pantalla). */
export const describeFirestoreError = (err: any): string => {
  const code = err?.code || '';
  if (code === 'permission-denied') {
    return 'Firestore rechazó el guardado. Si tu acceso está por vencer, pulsa «Renovar acceso» y vuelve a guardar: tus cambios siguen en pantalla. Si persiste, revisa que las reglas de la Fase B estén publicadas.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return 'No hay conexión con Firestore. Revisa tu conexión y vuelve a guardar: tus cambios siguen en pantalla.';
  }
  return err?.message || 'No se pudo guardar.';
};
