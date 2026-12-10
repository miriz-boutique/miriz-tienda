/**
 * MIRIZ B0 · Configuración de posventa (archivo NUEVO; `commerce.ts` no se modifica).
 *
 * IMPORTANTE: los valores marcados con «= firestore.rules» están repetidos en las reglas.
 * Si cambian aquí, hay que cambiarlos también allí (y volver a ejecutar `npm run test:rules`).
 */
import type {
  CaseReason,
  CaseSolution,
  CaseStatus,
  CaseType,
  ComplaintKind,
  ComplaintStatus,
  ReviewStatus
} from '../types/postSale';

// ---------------------------------------------------------------------------
// Política comercial MIRIZ (ya publicada en Mi cuenta › Cambios y devoluciones)
// ---------------------------------------------------------------------------
/** Solicitudes ORDINARIAS de cambio o devolución: días desde la entrega. = firestore.rules */
export const RETURN_WINDOW_DAYS = 7;

/**
 * Plazo de ATENCIÓN propuesto para reportar problemas (dañado, defecto, error de talla o color,
 * entrega incompleta…). Es informativo: NO bloquea el registro. Pasado el plazo, el caso se puede
 * crear igual y se marca como «fuera del plazo de atención» para que Administración lo evalúe.
 * No limita los derechos de la consumidora (por ejemplo, el Libro de Reclamaciones sigue disponible).
 */
export const SERVICE_WINDOW_DAYS = 30;

export const RETURN_POLICY_TEXT =
  `Las solicitudes ordinarias de cambio o devolución se aceptan dentro de los ${RETURN_WINDOW_DAYS} días posteriores a la entrega. ` +
  'Las prendas deben conservar sus aplicaciones intactas (mostacillas, perlas, cristales) y sus etiquetas originales, sin señales de uso.';

export const PROBLEM_POLICY_TEXT =
  `Si tu pedido llegó dañado, con defectos, incompleto o con una talla o color distinto, repórtalo como «problema». ` +
  `Te recomendamos hacerlo dentro de los ${SERVICE_WINDOW_DAYS} días posteriores a la entrega; pasado ese plazo también puedes registrarlo ` +
  'y lo evaluaremos. Esto no limita tus derechos como consumidora.';

// ---------------------------------------------------------------------------
// Límites (= firestore.rules)
// ---------------------------------------------------------------------------
export const POST_SALE_LIMITS = {
  review: {
    commentMin: 10,
    commentMax: 1000,
    authorMax: 40,
    maxEdits: 20,
    moderationNoteMax: 300,
    maxPhotos: 2,
    maxPhotoDataUrlLength: 250000
  },
  case: { descriptionMin: 20, descriptionMax: 1500, maxLines: 30, resolutionNoteMax: 1500 },
  message: { textMax: 1500, maxPerCase: 200 },
  /** Casos nuevos por cuenta en una ventana de 24 h. */
  casesPerWindow: 5,
  complaint: {
    nameMax: 120, emailMax: 200, addressMax: 200, itemMax: 200,
    detailMin: 20, detailMax: 2000, requestMin: 10, requestMax: 1000,
    responseMin: 10, responseMax: 3000, internalNoteMax: 1000,
    /** Registros por día en TODO el libro referencial (protección contra envíos masivos). */
    perWindowGlobal: 30
  }
} as const;

/** Respuesta al Libro de Reclamaciones: 15 días hábiles (Ley 31435, DS 101-2022-PCM). Informativo. */
export const COMPLAINT_RESPONSE_BUSINESS_DAYS = 15;

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  pendiente: 'En revisión',
  publicado: 'Publicada',
  rechazado: 'No publicada'
};

export const CASE_TYPE_LABEL: Record<CaseType, string> = {
  cambio: 'Cambio',
  devolucion: 'Devolución',
  problema: 'Problema con mi pedido',
  consulta: 'Consulta'
};

export const CASE_REASON_LABEL: Record<CaseReason, string> = {
  talla_no_queda: 'La talla no me queda',
  color_distinto: 'El color no es como esperaba',
  no_es_lo_esperado: 'El producto no es lo que esperaba',
  cambio_de_opinion: 'Cambié de opinión',
  producto_danado: 'Producto dañado',
  defecto_fabricacion: 'Defecto de fabricación o aplicaciones sueltas',
  talla_incorrecta: 'Recibí una talla incorrecta',
  color_incorrecto: 'Recibí un color incorrecto',
  producto_equivocado: 'Recibí otro producto',
  entrega_incompleta: 'Entrega incompleta',
  problema_envio: 'Problema con el envío',
  consulta_pedido: 'Consulta sobre mi pedido',
  consulta_producto: 'Consulta sobre un producto',
  otro: 'Otro motivo'
};

/** Motivos permitidos por tipo. = firestore.rules */
export const CASE_REASONS_BY_TYPE: Record<CaseType, CaseReason[]> = {
  cambio: ['talla_no_queda', 'color_distinto', 'no_es_lo_esperado', 'cambio_de_opinion', 'otro'],
  devolucion: ['talla_no_queda', 'color_distinto', 'no_es_lo_esperado', 'cambio_de_opinion', 'otro'],
  problema: ['producto_danado', 'defecto_fabricacion', 'talla_incorrecta', 'color_incorrecto',
             'producto_equivocado', 'entrega_incompleta', 'problema_envio', 'otro'],
  consulta: ['consulta_pedido', 'consulta_producto', 'otro']
};

export const CASE_SOLUTION_LABEL: Record<CaseSolution, string> = {
  cambio_talla: 'Cambio de talla',
  cambio_color: 'Cambio de color',
  cambio_producto: 'Cambio por otro producto',
  reembolso: 'Reembolso',
  reposicion: 'Reposición del producto',
  reenvio: 'Reenvío del pedido',
  completar_entrega: 'Completar la entrega',
  informacion: 'Solo quiero información',
  otro: 'Otra solución'
};

/** Soluciones permitidas por tipo. = firestore.rules */
export const CASE_SOLUTIONS_BY_TYPE: Record<CaseType, CaseSolution[]> = {
  cambio: ['cambio_talla', 'cambio_color', 'cambio_producto'],
  devolucion: ['reembolso'],
  problema: ['reposicion', 'cambio_talla', 'cambio_color', 'reembolso', 'reenvio', 'completar_entrega', 'otro'],
  consulta: ['informacion', 'otro']
};

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  recibido: 'Recibido',
  en_revision: 'En revisión',
  esperando_clienta: 'Esperando tu respuesta',
  aprobado: 'Aprobado',
  rechazado: 'No procede',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado'
};

/** Estados en los que el caso ya no acepta mensajes. = firestore.rules */
export const CASE_CLOSED_STATUSES: CaseStatus[] = ['cerrado'];

export const COMPLAINT_KIND_LABEL: Record<ComplaintKind, string> = {
  reclamo: 'Reclamo',
  queja: 'Queja'
};

export const COMPLAINT_KIND_HELP: Record<ComplaintKind, string> = {
  reclamo: 'Disconformidad con los productos o servicios adquiridos.',
  queja: 'Malestar o descontento con la atención recibida, no relacionado con el producto o servicio.'
};

export const COMPLAINT_STATUS_LABEL: Record<ComplaintStatus, string> = {
  registrado: 'Registrado',
  en_atencion: 'En atención',
  respondido: 'Respondido'
};

// ---------------------------------------------------------------------------
// Avisos de demostración (Libro de Reclamaciones referencial)
// ---------------------------------------------------------------------------
export const COMPLAINT_DEMO_NOTICE =
  'Demostración académica. Este formulario es una referencia inspirada en el Libro de Reclamaciones peruano para un ' +
  'proyecto universitario. NO es un Libro de Reclamaciones oficial, no reemplaza al que exige la ley y no genera ' +
  'constancias con validez legal.';

export const COMPLAINT_DEMO_DATA_WARNING =
  'Usa solo datos ficticios de prueba. No escribas tu documento de identidad, dirección real ni otros datos personales reales.';

export const COMPLAINT_RECEIPT_NOTICE =
  'Constancia REFERENCIAL de demostración. Sin validez legal. El número es un correlativo de prueba del prototipo MIRIZ.';

/** Formato visible del correlativo: siempre con el prefijo DEMO para no confundirlo con un número oficial. */
export const formatComplaintCode = (n: number, year: number) => `DEMO-LR-${year}-${String(n).padStart(6, '0')}`;

/** Fecha aproximada a N días hábiles (lunes a viernes, sin considerar feriados). */
export const addBusinessDays = (fromIso: string, days: number): string => {
  const d = new Date(fromIso);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d.toISOString();
};
