/**
 * MIRIZ — recoloración no destructiva de los atlas GLB AvatarBody/AvatarHead.
 *
 * El GLB original utiliza UN material/textura para rostro + cabello (AvatarHead).
 * Un tinte sobre material.color o un shader que espere un material "Hair" no
 * puede separar estas regiones. En AvatarHead se utiliza una máscara UV que
 * coincide con el atlas JPEG del archivo model.glb verificado.
 *
 * No se modifica el GLB ni la imagen base; cada actualización parte de píxeles
 * inmutables y construye una CanvasTexture propia de la instancia del avatar.
 */
import * as THREE from 'three';
// MIRIZ v3: máscara v2 (cubre costura central y línea del cabello). La PNG anterior
// (miriz_hair_mask_1024.png) puede quedarse en el proyecto; ya no se usa.
import { HAIR_MASK_V2_DATA_URL as hairMaskUrl } from './hairMaskV2';

type AtlasKind = 'AvatarHead' | 'AvatarBody';
const basePixelsCache = new WeakMap<THREE.Texture, ImageData>();
let hairMaskPromise: Promise<Uint8ClampedArray> | null = null;

function rgbFromHex(value: string): [number, number, number] {
  const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value.substring(1) : 'E0AC69';
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function canvasContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo crear un Canvas 2D para los materiales del avatar');
  return ctx;
}

function getBasePixels(baseTexture: THREE.Texture): ImageData {
  const previous = basePixelsCache.get(baseTexture);
  if (previous) return previous;

  const image = baseTexture.image as CanvasImageSource & { width?: number; height?: number };
  const width = Number(image?.width) || 0;
  const height = Number(image?.height) || 0;
  if (!width || !height) throw new Error('AvatarHead/AvatarBody: mapa de textura sin imagen');

  const ctx = canvasContext(width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  basePixelsCache.set(baseTexture, pixels);
  return pixels;
}

async function getHairMask(width: number, height: number): Promise<Uint8ClampedArray> {
  if (width !== 1024 || height !== 1024) {
    throw new Error('La máscara MIRIZ es exclusiva del atlas AvatarHead de 1024 × 1024');
  }
  if (!hairMaskPromise) {
    hairMaskPromise = new Promise<Uint8ClampedArray>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const ctx = canvasContext(1024, 1024);
          ctx.drawImage(image, 0, 0, 1024, 1024);
          const rgba = ctx.getImageData(0, 0, 1024, 1024).data;
          const mask = new Uint8ClampedArray(1024 * 1024);
          for (let i = 0, j = 0; i < rgba.length; i += 4, j++) mask[j] = rgba[i];
          resolve(mask);
        } catch (err) { reject(err); }
      };
      image.onerror = () => reject(new Error('No se pudo cargar la máscara UV de cabello MIRIZ'));
      image.src = hairMaskUrl;
    }).catch((error) => {
      hairMaskPromise = null; // permitir reintento tras un error de carga
      throw error;
    });
  }
  return hairMaskPromise as Promise<Uint8ClampedArray>;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Recolorea usando la textura original, un color elegido y su detalle relativo.
 * Es deliberadamente una aproximación visual, no una simulación física de piel.
 */
function remapPixel(
  data: Uint8ClampedArray,
  index: number,
  target: [number, number, number],
  mean: [number, number, number],
  meanLuma: number,
  hair: boolean,
): [number, number, number] {
  const r = data[index]; const g = data[index + 1]; const b = data[index + 2];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // MIRIZ v2: tope de 1.40 en el cabello (antes 1.70) para que los mechones claros no se "quemen"
  const brightness = clamp(lum / Math.max(1, meanLuma), hair ? 0.55 : 0.65, 1.40);
  const result: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    // En la piel retenemos matices de la textura original (rubor, labios y sombras).
    // En el cabello favorecemos el color de destino sin perder el relieve de los mechones.
    const detail = clamp(data[index + c] / Math.max(1, mean[c]), 0.65, 1.40);
    const multiplier = hair ? (0.85 * brightness + 0.15 * detail) : (0.45 * brightness + 0.55 * detail);
    result[c] = Math.round(clamp(target[c] * multiplier, 0, 255));
  }
  return result;
}

/** El llamador es propietario del CanvasTexture devuelto y debe liberarlo al sustituirlo. */
export async function createMIRIZAvatarAtlas(
  baseTexture: THREE.Texture,
  kind: AtlasKind,
  skinHex?: string,
  hairHex?: string,
): Promise<THREE.CanvasTexture> {
  const base = getBasePixels(baseTexture);
  const { width, height } = base;
  const mask = kind === 'AvatarHead' ? await getHairMask(width, height) : null;
  const src = base.data;
  // MIRIZ v3: caché de combinaciones ya calculadas → volver a un color es instantáneo
  const cacheKey = `${baseTexture.uuid}|${kind}|${skinHex || ''}|${hairHex || ''}`;
  const cachedPixels = composedCache.get(cacheKey);
  if (cachedPixels) {
    composedCache.delete(cacheKey);
    composedCache.set(cacheKey, cachedPixels); // marcar como reciente
    return buildCanvasTexture(cachedPixels, width, height, baseTexture);
  }
  const out = new Uint8ClampedArray(src);

  

const calibratedSkinTones: Record<string, string> = {
  '#FAD8C3': '#EBCDBF', // Porcelana Claro
  '#F1C27D': '#E7C5B2', // Marfil Natural
  '#E0AC69': '#C79E88', // Trigueño Cálido
  '#C68642': '#AF806B', // Canela / Almendra
  '#AE683A': '#996B58', // Bronce Suave
  '#8D5524': '#78523F', // Moreno Cálido
  '#4A2A18': '#463126', // Ébano Profundo
};

const correctedSkinHex = skinHex
  ? (calibratedSkinTones[skinHex.toUpperCase()] ?? skinHex)
  : undefined;

const skinColor = correctedSkinHex
  ? rgbFromHex(correctedSkinHex)
  : null;


  const correctedHairHex = hairHex ? naturalHairHex(hairHex) : undefined;
  const hairColor = correctedHairHex ? rgbFromHex(correctedHairHex) : null;

  const skinMean = [0, 0, 0];
  const hairMean = [0, 0, 0];
  let skinLuma = 0; let hairLuma = 0;
  let skinWeight = 0; let hairWeight = 0;
  for (let i = 0, j = 0; i < src.length; i += 4, j++) {
    const h = mask ? mask[j] / 255 : 0;
    const s = 1 - h;
    for (let c = 0; c < 3; c++) { skinMean[c] += src[i + c] * s; hairMean[c] += src[i + c] * h; }
    const luma = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
    skinLuma += luma * s; hairLuma += luma * h;
    skinWeight += s; hairWeight += h;
  }
  for (let c = 0; c < 3; c++) {
    skinMean[c] /= Math.max(1, skinWeight);
    hairMean[c] /= Math.max(1, hairWeight);
  }
  skinLuma /= Math.max(1, skinWeight);
  hairLuma /= Math.max(1, hairWeight);

  for (let i = 0, j = 0; i < src.length; i += 4, j++) {
    const a = mask ? mask[j] / 255 : 0;
    if (skinColor && a < 0.999) {
      const recolored = remapPixel(src, i, skinColor, skinMean as [number, number, number], skinLuma, false);
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(src[i + c] * a + recolored[c] * (1 - a));
    }
    if (hairColor && a > 0.001) {
      const recolored = remapPixel(src, i, hairColor, hairMean as [number, number, number], hairLuma, true);
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(out[i + c] * (1 - a) + recolored[c] * a);
    }
  }

  composedCache.set(cacheKey, out);
  while (composedCache.size > 8) {
    const oldest = composedCache.keys().next().value as string;
    composedCache.delete(oldest);
  }
  return buildCanvasTexture(out, width, height, baseTexture);
}

const composedCache = new Map<string, Uint8ClampedArray>();

// MIRIZ v2/v3: los swatches de la paleta (avatarService) son colores de interfaz muy
// saturados (#A16207 = ámbar) que sobre la textura real del cabello daban naranja.
// Se traduce cada swatch a un tono de cabello natural; el hex guardado en Firestore
// no cambia, así los avatares existentes conservan su selección. También lo usan los
// peinados 3D externos (Fase 2) para que coincidan con el cabello base.
const CALIBRATED_HAIR_TONES: Record<string, string> = {
  '#1C1917': '#211C1A', // Negro Azabache
  '#3B2219': '#3D2B22', // Castaño Oscuro
  '#5A3825': '#5E4433', // Castaño Medio
  '#78350F': '#6B4630', // Chocolate Cálido
  '#A16207': '#94714D', // Rubio Caramelo
  '#D97706': '#B89660', // Rubio Dorado
  '#9A3412': '#8A4A2F', // Cobrizo / Caoba
  '#9CA3AF': '#A2A2A6', // Gris Perla / Plata
};

export function naturalHairHex(hex: string): string {
  return CALIBRATED_HAIR_TONES[hex.toUpperCase()] ?? hex;
}

function buildCanvasTexture(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  baseTexture: THREE.Texture
): THREE.CanvasTexture {
  const ctx = canvasContext(width, height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(out), width, height), 0, 0);
  const canvas = ctx.canvas;
  const map = new THREE.CanvasTexture(canvas);
  // Replicar la orientación y parámetros de textura de GLTFLoader. Importante:
  // GLTFLoader establece flipY=false para los atlas GLB.
  map.flipY = baseTexture.flipY;
  map.wrapS = baseTexture.wrapS;
  map.wrapT = baseTexture.wrapT;
  map.magFilter = baseTexture.magFilter;
  map.minFilter = baseTexture.minFilter;
  map.anisotropy = baseTexture.anisotropy;
  map.repeat.copy(baseTexture.repeat);
  map.offset.copy(baseTexture.offset);
  map.center.copy(baseTexture.center);
  map.rotation = baseTexture.rotation;
  map.matrixAutoUpdate = baseTexture.matrixAutoUpdate;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}
