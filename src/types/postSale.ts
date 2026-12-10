/**
 * MIRIZ B0 · Tipos de posventa (reseñas, casos de atención y Libro de Reclamaciones referencial).
 *
 * Archivo NUEVO: no reemplaza ni modifica src/types/index.ts. Los tipos antiguos `Review` y
 * `ReturnRequest` de index.ts se dejan como estaban (sin uso); los módulos nuevos usan estos.
 *
 * Fechas: los servicios convierten los Timestamp de Firestore a texto ISO (igual que los pedidos).
 * Fotos (B3): todavía no se guardan. Cada documento lleva `photoCount` (hoy siempre 0) para poder
 * agregarlas después sin cambiar la estructura; ver `PostSalePhotoRef`.
 */

// ===========================================================================
// Reseñas verificadas · reviews/{uid}_{productId}
// ===========================================================================
export type ReviewStatus = 'pendiente' | 'publicado' | 'rechazado';

export interface ProductReview {
  /** `${userId}_${productId}`: una reseña por clienta y producto. */
  id: string;
  userId: string;
  /** Pedido ENTREGADO que respalda la reseña (no se muestra al público en la interfaz). */
  orderId: string;
  productId: string;
  productName: string;
  colorName: string;
  size: string;
  /** Nombre visible, abreviado (por ejemplo «Ana R.»). */
  authorName: string;
  /** Entero de 1 a 5. */
  rating: number;
  comment: string;
  /** Cantidad de fotos adjuntas (máx. 2). */
  photoCount: number;
  /** Data URLs comprimidas (< 180 KB c/u) de fotos de la clienta. */
  photos?: string[];
  status: ReviewStatus;
  /** Ediciones de la clienta (cada edición vuelve a moderación). */
  editCount: number;
  createdAt: string;
  updatedAt: string;
  /** Moderación (solo administradoras con acceso reciente). */
  moderationNote?: string;
  moderatedAt?: string;
  moderatedBy?: string;
}

/** Lo que la clienta escribe en el formulario. */
export interface ReviewDraft {
  orderId: string;
  productId: string;
  productName: string;
  colorName: string;
  size: string;
  authorName: string;
  rating: number;
  comment: string;
  photos?: string[];
}

/** Producto que la clienta puede reseñar (sale de sus pedidos entregados). */
export interface ReviewableItem {
  productId: string;
  productName: string;
  productImage: string;
  colorName: string;
  size: string;
  /** Pedido entregado más reciente que contiene el producto. */
  orderId: string;
  orderCode: string;
  deliveredAt?: string;
}

/** Resumen público de un producto (calculado con las reseñas publicadas). */
export interface ReviewSummary {
  count: number;
  average: number; // 0 si no hay reseñas
  /** Cantidad por estrellas: índice 0 = 1 estrella … índice 4 = 5 estrellas. */
  distribution: [number, number, number, number, number];
}

// ===========================================================================
// Casos de atención · cases/{id} + cases/{id}/messages/{m<n>}
// ===========================================================================
/** Un solo sistema: cambio y devolución (política de 7 días), problema y consulta. */
export type CaseType = 'cambio' | 'devolucion' | 'problema' | 'consulta';

export type CaseReason =
  // cambio / devolución (solicitud ordinaria)
  | 'talla_no_queda'
  | 'color_distinto'
  | 'no_es_lo_esperado'
  | 'cambio_de_opinion'
  // problema
  | 'producto_danado'
  | 'defecto_fabricacion'
  | 'talla_incorrecta'
  | 'color_incorrecto'
  | 'producto_equivocado'
  | 'entrega_incompleta'
  | 'problema_envio'
  // consulta
  | 'consulta_pedido'
  | 'consulta_producto'
  // todos
  | 'otro';

export type CaseSolution =
  | 'cambio_talla'
  | 'cambio_color'
  | 'cambio_producto'
  | 'reembolso'
  | 'reposicion'
  | 'reenvio'
  | 'completar_entrega'
  | 'informacion'
  | 'otro';

export type CaseStatus =
  | 'recibido'
  | 'en_revision'
  | 'esperando_clienta'
  | 'aprobado'
  | 'rechazado'
  | 'resuelto'
  | 'cerrado';

export type CaseAuthorRole = 'cliente' | 'atencion';

export interface SupportCase {
  /** cambio/devolución: `${orderId}_${productId}` (una solicitud por producto y pedido). Otros: ID automático. */
  id: string;
  /** Número visible para la clienta: MZ-C-AAAAMMDD-XXXXXX. */
  code: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  type: CaseType;
  orderId?: string;
  orderCode?: string;
  productId?: string;
  productName?: string;
  /** Líneas del pedido involucradas (informativo). */
  lineIds?: string[];
  reason: CaseReason;
  description: string;
  requestedSolution: CaseSolution;
  status: CaseStatus;
  /** B3: cantidad de fotos. Hoy siempre 0. */
  photoCount: number;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastMessageBy: CaseAuthorRole;
  customerReadAt?: string;
  adminReadAt?: string;
  resolutionNote?: string;
  updatedBy?: string;
  closedBy?: string;
}

export interface CaseDraft {
  type: CaseType;
  orderId?: string;
  productId?: string;
  productName?: string;
  lineIds?: string[];
  reason: CaseReason;
  description: string;
  requestedSolution: CaseSolution;
}

export interface CaseMessage {
  /** m1, m2, m3… (número correlativo dentro del caso). */
  id: string;
  authorRole: CaseAuthorRole;
  authorUid: string;
  text: string;
  /** B3: hoy siempre 0. */
  photoCount: number;
  createdAt: string;
}

/** Límite de casos por cuenta (postSaleQuotas/{uid}). Lo administran las reglas. */
export interface PostSaleQuota {
  windowStart: string;
  casesInWindow: number;
  lastCaseId: string;
}

// ===========================================================================
// Libro de Reclamaciones REFERENCIAL (demostración académica) · complaints/{número}
// ===========================================================================
/** Reclamo: disconformidad con el producto o servicio. Queja: malestar con la atención. */
export type ComplaintKind = 'reclamo' | 'queja';
export type ComplaintStatus = 'registrado' | 'en_atencion' | 'respondido';

export interface ComplaintConsumer {
  fullName: string;
  email: string;
  phone: string;
  addressLine?: string;
}

export interface ComplaintItem {
  kind: 'producto' | 'servicio';
  description: string;
  amountCents?: number;
  orderCode?: string;
}

export interface ComplaintEntry {
  /** ID del documento = String(number). */
  id: string;
  /** Correlativo de DEMOSTRACIÓN (se muestra como DEMO-LR-AAAA-000001). */
  number: number;
  kind: ComplaintKind;
  consumer: ComplaintConsumer;
  item: ComplaintItem;
  detail: string;
  consumerRequest: string;
  /** Siempre true: registro de demostración académica. */
  isDemo: true;
  acknowledgedDemo: true;
  /** Solo si la persona tenía sesión iniciada. */
  userId?: string;
  status: ComplaintStatus;
  createdAt: string;
  response?: string;
  respondedAt?: string;
  respondedBy?: string;
  internalNote?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ComplaintDraft {
  kind: ComplaintKind;
  consumer: ComplaintConsumer;
  item: ComplaintItem;
  detail: string;
  consumerRequest: string;
  acknowledgedDemo: boolean;
}

/** Datos de la constancia que se muestra en pantalla al registrar (no se vuelve a leer de Firestore). */
export interface ComplaintReceipt {
  number: number;
  displayCode: string;
  registeredAt: string;
  /** Fecha aproximada de respuesta (15 días hábiles, sin feriados). */
  approxDueDate: string;
  entry: Omit<ComplaintEntry, 'id' | 'createdAt' | 'status' | 'number'>;
}

// ===========================================================================
// B3 · Fotos (estructura preparada, sin implementar)
// ===========================================================================
/**
 * Referencia a una foto. En B3 se decidirá el almacenamiento (Storage con Blaze, servicio externo
 * gratuito, etc.). Las colecciones guardarán estas referencias en una subcolección `photos`
 * y aumentarán `photoCount`; las reglas de B0 hoy exigen `photoCount == 0`.
 */
export interface PostSalePhotoRef {
  id: string;
  ownerUid: string;
  /** Ruta o URL según el almacenamiento elegido en B3. */
  location: string;
  contentType: 'image/jpeg' | 'image/webp';
  bytes: number;
  width: number;
  height: number;
  createdAt: string;
}
