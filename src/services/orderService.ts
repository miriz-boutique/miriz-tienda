/**
 * MIRIZ · Pedidos — flujo definitivo, MODO SIMULACIÓN (plan Spark, sin Cloud Functions ni Blaze).
 *
 * Recorrido normal: confirmado → enviado → entregado. «cancelado» es una excepción antes del envío.
 * Estados históricos que se siguen mostrando tal cual (no se migran): «pendiente» y «preparacion».
 *
 *  - Comprar: `placeOrder` corre en el navegador dentro de UNA transacción de Firestore. Lee el catálogo,
 *    valida producto, variante, precio y stock, crea el pedido «confirmado» y descuenta el stock. Si algo
 *    falla no se guarda nada. El ID del pedido se fija por intento: repetir la llamada no crea otro pedido
 *    ni descuenta otra vez. Las transacciones de Firestore se reintentan solas ante compras simultáneas.
 *  - Seguridad: las reglas solo dejan a la clienta BAJAR existencias (nunca subirlas ni cambiar precios).
 *    No pueden comprobar la cantidad contra el pedido: es el límite de esta versión de demostración.
 *  - Cancelar (portal): una transacción cambia el estado a «cancelado» y devuelve el stock UNA vez
 *    (stockApplied pasa a false). Después del envío no se cancela ni se devuelve stock automáticamente.
 *  - Seguimiento simulado: «Enviado» y «Entregado» avanzan solos pasado un tiempo (commerce.ts); la
 *    administradora también puede marcarlos a mano desde el portal.
 *  - Los pagos siguen siendo simulaciones académicas: no se cobra ni se verifica ningún pago real.
 */
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  where,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type DocumentData,
  type Unsubscribe
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { fromFirestore } from './catalogService';
import { ORDER_LIMITS, SHIPPING_OPTIONS, SIM_DELIVER_AFTER_MS, SIM_SHIP_AFTER_MS, toCents, formatSoles, paymentLabel } from '../config/commerce';
import { notifyOrderConfirmed, type ConfirmedOrderNotice } from './makeNotify';
import type {
  CartItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusEvent,
  PaymentMethodId,
  Product,
  ShippingAddress,
  ShippingMethodId
} from '../types/index';

export const ORDERS_COLLECTION = 'orders';
const orderRef = (id: string) => doc(db, ORDERS_COLLECTION, id);
const productRef = (id: string) => doc(db, 'products', id);

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  preparacion: 'En preparación',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado'
};
/** Recorrido normal (la cancelación no forma parte de él). */
export const STATUS_FLOW: OrderStatus[] = ['confirmado', 'enviado', 'entregado'];
/** Estados de pedidos anteriores al flujo automático: se muestran, pero ya no se crean. */
export const LEGACY_STATUSES: OrderStatus[] = ['pendiente', 'preparacion'];
/**
 * Paso del recorrido que corresponde a un estado (-1 = fuera del recorrido).
 * «En preparación» (histórico) ya tenía el stock descontado: se muestra en el paso de «Confirmado».
 */
export const flowStep = (status: OrderStatus): number => (status === 'preparacion' ? 0 : STATUS_FLOW.indexOf(status));
/** Siguiente etapa que puede marcar la administradora. */
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  confirmado: 'enviado',
  preparacion: 'enviado', // histórico
  enviado: 'entregado'
};
/** Se puede cancelar ANTES del envío. «pendiente» histórico se cancela sin tocar el stock. */
export const ADMIN_CANCELLABLE: OrderStatus[] = ['confirmado', 'preparacion', 'pendiente'];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const toIso = (v: any): string | undefined => {
  if (!v) return undefined;
  if (typeof v === 'string') return v;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  return undefined;
};

/** Quita los `undefined` (Firestore no los acepta) sin tocar valores especiales como serverTimestamp(). */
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

const nowIso = () => new Date().toISOString();

export const fromOrderDoc = (id: string, d: DocumentData): Order => ({
  id,
  code: d.code ?? '',
  userId: d.userId ?? '',
  customerName: d.customerName ?? '',
  customerEmail: d.customerEmail ?? '',
  items: Array.isArray(d.items) ? d.items : [],
  productIds: Array.isArray(d.productIds) ? d.productIds : [],
  shippingAddress: d.shippingAddress ?? {},
  shippingMethod: d.shippingMethod,
  paymentMethod: d.paymentMethod,
  paymentSimulated: true,
  subtotalCents: d.subtotalCents ?? 0,
  shippingCents: d.shippingCents ?? 0,
  totalCents: d.totalCents ?? 0,
  status: d.status,
  statusHistory: Array.isArray(d.statusHistory) ? d.statusHistory : [],
  stockApplied: Boolean(d.stockApplied),
  priceCheck: d.priceCheck ?? undefined,
  trackingCode: d.trackingCode ?? undefined,
  cancelReason: d.cancelReason ?? undefined,
  cancelledBy: d.cancelledBy ?? undefined,
  createdAt: toIso(d.createdAt) ?? '',
  updatedAt: toIso(d.updatedAt),
  updatedBy: d.updatedBy ?? undefined,
  confirmedAt: toIso(d.confirmedAt),
  deliveredAt: toIso(d.deliveredAt)
});

const byNewest = (a: Order, b: Order) => (b.createdAt || '').localeCompare(a.createdAt || '');

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------------------------------------------------------------------------
// Revalidación del carrito (clienta, antes de crear el pedido)
// ---------------------------------------------------------------------------
export type CartIssueKind = 'no_disponible' | 'sin_stock' | 'variante_no_disponible' | 'stock_insuficiente' | 'precio_cambio';
export interface CartIssue {
  lineId: string;
  kind: CartIssueKind;
  message: string;
}
export interface RevalidationResult {
  /** Líneas listas para el pedido, con datos y precios VIGENTES de Firestore. */
  lines: OrderItem[];
  /** El carrito actualizado (precios vigentes, cantidades ajustadas, sin líneas no disponibles). */
  refreshedItems: CartItem[];
  issues: CartIssue[];
}

/** Lee cada producto del carrito DESDE EL SERVIDOR y arma las líneas con los datos vigentes. */
export const revalidateCart = async (items: CartItem[]): Promise<RevalidationResult> => {
  const ids = Array.from(new Set(items.map((i) => i.product.id)));
  const fresh = new Map<string, Product | null>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        const snap = await getDocFromServer(productRef(id));
        fresh.set(id, snap.exists() ? fromFirestore(id, snap.data()) : null);
      } catch (e: any) {
        // Un borrador no es legible para las clientas: se trata como «no disponible».
        if (e?.code === 'permission-denied') fresh.set(id, null);
        else throw e;
      }
    })
  );

  const issues: CartIssue[] = [];
  const lines: OrderItem[] = [];
  const refreshedItems: CartItem[] = [];

  for (const item of items) {
    const p = fresh.get(item.product.id);
    const label = `«${item.product.name}» (${item.selectedColor.name}, talla ${item.selectedSize})`;
    if (!p || p.status === 'borrador') {
      issues.push({ lineId: item.id, kind: 'no_disponible', message: `${label} ya no está disponible y se quitó del carrito.` });
      continue;
    }
    if (p.status === 'sin_stock') {
      issues.push({ lineId: item.id, kind: 'sin_stock', message: `${label} está agotado y se quitó del carrito.` });
      continue;
    }
    const v = p.variants.find((x) => sameText(x.colorName, item.selectedColor.name) && x.size === item.selectedSize);
    if (!v) {
      issues.push({ lineId: item.id, kind: 'variante_no_disponible', message: `${label} ya no se ofrece en ese color o talla y se quitó del carrito.` });
      continue;
    }
    if (v.stock <= 0) {
      issues.push({ lineId: item.id, kind: 'stock_insuficiente', message: `${label} está agotado y se quitó del carrito.` });
      continue;
    }
    let quantity = item.quantity;
    if (quantity > v.stock) {
      quantity = v.stock;
      issues.push({ lineId: item.id, kind: 'stock_insuficiente', message: `De ${label} solo quedan ${v.stock} unidades; se ajustó la cantidad.` });
    }
    const unitPriceCents = toCents(v.price);
    if (unitPriceCents !== toCents(item.unitPrice)) {
      issues.push({
        lineId: item.id,
        kind: 'precio_cambio',
        message: `El precio de ${label} cambió de ${formatSoles(toCents(item.unitPrice))} a ${formatSoles(unitPriceCents)}.`
      });
    }
    refreshedItems.push({ ...item, product: p, selectedColor: { name: v.colorName, hex: v.colorHex }, quantity, unitPrice: v.price });
    lines.push({
      lineId: item.id,
      productId: p.id,
      variantId: v.id,
      sku: v.sku,
      productName: p.name,
      productImage: p.images[0] || '',
      category: p.category,
      subcategory: p.subcategory,
      colorName: v.colorName,
      colorHex: v.colorHex,
      size: v.size,
      quantity,
      unitPriceCents,
      subtotalCents: unitPriceCents * quantity
    });
  }
  return { lines, refreshedItems, issues };
};

export const computeTotals = (lines: OrderItem[], shippingMethod: ShippingMethodId) => {
  const subtotalCents = lines.reduce((acc, l) => acc + l.subtotalCents, 0);
  const shippingCents = SHIPPING_OPTIONS[shippingMethod].priceCents;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
};

// ---------------------------------------------------------------------------
// Crear el pedido (clienta) — lo hace el SERVIDOR (función placeOrder)
// ---------------------------------------------------------------------------
export const newOrderId = () => doc(collection(db, ORDERS_COLLECTION)).id;

export interface NewOrderInput {
  orderId: string;
  code: string;
  uid: string;
  customerName: string;
  customerEmail: string;
  lines: OrderItem[];
  shippingMethod: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  address: ShippingAddress;
}

export const cleanAddress = (a: ShippingAddress): ShippingAddress => {
  const out: ShippingAddress = {
    fullName: a.fullName.trim().slice(0, 120),
    phone: a.phone.trim().slice(0, 20),
    department: a.department.trim().slice(0, 60),
    province: a.province.trim().slice(0, 60),
    district: a.district.trim().slice(0, 60),
    addressLine: a.addressLine.trim().slice(0, 200)
  };
  const ref = a.reference?.trim().slice(0, 200);
  if (ref) out.reference = ref;
  return out;
};

/** Validación del formulario de compra (las reglas repiten los límites estructurales). */
export const validateCheckout = (input: Omit<NewOrderInput, 'orderId' | 'code' | 'uid' | 'customerEmail'>): string[] => {
  const e: string[] = [];
  const a = input.address;
  if (!a.fullName.trim()) e.push('Escribe el nombre de quien recibe.');
  if (!/^[+\d][\d\s-]{5,19}$/.test(a.phone.trim())) e.push('Escribe un teléfono válido (solo números).');
  if (!a.department.trim()) e.push('Escribe el departamento.');
  if (!a.province.trim()) e.push('Escribe la provincia.');
  if (!a.district.trim()) e.push('Escribe el distrito.');
  if (!a.addressLine.trim()) e.push('Escribe la dirección.');
  if (a.addressLine.trim().length > 200) e.push('La dirección admite hasta 200 caracteres.');
  if (!SHIPPING_OPTIONS[input.shippingMethod]) e.push('Elige un método de envío.');
  if (!['yape', 'plin', 'tarjeta'].includes(input.paymentMethod)) e.push('Elige un método de pago.');
  if (input.lines.length < 1) e.push('Tu carrito está vacío.');
  if (input.lines.length > ORDER_LIMITS.maxLines) e.push(`Un pedido admite hasta ${ORDER_LIMITS.maxLines} líneas.`);
  const distinct = new Set(input.lines.map((l) => l.productId)).size;
  if (distinct > ORDER_LIMITS.maxDistinctProducts) {
    e.push(`Un pedido admite hasta ${ORDER_LIMITS.maxDistinctProducts} productos distintos. Divide tu compra en dos pedidos.`);
  }
  return e;
};

export interface PlaceOrderInput {
  orderId: string;
  customerName: string;
  lines: OrderItem[];
  shippingMethod: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  address: ShippingAddress;
}
export interface PlaceOrderResult {
  /** false = el pedido ya existía (reintento del mismo intento): no se volvió a descontar stock. */
  created: boolean;
  orderId: string;
  code: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  items: OrderItem[];
}

/** La compra se rechazó porque el catálogo cambió (precio, stock, variante o producto). */
export class PlaceOrderError extends Error {
  issues: CartIssue[];
  constructor(message: string, issues: CartIssue[]) {
    super(message);
    this.issues = issues;
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomChars = (n: number) => Array.from({ length: n }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
/** Código visible del pedido: MZ-AAAAMMDD-XXXXXX (el formato lo exigen las reglas). */
export const newOrderCode = (d = new Date()) => {
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `MZ-${ymd}-${randomChars(6)}`;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ORDER_DOC_KEYS = [
  'id', 'code', 'userId', 'customerName', 'customerEmail', 'items', 'productIds',
  'shippingAddress', 'shippingMethod', 'paymentMethod', 'paymentSimulated',
  'subtotalCents', 'shippingCents', 'totalCents', 'status', 'statusHistory',
  'stockApplied', 'confirmedAt', 'createdAt', 'updatedAt'
] as const;

const VARIANT_KEYS = ['id', 'productId', 'colorName', 'colorHex', 'size', 'price', 'stock', 'sku'] as const;

interface OrderDiagContext {
  phase: 'init' | 'read_existing_order' | 'read_products' | 'commit_order_and_stock';
  orderId: string;
  uid: string;
  orderDoc?: Record<string, any>;
  productWrites: Array<{
    id: string;
    status: unknown;
    originalVariants: any[];
    nextVariants: any[];
  }>;
}

const checkOrderRulesLocal = (orderId: string, uid: string, d: Record<string, any>) => {
  const keys = Object.keys(d);
  const missingKeys = ORDER_DOC_KEYS.filter((k) => !(k in d));
  const extraKeys = keys.filter((k) => !(ORDER_DOC_KEYS as readonly string[]).includes(k));
  const addr = d.shippingAddress || {};
  const addrKeys = Object.keys(addr);
  const reqAddr = ['fullName', 'phone', 'department', 'province', 'district', 'addressLine'];
  const allowAddr = [...reqAddr, 'reference'];
  return {
    exact20Keys: missingKeys.length === 0 && extraKeys.length === 0,
    missingKeys,
    extraKeys,
    idMatches: d.id === orderId,
    userIdMatches: d.userId === uid,
    codeMatchesRegex: typeof d.code === 'string' && /^MZ-[0-9]{8}-[A-Z0-9]{6}$/.test(d.code),
    customerNameValid: typeof d.customerName === 'string' && d.customerName.length <= 120,
    customerEmailValid: typeof d.customerEmail === 'string' && d.customerEmail.length <= 200,
    itemsValid: Array.isArray(d.items) && d.items.length >= 1 && d.items.length <= 30,
    productIdsValid: Array.isArray(d.productIds) && d.productIds.length >= 1 && d.productIds.length <= 10,
    addressMissingKeys: reqAddr.filter((k) => !(k in addr)),
    addressExtraKeys: addrKeys.filter((k) => !allowAddr.includes(k)),
    addressPhoneValid: typeof addr.phone === 'string' && addr.phone.length >= 6 && addr.phone.length <= 20,
    addressFieldsNonEmpty:
      typeof addr.fullName === 'string' && addr.fullName.length > 0 && addr.fullName.length <= 120 &&
      typeof addr.department === 'string' && addr.department.length > 0 && addr.department.length <= 60 &&
      typeof addr.province === 'string' && addr.province.length > 0 && addr.province.length <= 60 &&
      typeof addr.district === 'string' && addr.district.length > 0 && addr.district.length <= 60 &&
      typeof addr.addressLine === 'string' && addr.addressLine.length > 0 && addr.addressLine.length <= 200 &&
      (!('reference' in addr) || (typeof addr.reference === 'string' && addr.reference.length <= 200)),
    shippingMethodValid: d.shippingMethod === 'estandar' || d.shippingMethod === 'express',
    paymentMethodValid: d.paymentMethod === 'yape' || d.paymentMethod === 'plin' || d.paymentMethod === 'tarjeta',
    paymentSimulatedTrue: d.paymentSimulated === true,
    subtotalIntValid: Number.isInteger(d.subtotalCents) && d.subtotalCents > 0 && d.subtotalCents <= 100000000,
    shippingIntValid: Number.isInteger(d.shippingCents) && d.shippingCents >= 0 && d.shippingCents <= 100000,
    totalIntMatches: Number.isInteger(d.totalCents) && d.totalCents === d.subtotalCents + d.shippingCents,
    statusConfirmado: d.status === 'confirmado',
    statusHistoryLen1: Array.isArray(d.statusHistory) && d.statusHistory.length === 1,
    stockAppliedTrue: d.stockApplied === true
  };
};

const diagnosePermissionDenied = async (ctx: OrderDiagContext, txError: any) => {
  const result: Record<string, any> = {
    txPhase: ctx.phase,
    authUid: auth.currentUser?.uid ?? null,
    expectedUid: ctx.uid,
    orderId: ctx.orderId,
    txErrorCode: txError?.code,
    txErrorMessage: txError?.message
  };

  // 1) Aislamiento lectura de orders/{orderId}
  try {
    const snap = await getDocFromServer(orderRef(ctx.orderId));
    result.ordersGetProbe = { ok: true, exists: snap.exists() };
  } catch (e: any) {
    result.ordersGetProbe = { ok: false, code: e?.code, message: e?.message };
  }

  // 2) Aislamiento de products/{productId} update (envía variants sin cambios: no altera el stock)
  const productProbes: Array<Record<string, any>> = [];
  for (const pw of ctx.productWrites) {
    const variantChecks = pw.nextVariants.map((nv, idx) => {
      const ov = pw.originalVariants[idx] || {};
      const nKeys = Object.keys(nv || {});
      const oKeys = Object.keys(ov || {});
      const extraKeys = nKeys.filter((k) => !(VARIANT_KEYS as readonly string[]).includes(k));
      const sameKeySet = nKeys.length === oKeys.length && nKeys.every((k) => oKeys.includes(k));
      const changedStock = nv?.stock !== ov?.stock;
      return {
        index: idx,
        variantId: nv?.id,
        changedStock,
        extraKeys,
        sameKeySet,
        oldStock: ov?.stock,
        newStock: nv?.stock,
        stockIntValid: Number.isInteger(nv?.stock) && nv.stock >= 0 && nv.stock <= Number(ov?.stock)
      };
    });

    let probeRes: Record<string, any>;
    try {
      await updateDoc(productRef(pw.id), { variants: pw.originalVariants });
      probeRes = { ok: true };
    } catch (e: any) {
      probeRes = { ok: false, code: e?.code, message: e?.message };
    }

    productProbes.push({
      productId: pw.id,
      status: pw.status,
      variantCount: pw.originalVariants.length,
      within36Limit: pw.originalVariants.length <= 36,
      productsUpdateProbe: probeRes,
      failingVariantsLocal: variantChecks.filter((v) => v.extraKeys.length > 0 || !v.sameKeySet || !v.stockIntValid),
      changedVariants: variantChecks.filter((v) => v.changedStock)
    });
  }
  result.productsUpdateProbes = productProbes;

  // 3) Verificación regla por regla de isValidNewOrder en orders/{orderId}
  if (ctx.orderDoc) {
    const checks = checkOrderRulesLocal(ctx.orderId, ctx.uid, ctx.orderDoc);
    const failedOrderChecks = Object.entries(checks)
      .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v === false))
      .map(([k, v]) => ({ rule: k, detail: v }));
    result.orderLocalValidation = { allPassed: failedOrderChecks.length === 0, failedOrderChecks };
  }

  const failedProductProbe = productProbes.find((p) => !p.productsUpdateProbe?.ok || !p.within36Limit || p.failingVariantsLocal.length > 0);
  if (result.ordersGetProbe && !result.ordersGetProbe.ok) {
    result.suspectedOperation = 'orders/{orderId} get';
  } else if (failedProductProbe) {
    result.suspectedOperation = `products/${failedProductProbe.productId} update`;
  } else if (result.orderLocalValidation && !result.orderLocalValidation.allPassed) {
    result.suspectedOperation = 'orders/{orderId} create (validación local falló)';
  } else {
    result.suspectedOperation = 'orders/{orderId} create (products/{id} update aislado pasó OK)';
  }

  console.error('[placeOrder:diag] Diagnóstico aislado de permission-denied:', result);
};

/** Una pasada de la transacción de compra (se reintenta desde placeOrder). */
const placeOrderOnce = async (input: PlaceOrderInput, runDiagOnDeny = false): Promise<PlaceOrderResult> => {
  const me = auth.currentUser;
  if (!me) throw Object.assign(new Error('Inicia sesión para comprar.'), { code: 'unauthenticated' });
  const uid = me.uid;
  const email = (me.email || '').slice(0, 200);
  const ids = Array.from(new Set(input.lines.map((l) => l.productId)));

  const diag: OrderDiagContext = {
    phase: 'init',
    orderId: input.orderId,
    uid,
    productWrites: []
  };

  try {
    return await runTransaction(db, async (tx) => {
      // 1) ¿Ya existe este intento? Entonces es un reintento: se devuelve sin tocar el stock.
      diag.phase = 'read_existing_order';
      const existing = await tx.get(orderRef(input.orderId));
      if (existing.exists()) {
        const o = fromOrderDoc(existing.id, existing.data({ serverTimestamps: 'estimate' }));
        if (o.userId !== uid) throw new Error('Este intento de compra no pertenece a tu cuenta.');
        return {
          created: false, orderId: o.id, code: o.code, status: o.status,
          subtotalCents: o.subtotalCents, shippingCents: o.shippingCents, totalCents: o.totalCents, items: o.items
        };
      }

      // 2) Leer TODOS los productos antes de escribir (regla de las transacciones).
      diag.phase = 'read_products';
      const raws = new Map<string, DocumentData | null>();
      for (const id of ids) {
        try {
          const snap = await tx.get(productRef(id));
          raws.set(id, snap.exists() ? snap.data() : null);
        } catch (e: any) {
          if (e?.code === 'permission-denied') raws.set(id, null); // borrador: no visible para clientas
          else throw e;
        }
      }

      // 3) Validar con el catálogo VIGENTE y armar las líneas con sus datos.
      const issues: CartIssue[] = [];
      const items: OrderItem[] = [];
      const qtyByVariant = new Map<string, number>();
      for (const l of input.lines) {
        const label = `«${l.productName}» (${l.colorName}, talla ${l.size})`;
        const p = raws.get(l.productId);
        if (!p || !['activo', 'sin_stock'].includes(p.status)) {
          issues.push({ lineId: l.lineId, kind: 'no_disponible', message: `${label} ya no está disponible.` });
          continue;
        }
        const variants: any[] = Array.isArray(p.variants) ? p.variants : [];
        const v = variants.find((x) => x.id === l.variantId);
        if (!v) {
          issues.push({ lineId: l.lineId, kind: 'variante_no_disponible', message: `${label} ya no se ofrece en ese color o talla.` });
          continue;
        }
        const qty = Math.round(l.quantity);
        if (!Number.isInteger(l.quantity) || qty < 1 || qty > 99) {
          issues.push({ lineId: l.lineId, kind: 'stock_insuficiente', message: `La cantidad de ${label} no es válida.` });
          continue;
        }
        const unitPriceCents = Math.round(toCents(v.price));
        if (unitPriceCents !== Math.round(l.unitPriceCents)) {
          issues.push({
            lineId: l.lineId, kind: 'precio_cambio',
            message: `El precio de ${label} cambió de ${formatSoles(l.unitPriceCents)} a ${formatSoles(unitPriceCents)}.`
          });
          continue;
        }
        const pvKey = `${l.productId}|${v.id}`;
        qtyByVariant.set(pvKey, (qtyByVariant.get(pvKey) || 0) + qty);
        items.push(clean({
          lineId: l.lineId,
          productId: l.productId,
          variantId: v.id,
          sku: v.sku,
          productName: p.name,
          productImage: Array.isArray(p.images) ? p.images[0] || '' : '',
          category: p.category,
          subcategory: p.subcategory,
          colorName: v.colorName,
          colorHex: v.colorHex,
          size: v.size,
          quantity: qty,
          unitPriceCents,
          subtotalCents: Math.round(unitPriceCents * qty)
        }) as OrderItem);
      }
      // Stock suficiente para la SUMA de cada variante (dos líneas de la misma variante cuentan juntas)
      for (const l of input.lines) {
        const p = raws.get(l.productId);
        const v = p && Array.isArray(p.variants) ? (p.variants as any[]).find((x) => x.id === l.variantId) : undefined;
        const pvKey = v ? `${l.productId}|${v.id}` : '';
        if (!v || !qtyByVariant.has(pvKey)) continue;
        const need = qtyByVariant.get(pvKey)!;
        const currentStock = Number(v.stock);
        if (!(currentStock >= need) && !issues.some((i) => i.lineId === l.lineId)) {
          issues.push({
            lineId: l.lineId, kind: 'stock_insuficiente',
            message: `De «${l.productName}» (${l.colorName}, talla ${l.size}) ${currentStock > 0 ? `solo quedan ${currentStock} unidades` : 'ya no quedan unidades'}.`
          });
        }
      }
      if (issues.length) throw new PlaceOrderError('El catálogo cambió: no se confirmó la compra.', issues);

      // 4) Montos enteros con los precios vigentes (alineados con isValidNewOrder en firestore.rules).
      const subtotalCents = Math.round(items.reduce((a, l) => a + Math.round(l.subtotalCents), 0));
      const shippingCents = Math.round(SHIPPING_OPTIONS[input.shippingMethod]?.priceCents ?? 0);
      const totalCents = Math.round(subtotalCents + shippingCents);
      if (!Number.isInteger(subtotalCents) || subtotalCents <= 0 || !Number.isInteger(shippingCents) || totalCents !== subtotalCents + shippingCents) {
        throw new Error('Los montos del pedido no son válidos.');
      }
      if (!['estandar', 'express'].includes(input.shippingMethod)) {
        throw new Error('Método de envío no válido.');
      }
      if (!['yape', 'plin', 'tarjeta'].includes(input.paymentMethod)) {
        throw new Error('Método de pago no válido.');
      }
      const code = newOrderCode();
      const at = nowIso();
      const initialHistory: OrderStatusEvent[] = [
        {
          status: 'confirmado',
          at,
          by: 'sistema',
          note: 'Compra confirmada automáticamente (pago simulado)'
        }
      ];

      // 5) Escribir: solo las 20 claves exactas de isValidNewOrder + solo `variants` en products (isCustomerStockSale).
      const orderDoc = {
        id: input.orderId,
        code,
        userId: uid,
        customerName: (input.customerName || '').trim().slice(0, 120),
        customerEmail: email,
        items,
        productIds: ids,
        shippingAddress: cleanAddress(input.address),
        shippingMethod: input.shippingMethod,
        paymentMethod: input.paymentMethod,
        paymentSimulated: true as const,
        subtotalCents,
        shippingCents,
        totalCents,
        status: 'confirmado' as const,
        statusHistory: initialHistory,
        stockApplied: true as const,
        confirmedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const productWrites: OrderDiagContext['productWrites'] = [];
      for (const id of ids) {
        const p = raws.get(id)!;
        const originalVariants = p.variants as any[];
        const variants = originalVariants.map((v) => {
          const pvKey = `${id}|${v.id}`;
          if (!qtyByVariant.has(pvKey)) return v;
          const deduct = qtyByVariant.get(pvKey)!;
          const nextStock = Math.max(0, Math.round(Number(v.stock) - deduct));
          return clean({ ...v, stock: nextStock });
        });
        productWrites.push({ id, status: p.status, originalVariants, nextVariants: variants });
      }

      diag.orderDoc = orderDoc;
      diag.productWrites = productWrites;
      diag.phase = 'commit_order_and_stock';

      tx.set(orderRef(input.orderId), orderDoc);
      for (const pw of productWrites) {
        tx.update(productRef(pw.id), { variants: pw.nextVariants });
      }

      return { created: true, orderId: input.orderId, code, status: 'confirmado' as OrderStatus, subtotalCents, shippingCents, totalCents, items };
    });
  } catch (e: any) {
    if (runDiagOnDeny && e?.code === 'permission-denied') {
      try {
        await diagnosePermissionDenied(diag, e);
      } catch (diagErr) {
        console.error('[placeOrder:diag] Falló el diagnóstico aislado:', diagErr);
      }
    }
    throw e;
  }
};

/**
 * Confirma la compra y descuenta el stock en una transacción. Reintentar con el mismo orderId es seguro.
 * Ante compras simultáneas se reintenta hasta 3 veces con datos recién leídos.
 */
export const placeOrder = async (input: PlaceOrderInput): Promise<PlaceOrderResult> => {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await placeOrderOnce(input, attempt === 0);
    } catch (e: any) {
      if (e instanceof PlaceOrderError) throw e;
      console.error('[placeOrder] Error completo de Firebase al crear pedido:', {
        attempt: attempt + 1,
        code: e?.code,
        message: e?.message,
        name: e?.name,
        orderId: input.orderId,
        paymentMethod: input.paymentMethod,
        shippingMethod: input.shippingMethod,
        productIds: Array.from(new Set(input.lines.map((l) => l.productId))),
        error: e
      });
      last = e;
      if ((e?.code === 'permission-denied' || e?.code === 'aborted' || e?.code === 'failed-precondition') && attempt < 2) {
        await sleep(350 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
  throw last;
};

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------
/** Pedidos de una clienta (consulta filtrada por userId; se ordena en la app). */
export const subscribeMyOrders = (uid: string, onValue: (orders: Order[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    query(collection(db, ORDERS_COLLECTION), where('userId', '==', uid)),
    (snap) => onValue(snap.docs.map((d) => fromOrderDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

/** Todos los pedidos (solo administradoras). */
export const subscribeAllOrders = (onValue: (orders: Order[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    collection(db, ORDERS_COLLECTION),
    (snap) => onValue(snap.docs.map((d) => fromOrderDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

// ---------------------------------------------------------------------------
// Cancelación por la clienta (solo pedidos «pendiente» históricos; reglas sin cambios)
// ---------------------------------------------------------------------------
export const cancelMyOrder = async (orderId: string, uid: string, reason?: string): Promise<void> => {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef(orderId));
    if (!snap.exists()) throw new Error('No se encontró el pedido.');
    const o = snap.data();
    if (o.userId !== uid) throw new Error('Este pedido no pertenece a tu cuenta.');
    if (o.status === 'cancelado') return; // ya estaba cancelado (doble clic)
    if (o.status !== 'pendiente') {
      throw new Error('Este pedido ya está confirmado y no se puede cancelar desde aquí. Escríbenos para ayudarte.');
    }
    const note = reason?.trim().slice(0, 300);
    tx.update(orderRef(orderId), clean({
      status: 'cancelado',
      statusHistory: [...(o.statusHistory || []), clean({ status: 'cancelado', at: nowIso(), by: 'cliente', note: note || undefined })],
      cancelledBy: uid,
      cancelReason: note || undefined,
      updatedAt: serverTimestamp()
    }));
  });
};

// ---------------------------------------------------------------------------
// Acciones de la administradora
// (ya no existe la confirmación manual: el pedido nace «confirmado» con el stock descontado)
// ---------------------------------------------------------------------------
const adminEvent = (status: OrderStatus, note?: string): OrderStatusEvent =>
  clean({ status, at: nowIso(), by: 'administradora' as const, note: note?.trim() ? note.trim().slice(0, 300) : undefined });

/** Avanza a la siguiente etapa: Confirmado → Enviado → Entregado (reglas: solo esas transiciones). */
export const advanceOrder = async (
  orderId: string,
  adminUid: string,
  from: OrderStatus,
  opts: { trackingCode?: string; note?: string } = {}
): Promise<{ already: boolean }> => {
  const target = NEXT_STATUS[from];
  if (!target) throw new Error('Esta etapa no tiene un paso siguiente.');
  return runTransaction(db, async (tx) => {
    const os = await tx.get(orderRef(orderId));
    if (!os.exists()) throw new Error('No se encontró el pedido.');
    const raw = os.data();
    if (raw.status === target) return { already: true };
    if (raw.status !== from) throw new Error(`El pedido cambió de estado (ahora: ${STATUS_LABEL[raw.status as OrderStatus]}). Revisa la vista actualizada.`);
    tx.update(orderRef(orderId), clean({
      status: target,
      statusHistory: [...(raw.statusHistory || []), adminEvent(target, opts.note)],
      trackingCode: target === 'enviado' && opts.trackingCode?.trim() ? opts.trackingCode.trim().slice(0, 80) : undefined,
      deliveredAt: target === 'entregado' ? serverTimestamp() : undefined,
      updatedAt: serverTimestamp(),
      updatedBy: adminUid
    }));
    return { already: false };
  });
};

/**
 * Cancela un pedido ANTES del envío (portal, acceso reciente). En UNA transacción: cambia el estado a
 * «cancelado», marca stockApplied = false y devuelve el stock de cada línea. Repetir la solicitud responde
 * «ya estaba cancelado» y no devuelve nada otra vez. Si alguna línea no se puede devolver (producto o
 * variante borrados), no se cambia nada y se explica cuál. Después del envío se rechaza.
 */
export const cancelOrderAdmin = async (orderId: string, reason: string): Promise<{ already: boolean; restored: boolean; notes: string[] }> => {
  const me = auth.currentUser;
  if (!me) throw Object.assign(new Error('Inicia sesión.'), { code: 'unauthenticated' });
  const note = reason.trim().slice(0, 300);
  return runTransaction(db, async (tx) => {
    const os = await tx.get(orderRef(orderId));
    if (!os.exists()) throw new Error('No se encontró el pedido.');
    const o = os.data();
    if (o.status === 'cancelado') return { already: true, restored: false, notes: ['El pedido ya estaba cancelado.'] };
    if (!ADMIN_CANCELLABLE.includes(o.status)) {
      throw new Error('Un pedido enviado o entregado ya no se cancela desde aquí: gestiona la devolución con la clienta.');
    }
    const notes: string[] = [];
    let restored = false;
    const writes: Array<{ id: string; variants: any[] }> = [];
    if (o.stockApplied === true) {
      const items: OrderItem[] = Array.isArray(o.items) ? o.items : [];
      const back = new Map<string, number>();
      items.forEach((l) => back.set(`${l.productId}|${l.variantId}`, (back.get(`${l.productId}|${l.variantId}`) || 0) + l.quantity));
      const pids = Array.from(new Set(items.map((l) => l.productId)));
      const snaps = new Map<string, DocumentData | null>();
      for (const id of pids) {
        const ps = await tx.get(productRef(id));
        snaps.set(id, ps.exists() ? ps.data() : null);
      }
      const problems: string[] = [];
      for (const id of pids) {
        const p = snaps.get(id);
        const lines = items.filter((l) => l.productId === id);
        if (!p) {
          problems.push(`«${lines[0].productName}»: el producto ya no existe.`);
          continue;
        }
        const variants: any[] = Array.isArray(p.variants) ? p.variants : [];
        lines.forEach((l) => {
          if (!variants.some((v) => v.id === l.variantId)) problems.push(`«${l.productName}» (${l.colorName}, talla ${l.size}): la variante ya no existe.`);
        });
        writes.push({ id, variants: variants.map((v) => (back.has(`${id}|${v.id}`) ? { ...v, stock: (Number(v.stock) || 0) + back.get(`${id}|${v.id}`)! } : v)) });
      }
      if (problems.length) {
        throw new Error(
          'No se canceló el pedido: no se puede devolver el stock de todas sus líneas. ' +
          'Restaura en el catálogo el producto o la variante indicados y vuelve a intentarlo. No se cambió nada. ' +
          problems.join(' ')
        );
      }
      restored = true;
      notes.push('Stock devuelto al catálogo.');
    } else {
      notes.push('Este pedido no tenía stock descontado: no se devolvió nada.');
    }
    writes.forEach((w) => tx.update(productRef(w.id), { variants: w.variants, updatedAt: serverTimestamp(), updatedBy: me.uid }));
    tx.update(orderRef(orderId), clean({
      status: 'cancelado',
      statusHistory: [...(o.statusHistory || []), adminEvent('cancelado', note || undefined)],
      stockApplied: false,
      cancelledBy: me.uid,
      cancelReason: note || undefined,
      updatedAt: serverTimestamp(),
      updatedBy: me.uid
    }));
    return { already: false, restored, notes };
  });
};

// ---------------------------------------------------------------------------
// Seguimiento SIMULADO (la app de la clienta avanza su pedido pasado un tiempo)
// ---------------------------------------------------------------------------
const toMs = (v: any): number | null => {
  const iso = toIso(v);
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Hora (ms) en que el pedido debe pasar al estado siguiente, o null si ya no avanza solo. */
export const simulatedDueAt = (o: { status: OrderStatus; createdAt?: any; updatedAt?: any }): number | null => {
  if (o.status === 'confirmado') {
    const t = toMs(o.createdAt);
    return t === null ? null : t + SIM_SHIP_AFTER_MS;
  }
  if (o.status === 'enviado') {
    const t = toMs(o.updatedAt) ?? toMs(o.createdAt);
    return t === null ? null : t + SIM_DELIVER_AFTER_MS;
  }
  return null;
};

/** Hora estimada de entrega (ms) de un pedido recién confirmado. */
export const simulatedArrivalAt = (o: { createdAt?: string }): number | null => {
  const t = toMs(o.createdAt);
  return t === null ? null : t + SIM_SHIP_AFTER_MS + SIM_DELIVER_AFTER_MS;
};

/**
 * La clienta avanza SU pedido un paso si ya pasó el tiempo de la simulación (5000 ms por etapa).
 * Devuelve true si cambió.
 */
export const advanceMyOrderSimulated = async (orderId: string, uid: string): Promise<boolean> => {
  const result = await runTransaction<{ changed: false } | { changed: true; notice: ConfirmedOrderNotice }>(db, async (tx) => {
    const snap = await tx.get(orderRef(orderId));
    if (!snap.exists()) return { changed: false };
    const o = snap.data({ serverTimestamps: 'estimate' });
    if (o.userId !== uid) return { changed: false };
    if (o.status !== 'confirmado' && o.status !== 'enviado') return { changed: false };
    const due = simulatedDueAt({ status: o.status, createdAt: o.createdAt, updatedAt: o.updatedAt });
    if (due === null || Date.now() < due) return { changed: false };
    const target: 'enviado' | 'entregado' = o.status === 'confirmado' ? 'enviado' : 'entregado';
    tx.update(orderRef(orderId), clean({
      status: target,
      statusHistory: [...(o.statusHistory || []), clean({ status: target, at: nowIso(), by: 'sistema', note: 'Avance simulado de demostración' })],
      trackingCode: target === 'enviado' ? `MZ-TRK-${randomChars(8)}` : undefined,
      deliveredAt: target === 'entregado' ? serverTimestamp() : undefined,
      updatedAt: serverTimestamp()
    }));
    const order = fromOrderDoc(snap.id, o);
    const items = Array.isArray(order.items) ? order.items : [];
    return {
      changed: true,
      notice: {
        pedido: order.code,
        correo: order.customerEmail || auth.currentUser?.email || '',
        nombre: order.customerName || order.shippingAddress?.fullName || '',
        productos: items.map((l) => `${l.productName} (${l.colorName}, ${l.size}) x${l.quantity}`).join('; '),
        prendas: items.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0),
        total: (order.totalCents || 0) / 100,
        envio: SHIPPING_OPTIONS[order.shippingMethod]?.label || order.shippingMethod || '',
        pago: paymentLabel(order.paymentMethod || ''),
        estado: target === 'enviado' ? 'Enviado' : 'Entregado'
      }
    };
  });
  if (result.changed) {
    notifyOrderConfirmed(result.notice);
    return true;
  }
  return false;
};

/** Mensaje claro para errores de pedidos. */
export const describeOrderError = (err: any, who: 'cliente' | 'administradora'): string => {
  const code = String(err?.code || '').replace(/^functions\//, '');
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return who === 'administradora'
      ? 'Firestore rechazó la operación. Si tu acceso del portal está por vencer, pulsa «Renovar acceso» y vuelve a intentarlo. Si ya renovaste, confirma que las reglas nuevas de pedidos estén publicadas.'
      : 'No se pudo confirmar la compra: Firestore la rechazó. Vuelve a iniciar sesión e inténtalo de nuevo; tu carrito se conserva. Si continúa, avisa a MIRIZ.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo; tu carrito se conserva.';
  if (code === 'aborted' || code === 'failed-precondition') return 'Hubo compras simultáneas sobre los mismos productos. Vuelve a intentarlo; tu carrito se conserva.';
  return err?.message || 'No se pudo completar la operación.';
};
