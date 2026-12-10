/**
 * MIRIZ B0 · Reseñas verificadas (archivo NUEVO). Colección reviews/{uid}_{productId}.
 *
 * - Una reseña por clienta y producto, respaldada por un pedido PROPIO y ENTREGADO (lo verifican las reglas).
 * - Crear o editar deja la reseña «pendiente»: solo se ve en la tienda cuando una administradora la publica.
 * - B0 no tiene interfaz: B1 usará estas funciones en Mis pedidos, la ficha, Reseñas y el portal.
 */
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type DocumentData,
  type Unsubscribe
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { POST_SALE_LIMITS } from '../config/postSale';
import type { Order } from '../types';
import type { ProductReview, ReviewDraft, ReviewSummary, ReviewableItem } from '../types/postSale';
import { PostSaleError, byNewest, clean, toIso } from './postSaleShared';

export const REVIEWS_COLLECTION = 'reviews';

export const reviewIdFor = (uid: string, productId: string) => `${uid}_${productId}`;
const reviewRef = (id: string) => doc(db, REVIEWS_COLLECTION, id);

export const fromReviewDoc = (id: string, d: DocumentData): ProductReview => {
  const photos = Array.isArray(d.photos)
    ? d.photos
        .filter((x): x is string => typeof x === 'string' && x.length > 0)
        .slice(0, POST_SALE_LIMITS.review.maxPhotos)
    : [];
  return {
    id,
    userId: d.userId ?? '',
    orderId: d.orderId ?? '',
    productId: d.productId ?? '',
    productName: d.productName ?? '',
    colorName: d.colorName ?? '',
    size: d.size ?? '',
    authorName: d.authorName ?? '',
    rating: typeof d.rating === 'number' ? d.rating : 0,
    comment: d.comment ?? '',
    photoCount: typeof d.photoCount === 'number' ? d.photoCount : photos.length,
    photos,
    status: d.status ?? 'pendiente',
    editCount: typeof d.editCount === 'number' ? d.editCount : 0,
    createdAt: toIso(d.createdAt) ?? '',
    updatedAt: toIso(d.updatedAt) ?? '',
    moderationNote: d.moderationNote,
    moderatedAt: toIso(d.moderatedAt),
    moderatedBy: d.moderatedBy
  };
};

/** «Ana María Rojas» → «Ana R.» (lo que se muestra al público). */
export const abbreviateName = (fullName: string): string => {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Clienta MIRIZ';
  const first = parts[0].slice(0, 30);
  const last = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : '';
  return `${first}${last}`.slice(0, POST_SALE_LIMITS.review.authorMax);
};

/**
 * Productos que la clienta puede reseñar: los de sus pedidos ENTREGADOS, uno por producto
 * (el pedido entregado más reciente). Se calcula con la lista que ya carga Mis pedidos: no hace lecturas extra.
 */
export const getReviewableItems = (orders: Order[]): ReviewableItem[] => {
  const byProduct = new Map<string, ReviewableItem>();
  orders
    .filter((o) => o.status === 'entregado')
    .sort((a, b) => (b.deliveredAt || b.createdAt || '').localeCompare(a.deliveredAt || a.createdAt || ''))
    .forEach((o) => {
      o.items.forEach((l) => {
        if (byProduct.has(l.productId)) return;
        byProduct.set(l.productId, {
          productId: l.productId,
          productName: l.productName,
          productImage: l.productImage,
          colorName: l.colorName,
          size: l.size,
          orderId: o.id,
          orderCode: o.code,
          deliveredAt: o.deliveredAt
        });
      });
    });
  return [...byProduct.values()];
};

/** Validación en la app (las reglas repiten lo esencial). */
export const validateReviewDraft = (d: ReviewDraft): string[] => {
  const L = POST_SALE_LIMITS.review;
  const errors: string[] = [];
  if (!Number.isInteger(d.rating) || d.rating < 1 || d.rating > 5) errors.push('Elige una calificación de 1 a 5 estrellas.');
  const comment = d.comment.trim();
  if (comment.length < L.commentMin) errors.push(`Escribe al menos ${L.commentMin} caracteres en tu comentario.`);
  if (comment.length > L.commentMax) errors.push(`El comentario admite hasta ${L.commentMax} caracteres.`);
  if (!d.authorName.trim()) errors.push('Falta el nombre que se mostrará.');
  if (!d.orderId || !d.productId) errors.push('No se encontró el pedido entregado de este producto.');
  if (d.photos !== undefined) {
    if (!Array.isArray(d.photos) || d.photos.length > L.maxPhotos) {
      errors.push(`Puedes adjuntar como máximo ${L.maxPhotos} fotos por reseña.`);
    } else if (
      d.photos.some(
        (p) => typeof p !== 'string' || !p.startsWith('data:image/') || p.length > L.maxPhotoDataUrlLength
      )
    ) {
      errors.push('Una de las fotos supera el tamaño permitido. Prueba con otra imagen.');
    }
  }
  return errors;
};

/**
 * Crea la reseña o, si ya existe, la edita. En ambos casos queda «pendiente» de moderación.
 * Devuelve `created: false` cuando fue una edición.
 */
export const submitReview = async (uid: string, draft: ReviewDraft): Promise<{ id: string; created: boolean }> => {
  const errors = validateReviewDraft(draft);
  if (errors.length) throw new PostSaleError(errors[0]);
  const id = reviewIdFor(uid, draft.productId);
  const photos = Array.isArray(draft.photos)
    ? draft.photos
        .filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
        .slice(0, POST_SALE_LIMITS.review.maxPhotos)
    : [];
  const content = {
    orderId: draft.orderId,
    productName: draft.productName.trim().slice(0, 120),
    colorName: draft.colorName.trim().slice(0, 40),
    size: draft.size.trim().slice(0, 10),
    authorName: draft.authorName.trim().slice(0, POST_SALE_LIMITS.review.authorMax),
    rating: Math.round(draft.rating),
    comment: draft.comment.trim(),
    photos,
    photoCount: photos.length,
    status: 'pendiente' as const,
    updatedAt: serverTimestamp()
  };
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(reviewRef(id));
    if (!snap.exists()) {
      tx.set(reviewRef(id), clean({
        ...content,
        userId: uid,
        productId: draft.productId,
        editCount: 0,
        createdAt: serverTimestamp()
      }));
      return { id, created: true };
    }
    const prev = snap.data();
    const editCount = (typeof prev.editCount === 'number' ? prev.editCount : 0) + 1;
    if (editCount > POST_SALE_LIMITS.review.maxEdits) {
      throw new PostSaleError('Alcanzaste el máximo de ediciones de esta reseña.');
    }
    tx.update(reviewRef(id), clean({ ...content, editCount }));
    return { id, created: false };
  });
};

/** La clienta retira su reseña. */
export const deleteMyReview = (uid: string, productId: string) => deleteDoc(reviewRef(reviewIdFor(uid, productId)));

/** Reseñas de la clienta (todas sus versiones y estados). */
export const subscribeMyReviews = (
  uid: string,
  onValue: (reviews: ProductReview[]) => void,
  onError: (e: unknown) => void
): Unsubscribe =>
  onSnapshot(
    query(collection(db, REVIEWS_COLLECTION), where('userId', '==', uid)),
    (snap) => onValue(snap.docs.map((d) => fromReviewDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

/**
 * Reseñas PUBLICADAS (para la ficha de un producto o para la página Reseñas).
 * Solo filtros de igualdad: no requiere índices compuestos. El orden se hace en la app.
 */
export const fetchPublishedReviews = async (productId?: string): Promise<ProductReview[]> => {
  const filters = [where('status', '==', 'publicado')];
  if (productId) filters.push(where('productId', '==', productId));
  const snap = await getDocs(query(collection(db, REVIEWS_COLLECTION), ...filters));
  return snap.docs.map((d) => fromReviewDoc(d.id, d.data())).sort(byNewest);
};

export const summarizeReviews = (reviews: ProductReview[]): ReviewSummary => {
  const distribution: ReviewSummary['distribution'] = [0, 0, 0, 0, 0];
  let total = 0;
  reviews.forEach((r) => {
    if (r.rating >= 1 && r.rating <= 5) {
      distribution[r.rating - 1]++;
      total += r.rating;
    }
  });
  const count = distribution.reduce((a, b) => a + b, 0);
  return { count, average: count ? Math.round((total / count) * 10) / 10 : 0, distribution };
};

// ---------------------------------------------------------------------------
// Portal (administradoras)
// ---------------------------------------------------------------------------
export const subscribeAllReviews = (onValue: (reviews: ProductReview[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    collection(db, REVIEWS_COLLECTION),
    (snap) => onValue(snap.docs.map((d) => fromReviewDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

/**
 * Publica o rechaza. `seenUpdatedAt` es la versión que la administradora leyó: si la clienta editó
 * la reseña mientras tanto, no se modera a ciegas.
 */
export const moderateReview = async (
  reviewId: string,
  adminUid: string,
  decision: 'publicado' | 'rechazado',
  note: string,
  seenUpdatedAt: string
): Promise<void> => {
  const trimmed = note.trim().slice(0, POST_SALE_LIMITS.review.moderationNoteMax);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reviewRef(reviewId));
    if (!snap.exists()) throw new PostSaleError('La reseña ya no existe (la clienta la retiró).');
    const current = fromReviewDoc(snap.id, snap.data());
    if (current.updatedAt !== seenUpdatedAt) {
      throw new PostSaleError('La clienta editó esta reseña. Revisa la versión nueva antes de moderarla.');
    }
    tx.update(reviewRef(reviewId), {
      status: decision,
      moderationNote: trimmed ? trimmed : deleteField(),
      moderatedAt: serverTimestamp(),
      moderatedBy: adminUid
    });
  });
};
