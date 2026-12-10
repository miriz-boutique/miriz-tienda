/**
 * MIRIZ · Catálogo etapa 1 — Fotografías por COLOR (configuración local; no cambia Firestore ni sus reglas).
 *
 * Al elegir un color en la ficha, la galería muestra las fotos de ese color. Si un producto o un color no
 * está aquí, se usan las fotos del producto (`images` en Firestore), como hasta ahora.
 * Las imágenes viven en el repositorio público `miriz-assets` (igual que el avatar y el polo 3D).
 * Deben ser fotos propias o generadas para la demostración, sin marcas de agua ni personas identificables.
 */
import type { Product } from '../types/index';

/** Carpeta pública de fotos de productos (misma cuenta y repositorio que el avatar oficial). */
export const MIRIZ_PRODUCT_MEDIA_BASE =
  'https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/products';

const p013 = (file: string) => `${MIRIZ_PRODUCT_MEDIA_BASE}/prod-013/${file}`;

/** ID del producto → nombre EXACTO del color (como en la ficha) → fotos (la primera es la principal). */
export const PRODUCT_MEDIA: Record<string, Record<string, string[]>> = {
  'prod-013': {
    'Azul Marino': [p013('azul-marino-frente.jpg'), p013('azul-marino-espalda.jpg'), p013('detalle.jpg')],
    Negro: [p013('negro-frente.jpg'), p013('detalle.jpg')],
    Gris: [p013('gris-frente.jpg'), p013('detalle.jpg')],
    'Rosa Pastel': [p013('rosa-pastel-frente.jpg'), p013('detalle.jpg')]
  }
};

const norm = (t: string) => t.trim().toLowerCase();

/** Fotos para un color (sin distinguir mayúsculas): 1) product.colorImages, 2) PRODUCT_MEDIA local, 3) product.images. */
export const imagesForColor = (
  product: Pick<Product, 'id' | 'images' | 'colorImages'>,
  colorName?: string
): string[] => {
  if (colorName && product.colorImages) {
    const key = Object.keys(product.colorImages).find((k) => norm(k) === norm(colorName));
    const list = key ? product.colorImages[key] : undefined;
    if (list && list.length) return list;
  }
  const byColor = PRODUCT_MEDIA[product.id];
  if (byColor && colorName) {
    const key = Object.keys(byColor).find((k) => norm(k) === norm(colorName));
    const list = key ? byColor[key] : undefined;
    if (list && list.length) return list;
  }
  return product.images;
};
