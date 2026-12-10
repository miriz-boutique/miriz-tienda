/**
 * Compresor de imágenes en el navegador para reseñas de clientas (100 % Spark, sin Storage).
 *
 * - Redimensiona en <canvas> manteniendo la proporción (lado mayor máximo: 900 px).
 * - Exporta como Data URL (image/webp con respaldo a image/jpeg, calidad inicial 0.78).
 * - Garantiza un peso menor a 180 KB por imagen (y <= 250 000 caracteres para firestore.rules).
 */

const MAX_SIDE_PX = 900;
const INITIAL_QUALITY = 0.78;
const MAX_BYTES = 180 * 1024; // 180 KB
const MAX_DATA_URL_LENGTH = 248_000; // margen seguro bajo el límite 250 000 de firestore.rules

const dataUrlByteSize = (dataUrl: string): number => {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return dataUrl.length;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
};

const loadImageFromFile = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada. Prueba con otra foto.'));
    };
    img.src = objectUrl;
  });

const supportsWebpExport = (): boolean => {
  try {
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    return probe.toDataURL('image/webp', INITIAL_QUALITY).startsWith('data:image/webp');
  } catch {
    return false;
  }
};

const renderResizedDataUrl = (
  img: HTMLImageElement,
  maxSide: number,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): string => {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('La imagen no tiene dimensiones válidas.');
  }

  const longest = Math.max(srcW, srcH);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('El navegador no pudo procesar la imagen.');
  }

  // Fondo blanco por si la imagen trae transparencia y se exporta a JPEG
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL(mime, quality);
};

export const compressReviewImage = async (file: File): Promise<string> => {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }

  const img = await loadImageFromFile(file);
  const mime: 'image/webp' | 'image/jpeg' = supportsWebpExport() ? 'image/webp' : 'image/jpeg';

  const sideSteps = [MAX_SIDE_PX, 760, 620];
  const qualitySteps = [INITIAL_QUALITY, 0.68, 0.58, 0.48, 0.38];

  for (const side of sideSteps) {
    for (const q of qualitySteps) {
      const dataUrl = renderResizedDataUrl(img, side, mime, q);
      if (dataUrlByteSize(dataUrl) < MAX_BYTES && dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  // Último intento en JPEG compacto si WebP por alguna razón no redujo lo suficiente
  if (mime === 'image/webp') {
    for (const side of [760, 600]) {
      for (const q of [0.68, 0.52, 0.4]) {
        const dataUrl = renderResizedDataUrl(img, side, 'image/jpeg', q);
        if (dataUrlByteSize(dataUrl) < MAX_BYTES && dataUrl.length <= MAX_DATA_URL_LENGTH) {
          return dataUrl;
        }
      }
    }
  }

  throw new Error('La imagen pesa demasiado incluso después de comprimirla. Prueba con otra foto.');
};
