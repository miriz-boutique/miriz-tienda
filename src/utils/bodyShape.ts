// MIRIZ D1 · Avatar adaptable a las medidas personales.
//
// El avatar oficial (model.glb) no trae formas de mezcla (morph targets) del cuerpo y, debajo de la
// ropa base, casi no tiene piel: el torso visible ES la malla «outfit_top» y la cadera y las piernas
// son «outfit_bottom». Por eso la silueta se adapta con dos técnicas que no tocan el archivo GLB:
//
//   1. Huesos (estatura y hombros): se alargan o acortan el tronco, las piernas y los brazos, y se
//      separan los hombros. La cabeza, las manos y los pies conservan su tamaño exacto.
//   2. Contornos (busto, cintura y cadera): se ensancha o estrecha el torso en el espacio de reposo,
//      por franjas de altura con transiciones suaves. Los vértices de la cabeza, el cuello, los brazos,
//      las manos y los pies se excluyen según sus pesos de piel.
//
// Todo es reversible: se guardan las posiciones y los huesos originales, y cada cambio se recalcula
// desde ellos (aplicar dos veces da el mismo resultado; «estándar» devuelve el modelo original exacto).
// Las medidas llegan SOLO de useMyMeasurements (M1.1, estado «confirmed»); aquí no se guarda nada.
//
// MIRIZ A1: las prendas 3D independientes (GLB con el mismo esqueleto) se registran con
// `registerGarment()` y reciben EXACTAMENTE la misma deformación de contornos que el cuerpo
// (busto, cintura, cadera). Estatura y hombros ya los siguen por los huesos.
//
// MIRIZ A2: HOLGURA DE LA PRENDA. `setGarmentContours()` recibe los contornos de confección de la
// talla elegida (cm). La prenda se separa del cuerpo hasta ese contorno (holgura positiva); nunca se
// encoge por debajo del cuerpo (debajo de la camiseta del avatar oficial no hay cuerpo). El cuerpo NO
// cambia con la talla: solo cambia la prenda. Se representa el contorno, no la caída de la tela.
import * as THREE from 'three';
import type { BodyMeasurements } from '../types/index';

/**
 * Medidas del avatar estándar, tomadas de su propia malla (model.glb oficial, en reposo):
 * - estatura: coronilla a 1,745 m con zapatos (≈ 174 cm descalza);
 * - busto 91,5 cm, cintura 67,8 cm y cadera 101,0 cm: contornos de la superficie visible
 *   (ropa base ajustada, sin las mangas) a 1,30 m, 1,14 m y 0,90 m de altura;
 * - hombros ≈ 37 cm de punta a punta: ESTIMADO (las articulaciones de los hombros están a 30 cm una de
 *   otra y se suma el volumen del hombro). Es la única referencia que no sale de un corte directo de la malla.
 * Si las medidas de la clienta son iguales a estas, el avatar no cambia.
 */
export const BODY_REFERENCE = {
  heightCm: 174,
  bustCm: 91.5,
  waistCm: 67.8,
  hipCm: 101,
  shoulderCm: 37
} as const;

export type BodyShapeKey = keyof typeof BODY_REFERENCE;

/**
 * Rango VISUAL del avatar (no limita lo que la clienta puede guardar en M1.1).
 * Fuera de este rango, el avatar se muestra en el límite más cercano y se avisa.
 */
export const BODY_SHAPE_LIMITS: Record<BodyShapeKey, { min: number; max: number }> = {
  heightCm: { min: 140, max: 190 },
  bustCm: { min: 72, max: 125 },
  waistCm: { min: 56, max: 110 },
  hipCm: { min: 82, max: 135 },
  shoulderCm: { min: 30, max: 44 }
};

export const BODY_SHAPE_LABELS: Record<BodyShapeKey, string> = {
  heightCm: 'Estatura',
  bustCm: 'Busto',
  waistCm: 'Cintura',
  hipCm: 'Cadera',
  shoulderCm: 'Hombros'
};

export interface BodyShapeTargets {
  /** true si al menos una medida cambia la silueta */
  active: boolean;
  /** valores que usa el avatar (cm), ya limitados al rango visual */
  values: Record<BodyShapeKey, number>;
  /** medidas que la clienta no registró: se usa la del avatar estándar */
  missing: BodyShapeKey[];
  /** medidas fuera del rango visual: se muestran en el límite */
  clamped: BodyShapeKey[];
}

const KEYS: BodyShapeKey[] = ['heightCm', 'bustCm', 'waistCm', 'hipCm', 'shoulderCm'];

/** Convierte las medidas confirmadas en los objetivos del avatar. Sin medidas → avatar estándar. */
export function computeBodyShapeTargets(m?: BodyMeasurements | null): BodyShapeTargets {
  const values = { ...BODY_REFERENCE } as Record<BodyShapeKey, number>;
  const missing: BodyShapeKey[] = [];
  const clamped: BodyShapeKey[] = [];
  let active = false;
  KEYS.forEach((k) => {
    const raw = m ? (m as Record<string, unknown>)[k] : undefined;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
      missing.push(k);
      return;
    }
    const { min, max } = BODY_SHAPE_LIMITS[k];
    const v = Math.min(max, Math.max(min, raw));
    if (v !== raw) clamped.push(k);
    values[k] = v;
    if (Math.abs(v - BODY_REFERENCE[k]) > 0.05) active = true;
  });
  return { active, values, missing, clamped };
}

/** Clave estable para saber si hay que recalcular (evita trabajo repetido). */
export function bodyShapeKey(t: BodyShapeTargets): string {
  return KEYS.map((k) => t.values[k].toFixed(1)).join('|');
}

// ---------------------------------------------------------------------------------------------
// Perfil de contornos por altura
// ---------------------------------------------------------------------------------------------

export interface BodyBands {
  neckY: number;
  upperChestY: number;
  bustY: number;
  underBustY: number;
  waistY: number;
  highHipY: number;
  hipY: number;
  thighY: number;
  lowThighY: number;
  kneeY: number;
}

/** Franjas del avatar oficial (en metros, en reposo, con los pies en y = 0). */
export const OFFICIAL_BANDS: BodyBands = {
  neckY: 1.465,
  upperChestY: 1.4,
  bustY: 1.3,
  underBustY: 1.22,
  waistY: 1.14,
  highHipY: 1.04,
  hipY: 0.9,
  thighY: 0.78,
  lowThighY: 0.64,
  kneeY: 0.52
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Factor de escala radial (1 = sin cambio) para una altura y en reposo.
 * sB, sW, sH = medida de la clienta ÷ medida del avatar estándar (busto, cintura, cadera).
 */
export function radialFactorAt(y: number, sB: number, sW: number, sH: number, b: BodyBands = OFFICIAL_BANDS): number {
  const pts: Array<[number, number]> = [
    [b.kneeY, 1],
    [b.lowThighY, 1 + 0.3 * (sH - 1)],
    [b.thighY, 1 + 0.7 * (sH - 1)],
    [b.hipY, sH],
    [b.highHipY, (sW + sH) / 2],
    [b.waistY, sW],
    [b.underBustY, (sW + sB) / 2],
    [b.bustY, sB],
    [b.upperChestY, 1 + 0.4 * (sB - 1)],
    [b.neckY, 1]
  ];
  if (y <= pts[0][0] || y >= pts[pts.length - 1][0]) return 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, f0] = pts[i];
    const [y1, f1] = pts[i + 1];
    if (y >= y0 && y <= y1) {
      const t = smooth((y - y0) / (y1 - y0));
      return f0 + (f1 - f0) * t;
    }
  }
  return 1;
}

// ---------------------------------------------------------------------------------------------
// MIRIZ A2 · Holgura de la prenda por talla
// ---------------------------------------------------------------------------------------------

/** Contornos de confección (cm) de la talla elegida. Todos opcionales. */
export interface GarmentContours {
  bustCm?: number;
  waistCm?: number;
  /** contorno del borde inferior (si la tabla tiene cadera se usa esa; si no, la cintura) */
  hemCm?: number;
}

/** Holgura visual máxima (factor radial): por encima se muestra en el límite y se avisa. */
export const GARMENT_EASE_MAX_FACTOR = 1.45;

export interface GarmentEaseProfile {
  /** factor radial extra de la prenda (≥ 1) en cada franja clave */
  bust: number;
  waist: number;
  hem: number;
  /** true si alguna holgura se mostró recortada al límite visual */
  capped: boolean;
}

const lerpSmooth = (pts: Array<[number, number]>, y: number) => {
  if (y <= pts[0][0]) return pts[0][1];
  if (y >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, v0] = pts[i];
    const [y1, v1] = pts[i + 1];
    if (y >= y0 && y <= y1) return v0 + (v1 - v0) * smooth((y - y0) / (y1 - y0));
  }
  return pts[pts.length - 1][1];
};

/**
 * Perfil de holgura: factor radial de la prenda (sobre el cuerpo ya adaptado) para una altura y.
 * body = contornos del cuerpo que MUESTRA el avatar (cm). Debajo del busto la prenda baja recta hacia
 * la cintura y el borde (contorno de la tabla); el cuerpo se estrecha, así que la tela se separa.
 * Encima del busto la holgura se reduce hasta el cuello (el escote no se agranda).
 */
export function garmentEaseFactorAt(
  y: number,
  body: { bustCm: number; waistCm: number; hipCm: number },
  g: GarmentContours,
  b: BodyBands = OFFICIAL_BANDS
): number {
  const G_bust = g.bustCm ?? body.bustCm;
  const G_waist = g.waistCm ?? G_bust;
  const G_hem = g.hemCm ?? G_waist;
  const bodyAt = lerpSmooth([
    [b.hipY, body.hipCm],
    [b.highHipY, (body.waistCm + body.hipCm) / 2],
    [b.waistY, body.waistCm],
    [b.underBustY, (body.waistCm + body.bustCm) / 2],
    [b.bustY, body.bustCm]
  ], Math.min(y, b.bustY));
  const garmentAt = lerpSmooth([
    [b.hipY, G_hem],
    [b.highHipY, G_hem],
    [b.waistY, G_waist],
    [b.bustY, G_bust]
  ], Math.min(y, b.bustY));
  const eAtOrBelowBust = Math.min(GARMENT_EASE_MAX_FACTOR, Math.max(1, garmentAt / Math.max(1, bodyAt)));
  if (y <= b.bustY) return eAtOrBelowBust;
  // encima del busto: 40 % de la holgura del busto en la parte alta del pecho y nada en el cuello
  const eBust = Math.min(GARMENT_EASE_MAX_FACTOR, Math.max(1, G_bust / Math.max(1, body.bustCm)));
  if (y >= b.neckY) return 1;
  if (y <= b.upperChestY) return eBust + (1 + 0.4 * (eBust - 1) - eBust) * smooth((y - b.bustY) / (b.upperChestY - b.bustY));
  return 1 + 0.4 * (eBust - 1) * (1 - smooth((y - b.upperChestY) / (b.neckY - b.upperChestY)));
}

/** Contorno de la prenda (cm) a una altura y ≤ busto: baja recta del busto a la cintura y al borde. */
export function garmentContourAt(
  y: number,
  body: { bustCm: number; waistCm: number; hipCm: number },
  g: GarmentContours,
  b: BodyBands = OFFICIAL_BANDS
): number {
  const G_bust = g.bustCm ?? body.bustCm;
  const G_waist = g.waistCm ?? G_bust;
  const G_hem = g.hemCm ?? G_waist;
  return lerpSmooth([
    [b.hipY, G_hem],
    [b.highHipY, G_hem],
    [b.waistY, G_waist],
    [b.bustY, G_bust]
  ], Math.min(y, b.bustY));
}

/** Resumen de la holgura en las franjas clave (para diagnóstico, postura de brazos y pruebas). */
export function garmentEaseProfile(
  body: { bustCm: number; waistCm: number; hipCm: number },
  g: GarmentContours,
  b: BodyBands = OFFICIAL_BANDS
): GarmentEaseProfile {
  const raw = (G: number | undefined, B: number) => (G ? G / B : 1);
  const G_bust = g.bustCm;
  const G_waist = g.waistCm ?? G_bust;
  const G_hem = g.hemCm ?? G_waist;
  const rawMax = Math.max(raw(G_bust, body.bustCm), raw(G_waist, body.waistCm), raw(G_hem, (body.waistCm + body.hipCm) / 2));
  return {
    bust: garmentEaseFactorAt(b.bustY, body, g, b),
    waist: garmentEaseFactorAt(b.waistY, body, g, b),
    hem: garmentEaseFactorAt(b.highHipY, body, g, b),
    capped: rawMax > GARMENT_EASE_MAX_FACTOR + 1e-6
  };
}

/** Clave estable de unos contornos (para no recalcular de más). */
export const garmentContoursKey = (g?: GarmentContours | null) =>
  g ? [g.bustCm, g.waistCm, g.hemCm].map((v) => (typeof v === 'number' ? v.toFixed(1) : '-')).join('|') : 'none';

// ---------------------------------------------------------------------------------------------
// Aplicación sobre el modelo 3D
// ---------------------------------------------------------------------------------------------

/** Mallas que forman la silueta del avatar oficial (piel visible + ropa base ceñida). */
const SHAPE_MESHES = /^(avatarbody|outfit_top|outfit_bottom)$/i;
/** Huesos cuyos vértices NO se ensanchan (cabeza, cuello, brazos, manos, rodilla para abajo). */
const EXCLUDED_JOINTS = /(neck|head|eye|arm|hand|thumb|index|middle|ring|pinky|leg$|foot|toe)/i;
const isUpLeg = (n: string) => /upleg/i.test(n);

const norm = (n: string) => n.toLowerCase().replace(/^mixamorig[:_]?/, '').replace(/[^a-z0-9]/g, '');

interface MeshShapeData {
  mesh: THREE.SkinnedMesh;
  original: Float32Array; // posiciones originales (espacio local de la malla)
  shaped: THREE.BufferAttribute;
  restWorld: Float32Array; // posición de reposo en el mundo (m)
  mask: Float32Array; // 0 = no se ensancha, 1 = se ensancha por completo
  invRest: THREE.Matrix4[]; // por vértice: inversa del reposo del hueso dominante (compartidas)
  invIndex: Uint8Array;
  originalAttribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  /** MIRIZ A1: true = prenda acoplada (no participa en el cálculo del eje del cuerpo) */
  garment?: boolean;
}

export interface BodyShapeResult {
  heightM: number; // estatura visual resultante (m)
  armAbductionExtra: number; // radianes extra para separar los brazos del torso en la postura natural
}

/**
 * Adaptador de silueta. Se crea UNA vez por modelo, con los huesos en su postura de reposo
 * (antes de aplicar la postura natural). Si el modelo no es compatible, `supported` es false
 * y nada cambia.
 */
export class AvatarBodyShaper {
  readonly supported: boolean;
  readonly reason: string;
  private meshes: MeshShapeData[] = [];
  private bones = new Map<string, THREE.Bone>();
  private pristine = new Map<string, THREE.Vector3>(); // posición local original de cada hueso
  private centerZ: Float32Array = new Float32Array(0);
  /** MIRIZ A2: radio del contorno del busto (casco convexo, reposo original) en 72 direcciones */
  private bustHullR: Float32Array = new Float32Array(0);
  private binMin = 0;
  private binSize = 0.02;
  private legLen = 0.858;
  private torsoLen = 0.533;
  private clavicleX = 0.089;
  private baseHeight = 1.745;
  private lastKey = '';
  /** MIRIZ A1: matriz de mundo de cada hueso en el reposo ORIGINAL (para registrar prendas después) */
  private restBoneWorld = new Map<string, THREE.Matrix4>();
  /** MIRIZ A1: últimos factores aplicados (busto, cintura, cadera) */
  private lastFactors: [number, number, number] = [1, 1, 1];
  /** MIRIZ A2: contornos de la talla elegida y valores del cuerpo que muestra el avatar */
  private garmentContours: GarmentContours | null = null;
  private lastBody = { bustCm: BODY_REFERENCE.bustCm as number, waistCm: BODY_REFERENCE.waistCm as number, hipCm: BODY_REFERENCE.hipCm as number };

  constructor(root: THREE.Object3D, bones: THREE.Bone[]) {
    bones.forEach((b) => {
      this.bones.set(norm(b.name), b);
      this.pristine.set(b.uuid, b.position.clone());
    });
    const need = ['hips', 'spine', 'spine1', 'spine2', 'neck', 'leftarm', 'rightarm', 'leftupleg', 'leftleg', 'leftfoot', 'rightleg', 'rightfoot'];
    const missingBone = need.find((n) => !this.bones.has(n));
    const skinned: THREE.SkinnedMesh[] = [];
    root.traverse((c) => {
      const sm = c as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh && SHAPE_MESHES.test(sm.name)) skinned.push(sm);
    });
    if (missingBone) {
      this.supported = false;
      this.reason = `falta el hueso ${missingBone}`;
      return;
    }
    if (!skinned.some((m) => /outfit_top/i.test(m.name)) || !skinned.some((m) => /outfit_bottom/i.test(m.name))) {
      this.supported = false;
      this.reason = 'el modelo no tiene las mallas del avatar oficial';
      return;
    }
    root.updateMatrixWorld(true);
    bones.forEach((b) => this.restBoneWorld.set(b.uuid, b.matrixWorld.clone()));
    const wp = (n: string) => this.bones.get(n)!.getWorldPosition(new THREE.Vector3());
    this.legLen = wp('leftupleg').y - wp('leftfoot').y;
    this.torsoLen = wp('neck').y - wp('hips').y;
    this.clavicleX = Math.abs(wp('leftarm').x - this.bones.get('leftarm')!.parent!.getWorldPosition(new THREE.Vector3()).x) || 0.089;
    const top = this.bones.get('headtopend');
    if (top) this.baseHeight = top.getWorldPosition(new THREE.Vector3()).y;

    skinned.forEach((sm) => this.meshes.push(this.prepareMesh(sm)));
    this.computeCenters();
    this.computeBustHull();
    this.supported = true;
    this.reason = '';
  }

  private prepareMesh(sm: THREE.SkinnedMesh, useRestBones = false): MeshShapeData {
    const geo = sm.geometry;
    const attr = geo.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    const n = attr.count;
    const original = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      original[i * 3] = attr.getX(i);
      original[i * 3 + 1] = attr.getY(i);
      original[i * 3 + 2] = attr.getZ(i);
    }
    // Se reemplaza por una copia en coma flotante (el GLB guarda las posiciones cuantizadas)
    const shaped = new THREE.BufferAttribute(original.slice(), 3);
    geo.setAttribute('position', shaped);

    const skel = sm.skeleton;
    // Matriz de reposo por hueso: local de la malla → mundo
    // MIRIZ A1: una prenda se registra con el avatar ya en postura; se usa el reposo ORIGINAL guardado
    const rest = skel.bones.map((bone, j) =>
      new THREE.Matrix4()
        .copy(sm.matrixWorld)
        .multiply(sm.bindMatrixInverse)
        .multiply((useRestBones && this.restBoneWorld.get(bone.uuid)) || bone.matrixWorld)
        .multiply(skel.boneInverses[j])
        .multiply(sm.bindMatrix)
    );
    const invRest = rest.map((m) => m.clone().invert());
    const skinIndex = geo.getAttribute('skinIndex');
    const skinWeight = geo.getAttribute('skinWeight');
    const excluded = skel.bones.map((b) => EXCLUDED_JOINTS.test(norm(b.name)) && !isUpLeg(b.name));
    const restWorld = new Float32Array(n * 3);
    const mask = new Float32Array(n);
    const invIndex = new Uint8Array(n);
    const v = new THREE.Vector3();
    const acc = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(original[i * 3], original[i * 3 + 1], original[i * 3 + 2]);
      acc.set(0, 0, 0);
      let wsum = 0;
      let ex = 0;
      let best = 0;
      let bestW = -1;
      for (let k = 0; k < 4; k++) {
        const j = skinIndex.getComponent(i, k);
        const w = skinWeight.getComponent(i, k);
        if (w <= 0) continue;
        acc.addScaledVector(tmp.copy(v).applyMatrix4(rest[j]), w);
        wsum += w;
        if (excluded[j]) ex += w;
        if (w > bestW) { bestW = w; best = j; }
      }
      if (wsum > 0) acc.multiplyScalar(1 / wsum);
      restWorld[i * 3] = acc.x;
      restWorld[i * 3 + 1] = acc.y;
      restWorld[i * 3 + 2] = acc.z;
      mask[i] = wsum > 0 ? Math.max(0, 1 - ex / wsum) : 0;
      invIndex[i] = best;
    }
    return { mesh: sm, original, shaped, restWorld, mask, invRest, invIndex, originalAttribute: attr };
  }

  /** Centro (z) del torso por franja de 2 cm, para ensanchar alrededor del eje real del cuerpo. */
  private computeCenters() {
    const yMin = 0.3;
    const yMax = 1.6;
    const bins = Math.ceil((yMax - yMin) / this.binSize);
    const zMin = new Float32Array(bins).fill(Infinity);
    const zMax = new Float32Array(bins).fill(-Infinity);
    this.meshes.forEach((d) => {
      if (d.garment) return;
      for (let i = 0; i < d.mask.length; i++) {
        if (d.mask[i] < 0.6) continue;
        const y = d.restWorld[i * 3 + 1];
        const b = Math.floor((y - yMin) / this.binSize);
        if (b < 0 || b >= bins) continue;
        const z = d.restWorld[i * 3 + 2];
        if (z < zMin[b]) zMin[b] = z;
        if (z > zMax[b]) zMax[b] = z;
      }
    });
    const hipsZ = this.bones.get('hips')!.getWorldPosition(new THREE.Vector3()).z;
    const raw = new Float32Array(bins);
    for (let b = 0; b < bins; b++) raw[b] = Number.isFinite(zMin[b]) ? (zMin[b] + zMax[b]) / 2 : hipsZ;
    // suavizado (promedio de 5 franjas) para que no haya escalones
    this.centerZ = new Float32Array(bins);
    for (let b = 0; b < bins; b++) {
      let s = 0;
      let c = 0;
      for (let o = -2; o <= 2; o++) {
        const k = b + o;
        if (k >= 0 && k < bins) { s += raw[k]; c++; }
      }
      this.centerZ[b] = s / c;
    }
    this.binMin = yMin;
  }

  /**
   * MIRIZ A2: contorno del busto como casco convexo (la tela pasa por encima del escote entre los
   * pechos), en coordenadas polares alrededor del eje del cuerpo a la altura del busto.
   */
  private computeBustHull() {
    const N = 72;
    const yB = OFFICIAL_BANDS.bustY;
    const cz = this.centerAt(yB);
    const pts: [number, number][] = [];
    this.meshes.forEach((d) => {
      if (d.garment) return;
      for (let i = 0; i < d.mask.length; i++) {
        if (d.mask[i] < 0.6) continue;
        if (Math.abs(d.restWorld[i * 3 + 1] - yB) > 0.015) continue;
        pts.push([d.restWorld[i * 3], d.restWorld[i * 3 + 2] - cz]);
      }
    });
    this.bustHullR = new Float32Array(0);
    if (pts.length < 8) return;
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo: number[][] = [];
    const up: number[][] = [];
    for (const q of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let k = pts.length - 1; k >= 0; k--) { const q = pts[k]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    const hull = lo.slice(0, -1).concat(up.slice(0, -1));
    const R = new Float32Array(N);
    for (let a = 0; a < N; a++) {
      const th = (a / N) * Math.PI * 2;
      const dx = Math.cos(th);
      const dz = Math.sin(th);
      let best = 0;
      for (let k = 0; k < hull.length; k++) {
        const [ax, az] = hull[k];
        const [bx, bz] = hull[(k + 1) % hull.length];
        // rayo (0,0)+t·(dx,dz) contra el segmento a-b
        const ex = bx - ax;
        const ez = bz - az;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = (ax * ez - az * ex) / den;
        const u = (ax * dz - az * dx) / den;
        if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
      }
      R[a] = best;
    }
    this.bustHullR = R;
  }

  /** radio del casco del busto (reposo original) en la dirección th, interpolado */
  private bustRadiusAt(th: number) {
    const N = this.bustHullR.length;
    const f = (((th / (Math.PI * 2)) % 1) + 1) % 1 * N;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const t = f - Math.floor(f);
    return this.bustHullR[i0] * (1 - t) + this.bustHullR[i1] * t;
  }

  private centerAt(y: number) {
    const b = Math.min(this.centerZ.length - 1, Math.max(0, Math.floor((y - this.binMin) / this.binSize)));
    return this.centerZ[b];
  }

  /**
   * Aplica la silueta. Deja los huesos en su NUEVA postura de reposo (el visor vuelve a aplicar
   * la postura natural después) y devuelve las posiciones de reposo para que el visor las guarde.
   */
  apply(targets: BodyShapeTargets): BodyShapeResult & { restPositions: Map<string, THREE.Vector3> } {
    const t = targets.values;
    const sB = t.bustCm / BODY_REFERENCE.bustCm;
    const sW = t.waistCm / BODY_REFERENCE.waistCm;
    const sH = t.hipCm / BODY_REFERENCE.hipCm;
    const restPositions = new Map<string, THREE.Vector3>();
    if (!this.supported) return { heightM: this.baseHeight, armAbductionExtra: 0, restPositions };

    const key = bodyShapeKey(targets);
    // 1) Contornos: desde las posiciones originales (reversible e idempotente)
    if (key !== this.lastKey) {
      this.lastFactors = [sB, sW, sH];
      this.lastBody = { bustCm: t.bustCm, waistCm: t.waistCm, hipCm: t.hipCm };
      this.meshes.forEach((d) => this.shapeMesh(d));
      this.lastKey = key;
    }

    // 2) Huesos: estatura (tronco, piernas, brazos) y ancho de hombros
    const k = 1 + (t.heightCm - BODY_REFERENCE.heightCm) / 100 / (this.legLen + this.torsoLen);
    const halfShoulder = (t.shoulderCm - BODY_REFERENCE.shoulderCm) / 200; // m por lado
    const fClav = 1 + halfShoulder / this.clavicleX;
    const scaleBy: Record<string, number> = {
      spine: k, spine1: k, spine2: k, neck: k,
      leftleg: k, rightleg: k, leftfoot: k, rightfoot: k,
      leftforearm: k, rightforearm: k, leftforearm1: k, rightforearm1: k, leftforearm2: k, rightforearm2: k,
      lefthand: k, righthand: k,
      leftarm: fClav, rightarm: fClav
    };
    this.bones.forEach((bone, name) => {
      const base = this.pristine.get(bone.uuid)!;
      const f = scaleBy[name] ?? 1;
      const pos = base.clone().multiplyScalar(f);
      restPositions.set(bone.uuid, pos);
    });
    // Las piernas se acortan/alargan desde la cadera: se sube/baja la cadera para mantener los pies en el piso
    const hips = this.bones.get('hips')!;
    const hipsPos = restPositions.get(hips.uuid)!;
    const dy = (k - 1) * this.legLen;
    if (hips.parent) {
      // dirección «arriba» del mundo expresada en el espacio del padre de la cadera
      const up = new THREE.Vector3(0, 1, 0).transformDirection(new THREE.Matrix4().copy(hips.parent.matrixWorld).invert());
      const parentScale = new THREE.Vector3().setFromMatrixScale(hips.parent.matrixWorld).y || 1;
      hipsPos.addScaledVector(up, dy / parentScale);
    } else {
      hipsPos.y += dy;
    }

    const heightM = this.baseHeight + (t.heightCm - BODY_REFERENCE.heightCm) / 100;
    // Torso más ancho → brazos un poco más separados en la postura natural (sin atravesar la ropa)
    let widest = Math.max(sB, sH, sW * 0.9, 1);
    // MIRIZ A2: una prenda con holgura también separa un poco los brazos (sin cambiar nada si no hay prenda)
    const ease = this.currentEase();
    if (ease) widest = Math.max(widest, sB * ease.bust, sW * ease.waist * 0.9, ((sW + sH) / 2) * ease.hem);
    const armAbductionExtra = THREE.MathUtils.clamp((widest - 1) * 0.55, 0, 0.26);
    return { heightM, armAbductionExtra, restPositions };
  }

  /** Contornos de una malla (desde sus posiciones originales: reversible e idempotente). */
  /** MIRIZ A2: perfil de holgura vigente (null = sin prenda registrada o sin contornos). */
  private currentEase(): GarmentEaseProfile | null {
    if (!this.garmentContours || !this.meshes.some((d) => d.garment)) return null;
    return garmentEaseProfile(this.lastBody, this.garmentContours);
  }

  private shapeMesh(d: MeshShapeData) {
    const [sB, sW, sH] = this.lastFactors;
    const contours = d.garment ? this.garmentContours : null; // la holgura solo afecta a la prenda
    const drape = contours && this.bustHullR.length > 0;
    const body = this.lastBody;
    const yB = OFFICIAL_BANDS.bustY;
    const BLEND = 0.05; // transición de 5 cm sobre el busto entre la caída y el perfil del pecho
    const p = new THREE.Vector3();
    const arr = d.shaped.array as Float32Array;
    arr.set(d.original);
    for (let i = 0; i < d.mask.length; i++) {
      const m = d.mask[i];
      if (m <= 0) continue;
      const y = d.restWorld[i * 3 + 1];
      const fBody = radialFactorAt(y, sB, sW, sH);
      if (!contours && Math.abs(fBody - 1) < 1e-4) continue; // sin talla: exactamente igual que D1/A1
      const sBody = 1 + (fBody - 1) * m; // silueta D1 (igual que el cuerpo)
      let s = sBody;
      if (contours) {
        // perfil radial (encima del busto y como respaldo)
        const sRadial = sBody * (1 + (garmentEaseFactorAt(y, body, contours) - 1) * m);
        s = sRadial;
        if (drape && y < yB + BLEND) {
          // CAÍDA RECTA DESDE EL BUSTO: debajo del busto la tela toma la forma del contorno del busto
          // (casco convexo), reducida al contorno de confección de esa altura, y nunca entra en el cuerpo.
          const cz = this.centerAt(y);
          const ox = d.restWorld[i * 3] * sBody;
          const oz = (d.restWorld[i * 3 + 2] - cz) * sBody;
          const rv = Math.hypot(ox, oz);
          if (rv > 1e-5) {
            const yy = Math.min(y, yB);
            const gAt = garmentContourAt(yy, body, contours);
            const rDrape = this.bustRadiusAt(Math.atan2(oz, ox)) * sB * (gAt / body.bustCm);
            const rT = Math.min(rv * GARMENT_EASE_MAX_FACTOR, Math.max(rv, rDrape));
            const sDrape = sBody * (1 + (rT / rv - 1) * m);
            const w = y <= yB ? 0 : smooth((y - yB) / BLEND); // 0 = caída, 1 = perfil radial
            s = sDrape * (1 - w) + sRadial * w;
          }
        }
      }
      if (contours && Math.abs(s - 1) < 1e-6) continue;
      const cz = this.centerAt(y);
      const x = d.restWorld[i * 3];
      const z = d.restWorld[i * 3 + 2];
      // desplazamiento en el mundo → espacio local de la malla
      p.set(x * (s - 1), 0, (z - cz) * (s - 1));
      const inv = d.invRest[d.invIndex[i]];
      const e = inv.elements;
      arr[i * 3] += e[0] * p.x + e[4] * p.y + e[8] * p.z;
      arr[i * 3 + 1] += e[1] * p.x + e[5] * p.y + e[9] * p.z;
      arr[i * 3 + 2] += e[2] * p.x + e[6] * p.y + e[10] * p.z;
    }
    d.shaped.needsUpdate = true;
    d.mesh.geometry.computeBoundingBox();
    d.mesh.geometry.computeBoundingSphere();
  }

  /**
   * MIRIZ A1: registra una prenda 3D acoplada (SkinnedMesh ya enlazada a los huesos del avatar).
   * Recibe la misma deformación de busto, cintura y cadera que el cuerpo, ahora y en cada cambio
   * de medidas. Se puede llamar con el avatar en cualquier postura. Devuelve false si no aplica.
   */
  registerGarment(sm: THREE.SkinnedMesh): boolean {
    if (!this.supported || !sm.isSkinnedMesh || !sm.skeleton) return false;
    if (this.meshes.some((d) => d.mesh === sm)) return true;
    if (sm.skeleton.bones.some((b) => !this.restBoneWorld.has(b.uuid))) return false; // otro esqueleto
    sm.updateMatrixWorld(true);
    const d = this.prepareMesh(sm, true);
    d.garment = true;
    this.meshes.push(d);
    this.shapeMesh(d);
    return true;
  }

  /**
   * MIRIZ A2: contornos de confección de la talla elegida (null = la prenda se ciñe al cuerpo, como en A1).
   * Solo se vuelven a calcular las prendas: el cuerpo no cambia. Devuelve el perfil aplicado.
   */
  setGarmentContours(c: GarmentContours | null): GarmentEaseProfile | null {
    const clean: GarmentContours | null = c
      ? {
          bustCm: c.bustCm && c.bustCm > 0 ? c.bustCm : undefined,
          waistCm: c.waistCm && c.waistCm > 0 ? c.waistCm : undefined,
          hemCm: c.hemCm && c.hemCm > 0 ? c.hemCm : undefined
        }
      : null;
    const empty = !clean || (clean.bustCm === undefined && clean.waistCm === undefined && clean.hemCm === undefined);
    const next = empty ? null : clean;
    if (garmentContoursKey(next) !== garmentContoursKey(this.garmentContours)) {
      this.garmentContours = next;
      this.meshes.forEach((d) => { if (d.garment) this.shapeMesh(d); });
    }
    return this.currentEase();
  }

  /** MIRIZ A2: perfil de holgura vigente (diagnóstico). */
  get garmentEase(): GarmentEaseProfile | null {
    return this.currentEase();
  }

  /** MIRIZ A1: retira una prenda registrada y le devuelve su geometría original. */
  unregisterGarment(sm: THREE.SkinnedMesh) {
    const i = this.meshes.findIndex((d) => d.mesh === sm && d.garment);
    if (i < 0) return;
    const d = this.meshes[i];
    d.mesh.geometry.setAttribute('position', d.originalAttribute);
    this.meshes.splice(i, 1);
  }

  /** MIRIZ A1: número de prendas registradas (diagnóstico y pruebas). */
  get garmentCount() {
    return this.meshes.filter((d) => d.garment).length;
  }

  /** Devuelve la malla y los huesos a su estado original exacto. */
  dispose() {
    this.meshes.forEach((d) => {
      d.mesh.geometry.setAttribute('position', d.originalAttribute);
      d.mesh.geometry.computeBoundingBox();
      d.mesh.geometry.computeBoundingSphere();
    });
    this.meshes = [];
    this.lastKey = '';
  }
}
