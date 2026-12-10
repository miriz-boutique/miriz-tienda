// MIRIZ M1.1 · Medidas personales: fuente única avatarMeasurements/{uid} (versión 2).
//
// Reglas de este servicio (aprobadas por el equipo):
//  • Leer NUNCA escribe. La única escritura es saveMyMeasurements, cuando la clienta pulsa Guardar o Confirmar.
//  • No se borra ningún documento. Los registros antiguos avatar_… quedan intactos.
//  • Sin consultas sobre avatarMeasurements (las reglas M1.0 las prohíben): se lee un documento a la vez,
//    {uid} y el registro de cada avatar propio.
//  • Nunca se guarda 0, un valor fuera de rango ni un valor de ejemplo sin confirmar.
//  • En la primera confirmación, los datos antiguos de {uid} se copian completos en legacyV1.
//  • armLengthCm (legado) no se pide ni se toca: se conserva.
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { getUserAvatars } from './avatarService';
import type { BodyMeasurements } from '../types/index';
import {
  MEASUREMENT_FIELDS,
  MAIN_MEASUREMENT_KEYS,
  LEGACY_EXAMPLE_VALUES,
  MEASUREMENTS_SCHEMA_VERSION,
  PREFERRED_SIZE_MAX_LENGTH,
  type BodyMeasurementKey
} from '../config/measurements';

export const MEASUREMENTS_COLLECTION = 'avatarMeasurements';

export type MeasurementField = BodyMeasurementKey | 'preferredSize';
export const ALL_MEASUREMENT_FIELDS: MeasurementField[] = [...MEASUREMENT_FIELDS.map((f) => f.key), 'preferredSize'];

export type MeasurementsUpdatedFrom = 'mi-cuenta' | 'personalizador' | 'probador';

/** Un registro de medidas anterior a M1.1, ya normalizado (solo en memoria). */
export interface LegacyMeasurementRecord {
  /** ID del documento: el uid (registro de «Mi cuenta») o avatar_… (registro de un avatar). */
  id: string;
  origin: 'mi-cuenta' | 'avatar';
  /** «Mi cuenta» o «Avatar "Mi Silueta 13 oct."». */
  originLabel: string;
  values: BodyMeasurements;
  updatedAtMs: number | null;
  /** Las 4 medidas principales coinciden con los valores de ejemplo de la versión anterior. */
  isExample: boolean;
  /** Campos que coinciden con un valor de ejemplo antiguo: se pide a la clienta que los revise. */
  doubtful: MeasurementField[];
}

// ---------------------------------------------------------------------------------------------
// Normalización (funciones puras)
// ---------------------------------------------------------------------------------------------

/** Convierte 66 · "66" · "66,5" · " 66.5 " en número. Cualquier otra cosa → undefined. */
export function parseMeasurementNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const t = v.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Valida una medida según la configuración. Devuelve el número redondeado a 1 decimal o undefined. */
export function validMeasurement(key: BodyMeasurementKey, v: unknown): number | undefined {
  const cfg = MEASUREMENT_FIELDS.find((f) => f.key === key)!;
  const n = parseMeasurementNumber(v);
  if (n === undefined || n <= 0) return undefined;
  const r = round1(n);
  return r >= cfg.min && r <= cfg.max ? r : undefined;
}

export function validPreferredSize(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toUpperCase();
  return t.length >= 1 && t.length <= PREFERRED_SIZE_MAX_LENGTH ? t : undefined;
}

/** Normaliza cualquier documento (antiguo o nuevo): 0, vacío, texto o fuera de rango → «sin registrar». */
export function normalizeMeasurements(raw: Record<string, unknown> | null | undefined): BodyMeasurements {
  const out: BodyMeasurements = {};
  if (!raw) return out;
  for (const f of MEASUREMENT_FIELDS) {
    const v = validMeasurement(f.key, raw[f.key]);
    if (v !== undefined) out[f.key] = v;
  }
  const size = validPreferredSize(raw.preferredSize);
  if (size !== undefined) out.preferredSize = size;
  return out;
}

export const countMainMeasurements = (m: BodyMeasurements) => MAIN_MEASUREMENT_KEYS.filter((k) => m[k] !== undefined).length;
export const hasAnyMeasurement = (m: BodyMeasurements) => ALL_MEASUREMENT_FIELDS.some((k) => m[k] !== undefined);
export const sameMeasurements = (a: BodyMeasurements, b: BodyMeasurements) => ALL_MEASUREMENT_FIELDS.every((k) => a[k] === b[k]);

/** Las 4 medidas principales coinciden exactamente con los valores de ejemplo de la versión anterior. */
export function isLegacyExample(m: BodyMeasurements): boolean {
  return MAIN_MEASUREMENT_KEYS.every((k) => m[k] === LEGACY_EXAMPLE_VALUES[k]);
}

/** Campos de un registro antiguo que coinciden con su valor de ejemplo. */
export function legacyDoubtfulFields(m: BodyMeasurements): MeasurementField[] {
  return ALL_MEASUREMENT_FIELDS.filter((k) => m[k] !== undefined && m[k] === (LEGACY_EXAMPLE_VALUES as Record<string, unknown>)[k]);
}

/** Fecha guardada (Timestamp de Firestore, texto ISO o número) → milisegundos. */
export function toMillis(v: unknown): number | null {
  if (v && typeof v === 'object' && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    const n = (v as { toMillis: () => number }).toMillis();
    return Number.isFinite(n) ? n : null;
  }
  if (typeof v === 'string') { const n = Date.parse(v); return Number.isFinite(n) ? n : null; }
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return null;
}

export const isConfirmedDoc = (data: Record<string, unknown> | null | undefined) =>
  !!data && data.schemaVersion === MEASUREMENTS_SCHEMA_VERSION;

/** Arma un registro antiguo normalizado. Devuelve null si no tiene ninguna medida utilizable. */
export function toLegacyRecord(
  id: string,
  origin: 'mi-cuenta' | 'avatar',
  originLabel: string,
  raw: Record<string, unknown> | null
): LegacyMeasurementRecord | null {
  if (!raw) return null;
  const values = normalizeMeasurements(raw);
  if (!hasAnyMeasurement(values)) return null;
  return { id, origin, originLabel, values, updatedAtMs: toMillis(raw.updatedAt), isExample: isLegacyExample(values), doubtful: legacyDoubtfulFields(values) };
}

export type LegacyReview =
  | { kind: 'none' }
  | {
      kind: 'single' | 'example' | 'conflict';
      /** Un registro por cada juego de valores distinto, del más reciente al más antiguo. */
      records: LegacyMeasurementRecord[];
      /** Todos los documentos revisados (incluidos los repetidos), para confirmedFrom. */
      sourceIds: string[];
      mostRecentId: string | null;
    };

/** Agrupa los registros antiguos: iguales → uno solo; distintos → la clienta elige. */
export function reviewLegacyRecords(records: LegacyMeasurementRecord[]): LegacyReview {
  if (records.length === 0) return { kind: 'none' };
  const sorted = [...records].sort((a, b) => (b.updatedAtMs ?? -1) - (a.updatedAtMs ?? -1));
  const groups: LegacyMeasurementRecord[] = [];
  for (const r of sorted) if (!groups.some((g) => sameMeasurements(g.values, r.values))) groups.push(r);
  const sourceIds = sorted.map((r) => r.id);
  const withDate = groups.filter((g) => g.updatedAtMs !== null);
  const mostRecentId = groups.length > 1 && withDate.length > 0 ? withDate[0].id : null;
  if (groups.length === 1) return { kind: groups[0].isExample ? 'example' : 'single', records: groups, sourceIds, mostRecentId: groups[0].id };
  return { kind: 'conflict', records: groups, sourceIds, mostRecentId };
}

// ---------------------------------------------------------------------------------------------
// Lectura (nunca escribe)
// ---------------------------------------------------------------------------------------------

/** Escucha en vivo avatarMeasurements/{uid}. data = null si no existe. */
export function subscribeMyMeasurementsDoc(
  uid: string,
  onData: (data: Record<string, unknown> | null) => void,
  onError: (e: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, MEASUREMENTS_COLLECTION, uid),
    (snap) => onData(snap.exists() ? (snap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>) : null),
    onError
  );
}

const isPermissionDenied = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

/**
 * Registros antiguos guardados por el personalizador: lista los avatares PROPIOS (consulta permitida sobre
 * avatars) y lee avatarMeasurements/{id de cada avatar}, uno por uno. Un avatar sin medidas responde
 * «sin permiso» porque el documento no existe: se trata como «sin registro».
 */
export async function fetchAvatarMeasurementRecords(uid: string): Promise<{ records: LegacyMeasurementRecord[]; incomplete: boolean }> {
  let incomplete = false;
  let avatars: { id: string; name: string }[] = [];
  try {
    avatars = (await getUserAvatars(uid)).filter((a) => a.userId === uid).map((a) => ({ id: a.id, name: a.name }));
  } catch {
    return { records: [], incomplete: true };
  }
  const records: LegacyMeasurementRecord[] = [];
  for (const av of avatars) {
    if (av.id === uid) continue;
    try {
      const snap = await getDoc(doc(db, MEASUREMENTS_COLLECTION, av.id));
      if (!snap.exists()) continue;
      const data = snap.data() as Record<string, unknown>;
      if (data.userId !== uid) continue;
      const rec = toLegacyRecord(av.id, 'avatar', `Avatar «${av.name}»`, data);
      if (rec) records.push(rec);
    } catch (e) {
      if (!isPermissionDenied(e)) incomplete = true;
    }
  }
  return { records, incomplete };
}

// ---------------------------------------------------------------------------------------------
// Escritura (solo por acción explícita de la clienta)
// ---------------------------------------------------------------------------------------------

export class MeasurementsSaveError extends Error {
  constructor(public reason: 'session-changed' | 'invalid' | 'not-signed-in', message: string) { super(message); }
}

/**
 * Guarda las medidas de la clienta en avatarMeasurements/{uid} (versión 2, con merge).
 *  • `values` es el formulario completo: un campo ausente significa «sin registrar» y se quita del documento
 *    (la pantalla ya pidió confirmación si era una medida confirmada).
 *  • Primera confirmación: si {uid} tenía datos antiguos, se copian completos en legacyV1.
 *  • armLengthCm y cualquier otro campo no mencionado se conservan.
 */
export async function saveMyMeasurements(
  uid: string,
  values: BodyMeasurements,
  opts: { from: MeasurementsUpdatedFrom; confirmedFrom?: string[] }
): Promise<void> {
  if (!uid) throw new MeasurementsSaveError('not-signed-in', 'Inicia sesión para guardar tus medidas.');
  const current = auth?.currentUser?.uid;
  if (current && current !== uid) {
    throw new MeasurementsSaveError('session-changed', 'La sesión cambió. Vuelve a abrir tus medidas para guardarlas.');
  }
  const clean = normalizeMeasurements(values as Record<string, unknown>);
  if (!sameMeasurements(clean, values)) throw new MeasurementsSaveError('invalid', 'Revisa las medidas marcadas antes de guardar.');

  const ref = doc(db, MEASUREMENTS_COLLECTION, uid);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? (snap.data() as Record<string, unknown>) : null;

  const payload: Record<string, unknown> = {
    userId: uid,
    avatarId: uid,
    schemaVersion: MEASUREMENTS_SCHEMA_VERSION,
    updatedAt: serverTimestamp(),
    updatedFrom: opts.from
  };
  for (const k of ALL_MEASUREMENT_FIELDS) {
    if (clean[k] !== undefined) payload[k] = clean[k];
    else if (prev && k in prev) payload[k] = deleteField();
  }
  if (prev && !isConfirmedDoc(prev) && prev.legacyV1 === undefined) {
    const { legacyV1: _omit, ...previous } = prev;
    payload.legacyV1 = previous;
    payload.legacyV1SavedAt = serverTimestamp();
  }
  if (opts.confirmedFrom && opts.confirmedFrom.length > 0) payload.confirmedFrom = [...new Set(opts.confirmedFrom)];

  await setDoc(ref, payload, { merge: true });
}
