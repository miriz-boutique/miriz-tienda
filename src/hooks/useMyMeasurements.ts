// MIRIZ M1.1 · Único punto de lectura de las medidas de la clienta (Mi cuenta, personalizador, probador
// y, más adelante, la Fase D del avatar).
//
// Seguridad al cambiar de cuenta: todo resultado se guarda junto al uid que lo pidió. Si el uid actual es
// otro, ese resultado se ignora y la pantalla muestra «Cargando…». Así nunca se ven, ni por un instante,
// las medidas de la cuenta anterior, y una respuesta atrasada de Firebase no cambia la pantalla actual.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type { BodyMeasurements } from '../types/index';
import {
  subscribeMyMeasurementsDoc,
  fetchAvatarMeasurementRecords,
  saveMyMeasurements,
  normalizeMeasurements,
  toLegacyRecord,
  reviewLegacyRecords,
  isConfirmedDoc,
  toMillis,
  type LegacyMeasurementRecord,
  type MeasurementsUpdatedFrom
} from '../services/measurementsService';

export type MyMeasurementsView =
  | { status: 'signed-out' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  /** Clienta sin ningún registro. */
  | { status: 'empty' }
  /** Medidas confirmadas (versión 2): las únicas que se usan en el probador. */
  | { status: 'confirmed'; values: BodyMeasurements; updatedAtMs: number | null }
  /** Registros antiguos que la clienta debe revisar y confirmar antes de usarlos. */
  | {
      status: 'review';
      kind: 'single' | 'example' | 'conflict';
      records: LegacyMeasurementRecord[];
      sourceIds: string[];
      mostRecentId: string | null;
      /** No se pudieron revisar todos los registros de los avatares. */
      incomplete: boolean;
    };

export type MyMeasurements = MyMeasurementsView & {
  uid: string | null;
  /** Clave que cambia cuando cambian los datos de origen (para reiniciar formularios sin cambios). */
  dataKey: string;
  /** Guarda en avatarMeasurements/{uid}. Falla si la sesión cambió desde que se abrió la pantalla. */
  save: (values: BodyMeasurements, opts: { from: MeasurementsUpdatedFrom; confirmedFrom?: string[] }) => Promise<void>;
  retry: () => void;
};

type Tagged<T> = { uid: string; attempt: number; value: T };

export function useMyMeasurements(): MyMeasurements {
  const { user } = useAuth();
  const uid: string | null = user?.uid ?? null;
  const uidRef = useRef<string | null>(uid);
  uidRef.current = uid;

  const [attempt, setAttempt] = useState(0);
  const [own, setOwn] = useState<Tagged<Record<string, unknown> | null> | null>(null);
  const [ownError, setOwnError] = useState<Tagged<string> | null>(null);
  const [legacy, setLegacy] = useState<Tagged<{ records: LegacyMeasurementRecord[]; incomplete: boolean }> | null>(null);

  // 1. Documento principal {uid}, en vivo.
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    const unsubscribe = subscribeMyMeasurementsDoc(
      uid,
      (data) => { if (alive && uidRef.current === uid) setOwn({ uid, attempt, value: data }); },
      (e) => {
        if (!alive || uidRef.current !== uid) return;
        console.warn('Medidas: no se pudieron leer', e);
        setOwnError({ uid, attempt, value: 'No pudimos cargar tus medidas. Revisa tu conexión e inténtalo de nuevo.' });
      }
    );
    return () => { alive = false; unsubscribe(); };
  }, [uid, attempt]);

  const ownReady = own !== null && own.uid === uid && own.attempt === attempt;
  const needsLegacy = ownReady && !isConfirmedDoc(own!.value);

  // 2. Registros antiguos de los avatares (solo si {uid} todavía no es versión 2).
  useEffect(() => {
    if (!uid || !needsLegacy) return;
    let alive = true;
    fetchAvatarMeasurementRecords(uid)
      .then((r) => { if (alive && uidRef.current === uid) setLegacy({ uid, attempt, value: r }); })
      .catch(() => { if (alive && uidRef.current === uid) setLegacy({ uid, attempt, value: { records: [], incomplete: true } }); });
    return () => { alive = false; };
  }, [uid, needsLegacy, attempt]);

  const view: MyMeasurementsView & { dataKey: string } = useMemo(() => {
    if (!uid) return { status: 'signed-out', dataKey: 'signed-out' };
    if (ownError && ownError.uid === uid && ownError.attempt === attempt) return { status: 'error', message: ownError.value, dataKey: `${uid}:error` };
    if (!ownReady) return { status: 'loading', dataKey: `${uid}:loading` };
    const data = own!.value;
    if (isConfirmedDoc(data)) {
      const values = normalizeMeasurements(data);
      const updatedAtMs = toMillis(data!.updatedAt);
      return { status: 'confirmed', values, updatedAtMs, dataKey: `${uid}:v2:${JSON.stringify(values)}` };
    }
    if (!legacy || legacy.uid !== uid || legacy.attempt !== attempt) return { status: 'loading', dataKey: `${uid}:loading` };
    const ownRecord = toLegacyRecord(uid, 'mi-cuenta', 'Mi cuenta', data);
    const review = reviewLegacyRecords([...(ownRecord ? [ownRecord] : []), ...legacy.value.records]);
    if (review.kind === 'none') return { status: 'empty', dataKey: `${uid}:empty` };
    return {
      status: 'review', kind: review.kind, records: review.records, sourceIds: review.sourceIds, mostRecentId: review.mostRecentId,
      incomplete: legacy.value.incomplete, dataKey: `${uid}:review:${review.sourceIds.join(',')}:${review.records.map((r) => JSON.stringify(r.values)).join('|')}`
    };
  }, [uid, own, ownError, legacy, attempt, ownReady]);

  const save = useCallback(async (values: BodyMeasurements, opts: { from: MeasurementsUpdatedFrom; confirmedFrom?: string[] }) => {
    if (!uid || uidRef.current !== uid) throw new Error('La sesión cambió. Vuelve a abrir tus medidas para guardarlas.');
    await saveMyMeasurements(uid, values, opts);
  }, [uid]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { ...view, uid, save, retry } as MyMeasurements;
}
