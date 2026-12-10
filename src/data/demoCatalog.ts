/**
 * MIRIZ · Catálogo etapa 1 — Fichas de DEMOSTRACIÓN (prototipo académico, sin cobros reales).
 *
 * Precio, existencias y medidas son SIMULADOS. No describen una prenda física medida ni un material
 * comprobado. Estas plantillas NO se cargan solas en la tienda: el Portal las ofrece como «Cargar ficha de
 * demostración» al crear el producto (Portal › Productos) y al crear su tabla (Portal › Medidas de prendas).
 * El producto se guarda con el flujo y las validaciones de siempre, empezando en «Borrador».
 */
import type { ClothingSize, Product, ProductMeasurements, ProductVariant } from '../types/index';
import { MIRIZ_PRODUCT_MEDIA_BASE } from '../config/productMedia';

export const DEMO_DATA_NOTE = 'Precio, existencias y medidas de demostración (prototipo académico).';

// ------------------------------------------------------------------------------------------------
// prod-013 · Polo Básico MIRIZ — Cuello Redondo
// ------------------------------------------------------------------------------------------------
const P013_COLORS = [
  { name: 'Azul Marino', hex: '#102B50', code: 'NAV' },
  { name: 'Negro', hex: '#1C1B1F', code: 'NEG' },
  { name: 'Gris', hex: '#A7A9AC', code: 'GRI' },
  { name: 'Rosa Pastel', hex: '#F5DCE5', code: 'ROS' }
];
const P013_SIZES: ClothingSize[] = ['XS', 'S', 'M', 'L'];
/** Existencias simuladas por talla (iguales para cada color). */
const P013_STOCK: Record<string, number> = { XS: 6, S: 10, M: 12, L: 8 };
const P013_PRICE = 39.9;

const p013Variants: ProductVariant[] = P013_COLORS.flatMap((c, ci) =>
  P013_SIZES.map((size, si) => ({
    id: `v-013-${ci * P013_SIZES.length + si + 1}`,
    productId: 'prod-013',
    colorName: c.name,
    colorHex: c.hex,
    size,
    price: P013_PRICE,
    stock: P013_STOCK[size],
    sku: `POLO-BAS-CR-${c.code}-${size}`
  }))
);

export const PROD_013: Product = {
  id: 'prod-013',
  name: 'Polo Básico MIRIZ — Cuello Redondo',
  category: 'Prendas',
  subcategory: 'Polos',
  description:
    'Polo básico de cuello redondo y manga corta, de corte ajustado. Fácil de combinar para el día a día. ' + DEMO_DATA_NOTE,
  mainFabric: 'Tejido de punto (dato de demostración)',
  decorativeMaterials: [],
  basePrice: P013_PRICE,
  images: [
    `${MIRIZ_PRODUCT_MEDIA_BASE}/prod-013/azul-marino-frente.jpg`,
    `${MIRIZ_PRODUCT_MEDIA_BASE}/prod-013/azul-marino-espalda.jpg`,
    `${MIRIZ_PRODUCT_MEDIA_BASE}/prod-013/detalle.jpg`
  ],
  colors: P013_COLORS.map(({ name, hex }) => ({ name, hex })),
  sizes: P013_SIZES,
  variants: p013Variants,
  status: 'borrador', // se activa recién cuando sus fotos estén publicadas y revisadas
  isFeatured: false,
  createdAt: ''
};

/**
 * Tabla SIMULADA (método contorno). Pensada para la representación orientativa A2 con polo_basico_v1:
 * largo ≈ 43 ± 4 cm, manga ≈ 8 ± 3 cm desde la punta del hombro y cuello redondo. «Pendiente de validación»:
 * la tienda la rotula como aproximada y M1.3 (orientación de tallas) no la usa.
 */
export const PROD_013_MEASUREMENTS: ProductMeasurements = {
  productId: 'prod-013',
  measurementMethod: 'contorno',
  fabricType: 'Tejido de punto (dato de demostración)',
  elasticityNotes: 'Medidas simuladas para la demostración del probador; no corresponden a una prenda física medida.',
  measurementsBySize: [
    { size: 'XS', bustCm: 82, waistCm: 78, shoulderCm: 33, totalLengthCm: 44, sleeveLengthCm: 9 },
    { size: 'S', bustCm: 86, waistCm: 82, shoulderCm: 34.5, totalLengthCm: 45, sleeveLengthCm: 9.5 },
    { size: 'M', bustCm: 92, waistCm: 88, shoulderCm: 36, totalLengthCm: 46, sleeveLengthCm: 10 },
    { size: 'L', bustCm: 98, waistCm: 94, shoulderCm: 37.5, totalLengthCm: 47, sleeveLengthCm: 10.5 }
  ],
  zoneDefinitions: { waistCm: 'contorno del borde inferior' },
  technicalNotes: 'Datos simulados para el prototipo académico MIRIZ.',
  fitReview: { status: 'pendiente' }
};

/** Plantillas que el Portal ofrece al crear un producto nuevo con ese ID. */
export const DEMO_PRODUCT_TEMPLATES: Record<string, Product> = { 'prod-013': PROD_013 };
/** Plantillas que el Portal ofrece al crear la tabla de medidas de ese producto. */
export const DEMO_MEASUREMENT_TEMPLATES: Record<string, ProductMeasurements> = { 'prod-013': PROD_013_MEASUREMENTS };
