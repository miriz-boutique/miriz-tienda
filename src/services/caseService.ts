/**
 * MIRIZ B0 · Casos de atención (archivo NUEVO): cambio, devolución, problema y consulta.
 * Colecciones: cases/{id}, cases/{id}/messages/m{n} y postSaleQuotas/{uid}.
 *
 * - Cambio y devolución (solicitud ORDINARIA): pedido propio entregado, dentro de RETURN_WINDOW_DAYS (7).
 *   Un caso por producto y pedido (ID {orderId}_{productId}).
 * - Problema: cualquier pedido propio y SIN bloqueo por plazo. SERVICE_WINDOW_DAYS (30) solo marca
 *   «fuera del plazo de atención» para que Administración lo evalúe.
 * - Ningún caso modifica pedidos ni stock: la solución se gestiona aparte.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  CASE_CLOSED_STATUSES,
  CASE_REASONS_BY_TYPE,
  CASE_SOLUTIONS_BY_TYPE,
  POST_SALE_LIMITS,
  RETURN_WINDOW_DAYS,
  SERVICE_WINDOW_DAYS
} from '../config/postSale';
import type { Order } from '../types';
import type { CaseAuthorRole, CaseDraft, CaseMessage, CaseStatus, SupportCase } from '../types/postSale';
import {
  DAY_MS,
  PostSaleError,
  WINDOW_RESET_MARGIN_MS,
  byNewest,
  clean,
  randomCode,
  toIso,
  toMs,
  ymd
} from './postSaleShared';

export const CASES_COLLECTION = 'cases';
export const QUOTAS_COLLECTION = 'postSaleQuotas';

const caseRef = (id: string) => doc(db, CASES_COLLECTION, id);
const messageRef = (caseId: string, n: number) => doc(db, CASES_COLLECTION, caseId, 'messages', `m${n}`);
const quotaRef = (uid: string) => doc(db, QUOTAS_COLLECTION, uid);

export const generateCaseCode = (d = new Date()) => `MZ-C-${ymd(d)}-${randomCode(6)}`;

export const fromCaseDoc = (id: string, d: DocumentData): SupportCase => ({
  id,
  code: d.code ?? '',
  userId: d.userId ?? '',
  customerName: d.customerName ?? '',
  customerEmail: d.customerEmail ?? '',
  type: d.type,
  orderId: d.orderId,
  orderCode: d.orderCode,
  productId: d.productId,
  productName: d.productName,
  lineIds: Array.isArray(d.lineIds) ? d.lineIds : undefined,
  reason: d.reason,
  description: d.description ?? '',
  requestedSolution: d.requestedSolution,
  status: d.status ?? 'recibido',
  photoCount: typeof d.photoCount === 'number' ? d.photoCount : 0,
  messageCount: typeof d.messageCount === 'number' ? d.messageCount : 0,
  createdAt: toIso(d.createdAt) ?? '',
  updatedAt: toIso(d.updatedAt) ?? '',
  lastMessageAt: toIso(d.lastMessageAt) ?? '',
  lastMessageBy: d.lastMessageBy ?? 'cliente',
  customerReadAt: toIso(d.customerReadAt),
  adminReadAt: toIso(d.adminReadAt),
  resolutionNote: d.resolutionNote,
  updatedBy: d.updatedBy,
  closedBy: d.closedBy
});

export const fromMessageDoc = (id: string, d: DocumentData): CaseMessage => ({
  id,
  authorRole: d.authorRole,
  authorUid: d.authorUid ?? '',
  text: d.text ?? '',
  photoCount: typeof d.photoCount === 'number' ? d.photoCount : 0,
  createdAt: toIso(d.createdAt) ?? ''
});

// ---------------------------------------------------------------------------
// Plazos (lo que ve la clienta; las reglas verifican el de 7 días con la hora del servidor)
// ---------------------------------------------------------------------------
export interface WindowInfo {
  /** El pedido tiene fecha de entrega. */
  delivered: boolean;
  /** Fecha límite en ISO (si hay entrega). */
  deadline?: string;
  /** Días que quedan (0 si venció el último día). */
  daysLeft?: number;
  within: boolean;
}

const windowFor = (order: Order, days: number, now = Date.now()): WindowInfo => {
  const deliveredMs = order.status === 'entregado' && order.deliveredAt ? Date.parse(order.deliveredAt) : NaN;
  if (Number.isNaN(deliveredMs)) return { delivered: false, within: false };
  const deadlineMs = deliveredMs + days * DAY_MS;
  return {
    delivered: true,
    deadline: new Date(deadlineMs).toISOString(),
    daysLeft: Math.max(0, Math.ceil((deadlineMs - now) / DAY_MS)),
    within: now <= deadlineMs
  };
};

/** Cambio o devolución ordinaria: entregado y dentro de 7 días. */
export const returnWindow = (order: Order, now = Date.now()) => windowFor(order, RETURN_WINDOW_DAYS, now);

/** Plazo de atención propuesto (30 días) para problemas. Solo informativo: no bloquea. */
export const serviceWindow = (order: Order, now = Date.now()) => windowFor(order, SERVICE_WINDOW_DAYS, now);

/** ¿El caso se registró después del plazo de atención? (para mostrarlo en el portal). */
export const isOutsideServiceWindow = (c: SupportCase, order?: Order): boolean => {
  if (c.type !== 'problema' || !order?.deliveredAt) return false;
  return Date.parse(c.createdAt) > Date.parse(order.deliveredAt) + SERVICE_WINDOW_DAYS * DAY_MS;
};

export const caseIdForReturn = (orderId: string, productId: string) => `${orderId}_${productId}`;

// ---------------------------------------------------------------------------
// Validación en la app
// ---------------------------------------------------------------------------
export const validateCaseDraft = (d: CaseDraft, order?: Order): string[] => {
  const L = POST_SALE_LIMITS.case;
  const errors: string[] = [];
  if (!CASE_REASONS_BY_TYPE[d.type]?.includes(d.reason)) errors.push('Elige un motivo válido.');
  if (!CASE_SOLUTIONS_BY_TYPE[d.type]?.includes(d.requestedSolution)) errors.push('Elige la solución que solicitas.');
  const desc = d.description.trim();
  if (desc.length < L.descriptionMin) errors.push(`Cuéntanos qué ocurrió (mínimo ${L.descriptionMin} caracteres).`);
  if (desc.length > L.descriptionMax) errors.push(`La descripción admite hasta ${L.descriptionMax} caracteres.`);
  if ((d.lineIds?.length || 0) > L.maxLines) errors.push('Demasiadas líneas seleccionadas.');

  if (d.type === 'cambio' || d.type === 'devolucion') {
    if (!order || !d.productId) errors.push('Selecciona el pedido y el producto.');
    else {
      if (!order.productIds.includes(d.productId)) errors.push('El producto no pertenece a este pedido.');
      const w = returnWindow(order);
      if (!w.delivered) errors.push('Los cambios y devoluciones se solicitan cuando el pedido figura como «Entregado».');
      else if (!w.within) {
        errors.push(
          `El plazo de ${RETURN_WINDOW_DAYS} días para cambios y devoluciones ordinarias venció. ` +
          'Si el producto llegó dañado o con defectos, repórtalo como «Problema con mi pedido».'
        );
      }
    }
  }
  if (d.type === 'problema' && !order) errors.push('Selecciona el pedido.');
  if (d.productId && order && !order.productIds.includes(d.productId)) errors.push('El producto no pertenece a este pedido.');
  if (d.type === 'consulta' && d.productId && !order) errors.push('Para consultar por un producto, selecciona el pedido.');
  return [...new Set(errors)];
};

// ---------------------------------------------------------------------------
// Crear un caso (con el cupo de la cuenta en la misma transacción)
// ---------------------------------------------------------------------------
export interface CreateCaseInput {
  uid: string;
  customerName: string;
  customerEmail: string;
  draft: CaseDraft;
  /** Obligatorio para cambio, devolución y problema; opcional para consulta. */
  order?: Order;
}

export const createCase = async (input: CreateCaseInput): Promise<{ id: string; code: string }> => {
  const { uid, draft, order } = input;
  const errors = validateCaseDraft(draft, order);
  if (errors.length) throw new PostSaleError(errors[0]);

  const isReturn = draft.type === 'cambio' || draft.type === 'devolucion';
  const id = isReturn ? caseIdForReturn(order!.id, draft.productId!) : doc(collection(db, CASES_COLLECTION)).id;
  const code = generateCaseCode();

  const data = clean({
    code,
    userId: uid,
    customerName: input.customerName.trim().slice(0, 120),
    customerEmail: input.customerEmail.trim().slice(0, 200),
    type: draft.type,
    orderId: order?.id,
    orderCode: order?.code,
    productId: draft.productId,
    productName: draft.productName?.trim().slice(0, 120) || undefined,
    lineIds: draft.lineIds?.length ? draft.lineIds.slice(0, POST_SALE_LIMITS.case.maxLines) : undefined,
    reason: draft.reason,
    description: draft.description.trim(),
    requestedSolution: draft.requestedSolution,
    status: 'recibido',
    photoCount: 0,
    messageCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessageAt: serverTimestamp(),
    lastMessageBy: 'cliente'
  });

  await runTransaction(db, async (tx) => {
    const existing = await tx.get(caseRef(id));
    if (existing.exists()) {
      const prev = existing.data();
      throw new PostSaleError(`Ya registraste una solicitud para este producto en este pedido (caso ${prev.code || id}). Puedes seguirla en «Mis casos».`);
    }
    const quota = await tx.get(quotaRef(uid));
    if (!quota.exists()) {
      tx.set(quotaRef(uid), { windowStart: serverTimestamp(), casesInWindow: 1, lastCaseId: id });
    } else {
      const q = quota.data();
      const startMs = toMs(q.windowStart) ?? 0;
      const expired = Date.now() - startMs > DAY_MS + WINDOW_RESET_MARGIN_MS;
      if (expired) {
        tx.set(quotaRef(uid), { windowStart: serverTimestamp(), casesInWindow: 1, lastCaseId: id });
      } else if ((q.casesInWindow ?? 0) >= POST_SALE_LIMITS.casesPerWindow) {
        throw new PostSaleError('Registraste varios casos en las últimas 24 horas. Escríbenos en uno de tus casos abiertos o inténtalo más tarde.');
      } else {
        tx.update(quotaRef(uid), { casesInWindow: (q.casesInWindow ?? 0) + 1, lastCaseId: id });
      }
    }
    tx.set(caseRef(id), data);
  });
  return { id, code };
};

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------
export const subscribeMyCases = (uid: string, onValue: (cases: SupportCase[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    query(collection(db, CASES_COLLECTION), where('userId', '==', uid)),
    (snap) => onValue(snap.docs.map((d) => fromCaseDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

export const subscribeAllCases = (onValue: (cases: SupportCase[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    collection(db, CASES_COLLECTION),
    (snap) => onValue(snap.docs.map((d) => fromCaseDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNewest)),
    onError
  );

export const subscribeCaseMessages = (
  caseId: string,
  onValue: (messages: CaseMessage[]) => void,
  onError: (e: unknown) => void
): Unsubscribe =>
  onSnapshot(
    collection(db, CASES_COLLECTION, caseId, 'messages'),
    (snap) =>
      onValue(
        snap.docs
          .map((d) => fromMessageDoc(d.id, d.data({ serverTimestamps: 'estimate' })))
          .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))
      ),
    onError
  );

// ---------------------------------------------------------------------------
// Mensajes (clienta o atención) · el mensaje y el contador del caso se escriben juntos
// ---------------------------------------------------------------------------
export interface SendMessageInput {
  caseId: string;
  uid: string;
  role: CaseAuthorRole;
  text: string;
  /** Solo atención: cambiar el estado junto con el mensaje (por ejemplo «esperando_clienta»). */
  newStatus?: CaseStatus;
}

export const sendCaseMessage = async (input: SendMessageInput): Promise<void> => {
  const text = input.text.trim();
  if (!text) throw new PostSaleError('Escribe un mensaje.');
  if (text.length > POST_SALE_LIMITS.message.textMax) throw new PostSaleError(`El mensaje admite hasta ${POST_SALE_LIMITS.message.textMax} caracteres.`);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(caseRef(input.caseId));
    if (!snap.exists()) throw new PostSaleError('No se encontró el caso.');
    const c = snap.data();
    if (input.role === 'cliente' && CASE_CLOSED_STATUSES.includes(c.status)) {
      throw new PostSaleError('Este caso está cerrado. Si necesitas algo más, registra un caso nuevo.');
    }
    const n = (typeof c.messageCount === 'number' ? c.messageCount : 0) + 1;
    if (n > POST_SALE_LIMITS.message.maxPerCase) throw new PostSaleError('Este caso alcanzó el máximo de mensajes. Registra un caso nuevo.');
    tx.set(messageRef(input.caseId, n), {
      authorRole: input.role,
      authorUid: input.uid,
      text,
      photoCount: 0,
      createdAt: serverTimestamp()
    });
    const update: Record<string, unknown> = {
      messageCount: n,
      lastMessageAt: serverTimestamp(),
      lastMessageBy: input.role,
      updatedAt: serverTimestamp()
    };
    if (input.role === 'cliente') {
      if (c.status === 'esperando_clienta') update.status = 'en_revision';
    } else {
      update.updatedBy = input.uid;
      if (input.newStatus) update.status = input.newStatus;
    }
    tx.update(caseRef(input.caseId), update);
  });
};

/** Marca el caso como leído (para los indicadores de «nuevo mensaje»). */
export const markCaseRead = (caseId: string, role: CaseAuthorRole) =>
  updateDoc(caseRef(caseId), role === 'cliente' ? { customerReadAt: serverTimestamp() } : { adminReadAt: serverTimestamp() });

/** ¿Hay mensajes que la persona aún no leyó? */
export const hasUnread = (c: SupportCase, role: CaseAuthorRole): boolean => {
  if (c.lastMessageBy === role || c.messageCount === 0) return false;
  const readAt = role === 'cliente' ? c.customerReadAt : c.adminReadAt;
  return !readAt || readAt < c.lastMessageAt;
};

/** La clienta cierra su caso (por ejemplo, si ya se resolvió). */
export const closeMyCase = (caseId: string, uid: string) =>
  updateDoc(caseRef(caseId), { status: 'cerrado', closedBy: uid, updatedAt: serverTimestamp() });

/** Atención: cambia el estado y/o la nota de resolución (no toca pedidos ni stock). */
export const updateCaseAdmin = (caseId: string, adminUid: string, changes: { status?: CaseStatus; resolutionNote?: string }) =>
  updateDoc(
    caseRef(caseId),
    clean({
      status: changes.status,
      resolutionNote: changes.resolutionNote !== undefined ? changes.resolutionNote.trim().slice(0, POST_SALE_LIMITS.case.resolutionNoteMax) : undefined,
      updatedAt: serverTimestamp(),
      updatedBy: adminUid
    })
  );
