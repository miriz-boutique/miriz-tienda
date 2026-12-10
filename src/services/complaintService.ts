/**
 * MIRIZ B0 · Libro de Reclamaciones REFERENCIAL (archivo NUEVO). Demostración académica:
 * NO es un Libro de Reclamaciones oficial ni genera constancias con validez legal.
 *
 * - Se registra sin iniciar sesión. Si hay sesión, se guarda el uid para que la autora lo vea en Mi cuenta.
 * - Número correlativo de DEMOSTRACIÓN (settings/complaintBook), mostrado como DEMO-LR-AAAA-000001.
 * - Tope global de registros por 24 h (las reglas no pueden identificar a quien escribe sin cuenta).
 * - Nadie más puede leer los registros: la constancia se arma en pantalla con lo que se envió.
 * - No pide documentos de identidad. No se envían correos (no hay backend).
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
  COMPLAINT_RESPONSE_BUSINESS_DAYS,
  POST_SALE_LIMITS,
  addBusinessDays,
  formatComplaintCode
} from '../config/postSale';
import type { ComplaintDraft, ComplaintEntry, ComplaintReceipt, ComplaintStatus } from '../types/postSale';
import { DAY_MS, PostSaleError, WINDOW_RESET_MARGIN_MS, byNewest, clean, toIso, toMs } from './postSaleShared';

export const COMPLAINTS_COLLECTION = 'complaints';
const bookRef = () => doc(db, 'settings', 'complaintBook');
const complaintRef = (n: number) => doc(db, COMPLAINTS_COLLECTION, String(n));

const EMAIL_RE = /^[^@\s]+@[^@\s]+[.][^@\s]+$/;
const PHONE_RE = /^[0-9+ ]{6,20}$/;
const ORDER_CODE_RE = /^MZ-[0-9]{8}-[A-Z0-9]{6}$/;

export const fromComplaintDoc = (id: string, d: DocumentData): ComplaintEntry => ({
  id,
  number: d.number,
  kind: d.kind,
  consumer: d.consumer ?? { fullName: '', email: '', phone: '' },
  item: d.item ?? { kind: 'producto', description: '' },
  detail: d.detail ?? '',
  consumerRequest: d.consumerRequest ?? '',
  isDemo: true,
  acknowledgedDemo: true,
  userId: d.userId,
  status: d.status ?? 'registrado',
  createdAt: toIso(d.createdAt) ?? '',
  response: d.response,
  respondedAt: toIso(d.respondedAt),
  respondedBy: d.respondedBy,
  internalNote: d.internalNote,
  updatedAt: toIso(d.updatedAt),
  updatedBy: d.updatedBy
});

export const complaintDisplayCode = (c: Pick<ComplaintEntry, 'number' | 'createdAt'>) =>
  formatComplaintCode(c.number, c.createdAt ? new Date(c.createdAt).getFullYear() : new Date().getFullYear());

/** Fecha aproximada de respuesta: 15 días hábiles desde el registro, sin feriados. */
export const complaintDueDate = (createdAtIso: string) => addBusinessDays(createdAtIso, COMPLAINT_RESPONSE_BUSINESS_DAYS);

export const validateComplaintDraft = (d: ComplaintDraft): string[] => {
  const L = POST_SALE_LIMITS.complaint;
  const e: string[] = [];
  if (!d.acknowledgedDemo) e.push('Confirma que entiendes que es una demostración académica.');
  if (d.kind !== 'reclamo' && d.kind !== 'queja') e.push('Indica si es un reclamo o una queja.');
  const name = d.consumer.fullName.trim();
  if (name.length < 2 || name.length > L.nameMax) e.push('Escribe un nombre (de prueba).');
  const email = d.consumer.email.trim();
  if (!EMAIL_RE.test(email) || email.length > L.emailMax) e.push('Escribe un correo con formato válido (de prueba).');
  if (!PHONE_RE.test(d.consumer.phone.trim())) e.push('Escribe un teléfono de 6 a 20 dígitos (de prueba).');
  if ((d.consumer.addressLine?.trim().length || 0) > L.addressMax) e.push('La dirección es demasiado larga.');
  const itemDesc = d.item.description.trim();
  if (itemDesc.length < 2 || itemDesc.length > L.itemMax) e.push('Describe el producto o servicio.');
  if (d.item.orderCode && !ORDER_CODE_RE.test(d.item.orderCode.trim().toUpperCase())) e.push('El número de pedido debe tener el formato MZ-AAAAMMDD-XXXXXX.');
  if (d.item.amountCents !== undefined && (!Number.isInteger(d.item.amountCents) || d.item.amountCents < 0)) e.push('El monto no es válido.');
  const detail = d.detail.trim();
  if (detail.length < L.detailMin || detail.length > L.detailMax) e.push(`Describe lo ocurrido (${L.detailMin} a ${L.detailMax} caracteres).`);
  const req = d.consumerRequest.trim();
  if (req.length < L.requestMin || req.length > L.requestMax) e.push(`Indica la solución que solicitas (${L.requestMin} a ${L.requestMax} caracteres).`);
  return e;
};

/**
 * Registra la hoja referencial y devuelve los datos de la constancia de demostración.
 * El correlativo avanza en la misma transacción (las reglas lo verifican).
 */
export const submitComplaint = async (draft: ComplaintDraft, uid?: string | null): Promise<ComplaintReceipt> => {
  const errors = validateComplaintDraft(draft);
  if (errors.length) throw new PostSaleError(errors[0]);
  const L = POST_SALE_LIMITS.complaint;

  const entry = clean({
    kind: draft.kind,
    consumer: {
      fullName: draft.consumer.fullName.trim(),
      email: draft.consumer.email.trim(),
      phone: draft.consumer.phone.trim(),
      addressLine: draft.consumer.addressLine?.trim() || undefined
    },
    item: {
      kind: draft.item.kind,
      description: draft.item.description.trim(),
      amountCents: draft.item.amountCents,
      orderCode: draft.item.orderCode?.trim().toUpperCase() || undefined
    },
    detail: draft.detail.trim(),
    consumerRequest: draft.consumerRequest.trim(),
    isDemo: true as const,
    acknowledgedDemo: true as const,
    userId: uid || undefined
  });

  const number = await runTransaction(db, async (tx) => {
    const book = await tx.get(bookRef());
    let n: number;
    if (!book.exists()) {
      n = 1;
      tx.set(bookRef(), { last: 1, windowStart: serverTimestamp(), countInWindow: 1 });
    } else {
      const b = book.data();
      n = (typeof b.last === 'number' ? b.last : 0) + 1;
      const startMs = toMs(b.windowStart) ?? 0;
      const expired = Date.now() - startMs > DAY_MS + WINDOW_RESET_MARGIN_MS;
      if (expired) {
        tx.set(bookRef(), { last: n, windowStart: serverTimestamp(), countInWindow: 1 });
      } else if ((b.countInWindow ?? 0) >= L.perWindowGlobal) {
        throw new PostSaleError('El libro referencial alcanzó su límite diario de registros de demostración. Inténtalo mañana.');
      } else {
        tx.update(bookRef(), { last: n, countInWindow: (b.countInWindow ?? 0) + 1 });
      }
    }
    tx.set(complaintRef(n), { ...entry, number: n, status: 'registrado', createdAt: serverTimestamp() });
    return n;
  });

  const registeredAt = new Date().toISOString();
  return {
    number,
    displayCode: formatComplaintCode(number, new Date().getFullYear()),
    registeredAt,
    approxDueDate: complaintDueDate(registeredAt),
    entry
  };
};

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------
const byNumberDesc = (a: ComplaintEntry, b: ComplaintEntry) => (b.number || 0) - (a.number || 0) || byNewest(a, b);

/** Portal: todos los registros. */
export const subscribeAllComplaints = (onValue: (list: ComplaintEntry[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    collection(db, COMPLAINTS_COLLECTION),
    (snap) => onValue(snap.docs.map((d) => fromComplaintDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNumberDesc)),
    onError
  );

/** Mi cuenta: los que registró con sesión iniciada. */
export const subscribeMyComplaints = (uid: string, onValue: (list: ComplaintEntry[]) => void, onError: (e: unknown) => void): Unsubscribe =>
  onSnapshot(
    query(collection(db, COMPLAINTS_COLLECTION), where('userId', '==', uid)),
    (snap) => onValue(snap.docs.map((d) => fromComplaintDoc(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(byNumberDesc)),
    onError
  );

/**
 * Portal: estado, respuesta y nota interna (la hoja de la consumidora no se modifica).
 * Recibe el registro tal como se ve en pantalla: la respuesta solo se reescribe (con nueva fecha) si cambió.
 */
export const updateComplaintAdmin = (
  current: ComplaintEntry,
  adminUid: string,
  changes: { status: ComplaintStatus; response?: string; internalNote?: string }
) => {
  const L = POST_SALE_LIMITS.complaint;
  const response = changes.response?.trim();
  const responseChanged = response !== undefined && response !== (current.response ?? '');
  if (changes.status === 'respondido' && !(responseChanged ? response : current.response)) {
    return Promise.reject(new PostSaleError('Escribe la respuesta antes de marcarlo como respondido.'));
  }
  if (responseChanged && (response!.length < L.responseMin || response!.length > L.responseMax)) {
    return Promise.reject(new PostSaleError(`La respuesta debe tener entre ${L.responseMin} y ${L.responseMax} caracteres.`));
  }
  return updateDoc(
    doc(db, COMPLAINTS_COLLECTION, current.id),
    clean({
      status: changes.status,
      ...(responseChanged ? { response, respondedAt: serverTimestamp(), respondedBy: adminUid } : {}),
      internalNote: changes.internalNote !== undefined ? changes.internalNote.trim().slice(0, L.internalNoteMax) : undefined,
      updatedAt: serverTimestamp(),
      updatedBy: adminUid
    })
  );
};
