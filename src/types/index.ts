export type MainCategory = 'Prendas' | 'Bolsos de tela' | 'Bisutería' | 'Accesorios';

export type SubCategory = 
  | 'Polos' 
  | 'Tops' 
  | 'Poleras'
  | 'Blusas'
  | 'Chompas'
  | 'Pantalones'
  | 'Faldas'
  | 'Shorts'
  | 'Pequeños' 
  | 'Grandes' 
  | 'Collares' 
  | 'Gargantillas' 
  | 'Pulseras'
  | 'Aretes'
  | 'Bolsos'
  | 'Pinzas';

export type ClothingSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'Única';

export interface ProductVariant {
  id: string;
  productId: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  price: number;
  stock: number;
  sku: string;
}

export type MeasurementMethod = 'contorno' | 'plano';

export interface ProductMeasurementRow {
  size: ClothingSize;
  bustCm?: number;
  waistCm?: number;
  hipCm?: number;
  shoulderCm?: number;
  totalLengthCm?: number;
  sleeveLengthCm?: number;
}

// ===== MIRIZ M1.2 · Calce y elasticidad de la prenda (todo opcional; «sin valor» = sin definir) =====
export type FitType = 'ceñido' | 'regular' | 'holgado';
export type StretchLevel = 'ninguna' | 'baja' | 'media' | 'alta';
/** Medidas de la prenda que pueden compararse con un contorno de la clienta. */
export type ComparableZone = 'bustCm' | 'waistCm' | 'hipCm' | 'shoulderCm';
export type FitConfidence = 'baja' | 'media' | 'alta';
export type FitSource = 'ficha-tecnica' | 'prenda-medida' | 'proveedor' | 'prueba-personas';

/** Revisión de los datos de confección para la futura orientación de tallas (M1.3). */
export interface FitReview {
  status: 'pendiente' | 'validado';
  confidence?: FitConfidence;
  source?: FitSource;
  /** Fuente concreta y justificable (por ejemplo: «Prenda talla M medida el 28/10 por Ana»). */
  sourceDetail?: string;
  /** uid de la administradora que validó. */
  reviewedBy?: string;
  /** Fecha de validación en texto ISO (no Timestamp: el portal copia los borradores como JSON). */
  reviewedAt?: string;
  /** Por qué volvió a «pendiente» (por ejemplo: «Cambió: calce, tabla de medidas»). */
  resetReason?: string;
  resetAt?: string;
}

export interface ProductMeasurements {
  productId: string;
  measurementMethod: MeasurementMethod;
  fabricType: string;
  elasticityNotes: string;
  measurementsBySize: ProductMeasurementRow[];
  // MIRIZ M1.2 (opcionales)
  fitType?: FitType;
  stretchLevel?: StretchLevel;
  /** Composición verificada, por ejemplo «95 % algodón, 5 % elastano». */
  composition?: string;
  /** Zonas que la administradora habilitó para comparar con la clienta. */
  comparableZones?: ComparableZone[];
  /** Qué parte de la prenda representa cada zona (por ejemplo «contorno 1 cm bajo la sisa»). */
  zoneDefinitions?: Partial<Record<ComparableZone, string>>;
  /** Notas técnicas NO confidenciales: los productos activos son de lectura pública. */
  technicalNotes?: string;
  fitReview?: FitReview;
}

export interface GarmentMaterialInfo {
  name: string;
  type: string; // e.g. 'cotton_jersey', 'silk_crepe', 'knit'
  colorHex?: string;
  textureMapUrl?: string;
  normalMapUrl?: string;
  roughness?: number;
}

export interface Product3DAssetInfo {
  available3D: boolean;
  productId?: string;
  variantId?: string;
  garment3DAsset?: string; // Path or URL to .glb garment asset
  materials?: GarmentMaterialInfo[];
  avatarCompatibility?: 'universal' | 'fitted_top' | 'requires_draping';
  visualizationMode: 'compatible_3d' | 'base_color_approx' | 'referential_photo';
  notes?: string;
}

export interface Product {
  id: string;
  name: string;
  category: MainCategory;
  subcategory: SubCategory;
  description: string;
  mainFabric: string;
  decorativeMaterials: string[]; // e.g. ['Mostacillas', 'Perlas de río', 'Cristales facetados']
  basePrice: number;
  images: string[];
  colorImages?: Record<string, string[]>;
  colors: { name: string; hex: string }[];
  sizes: ClothingSize[];
  variants: ProductVariant[];
  measurements?: ProductMeasurements;
  asset3D?: Product3DAssetInfo;
  status: 'activo' | 'sin_stock' | 'borrador';
  isFeatured?: boolean;
  createdAt: string;
  // MIRIZ v8 (Fase B): datos de auditoría cuando el producto viene de Firestore
  updatedAt?: string;
  updatedBy?: string;
}

export interface AvatarMeasurements {
  heightCm: number;
  bustCm: number;
  waistCm: number;
  hipCm: number;
  shoulderCm: number;
  armLengthCm: number;
  preferredSize: ClothingSize;
}

/**
 * MIRIZ M1.1 · Medidas personales de la clienta (fuente única: avatarMeasurements/{uid}, versión 2).
 * Cada medida existe solo si la clienta la registró: nunca 0 ni valores de ejemplo.
 */
export interface BodyMeasurements {
  heightCm?: number;
  bustCm?: number;
  waistCm?: number;
  hipCm?: number;
  shoulderCm?: number;
  /** Talla habitual (opcional y orientativa; no limita el catálogo). */
  preferredSize?: string;
}

export interface UserAvatar {
  id: string;
  userId: string;
  name: string;
  isDefault: boolean;
  skinTone: string;
  hairColor: string;
  /** MIRIZ v3: peinado (por ahora 'base' = el del model.glb). Preparado para la Fase 2. */
  hairStyle?: string;
  modelReference: string;
  measurements?: AvatarMeasurements;
  /** MIRIZ B47: apariencia guardada desde el Probador 3D v2 (JSON del visor: piel, rostro, cabello). */
  visorSnapshot?: string;
  createdAt: string;
}

export interface CartItem {
  id: string; // unique item line id
  product: Product;
  selectedColor: { name: string; hex: string };
  selectedSize: ClothingSize;
  quantity: number;
  unitPrice: number;
}

// ===== MIRIZ C1 · Pedidos =====
/**
 * Recorrido normal: confirmado → enviado → entregado. «cancelado» es una excepción.
 * «pendiente» y «preparacion» se conservan SOLO para mostrar pedidos históricos (no se crean más).
 */
export type OrderStatus = 'pendiente' | 'confirmado' | 'preparacion' | 'enviado' | 'entregado' | 'cancelado';
export type PaymentMethodId = 'yape' | 'plin' | 'tarjeta' | 'transferencia';
export type ShippingMethodId = 'estandar' | 'express';

/** Copia de la línea al momento de comprar: no cambia aunque luego se edite el catálogo. Montos en céntimos. */
export interface OrderItem {
  lineId: string;
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  productImage: string;
  category: string;
  subcategory: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  department: string;
  province: string;
  district: string;
  addressLine: string;
  reference?: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string; // ISO (hora del dispositivo, informativa)
  by: 'cliente' | 'administradora' | 'sistema'; // «sistema» = confirmación automática del checkout
  note?: string;
}

export interface OrderPriceCheck {
  checkedAt: string;
  ok: boolean;
  acceptedDifferences: boolean;
  notes: string[];
}

export interface Order {
  id: string;
  code: string; // MZ-20261022-7Q4KXP
  userId: string;
  customerName: string;
  customerEmail: string;
  items: OrderItem[];
  productIds: string[];
  shippingAddress: ShippingAddress;
  shippingMethod: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  paymentSimulated: true;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  status: OrderStatus;
  statusHistory: OrderStatusEvent[];
  stockApplied: boolean;
  priceCheck?: OrderPriceCheck;
  trackingCode?: string;
  cancelReason?: string;
  cancelledBy?: string;
  createdAt: string; // ISO (hora del servidor)
  updatedAt?: string;
  updatedBy?: string;
  confirmedAt?: string;
  deliveredAt?: string;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  authorName: string;
  rating: number; // 1 - 5
  comment: string;
  date: string;
  verifiedPurchase: boolean;
  status: 'publicado' | 'pendiente' | 'rechazado';
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderCode: string;
  productId: string;
  productName: string;
  type: 'cambio' | 'devolucion';
  reason: string;
  comment?: string;
  status: 'recibida' | 'en_revision' | 'aprobada' | 'rechazada' | 'resuelta';
  createdAt: string;
  responseNote?: string;
}

export type UserRole = 'cliente' | 'admin';

export interface UserAddress {
  id: string;
  title: string; // e.g. "Casa", "Oficina"
  fullName: string;
  phone: string;
  department: string;
  province: string;
  district: string;
  addressLine: string;
  reference?: string;
  isDefault?: boolean;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  photoUrl?: string;
  addresses?: UserAddress[];
  createdAt: string;
  updatedAt?: string;
}
