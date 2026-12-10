// MIRIZ M1.1 · Configuración de las medidas personales de la clienta.
// Todo lo que el equipo puede ajustar está aquí: rangos, tallas habituales y valores de ejemplo antiguos.

/** Medidas corporales que se registran en el formulario único (en centímetros). */
export type BodyMeasurementKey = 'heightCm' | 'bustCm' | 'waistCm' | 'hipCm' | 'shoulderCm';

export interface MeasurementFieldConfig {
  key: BodyMeasurementKey;
  label: string;
  /** Nombre corto para resúmenes («Busto 88 · Cintura 68»). */
  short: string;
  /** Principal (estatura, busto, cintura, cadera) u opcional (hombros). */
  main: boolean;
  /**
   * Rango aceptado. Solo sirve para detectar errores de digitación (por ejemplo 880 en vez de 88),
   * no para excluir cuerpos reales: por eso es amplio.
   */
  min: number;
  max: number;
  /** Ayuda breve de «¿Cómo medir?». */
  help: string;
}

export const MEASUREMENT_FIELDS: MeasurementFieldConfig[] = [
  { key: 'heightCm', label: 'Estatura', short: 'Estatura', main: true, min: 100, max: 230, help: 'Descalza y de espaldas a la pared, desde el piso hasta la parte más alta de la cabeza.' },
  { key: 'bustCm', label: 'Busto', short: 'Busto', main: true, min: 50, max: 200, help: 'Contorno por la parte más llena del pecho, con la cinta horizontal y sin apretar.' },
  { key: 'waistCm', label: 'Cintura', short: 'Cintura', main: true, min: 40, max: 200, help: 'Contorno por la parte más estrecha del torso, normalmente sobre el ombligo.' },
  { key: 'hipCm', label: 'Cadera', short: 'Cadera', main: true, min: 50, max: 220, help: 'Contorno por la parte más ancha de la cadera, con los pies juntos.' },
  { key: 'shoulderCm', label: 'Ancho de hombros', short: 'Hombros', main: false, min: 20, max: 70, help: 'Por la espalda, de la punta de un hombro a la punta del otro.' }
];

export const MAIN_MEASUREMENT_KEYS: BodyMeasurementKey[] = MEASUREMENT_FIELDS.filter((f) => f.main).map((f) => f.key);

/**
 * Tallas habituales que la clienta puede elegir (opcional y solo orientativo: no filtra el catálogo).
 * Para agregar una talla nueva basta con añadirla aquí. Una talla guardada que no esté en la lista
 * se sigue mostrando y respetando.
 */
export const PREFERRED_SIZE_OPTIONS: string[] = ['XS', 'S', 'M', 'L', 'XL'];

/** Largo máximo de una talla habitual guardada (texto). */
export const PREFERRED_SIZE_MAX_LENGTH = 10;

/**
 * Valores que los formularios ANTERIORES a M1.1 mostraban por defecto. Si un registro antiguo coincide
 * con ellos, se pide a la clienta que los revise: pueden ser sus medidas reales o valores de ejemplo
 * que se guardaron sin cambiar. Nunca se descartan automáticamente.
 */
export const LEGACY_EXAMPLE_VALUES = {
  heightCm: 162,
  bustCm: 88,
  waistCm: 68,
  hipCm: 96,
  shoulderCm: 38,
  preferredSize: 'S'
} as const;

/** Versión del documento avatarMeasurements/{uid} que es la fuente única de medidas. */
export const MEASUREMENTS_SCHEMA_VERSION = 2;
