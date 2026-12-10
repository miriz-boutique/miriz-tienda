// MIRIZ M1.2 · Configuración del calce y la elasticidad de las prendas (portal administrativo).
// Nada de este archivo se guarda solo: son opciones, textos de ayuda, límites y una escala PROVISIONAL.
import type { ComparableZone, FitConfidence, FitSource, FitType, StretchLevel } from '../types/index';

export const FIT_TYPE_OPTIONS: { value: FitType; label: string; help: string }[] = [
  { value: 'ceñido', label: 'Ceñido', help: 'Pensada para quedar pegada al cuerpo.' },
  { value: 'regular', label: 'Regular', help: 'Ni pegada ni suelta: holgura moderada.' },
  { value: 'holgado', label: 'Holgado', help: 'Pensada para quedar suelta.' }
];

export const STRETCH_OPTIONS: { value: StretchLevel; label: string; help: string }[] = [
  { value: 'ninguna', label: 'Ninguna', help: 'El tejido prácticamente no cede.' },
  { value: 'baja', label: 'Baja', help: 'Cede un poco (por ejemplo, jersey de algodón).' },
  { value: 'media', label: 'Media', help: 'Cede con facilidad y recupera su forma.' },
  { value: 'alta', label: 'Alta', help: 'Muy elástico (rib o punto con elastano).' }
];

export const CONFIDENCE_OPTIONS: { value: FitConfidence; label: string }[] = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' }
];

export const SOURCE_OPTIONS: { value: FitSource; label: string }[] = [
  { value: 'prenda-medida', label: 'Prenda física medida' },
  { value: 'ficha-tecnica', label: 'Ficha técnica confiable' },
  { value: 'proveedor', label: 'Información del proveedor' },
  { value: 'prueba-personas', label: 'Prueba de calce con personas' }
];

/** Zonas de la prenda que tienen equivalente en las medidas de la clienta (M1.1). */
export const COMPARABLE_ZONES: { key: ComparableZone; label: string; example: string }[] = [
  { key: 'bustCm', label: 'Busto', example: 'contorno 1 cm bajo la sisa' },
  { key: 'waistCm', label: 'Cintura', example: 'contorno en la cintura, o contorno del borde inferior' },
  { key: 'hipCm', label: 'Cadera', example: 'contorno en la parte más ancha de la cadera' },
  { key: 'shoulderCm', label: 'Hombro', example: 'de costura a costura de hombro, por la espalda' }
];

export const FIT_LIMITS = {
  composition: 120,
  technicalNotes: 400,
  zoneDefinition: 80,
  sourceDetailMin: 10,
  sourceDetail: 200
};

/**
 * Escala PROVISIONAL de la prueba de elasticidad (D8): 10 cm horizontales a la altura del busto, estirados
 * con suavidad hasta donde el tejido vuelve sin deformarse. Es una referencia, no una fórmula definitiva.
 */
export const STRETCH_TEST_SCALE: { level: StretchLevel; range: string }[] = [
  { level: 'ninguna', range: 'menos de 10,5 cm (< 5 %)' },
  { level: 'baja', range: '10,5 a 11,5 cm (5–15 %)' },
  { level: 'media', range: '11,5 a 13,5 cm (15–35 %)' },
  { level: 'alta', range: 'más de 13,5 cm (> 35 %)' }
];

/**
 * Hipótesis iniciales (propuesta M1.2, §2.3), deducidas SOLO de los textos y tablas del catálogo.
 * Se muestran como sugerencia discreta en el editor. NUNCA se guardan ni cuentan como fuente de validación.
 */
export const FIT_HYPOTHESES: Record<string, { fit: string; stretch: string; basis: string }> = {
  'prod-001': { fit: 'ceñido', stretch: 'media o alta', basis: '5 % elastano y nota «elasticidad media-alta»; el «cede 4–8 cm» no tiene fuente conocida.' },
  'prod-002': { fit: 'regular', stretch: 'baja', basis: '100 % algodón y nota «ligera elasticidad mecánica».' },
  'prod-003': { fit: 'ceñido', stretch: 'alta', basis: '10 % spandex y nota «corte ceñido».' },
  'prod-004': { fit: 'ceñido o regular', stretch: 'media', basis: '«Lycra» sin porcentaje y nota «elasticidad media, ajuste cómodo».' },
  'prod-005': { fit: 'sin evidencia suficiente', stretch: 'baja', basis: 'La nota dice «holgado», pero su tabla es casi igual a la de un polo regular.' },
  'prod-006': { fit: 'regular', stretch: 'baja', basis: 'Jersey 100 % algodón y nota «corte regular estándar».' },
  'prod-012': { fit: 'ceñido', stretch: 'media o alta', basis: '«Rib stretch» sin porcentaje y nota «ajuste elástico».' }
};
