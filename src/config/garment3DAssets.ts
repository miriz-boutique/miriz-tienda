/**
 * MIRIZ A1 · Prendas 3D independientes (GLB acoplables al avatar oficial).
 *
 * Cada prenda es un GLB con el MISMO esqueleto de 73 huesos del avatar (MetaPerson). El visor la
 * enlaza a los huesos por nombre, oculta la camiseta base (`outfit_top`) y la registra en la silueta
 * D1: sigue postura, respiración, giro, estatura, hombros, busto, cintura y cadera.
 *
 * Los GLB viven en el repositorio público `miriz-assets` (AI Studio no admite binarios).
 * Este archivo NO toca el catálogo ni Firebase.
 *
 * MIRIZ A2: asignación LOCAL «producto → prenda 3D» por ID (sin escribir en Firestore) y el interruptor
 * de la holgura por talla. Si algún día un producto trae `asset3D.garment3DAsset` desde Firestore,
 * ese valor tiene prioridad sobre esta lista.
 */
import type { Product } from '../types/index';

/** Carpeta pública de prendas (misma cuenta y repositorio que el avatar oficial). */
export const MIRIZ_GARMENTS_BASE_URL =
  'https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/garments';

export interface Garment3DAsset {
  id: string;
  /** nombre visible en el Probador técnico */
  label: string;
  /** prenda superior (reemplaza outfit_top). Las inferiores llegarán con el avatar de cuerpo completo */
  slot: 'top';
  url: string;
  /** versión del archivo: se cambia el nombre del GLB en cada versión para evitar la caché */
  version: number;
  /** tamaño aproximado del GLB (para avisar en conexiones lentas) */
  sizeKb: number;
}

export const GARMENT_3D_ASSETS: Garment3DAsset[] = [
  {
    id: 'polo_basico_v1',
    label: 'Polo básico femenino v1',
    slot: 'top',
    url: `${MIRIZ_GARMENTS_BASE_URL}/polo_basico_v1.glb`,
    version: 1,
    sizeKb: 624
  }
];

export const getGarment3DAsset = (id?: string | null): Garment3DAsset | undefined =>
  id ? GARMENT_3D_ASSETS.find((g) => g.id === id) : undefined;

// =============================================================================================
// MIRIZ A2 · Producto → prenda 3D (configuración local por ID)
// =============================================================================================

/**
 * Productos que se prueban con una prenda 3D independiente. Solo prendas del MISMO corte que el GLB
 * (polo de cuello redondo y manga corta). Los adornos (perlas, estampados) no se representan en 3D.
 * Para sumar otro polo compatible basta una línea, por ejemplo: 'prod-006': 'polo_basico_v1'.
 */
export const PRODUCT_GARMENT_3D: Record<string, string> = {
  'prod-002': 'polo_basico_v1',
  'prod-013': 'polo_basico_v1',
};

/**
 * MIRIZ catálogo etapa 1 · Asignaciones PREPARADAS pero todavía NO validadas.
 * Solo las usa el Probador técnico del portal («Según el producto») para la prueba visual.
 * La tienda las ignora. Cuando la prueba visual se apruebe, la línea se MUEVE a PRODUCT_GARMENT_3D.
 */
export const PENDING_GARMENT_3D: Record<string, string> = {

};

/**
 * Productos del catálogo nuevo: solo ofrecen «Probar en mi avatar» si tienen un GLB ACTIVO (asignado en
 * PRODUCT_GARMENT_3D o en Firestore). Sin GLB validado, la ficha no muestra el botón; fotos, colores,
 * tallas, carrito y compra siguen igual. Los productos anteriores conservan su comportamiento actual.
 */
export const TRY_ON_ONLY_WITH_GLB: string[] = ['prod-013'];

/**
 * Holgura por talla: true = solo prendas «Validado» en M1.2 (Portal › Medidas de prendas).
 * false (actual) = también prendas pendientes, rotuladas como «aproximado · medidas pendientes de
 * validación». No genera recomendaciones de talla (eso es M1.3).
 */
export const EASE_ONLY_WITH_VALIDATED_FIT = false;

export interface ResolvedGarment3D {
  url: string;
  /** de dónde salió: Firestore (asset3D.garment3DAsset) o esta configuración local */
  source: 'producto' | 'local';
  asset?: Garment3DAsset;
}

/** Prenda 3D de un producto, o undefined (se usa la camiseta base del avatar con el color elegido). */
export const resolveGarment3D = (product?: Pick<Product, 'id' | 'category' | 'asset3D'> | null): ResolvedGarment3D | undefined => {
  if (!product || product.category !== 'Prendas') return undefined;
  const fromProduct = product.asset3D?.garment3DAsset?.trim();
  if (fromProduct) return { url: fromProduct, source: 'producto', asset: GARMENT_3D_ASSETS.find((g) => g.url === fromProduct) };
  const asset = getGarment3DAsset(PRODUCT_GARMENT_3D[product.id]);
  return asset ? { url: asset.url, source: 'local', asset } : undefined;
};

/** Prenda 3D preparada pero no validada (solo para el Probador técnico). */
export const resolvePendingGarment3D = (product?: Pick<Product, 'id' | 'category'> | null): Garment3DAsset | undefined =>
  product && product.category === 'Prendas' ? getGarment3DAsset(PENDING_GARMENT_3D[product.id]) : undefined;

/**
 * ¿La tienda ofrece «Probar en mi avatar» para este producto?
 * - Catálogo nuevo (TRY_ON_ONLY_WITH_GLB): solo con un GLB activo y validado.
 * - Productos anteriores: igual que siempre (asset3D.available3D).
 */
export const canTryOnInStore = (product?: Pick<Product, 'id' | 'category' | 'asset3D'> | null): boolean => {
  if (!product) return false;
  if (visorPieceOfProduct(product.id)) return true;
  if (TRY_ON_ONLY_WITH_GLB.includes(product.id)) return Boolean(resolveGarment3D(product));
  return Boolean(product.asset3D?.available3D);
};

/** El probador de la tienda NO debe listar ni abrir este producto (catálogo nuevo sin GLB activo). */
export const isTryOnBlocked = (product?: Pick<Product, 'id' | 'category' | 'asset3D'> | null): boolean =>
  Boolean(product && TRY_ON_ONLY_WITH_GLB.includes(product.id) && !resolveGarment3D(product));

// =============================================================================================
// MIRIZ Probador 3D v2 (visor embebido) · puente tienda ⇄ visor
// =============================================================================================

/** URL del visor estático (miriz-assets › visor/). `?v=` cambia con cada build para evitar la caché. */
export const PROBADOR_3D_URL = 'https://mcabanillasc6-crypto.github.io/miriz-assets/visor-v3/probador.html';
export const PROBADOR_3D_BUILD = 'B51';

/**
 * REGISTRO ÚNICO «producto de la tienda ⇄ prenda del visor». Es lo ÚNICO que hay que tocar para cerrar el catálogo.
 *
 * Para sumar un producto:
 *  1. Agrega (o amplía) una línea: `{ visorId, kind, productIds: ['prod-0XX'] }`.
 *     - `visorId`: id de la prenda del visor (superiores: top-asimetrico, polo-basico, body-escote-cuadrado,
 *       camisa-rayas, blusa-halter, cardigan-corto · inferiores: jean-tiro-medio-recto, minifalda,
 *       short-sastre-tiro-medio).
 *     - `productIds`: productos de la tienda que se ven con esa prenda 3D (el primero es el «principal»).
 *  2. Los NOMBRES DE COLOR del producto deben coincidir con los del visor (se comparan sin tildes ni mayúsculas:
 *     «Azul Marino» = azul-marino). Si el nombre de la tienda es otro, usa `colorAliases`:
 *     `{ 'Azul noche': 'azul-marino' }`.
 *  3. Las tallas XS–XL y las variantes/stock salen del producto de la tienda, no de aquí.
 * Todo lo que NO esté en este registro es «pieza de demostración»: se prueba en el visor, pero no se vende.
 * Las prendas inferiores pueden registrarse igual (`kind: 'inf'`): se compran desde «Completa tu look».
 */
export interface VisorPieceLink {
  visorId: string;
  kind: 'sup' | 'inf';
  productIds: string[];
  colorAliases?: Record<string, string>;
}

export const VISOR_PIECES: VisorPieceLink[] = [
  { visorId: 'polo-basico', kind: 'sup', productIds: ['prod-014'] },
  { visorId: 'top-tirantes', kind: 'sup', productIds: ['prod-015'] },
  { visorId: 'polo-rib-cuello-alto', kind: 'sup', productIds: ['prod-016'] },
  { visorId: 'jean-tiro-medio-recto', kind: 'inf', productIds: ['prod-017'], colorAliases: { Denim: 'azul-indigo' } },
  { visorId: 'minifalda', kind: 'inf', productIds: ['prod-018'] },
  { visorId: 'short-sastre-tiro-medio', kind: 'inf', productIds: ['prod-019'] },
];

/**
 * B50 · REPRESENTACIÓN APROXIMADA. Productos reales de la tienda que NO tienen su propia prenda 3D pero se pueden
 * ver en el avatar con la prenda del visor más parecida en forma. Se venden normalmente (precio, stock y variantes
 * salen del producto); la ficha avisa «se ve aproximado en 3D». Las prendas del visor que no estén en ninguna de las
 * dos listas (exacta o aproximada) son «piezas de demostración» y no se venden.
 * `colorAliases`: nombre de color de la tienda → id del color MÁS CERCANO del visor.
 */
export interface VisorApproxLink { visorId: string; productId: string; colorAliases?: Record<string, string> }
export const VISOR_APPROX: VisorApproxLink[] = [];

/** El producto se ve con una prenda 3D aproximada (no tiene la suya). */
export const isApproxProduct = (productId?: string | null): boolean =>
  Boolean(productId) && !VISOR_PIECES.some((p) => p.productIds.includes(productId!)) && VISOR_APPROX.some((a) => a.productId === productId);

export const visorPieceOfProduct = (productId?: string | null): VisorPieceLink | undefined => {
  if (!productId) return undefined;
  const exact = VISOR_PIECES.find((p) => p.productIds.includes(productId));
  if (exact) return exact;
  const a = VISOR_APPROX.find((x) => x.productId === productId);
  return a ? { visorId: a.visorId, kind: 'sup', productIds: [a.productId], colorAliases: a.colorAliases } : undefined;
};

/** Producto principal de la tienda para una prenda del visor (undefined = pieza de demostración). */
export const visorPieceToProductId = (visorId?: string | null): string | undefined =>
  visorId ? (VISOR_PIECES.find((p) => p.visorId === visorId)?.productIds[0] ?? VISOR_APPROX.find((a) => a.visorId === visorId)?.productId) : undefined;

/** Ids de prendas del visor que se pueden comprar (se envían al visor en `config`). */
export const purchasableVisorIds = (): string[] => Array.from(new Set([...VISOR_PIECES.map((p) => p.visorId), ...VISOR_APPROX.map((a) => a.visorId)]));

/** «Azul Marino» → «azul-marino» (misma regla que los ids de color del visor). */
export const colorSlug = (name: string): string =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** id de color del visor para un color de la tienda. */
export const visorColorId = (visorId: string, colorName: string): string =>
  VISOR_PIECES.find((p) => p.visorId === visorId)?.colorAliases?.[colorName] ??
  VISOR_APPROX.find((a) => a.visorId === visorId && a.colorAliases?.[colorName])?.colorAliases?.[colorName] ??
  colorSlug(colorName);

/** Compatibilidad: producto → prenda SUPERIOR del visor (derivado del registro). */
export const PRODUCT_TO_VISOR_TOP: Record<string, string> = Object.fromEntries(
  [
    ...VISOR_PIECES.filter((p) => p.kind === 'sup').flatMap((p) => p.productIds.map((id) => [id, p.visorId])),
    ...VISOR_APPROX.map((a) => [a.productId, a.visorId]),
  ]
);
export const visorTopToProductId = visorPieceToProductId;
