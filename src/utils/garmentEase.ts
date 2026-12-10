// MIRIZ A2 · Talla de la prenda → contornos de confección → holgura sobre el cuerpo del avatar.
//
// Separa cuatro cosas que no deben mezclarse:
//   • Medidas de la clienta (M1.1, D1): forman el CUERPO del avatar. La talla nunca las cambia.
//   • Medidas de la prenda (tabla M1.2 de la talla elegida): forman el CONTORNO de la prenda.
//   • Holgura = contorno de la prenda − contorno del cuerpo que muestra el avatar (cm).
//   • Talla seleccionada: elige qué fila de la tabla se usa.
//
// No recomienda tallas (eso es M1.3, apagado). Solo calcula diferencias y lo que el visor puede dibujar.
// Función pura: sin Firebase ni React (se prueba sola).
import type { Product, ProductMeasurementRow } from '../types/index';
import type { GarmentContours } from './bodyShape';
import { GARMENT_EASE_MAX_FACTOR } from './bodyShape';
import { EASE_ONLY_WITH_VALIDATED_FIT } from '../config/garment3DAssets';

export type EaseZoneKey = 'bustCm' | 'waistCm' | 'hipCm';

export interface GarmentEaseZone {
  key: EaseZoneKey;
  label: string;
  /** contorno de la prenda en esta talla (cm) */
  garmentCm: number;
  /** contorno del cuerpo que muestra el avatar (cm) */
  bodyCm: number;
  /** prenda − cuerpo (cm). Negativo: la tela tendría que estirarse */
  easeCm: number;
  /** holgura mayor que la que el visor puede dibujar (se muestra en el límite) */
  visualCapped: boolean;
}

export type GarmentEaseStatus =
  | 'ok' // hay datos y se representa
  | 'sin-tabla' // la prenda no tiene tabla de medidas
  | 'sin-talla' // la talla elegida no tiene fila en la tabla
  | 'plano' // medidas en plano: no se comparan con contornos (criterio M1.1)
  | 'sin-validar'; // EASE_ONLY_WITH_VALIDATED_FIT activo y la prenda está pendiente

export interface GarmentEaseResult {
  status: GarmentEaseStatus;
  size: string;
  /** true si la prenda está «Validado» en M1.2 */
  validated: boolean;
  zones: GarmentEaseZone[];
  /** lo que recibe el visor (null = la prenda se ciñe al cuerpo, sin holgura) */
  contours: GarmentContours | null;
  /** largo de la prenda en la tabla (cm): informativo, el polo 3D tiene un largo fijo */
  totalLengthCm?: number;
  sleeveLengthCm?: number;
}

const LABELS: Record<EaseZoneKey, string> = { bustCm: 'Busto', waistCm: 'Cintura', hipCm: 'Cadera' };

/** Fila de la tabla para una talla (igual criterio que la ficha y el probador). */
export const measurementRowFor = (product: Product, size: string): ProductMeasurementRow | undefined =>
  product.measurements?.measurementsBySize?.find((r) => r.size === size);

/**
 * Calcula la holgura de la talla elegida sobre el cuerpo que muestra el avatar.
 * body = valores que usa el avatar (BodyShapeTargets.values): medidas confirmadas de la clienta o, si no
 * hay, las del avatar estándar. Así las cifras coinciden con lo que se ve.
 */
export function computeGarmentEase(
  product: Product,
  size: string,
  body: { bustCm: number; waistCm: number; hipCm: number }
): GarmentEaseResult {
  const pm = product.measurements;
  const validated = pm?.fitReview?.status === 'validado';
  const base = { size, validated, zones: [] as GarmentEaseZone[], contours: null as GarmentContours | null };
  if (!pm || !pm.measurementsBySize?.length) return { ...base, status: 'sin-tabla' };
  const row = measurementRowFor(product, size);
  if (!row) return { ...base, status: 'sin-talla' };
  const extra = { totalLengthCm: row.totalLengthCm, sleeveLengthCm: row.sleeveLengthCm };
  if (pm.measurementMethod !== 'contorno') return { ...base, ...extra, status: 'plano' };
  if (EASE_ONLY_WITH_VALIDATED_FIT && !validated) return { ...base, ...extra, status: 'sin-validar' };

  // Zonas: si la prenda está validada y tiene zonas comparables, solo esas (M1.2 · D3). Si no, todas las
  // zonas con dato en la tabla, y la interfaz lo rotula como «aproximado · pendiente de validación».
  const enabled: EaseZoneKey[] =
    validated && pm.comparableZones?.length
      ? (pm.comparableZones.filter((z) => z !== 'shoulderCm') as EaseZoneKey[])
      : ['bustCm', 'waistCm', 'hipCm'];
  const val = (k: EaseZoneKey) => (enabled.includes(k) && typeof row[k] === 'number' && (row[k] as number) > 0 ? (row[k] as number) : undefined);
  const bust = val('bustCm');
  const waist = val('waistCm');
  const hip = val('hipCm');

  const zones: GarmentEaseZone[] = [];
  const push = (key: EaseZoneKey, garmentCm: number | undefined, bodyCm: number) => {
    if (garmentCm === undefined) return;
    const easeCm = Math.round((garmentCm - bodyCm) * 10) / 10;
    zones.push({ key, label: LABELS[key], garmentCm, bodyCm, easeCm, visualCapped: garmentCm / bodyCm > GARMENT_EASE_MAX_FACTOR + 1e-6 });
  };
  push('bustCm', bust, body.bustCm);
  push('waistCm', waist, body.waistCm);
  push('hipCm', hip, body.hipCm);

  const contours: GarmentContours | null =
    bust !== undefined || waist !== undefined || hip !== undefined
      ? { bustCm: bust, waistCm: waist, hemCm: hip ?? waist }
      : null;
  return { ...base, ...extra, status: 'ok', zones, contours };
}

/** Texto corto de una holgura («+4,5 cm», «−2 cm», «0 cm»). */
export const formatEase = (cm: number): string => {
  const r = Math.round(cm * 10) / 10;
  const abs = Math.abs(r).toLocaleString('es-PE', { maximumFractionDigits: 1 });
  return r > 0 ? `+${abs} cm` : r < 0 ? `−${abs} cm` : '0 cm';
};
