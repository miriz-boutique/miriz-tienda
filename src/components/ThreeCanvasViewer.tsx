import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { AvatarBodyShaper, BODY_REFERENCE, bodyShapeKey, computeBodyShapeTargets, garmentContoursKey, type BodyShapeTargets, type GarmentContours, type GarmentEaseProfile } from '../utils/bodyShape'; // MIRIZ D1 + A2
import type { BodyMeasurements } from '../types/index'; // MIRIZ D1
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createMIRIZAvatarAtlas, naturalHairHex } from '../utils/avatarAtlasColor';

export type FramingMode = 'cuerpo-completo' | 'parte-superior' | 'detalles';
export type ViewAngle = 'frente' | '3/4' | 'lateral' | 'espalda';
export type AvatarPose = 'natural' | 'original';

export interface DetectedArmChains {
  leftShoulder?: string;
  leftArm?: string;
  leftForeArm?: string;
  leftHand?: string;

  rightShoulder?: string;
  rightArm?: string;
  rightForeArm?: string;
  rightHand?: string;
}

export type MeshRole = 'skin' | 'hair' | 'garment' | 'facial_detail' | 'head_atlas' | 'other';

export interface MeshInspectionInfo {
  name: string;
  isSkinned: boolean;
  vertexCount: number;
  bonesCount: number;
  materialNames: string[];
  role: MeshRole;
}

export interface ModelStats {
  meshCount: number;
  skinnedMeshCount: number;
  vertexCount: number;
  heightUnits: number;
  name: string;
  hasSkeleton: boolean;
  boneCount: number;
  boneNames: string[];
  riggingStatus: 'rigged_compatible' | 'rigged_no_arm_bones' | 'static_mesh_only';
  armBoneNames: { left?: string; right?: string };
  armChains?: DetectedArmChains;
  meshesInfo?: MeshInspectionInfo[];
  animationClipsCount: number;
  canApplyNaturalPose: boolean;
  activePose: AvatarPose;
  hasPosedArmsNaturally?: boolean;
  skinMeshCount?: number;
  hairMeshCount?: number;
  /** MIRIZ v2: cantidad de mallas de ropa del GLB que pueden recolorearse con la prenda elegida */
  garmentMeshCount?: number;
}

/** MIRIZ D1: resultado de adaptar la silueta a las medidas */
export interface BodyShapeInfo {
  supported: boolean;
  reason?: string;
  targets: BodyShapeTargets;
}

export interface ThreeCanvasViewerHandle {
  setCameraAngle: (angle: ViewAngle) => void;
  setFramingMode: (mode: FramingMode) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  applyPose: (pose: AvatarPose) => boolean;
  setSkinTone: (tone: string) => void;
  setHairColor: (color: string) => void;
  /**
   * MIRIZ v5 (personalizador): 'cuerpo' = avatar completo de frente;
   * 'rostro' = cabeza, cabello y hombros, conservando el ángulo actual.
   * instant = sin animación (preferencia "reducir movimiento").
   */
  focusView: (view: 'cuerpo' | 'rostro', instant?: boolean) => void;
  /** MIRIZ v5: true si la clienta está girando/acercando ahora o lo hizo hace menos de `withinMs` */
  isUserInteracting: (withinMs?: number) => boolean;
}

interface ThreeCanvasViewerProps {
  modelArrayBuffer: ArrayBuffer | null;
  modelName?: string;
  skinTone?: string;
  hairColor?: string;
  /** MIRIZ v2: color (hex) de la prenda seleccionada; se aplica a las mallas de ropa del GLB */
  garmentColor?: string;
  /** MIRIZ v3: GLB de una prenda superior (polo, top, blusa…) que reemplaza al polo base */
  topAssetUrl?: string;
  /**
   * MIRIZ D1: medidas CONFIRMADAS de la clienta (M1.1, useMyMeasurements) para adaptar la silueta.
   * null/undefined = avatar estándar. El visor no guarda nada: solo deforma el modelo en memoria.
   */
  bodyMeasurements?: BodyMeasurements | null;
  /** D1.1c: margen de encuadre opcional. Predeterminado 1.24, sin cambios para otros visores. */
  fullBodyMargin?: number;
  /** MIRIZ D1: se informa qué silueta se aplicó (o por qué no se pudo). */
  onBodyShapeApplied?: (info: BodyShapeInfo) => void;
  /**
   * MIRIZ A2: contornos de confección (cm) de la talla elegida. Solo cambian la PRENDA acoplada
   * (topAssetUrl): se separa del cuerpo hasta ese contorno. El cuerpo no cambia. null = ceñida (A1).
   */
  garmentContours?: GarmentContours | null;
  /** MIRIZ A2: holgura aplicada a la prenda (null = sin prenda 3D o sin contornos). */
  onGarmentEaseApplied?: (ease: GarmentEaseProfile | null) => void;
  /** MIRIZ v3: GLB de un peinado (Fase 2); se enlaza al esqueleto y toma el color de cabello */
  hairAssetUrl?: string;
  /**
   * MIRIZ v4 (móvil): gesto táctil sobre el visor.
   * 'none' (por defecto) = un dedo gira el avatar en todas direcciones.
   * 'pan-y' = deslizar vertical desplaza la página; horizontal gira; dos dedos hacen zoom.
   */
  touchAction?: 'none' | 'pan-y';
  /** MIRIZ v5: el pellizco y la rueda acercan hacia el dedo/cursor (solo personalizador) */
  zoomToCursor?: boolean;
  /** MIRIZ v5: el visor recibe foco con Tab; +/− acercan y ←/→ giran (accesibilidad) */
  keyboardControls?: boolean;
  /** MIRIZ v2: respiración sutil del avatar (por defecto activada) */
  idleMotion?: boolean;
  autoRotate?: boolean;
  paused?: boolean;
  onModelLoaded?: (stats: ModelStats) => void;
  onError?: (errorMessage: string) => void;
  onCameraManualChange?: (framing: FramingMode | null, angle: ViewAngle | null) => void;
}

export const calibrateSkinToneForTexture = (targetHex: string, hasMap: boolean): THREE.Color => {
  const target = new THREE.Color(targetHex);
  if (!hasMap) return target;

  // In realistic GLB humanoid models (ReadyPlayerMe, MakeHuman, Mixamo, VRM),
  // skin diffuse texture is pre-baked with a fair/warm Caucasian base (~[0.85, 0.74, 0.64]).
  // Direct multiplication (texture.rgb * hex.rgb) squares the warm chroma vector,
  // making warm shades like 'Bronce Suave' and 'Canela' turn severely red, oversaturated and burnt.
  // We divide target by the baseline texture color to normalize the multiplier,
  // matching the swatch tone accurately while preserving fine skin textures, pores, and AO.
  const baseTexR = 0.85;
  const baseTexG = 0.74;
  const baseTexB = 0.64;

  const calR = Math.min(1.0, Math.max(0.01, target.r / baseTexR));
  const calG = Math.min(1.0, Math.max(0.01, target.g / baseTexG));
  const calB = Math.min(1.0, Math.max(0.01, target.b / baseTexB));

  return new THREE.Color(calR, calG, calB);
};

export const classifyMaterialRole = (matName: string, meshName: string): MeshRole => {
  const mName = (meshName || '').toLowerCase();
  const matLower = (matName || '').toLowerCase();
  const combined = `${mName} ${matLower}`;

  // 1. Hair (FIRST priority: Hair must NEVER be misclassified as garment due to substrings like "top" or "bottom")
  const isHair =
    matLower.includes('hair') || matLower.includes('cabello') || matLower.includes('pelo') ||
    matLower.includes('peinado') || matLower.includes('cheveux') || matLower.includes('capelli') ||
    matLower.includes('scalp') || matLower.includes('wig') || matLower.includes('fur') ||
    matLower.includes('coiffure') || matLower.includes('trenza') || matLower.includes('bun') ||
    matLower.includes('braid') || matLower.includes('strand') || matLower.includes('curls') ||
    matLower.includes('curl') || matLower.includes('ponytail') || matLower.includes('coleta') ||
    matLower.includes('afro') || matLower.includes('bangs') || matLower.includes('tress') ||
    mName.includes('hair') || mName.includes('cabello') || mName.includes('pelo') ||
    mName.includes('peinado') || mName.includes('cheveux') || mName.includes('capelli') ||
    mName.includes('scalp') || mName.includes('wig') || mName.includes('fur') ||
    mName.includes('coiffure') || mName.includes('trenza') || mName.includes('bun') ||
    mName.includes('braid') || mName.includes('strand') || mName.includes('curls') ||
    mName.includes('curl') || mName.includes('ponytail') || mName.includes('coleta') ||
    mName.includes('afro') || mName.includes('bangs') || mName.includes('tress') ||
    combined.includes('flequillo') || combined.includes('eyebrow') || combined.includes('ceja');

  if (isHair) return 'hair';

  // 2. Eyes, Teeth, Eyelashes & Inner Mouth (Preserve details)
  const isFacialDetail =
    combined.includes('eye') || combined.includes('ojo') || combined.includes('cornea') ||
    combined.includes('pupil') || combined.includes('iris') || combined.includes('sclera') ||
    combined.includes('teeth') || combined.includes('tooth') || combined.includes('diente') ||
    combined.includes('mouth') || combined.includes('boca') || combined.includes('tongue') ||
    combined.includes('lengua') || combined.includes('eyelash') || combined.includes('pestana');

  if (isFacialDetail) return 'facial_detail';

  // 3. Garments & Accessories (Clothing never receives skin or hair colors)
  // Note: Only match whole word or prefix "top" so that "hair_top" or "head_top" are never caught
  const words = combined.split(/[^a-z0-9_]/);
  const hasTopGarment = words.some((w) => w === 'top' || w.startsWith('top_') || w.startsWith('outfit_'));

  const isGarment =
    hasTopGarment ||
    combined.includes('shirt') || combined.includes('tee') || combined.includes('tshirt') ||
    combined.includes('polo') || combined.includes('camisa') || combined.includes('camiseta') ||
    combined.includes('blouse') || combined.includes('blusa') || combined.includes('pant') ||
    combined.includes('jean') || combined.includes('denim') || combined.includes('trouser') ||
    combined.includes('short') || combined.includes('falda') || combined.includes('skirt') ||
    combined.includes('shoe') || combined.includes('boot') || combined.includes('zapato') ||
    combined.includes('calzado') || combined.includes('botas') || combined.includes('cloth') ||
    combined.includes('ropa') || combined.includes('dress') || combined.includes('vestido') ||
    combined.includes('bottom') || combined.includes('outfit') || combined.includes('sleeve') ||
    combined.includes('manga') || combined.includes('jacket') || combined.includes('chaqueta') ||
    combined.includes('coat') || combined.includes('abrigo') || combined.includes('sweater') ||
    combined.includes('sueter') || combined.includes('cardigan') || combined.includes('hoodie') ||
    combined.includes('belt') || combined.includes('cinturon') || combined.includes('sock') ||
    combined.includes('calcetin') || combined.includes('glove') || combined.includes('guante') ||
    combined.includes('prenda') || combined.includes('suit') || combined.includes('traje') ||
    combined.includes('fabric') || combined.includes('tela') || combined.includes('zipper') ||
    combined.includes('button') || combined.includes('boton') || combined.includes('footwear') ||
    combined.includes('sneaker');

  if (isGarment) return 'garment';

  // 4. Skin surfaces (Face, neck, arms, hands, torso, body)
  const isSkin =
    matLower.includes('skin') || matLower.includes('body') || matLower.includes('face') ||
    matLower.includes('head') || matLower.includes('cuerpo') || matLower.includes('piel') ||
    matLower.includes('rostro') || matLower.includes('cara') || matLower.includes('corps') ||
    matLower.includes('peau') || matLower.includes('arm') || matLower.includes('hand') ||
    matLower.includes('leg') || matLower.includes('torso') || matLower.includes('neck') ||
    matLower.includes('cuello') || matLower.includes('brazo') || matLower.includes('mano') ||
    matLower.includes('pierna') || matLower.includes('visage') ||
    mName.includes('skin') || mName.includes('body') || mName.includes('face') ||
    mName.includes('head') || mName.includes('cuerpo') || mName.includes('piel') ||
    mName.includes('rostro') || mName.includes('cara') || mName.includes('corps') ||
    mName.includes('peau') || mName.includes('arm') || mName.includes('hand') ||
    mName.includes('leg') || mName.includes('torso') || mName.includes('neck') ||
    mName.includes('cuello') || mName.includes('brazo') || mName.includes('mano') ||
    mName.includes('pierna') || mName.includes('visage') || mName.includes('clavicle') ||
    mName.includes('shoulder') || mName.includes('hombro') || mName.includes('back') ||
    mName.includes('espalda') || mName.includes('avatar_head') || mName.includes('avatar_body');

  if (isSkin) return 'skin';

  return 'other';
};

export const classifyMeshRole = (meshName: string, materialNames: string[]): MeshRole => {
  // Check each material first
  for (const m of materialNames) {
    const r = classifyMaterialRole(m, meshName);
    if (r !== 'other') return r;
  }
  return classifyMaterialRole('', meshName);
};

interface BoneOriginalTransform {
  quaternion: THREE.Quaternion;
  position: THREE.Vector3;
}

interface DetectedBonesMap {
  leftShoulder?: THREE.Bone;
  leftArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  leftHand?: THREE.Bone;

  rightShoulder?: THREE.Bone;
  rightArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  rightHand?: THREE.Bone;
}

export const ThreeCanvasViewer = forwardRef<ThreeCanvasViewerHandle, ThreeCanvasViewerProps>(
  (
    {
      modelArrayBuffer,
      modelName = 'model.glb',
      skinTone,
      hairColor,
      garmentColor,
      bodyMeasurements,
      fullBodyMargin = 1.24,
      onBodyShapeApplied,
      garmentContours,
      onGarmentEaseApplied,
      topAssetUrl,
      hairAssetUrl,
      touchAction = 'none',
      zoomToCursor = false,
      keyboardControls = false,
      idleMotion = true,
      autoRotate = false,
      paused = false,
      onModelLoaded,
      onError,
      onCameraManualChange
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const activeModelRef = useRef<THREE.Group | null>(null);
    const animationFrameIdRef = useRef<number | null>(null);
    const animateRef = useRef<(() => void) | null>(null);

    // Solo el probador puede usar un encuadre más cercano; los otros visores mantienen 1.24.
    // El ref evita valores obsoletos al alternar entre modelo oficial y GLB personalizado.
    const fullBodyMarginRef = useRef(fullBodyMargin);
    fullBodyMarginRef.current = fullBodyMargin;

    // Pause state tracking
    const isPausedRef = useRef<boolean>(paused);
    isPausedRef.current = paused;

    // Aesthetics customization refs
    const currentSkinToneRef = useRef<string | undefined>(skinTone);
    currentSkinToneRef.current = skinTone;
    const currentHairColorRef = useRef<string | undefined>(hairColor);
    currentHairColorRef.current = hairColor;

    // Callbacks stored in refs to prevent unnecessary re-parse cycles
    const onModelLoadedRef = useRef(onModelLoaded);
    onModelLoadedRef.current = onModelLoaded;
    const onErrorRef = useRef(onError);
    onErrorRef.current = onError;
    const onCameraManualChangeRef = useRef(onCameraManualChange);
    onCameraManualChangeRef.current = onCameraManualChange;

    // Buffer tracking to avoid re-parsing the exact same model data on parent re-renders
    const loadedBufferRef = useRef<ArrayBuffer | null>(null);

    // Original maps remain untouched. Only instance-specific CanvasTextures
    // are disposed during avatar changes. The async generation token prevents
    // outdated colors from overwriting a newer user selection.
    const originalAtlasMapsRef = useRef<Map<string, THREE.Texture>>(new Map());
    const derivedAtlasMapsRef = useRef<Map<string, THREE.Texture>>(new Map());
    const colorGenerationRef = useRef(0);
    const disposeDerivedAtlases = () => {
      colorGenerationRef.current++;
      derivedAtlasMapsRef.current.forEach(map => map.dispose());
      derivedAtlasMapsRef.current.clear();
      originalAtlasMapsRef.current.clear();
      garmentMaterialsRef.current.forEach((g) => g.neutralMap?.dispose());
      garmentMaterialsRef.current = [];
    };

    // ===== MIRIZ v2: refs de realismo (luces, respiración, transición de postura, prenda) =====
    const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
    const contactShadowRef = useRef<THREE.Mesh | null>(null);
    const allBonesRef = useRef<THREE.Bone[]>([]);
    const breathingBoneRef = useRef<THREE.Bone | null>(null);
    const idleMotionRef = useRef<boolean>(idleMotion);
    idleMotionRef.current = idleMotion;
    const userMovedCameraRef = useRef<boolean>(false);
    // MIRIZ v5: última interacción manual (para no interrumpir un giro con movimientos automáticos)
    const interactionRef = useRef<{ active: boolean; lastAt: number }>({ active: false, lastAt: 0 });
    const modelSizeRef = useRef<{ height: number; width: number }>({ height: 1.7, width: 0.6 });
    // ===== MIRIZ D1: silueta adaptable =====
    const bodyShaperRef = useRef<AvatarBodyShaper | null>(null);
    const bodyMeasurementsRef = useRef<BodyMeasurements | null | undefined>(bodyMeasurements);
    bodyMeasurementsRef.current = bodyMeasurements;
    const onBodyShapeAppliedRef = useRef(onBodyShapeApplied);
    onBodyShapeAppliedRef.current = onBodyShapeApplied;
    const armAbductionExtraRef = useRef<number>(0);
    // ===== MIRIZ A2: holgura de la prenda por talla =====
    const garmentContoursRef = useRef<GarmentContours | null | undefined>(garmentContours);
    garmentContoursRef.current = garmentContours;
    const onGarmentEaseAppliedRef = useRef(onGarmentEaseApplied);
    onGarmentEaseAppliedRef.current = onGarmentEaseApplied;
    /** estatura del avatar estándar (se usa para el encuadre: así se nota la diferencia de estatura) */
    const referenceHeightRef = useRef<number>(1.7);
    const poseAnimRef = useRef<{
      start: number;
      duration: number;
      bones: THREE.Bone[];
      from: THREE.Quaternion[];
      to: THREE.Quaternion[];
    } | null>(null);
    const garmentMaterialsRef = useRef<{
      material: THREE.MeshStandardMaterial;
      originalColor: THREE.Color;
      originalMap: THREE.Texture | null;
      neutralMap: THREE.Texture | null;
    }[]>([]);
    const currentGarmentColorRef = useRef<string | undefined>(garmentColor);
    // MIRIZ v3: piezas externas acopladas (prenda / peinado) y versión del modelo cargado
    const attachedRef = useRef<{ top: THREE.Object3D[]; hair: THREE.Object3D[] }>({ top: [], hair: [] });
    const hairTintRef = useRef<{ material: THREE.MeshStandardMaterial; originalMap: THREE.Texture | null; neutralMap: THREE.Texture | null }[]>([]);
    const [modelVersion, setModelVersion] = React.useState(0);
    currentGarmentColorRef.current = garmentColor;

    // Rigging & bones cache
    const originalBoneTransforms = useRef<Map<string, BoneOriginalTransform>>(new Map());
    const detectedArmBones = useRef<DetectedBonesMap>({});
    const activeSkeletons = useRef<THREE.Skeleton[]>([]);
    const canApplyPoseRef = useRef<boolean>(false);
    const currentPoseRef = useRef<AvatarPose>('original');

    // Camera targets and framing parameters
    const currentFramingMode = useRef<FramingMode>('cuerpo-completo');
    const currentViewAngle = useRef<ViewAngle>('frente');
    const modelDimensions = useRef<{
      height: number;
      fullBodyRadius: number;
      torsoY: number;
      chestY: number;
      center: THREE.Vector3;
    }>({
      height: 1.7,
      fullBodyRadius: 2.6,
      torsoY: 0.95,
      chestY: 1.25,
      center: new THREE.Vector3(0, 0.9, 0)
    });

    // Smooth camera transition state
    const transitionState = useRef<{
      active: boolean;
      targetPos: THREE.Vector3;
      targetLookAt: THREE.Vector3;
    }>({
      active: false,
      targetPos: new THREE.Vector3(),
      targetLookAt: new THREE.Vector3()
    });

    // Helper: Determine approximate current view angle based on spherical coordinates
    const detectCurrentViewAngleFromCamera = (): ViewAngle | null => {
      if (!cameraRef.current || !controlsRef.current) return null;
      const target = controlsRef.current.target;
      const camPos = cameraRef.current.position;
      const dx = camPos.x - target.x;
      const dz = camPos.z - target.z;
      let angleRad = Math.atan2(dx, dz); // 0 at front (positive Z), PI at back (-Z)
      if (angleRad < 0) angleRad += Math.PI * 2;
      const deg = (angleRad * 180) / Math.PI;

      // Frente: around 0 deg (or 360 deg) -> [-25, 25]
      if (deg <= 25 || deg >= 335) return 'frente';
      // 3/4: around 45 deg -> [25, 68] or left 3/4 around 315 [292, 335]
      if ((deg > 25 && deg < 68) || (deg > 292 && deg < 335)) return '3/4';
      // Lateral: around 90 deg -> [68, 115] or [245, 292]
      if ((deg >= 68 && deg <= 115) || (deg >= 245 && deg <= 292)) return 'lateral';
      // Espalda: around 180 deg -> [140, 220]
      if (deg >= 140 && deg <= 220) return 'espalda';

      return null;
    };

    // Helper: Determine approximate current framing mode based on distance and target height
    const detectCurrentFramingFromCamera = (): FramingMode | null => {
      if (!cameraRef.current || !controlsRef.current) return null;
      const target = controlsRef.current.target;
      const dist = cameraRef.current.position.distanceTo(target);
      const { fullBodyRadius, height } = modelDimensions.current;

      const upperChestY = height * 0.70;
      const midTorsoY = height * 0.52;

      // Close zoom (detalles)
      if (dist < fullBodyRadius * 0.42 && Math.abs(target.y - upperChestY) < height * 0.18) {
        return 'detalles';
      }
      // Medium zoom (parte-superior)
      if (dist < fullBodyRadius * 0.78 && target.y > midTorsoY * 1.05) {
        return 'parte-superior';
      }
      // Full body (cuerpo-completo)
      if (dist >= fullBodyRadius * 0.82) {
        return 'cuerpo-completo';
      }
      return null;
    };

    // Helper: Calculate camera position and lookAt target for a given framing mode and angle
    // Mathematically robust: keeps target at the exact anatomical center for that framing,
    // and places the camera at the exact distance and angle so switching views never collapses or over-zooms.
    const calculateCameraCoordinates = (mode: FramingMode, angle: ViewAngle) => {
      const { height, fullBodyRadius } = modelDimensions.current;

      let radius = fullBodyRadius;
      let targetY = height * 0.50; // Stable Torso Center (Cuerpo Completo)
      let camY = height * 0.52;

      if (mode === 'cuerpo-completo') {
        radius = fullBodyRadius;
        targetY = height * 0.50;
        camY = height * 0.52; // Eye level with full body
      } else if (mode === 'parte-superior') {
        // MIRIZ v2: un poco más alto y abierto para no cortar la coronilla
        radius = fullBodyRadius * 0.58; // Comfortable upper body view (chest, shoulders, head, waist)
        targetY = height * 0.70;
        camY = height * 0.72;
      } else if (mode === 'detalles') {
        radius = fullBodyRadius * 0.38; // Clean macro view of neckline, buttons, lapels, collar
        targetY = height * 0.70; // High chest / neckline
        camY = height * 0.72;
      }

      // Compute X and Z in world space based on view angle
      let x = 0;
      let z = radius;

      if (angle === 'frente') {
        x = 0;
        z = radius;
      } else if (angle === '3/4') {
        x = radius * 0.7071;
        z = radius * 0.7071;
      } else if (angle === 'lateral') {
        x = radius;
        z = 0;
      } else if (angle === 'espalda') {
        x = 0;
        z = -radius;
      }

      const lookAt = new THREE.Vector3(0, targetY, 0);
      const camPos = new THREE.Vector3(x, camY, z);

      return { camPos, lookAt };
    };

    // MIRIZ v2: distancia de cámara que respeta la proporción del lienzo.
    // Antes solo se usaba el FOV vertical, por eso en celulares (lienzo angosto)
    // el avatar podía quedar cortado o demasiado lejos.
    const computeFullBodyRadius = (): number => {
      const camera = cameraRef.current;
      const { height, width } = modelSizeRef.current;
      if (!camera) return Math.max(height * 1.6, 1);
      const vFov = (camera.fov * Math.PI) / 180;
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      const distForHeight = (height * 0.5) / Math.tan(vFov / 2);
      const distForWidth = (Math.max(width, height * 0.42) * 0.5) / Math.tan(hFov / 2);
      const margin = Number.isFinite(fullBodyMarginRef.current)
        ? THREE.MathUtils.clamp(fullBodyMarginRef.current, 1.10, 1.35)
        : 1.24;
      return Math.max(distForHeight, distForWidth) * margin;
    };

    const refreshFramingForViewport = (moveCamera: boolean) => {
      const radius = computeFullBodyRadius();
      modelDimensions.current.fullBodyRadius = radius;
      if (controlsRef.current) {
        controlsRef.current.minDistance = radius * 0.22;
        controlsRef.current.maxDistance = radius * 3;
      }
      if (moveCamera && !userMovedCameraRef.current) {
        const { camPos, lookAt } = calculateCameraCoordinates(currentFramingMode.current, currentViewAngle.current);
        startSmoothCameraTransition(camPos, lookAt);
      }
    };

    // ===== MIRIZ v5: encuadre "Rostro" =====
    // Se calcula con la posición REAL de la cabeza (huesos Head y HeadTop_End), no con
    // porcentajes de altura: así nunca corta la coronilla y deja margen para peinados 3D.
    const computeFaceFraming = () => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const { height } = modelDimensions.current;
      const bones = allBonesRef.current;
      const head = bones.find((b) => /(^|[:_])head$/.test(b.name.toLowerCase()));
      const headTop = bones.find((b) => /headtop/.test(b.name.toLowerCase()));
      const headY = head ? head.getWorldPosition(new THREE.Vector3()).y : height * 0.88;
      const topY = headTop ? headTop.getWorldPosition(new THREE.Vector3()).y : headY + height * 0.12;
      const headPos = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, headY, 0);
      // de los hombros a la coronilla + margen para volumen de cabello y peinados futuros
      const top = topY + height * 0.045;
      const bottom = headY - height * 0.1;
      const span = top - bottom;
      const centerY = (top + bottom) / 2;
      let dist = height * 0.45;
      if (camera) {
        const vFov = (camera.fov * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
        const forHeight = (span / 2) / Math.tan(vFov / 2);
        const forWidth = (height * 0.15) / Math.tan(hFov / 2); // ancho de hombros ≈ 30 % de la altura
        dist = Math.max(forHeight, forWidth) * 1.12;
      }
      if (controls) dist = Math.max(dist, controls.minDistance * 1.02);
      return { lookAt: new THREE.Vector3(headPos.x * 0.5, centerY, headPos.z * 0.5), dist };
    };

    const prefersReducedMotion = () =>
      typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const jumpOrGlide = (camPos: THREE.Vector3, lookAt: THREE.Vector3, instant: boolean) => {
      if (instant && cameraRef.current && controlsRef.current) {
        transitionState.current.active = false;
        cameraRef.current.position.copy(camPos);
        controlsRef.current.target.copy(lookAt);
        controlsRef.current.update();
      } else {
        startSmoothCameraTransition(camPos, lookAt);
      }
    };

    const zoomBy = (factor: number) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      userMovedCameraRef.current = true;
      const lookAt = transitionState.current.active
        ? transitionState.current.targetLookAt.clone()
        : controls.target.clone();
      const basePos = transitionState.current.active
        ? transitionState.current.targetPos.clone()
        : camera.position.clone();
      const offset = basePos.sub(lookAt);
      const dist = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      offset.setLength(dist);
      startSmoothCameraTransition(lookAt.clone().add(offset), lookAt);
      const framing = dist < modelDimensions.current.fullBodyRadius * 0.45
        ? 'detalles'
        : dist < modelDimensions.current.fullBodyRadius * 0.8 ? 'parte-superior' : 'cuerpo-completo';
      currentFramingMode.current = framing;
      onCameraManualChangeRef.current?.(framing, currentViewAngle.current);
    };

    // Smooth transition trigger
    const startSmoothCameraTransition = (camPos: THREE.Vector3, lookAt: THREE.Vector3) => {
      transitionState.current.targetPos.copy(camPos);
      transitionState.current.targetLookAt.copy(lookAt);
      transitionState.current.active = true;
    };

    // Helper: Apply a rotation delta defined in character world space to a specific bone
    // by transforming the delta through the bone's parent world orientation into local space.
    // This makes bone rotations mathematically precise regardless of bone roll or rig coordinate axes.
    const applyWorldDeltaToBone = (
      bone: THREE.Bone | undefined,
      qWorldDelta: THREE.Quaternion
    ) => {
      if (!bone) return;
      const restTransform = originalBoneTransforms.current.get(bone.uuid);
      if (!restTransform) return;

      const parent = bone.parent;
      if (parent) {
        // Read parent's world quaternion
        const parentWorldQuat = new THREE.Quaternion();
        parent.getWorldQuaternion(parentWorldQuat);

        // Convert world delta to parent coordinate frame:
        // qInParent = parentWorldQuat^(-1) * qWorldDelta * parentWorldQuat
        const invParentQuat = parentWorldQuat.clone().invert();
        const qInParent = invParentQuat.multiply(qWorldDelta.clone()).multiply(parentWorldQuat);

        // Set bone's local quaternion: qInParent * restQuaternion
        bone.quaternion.copy(qInParent.multiply(restTransform.quaternion.clone()));
      } else {
        bone.quaternion.copy(qWorldDelta.clone().multiply(restTransform.quaternion.clone()));
      }

      // Update local and world matrices down this branch
      bone.updateWorldMatrix(true, false);
    };

    // Routine to apply A-pose (natural) or T-pose (original)
    const executeApplyPose = (pose: AvatarPose, animate: boolean = true): boolean => {
      if (!canApplyPoseRef.current || !activeModelRef.current) {
        return false;
      }

      // MIRIZ v2: la respiración se neutraliza mientras se calcula la postura,
      // y se guarda el estado actual para animar la transición (sin saltos).
      const breathingBone = breathingBoneRef.current;
      if (breathingBone) {
        const rest = originalBoneTransforms.current.get(breathingBone.uuid);
        if (rest) breathingBone.quaternion.copy(rest.quaternion);
      }
      if (poseAnimRef.current) {
        const anim = poseAnimRef.current;
        anim.bones.forEach((b, i) => b.quaternion.copy(anim.to[i]));
        poseAnimRef.current = null;
      }
      const animBones = allBonesRef.current.filter((b) => b !== breathingBone);
      const fromQuats = animBones.map((b) => b.quaternion.clone());

      const bones = detectedArmBones.current;
      const { leftArm, rightArm, leftShoulder, rightShoulder, leftForeArm, rightForeArm } = bones;

      if (pose === 'original') {
        // Restore pristine rest T-pose for all bones
        originalBoneTransforms.current.forEach((t, uuid) => {
          activeModelRef.current?.traverse((child) => {
            if ((child as THREE.Bone).isBone && child.uuid === uuid) {
              const b = child as THREE.Bone;
              b.quaternion.copy(t.quaternion);
              b.position.copy(t.position);
            }
          });
        });
        currentPoseRef.current = 'original';
      } else if (pose === 'natural') {
        // ===== MIRIZ v3: postura relajada "frente al espejo" =====
        // Se calcula por DIRECCIÓN (a dónde debe apuntar cada hueso) y no con ángulos
        // fijos, así funciona aunque el rig cambie de ejes o de proporciones.
        // Resultado: brazos a ~13° del torso, codos flexionados ~14°, manos junto a
        // la parte externa del muslo, hombros apenas relajados y dedos semicurvados.
        const model = activeModelRef.current;

        // 0) Todo a reposo (excepto el pecho, que maneja la respiración)
        allBonesRef.current.forEach((b) => {
          if (b === breathingBone) return;
          const rest = originalBoneTransforms.current.get(b.uuid);
          if (rest) {
            b.quaternion.copy(rest.quaternion);
            b.position.copy(rest.position);
          }
        });
        model.updateMatrixWorld(true);

        const wp = (o?: THREE.Object3D) => {
          const v = new THREE.Vector3();
          o?.getWorldPosition(v);
          return v;
        };
        const DOWN = new THREE.Vector3(0, -1, 0);
        // MIRIZ D1: con torso o cadera más anchos, los brazos se separan un poco más (no atraviesan la ropa)
        const ABDUCTION = THREE.MathUtils.degToRad(13) + armAbductionExtraRef.current;   // separación brazo-torso
        const FOREARM_ABD = THREE.MathUtils.degToRad(8);
        const ELBOW_FLEX = 0.25;                          // ≈ 14° hacia adelante
        const ARM_FORWARD = 0.06;                         // brazo apenas adelantado

        const findChildBone = (bone: THREE.Bone, re: RegExp) =>
          allBonesRef.current.find((b) => b.parent === bone && re.test(b.name.toLowerCase()));

        // 1) Dedos semicurvados (en el espacio de la T-pose, palma hacia abajo)
        const curlFingers = (hand?: THREE.Bone) => {
          if (!hand) return;
          const handPos = wp(hand);
          const middle = allBonesRef.current.find(
            (b) => /middle1$|middle_01|middle\.01/.test(b.name.toLowerCase()) && b.parent === hand
          );
          const fingerDir = middle ? wp(middle).sub(handPos).normalize() : null;
          if (!fingerDir || fingerDir.lengthSq() < 1e-6) return;
          const axis = new THREE.Vector3().crossVectors(fingerDir, DOWN).normalize();
          const fingers: [RegExp, number][] = [[/index/, 0.8], [/middle/, 1.0], [/ring/, 1.15], [/pinky/, 1.3]];
          fingers.forEach(([re, k]) => {
            let bone = allBonesRef.current.find((b) => b.parent === hand && re.test(b.name.toLowerCase()));
            const perJoint = [0.14, 0.24, 0.16];
            for (let n = 0; bone && n < 3; n++) {
              applyWorldDeltaToBone(bone, new THREE.Quaternion().setFromAxisAngle(axis, perJoint[n] * k));
              bone.updateWorldMatrix(false, true);
              bone = findChildBone(bone, re);
            }
          });
        };
        curlFingers(bones.leftHand);
        curlFingers(bones.rightHand);

        // 2) Hombros (clavículas) apenas relajados
        const relaxShoulder = (shoulder?: THREE.Bone, arm?: THREE.Bone) => {
          if (!shoulder || !arm) return;
          const side = Math.sign(wp(arm).x - wp(shoulder).x) || 1;
          applyWorldDeltaToBone(
            shoulder,
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * 0.04)
          );
          shoulder.updateWorldMatrix(false, true);
        };
        relaxShoulder(leftShoulder, leftArm);
        relaxShoulder(rightShoulder, rightArm);

        // 3) Brazo y antebrazo orientados hacia abajo, a los costados
        const aim = (bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, desired: THREE.Vector3) => {
          const current = to.clone().sub(from).normalize();
          if (current.lengthSq() < 1e-6) return;
          const q = new THREE.Quaternion().setFromUnitVectors(current, desired.clone().normalize());
          applyWorldDeltaToBone(bone, q);
          bone.updateWorldMatrix(false, true);
        };
        const poseArm = (arm?: THREE.Bone, foreArm?: THREE.Bone, hand?: THREE.Bone) => {
          if (!arm || !foreArm) return;
          const side = Math.sign(wp(foreArm).x - wp(arm).x) || 1; // +1 izquierda, -1 derecha
          aim(arm, wp(arm), wp(foreArm), new THREE.Vector3(
            side * Math.sin(ABDUCTION), -Math.cos(ABDUCTION), ARM_FORWARD
          ));
          const end = hand || foreArm.children.find((c) => (c as THREE.Bone).isBone);
          if (end) {
            aim(foreArm, wp(foreArm), wp(end), new THREE.Vector3(
              side * Math.sin(FOREARM_ABD), -Math.cos(FOREARM_ABD), ELBOW_FLEX
            ));
          }
        };
        poseArm(leftArm, leftForeArm, bones.leftHand);
        poseArm(rightArm, rightForeArm, bones.rightHand);

        currentPoseRef.current = 'natural';
      }

      // MIRIZ v2: transición suave entre posturas (~0,55 s con easing)
      if (animate) {
        const toQuats = animBones.map((b) => b.quaternion.clone());
        const changed = toQuats.some((q, i) => q.angleTo(fromQuats[i]) > 1e-4);
        if (changed) {
          animBones.forEach((b, i) => b.quaternion.copy(fromQuats[i]));
          poseAnimRef.current = {
            start: performance.now(),
            duration: 550,
            bones: animBones,
            from: fromQuats,
            to: toQuats
          };
        }
      }

      // 5. Critical: Update entire scene graph hierarchy and all skeleton matrices
      activeModelRef.current.updateMatrixWorld(true);
      activeSkeletons.current.forEach((skel) => {
        skel.update();
        if (skel.boneTexture) {
          skel.boneTexture.needsUpdate = true;
        }
      });

      // Update mesh bounding volumes to prevent frustum clipping of lowered arms
      activeModelRef.current.traverse((child) => {
        if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
          const sm = child as THREE.SkinnedMesh;
          sm.computeBoundingBox();
          sm.computeBoundingSphere();
        }
      });

      // Immediate render draw
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }

      return true;
    };

    // ===== MIRIZ D1: adaptar la silueta a las medidas confirmadas =====
    // Recalcula SIEMPRE desde el modelo original (reversible). No guarda nada en Firebase.
    const applyShapeFraming = (targets: BodyShapeTargets, instant: boolean) => {
      const ref = referenceHeightRef.current;
      const h = Math.max(0.5, ref + (targets.values.heightCm - BODY_REFERENCE.heightCm) / 100);
      // Con el margen habitual (24 %) se preserva la referencia original de D1.
      // Cuando el probador pide un margen menor, las estaturas altas se reencuadran
      // automáticamente: evita cortar cabeza y zapatos al superar la referencia.
      const tallSafetyDivisor = fullBodyMarginRef.current < 1.20 ? 1 : 1.1;
      modelSizeRef.current = { ...modelSizeRef.current, height: Math.max(ref, h / tallSafetyDivisor) };
      modelDimensions.current = {
        ...modelDimensions.current,
        height: h,
        torsoY: h * 0.5,
        chestY: h * 0.65,
        center: new THREE.Vector3(0, h * 0.5, 0)
      };
      const radius = computeFullBodyRadius();
      modelDimensions.current.fullBodyRadius = radius;
      if (controlsRef.current) {
        controlsRef.current.minDistance = radius * 0.22;
        controlsRef.current.maxDistance = radius * 3;
      }
      if (!userMovedCameraRef.current && cameraRef.current && controlsRef.current) {
        const { camPos, lookAt } = calculateCameraCoordinates(currentFramingMode.current, currentViewAngle.current);
        jumpOrGlide(camPos, lookAt, instant);
      }
    };

    const applyBodyShape = (m: BodyMeasurements | null | undefined, reframe: boolean, repose: boolean) => {
      const shaper = bodyShaperRef.current;
      const root = activeModelRef.current;
      const targets = computeBodyShapeTargets(m);
      if (!shaper || !root || !shaper.supported) {
        onBodyShapeAppliedRef.current?.({ supported: false, reason: shaper?.reason || 'modelo no compatible', targets });
        return;
      }
      const res = shaper.apply(targets);
      // nueva postura de reposo (la postura natural se calcula a partir de ella)
      res.restPositions.forEach((pos, uuid) => {
        const t = originalBoneTransforms.current.get(uuid);
        if (t) t.position.copy(pos);
      });
      allBonesRef.current.forEach((b) => {
        const pos = res.restPositions.get(b.uuid);
        if (pos) b.position.copy(pos);
      });
      armAbductionExtraRef.current = res.armAbductionExtra;
      root.updateMatrixWorld(true);
      if (repose) {
        poseAnimRef.current = null;
        if (canApplyPoseRef.current) executeApplyPose(currentPoseRef.current, false);
      }
      if (reframe) applyShapeFraming(targets, false);
      onBodyShapeAppliedRef.current?.({ supported: true, targets });
    };

    // MIRIZ A2: aplica la holgura de la talla a la prenda acoplada y vuelve a colocar los brazos
    // (una prenda más holgada los separa un poco). El cuerpo no se recalcula.
    const applyGarmentEase = () => {
      const shaper = bodyShaperRef.current;
      if (!shaper?.supported || !activeModelRef.current) {
        onGarmentEaseAppliedRef.current?.(null);
        return;
      }
      const ease = shaper.setGarmentContours(garmentContoursRef.current ?? null);
      applyBodyShape(bodyMeasurementsRef.current, false, true);
      onGarmentEaseAppliedRef.current?.(ease);
    };

    // Expose camera and pose methods to parent
    useImperativeHandle(ref, () => ({
      setCameraAngle: (angle: ViewAngle) => {
        userMovedCameraRef.current = false;
        currentViewAngle.current = angle;
        const { camPos, lookAt } = calculateCameraCoordinates(currentFramingMode.current, angle);
        startSmoothCameraTransition(camPos, lookAt);
      },

      setFramingMode: (mode: FramingMode) => {
        userMovedCameraRef.current = false;
        currentFramingMode.current = mode;
        const { camPos, lookAt } = calculateCameraCoordinates(mode, currentViewAngle.current);
        startSmoothCameraTransition(camPos, lookAt);
      },

      // MIRIZ v3: zoom de botones suave y con los mismos límites que la rueda/pellizco
      zoomIn: () => zoomBy(0.8),

      zoomOut: () => zoomBy(1.25),

      resetView: () => {
        userMovedCameraRef.current = false;
        modelDimensions.current.fullBodyRadius = computeFullBodyRadius();
        currentFramingMode.current = 'cuerpo-completo';
        currentViewAngle.current = 'frente';
        const { camPos, lookAt } = calculateCameraCoordinates('cuerpo-completo', 'frente');
        startSmoothCameraTransition(camPos, lookAt);
      },

      applyPose: (pose: AvatarPose): boolean => {
        return executeApplyPose(pose);
      },

      setSkinTone: (tone: string) => {
        currentSkinToneRef.current = tone;
        applyCustomColors(tone, undefined);
      },

      setHairColor: (color: string) => {
        currentHairColorRef.current = color;
        applyCustomColors(undefined, color);
      },

      focusView: (view: 'cuerpo' | 'rostro', instant = false) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls || !activeModelRef.current) return;
        const noMotion = instant || prefersReducedMotion();
        if (view === 'cuerpo') {
          userMovedCameraRef.current = false;
          modelDimensions.current.fullBodyRadius = computeFullBodyRadius();
          currentFramingMode.current = 'cuerpo-completo';
          currentViewAngle.current = 'frente';
          const { camPos, lookAt } = calculateCameraCoordinates('cuerpo-completo', 'frente');
          jumpOrGlide(camPos, lookAt, noMotion);
          return;
        }
        // Rostro: conserva el ángulo horizontal en que la clienta estaba mirando
        const { lookAt, dist } = computeFaceFraming();
        const from = transitionState.current.active ? transitionState.current.targetPos : camera.position;
        const fromTarget = transitionState.current.active ? transitionState.current.targetLookAt : controls.target;
        const azimuth = Math.atan2(from.x - fromTarget.x, from.z - fromTarget.z);
        const elevation = THREE.MathUtils.degToRad(4); // apenas por encima de los ojos
        const camPos = new THREE.Vector3(
          lookAt.x + dist * Math.cos(elevation) * Math.sin(azimuth),
          lookAt.y + dist * Math.sin(elevation),
          lookAt.z + dist * Math.cos(elevation) * Math.cos(azimuth)
        );
        userMovedCameraRef.current = true; // no reencuadrar solo al cambiar el tamaño del visor
        currentFramingMode.current = 'detalles';
        jumpOrGlide(camPos, lookAt, noMotion);
      },

      isUserInteracting: (withinMs = 0) => {
        const it = interactionRef.current;
        return it.active || performance.now() - it.lastAt < withinMs;
      }
    }));

    // ===== MIRIZ v2: color de la prenda seleccionada sobre la ropa del GLB =====
    // Promedia la textura de la prenda (si existe) para "normalizar" el tinte:
    // así el color final se parece al swatch del catálogo y se conservan
    // pliegues, costuras y sombras de la textura original.
    // Crea una versión NEUTRA (gris) de la textura de la tela: conserva pliegues,
    // costuras y sombras, pero sin el color original (celeste en el model.glb).
    // Así el color del producto se aplica tal cual, sin mezclarse con el celeste.
    const createNeutralDetailMap = (texture: THREE.Texture): THREE.Texture | null => {
      try {
        const image = texture.image as CanvasImageSource & { width?: number; height?: number };
        const w = Number(image?.width) || 0;
        const h = Number(image?.height) || 0;
        if (!w || !h) return null;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.drawImage(image, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        let sum = 0, n = 0;
        for (let k = 0; k < d.length; k += 4) {
          if (d[k + 3] < 128) continue;
          sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; n++;
        }
        const mean = n ? sum / n : 200;
        for (let k = 0; k < d.length; k += 4) {
          const luma = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
          // el tono medio de la tela queda en ~92 % de blanco; los pliegues conservan su sombra
          const v = Math.max(0, Math.min(255, (luma / Math.max(1, mean)) * 235));
          d[k] = d[k + 1] = d[k + 2] = v;
        }
        ctx.putImageData(img, 0, 0);
        const map = new THREE.CanvasTexture(canvas);
        map.flipY = texture.flipY;
        map.wrapS = texture.wrapS;
        map.wrapT = texture.wrapT;
        map.magFilter = texture.magFilter;
        map.minFilter = texture.minFilter;
        map.anisotropy = texture.anisotropy;
        map.repeat.copy(texture.repeat);
        map.offset.copy(texture.offset);
        map.center.copy(texture.center);
        map.rotation = texture.rotation;
        map.colorSpace = THREE.SRGBColorSpace;
        map.needsUpdate = true;
        return map;
      } catch {
        return null; // texturas de otro origen (CORS) no se pueden leer: se usa tinte directo
      }
    };

    const applyGarmentColor = (hex?: string) => {
      garmentMaterialsRef.current.forEach((entry) => {
        const { material, originalColor, originalMap } = entry;
        if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
          // sin prenda seleccionada: polo original del avatar
          material.map = originalMap;
          material.color.copy(originalColor);
        } else {
          if (originalMap && !entry.neutralMap) entry.neutralMap = createNeutralDetailMap(originalMap);
          material.map = entry.neutralMap || originalMap;
          // 235/255 en sRGB ≈ 0.83 lineal: se compensa para que el tono medio sea el del swatch
          material.color.set(hex).multiplyScalar(entry.neutralMap ? 1.2 : 1);
        }
        material.needsUpdate = true;
      });
    };

    // ===== MIRIZ v2: ajuste de materiales para un acabado más realista =====
    // Muchos GLB de avatar se exportan con metalness alto o roughness = 1,
    // lo que vuelve la piel opaca/grisácea con iluminación de estudio.
    const tuneMaterialsForRealism = (root: THREE.Object3D, maxAnisotropy: number) => {
      const garments: typeof garmentMaterialsRef.current = [];
      const seen = new Set<string>();
      root.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const mesh = child as THREE.Mesh;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        list.forEach((m) => {
          if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
          const mat = m as THREE.MeshStandardMaterial;
          if (seen.has(mat.uuid)) return;
          seen.add(mat.uuid);

          [mat.map, mat.normalMap, mat.roughnessMap].forEach((t) => {
            if (t) { t.anisotropy = maxAnisotropy; t.needsUpdate = true; }
          });
          if (!mat.metalnessMap && mat.metalness > 0.15) mat.metalness = 0;

          const isAtlas = mat.name === 'AvatarHead' || mat.name === 'AvatarBody';
          const role = isAtlas ? 'skin' : classifyMaterialRole(mat.name || '', mesh.name || '');
          if (role === 'skin' || role === 'head_atlas') {
            // Piel satinada: ni yeso (roughness 1) ni plástico (< 0.6)
            if (!mat.roughnessMap) mat.roughness = mat.roughness > 0.85 ? 0.8 : Math.max(mat.roughness, 0.65);
            mat.envMapIntensity = 0.5;
          } else if (role === 'hair') {
            if (!mat.roughnessMap) mat.roughness = 0.5;
            mat.envMapIntensity = 0.6;
            if (mat.transparent || mat.alphaTest > 0) mat.side = THREE.DoubleSide;
          } else if (role === 'facial_detail') {
            mat.envMapIntensity = 1.0;
          } else if (role === 'garment') {
            if (!mat.roughnessMap) mat.roughness = Math.max(mat.roughness, 0.8); // telas: sin brillo plástico
            mat.envMapIntensity = 0.35;
            // MIRIZ vende prendas superiores: solo el "top" del avatar (outfit_top en el
            // model.glb de MIRIZ) toma el color del producto; jean y zapatillas no cambian.
            const garmentName = `${mat.name} ${mesh.name}`.toLowerCase();
            const isLowerOrShoes = /bottom|pant|jean|trouser|short|skirt|falda|shoe|boot|zapat|calzado|sock|sneaker|footwear/.test(garmentName);
            if (!isLowerOrShoes) garments.push({
              material: mat,
              originalColor: mat.color.clone(),
              originalMap: mat.map,
              neutralMap: null
            });
          }
          mat.needsUpdate = true;
        });
      });
      garmentMaterialsRef.current = garments;
      return garments.length;
    };

    // 3D model(2).glb: AvatarHead contains BOTH face and hair on one UV atlas.
    // The previous role classifier treated it as skin, so the "hair" shader
    // never touched the visible hair. Build isolated body/head maps instead.
    const applyCustomColors = (targetSkinTone?: string, targetHairColor?: string): Promise<void> => {
      const model = activeModelRef.current;
      if (!model) return Promise.resolve();
      const skin = targetSkinTone !== undefined ? targetSkinTone : currentSkinToneRef.current;
      const hair = targetHairColor !== undefined ? targetHairColor : currentHairColorRef.current;
      const token = ++colorGenerationRef.current;
      const atlasJobs: Promise<{ material: THREE.MeshStandardMaterial; map: THREE.Texture }>[] = [];

      model.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const mesh = child as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((m) => {
          if (!m || !('color' in m)) return;
          const material = m as THREE.MeshStandardMaterial;
          const name = material.name || '';
          const atlasKind = name === 'AvatarHead' || name === 'AvatarBody' ? name : null;

          if (atlasKind && material.map) {
            const originalMap = originalAtlasMapsRef.current.get(material.uuid) || material.map;
            originalAtlasMapsRef.current.set(material.uuid, originalMap);
            const job = createMIRIZAvatarAtlas(originalMap, atlasKind, skin, atlasKind === 'AvatarHead' ? hair : undefined)
              .then(map => ({ material, map }));
            atlasJobs.push(job);
            return;
          }

          // Fallback for other GLB models, only if they genuinely have their
          // own separately named materials. MIRIZ AvatarHead never enters here.
          const role = classifyMaterialRole(name, mesh.name || '');
          if (role === 'skin' && skin) {
            material.color.copy(calibrateSkinToneForTexture(skin, Boolean(material.map)));
          } else if (role === 'hair' && hair) {
            // Avoid the old onBeforeCompile hook here: the real MIRIZ GLB
            // has no independent Hair material, and the hook was ineffective.
            material.color.setStyle(hair);
          }
        });
      });

      if (!atlasJobs.length) return Promise.resolve();
      {
        return Promise.allSettled(atlasJobs).then(results => {
          const ready = results.filter(
            (result): result is PromiseFulfilledResult<{ material: THREE.MeshStandardMaterial; map: THREE.Texture }> => result.status === 'fulfilled'
          );
          if (token !== colorGenerationRef.current || activeModelRef.current !== model) {
            ready.forEach(result => result.value.map.dispose());
            return;
          }
          const failed = results.find(result => result.status === 'rejected');
          if (failed && failed.status === 'rejected') {
            // Do not show different skin colors on head and body if one atlas fails.
            ready.forEach(result => result.value.map.dispose());
            console.warn('MIRIZ: se conserva el aspecto anterior porque falló una textura', failed.reason);
            return;
          }
          ready.forEach(result => {
            const { material, map } = result.value;
            const previous = derivedAtlasMapsRef.current.get(material.uuid);
            const hadMap = Boolean(material.map);
            material.map = map;
            // The skin/hair color is already baked into the composed atlas.
            // Multiplying by material.color again would shift both colors.
            material.color.set(0xffffff);
            // MIRIZ v3: cambiar un mapa por otro no requiere recompilar el shader;
            // evitarlo elimina el pequeño parpadeo al cambiar de color.
            if (!hadMap) material.needsUpdate = true;
            derivedAtlasMapsRef.current.set(material.uuid, map);
            if (previous && previous !== map) previous.dispose();
          });
        });
      }
    };

    // Setup Three.js scene, camera, renderer, and lights once on mount
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const initialWidth = Math.max(Math.floor(container.clientWidth || 600), 100);
      const initialHeight = Math.max(Math.floor(container.clientHeight || 560), 100);

      // 1. Scene with neutral warm luxury atelier background
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xfaf8f5);
      sceneRef.current = scene;

      // 2. Camera
      const camera = new THREE.PerspectiveCamera(40, initialWidth / initialHeight, 0.1, 80);
      camera.position.set(0, 1.0, 2.6);
      cameraRef.current = camera;

      // 3. Renderer with color management and smooth anti-aliasing
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setSize(initialWidth, initialHeight, false);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap; // en r186 PCF ya es suave (usa shadow.radius)

      // Ensure canvas element behaves as a block element without inline layout feedback loops
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      // MIRIZ v4: el lienzo va en posición absoluta. Three.js le asigna un ancho en
      // píxeles (atributo width) y, dentro de un grid/flex, ese ancho "empujaba" a su
      // columna más allá de la pantalla: era la causa del scroll horizontal en móviles.
      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';

      container.replaceChildren(renderer.domElement);
      rendererRef.current = renderer;

      // 4. OrbitControls for manual mouse/touch rotation
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.screenSpacePanning = true;
      controls.minDistance = 0.35;
      controls.maxDistance = 8.0;
      controls.maxPolarAngle = Math.PI / 2 + 0.04; // Don't flip under the floor
      controls.minPolarAngle = Math.PI * 0.18; // MIRIZ v4: evita giros bruscos hasta la vista cenital
      controls.autoRotate = false;
      controlsRef.current = controls;

      // If user drags mouse, interrupt smooth transition to give full immediate manual control
      controls.addEventListener('start', () => {
        transitionState.current.active = false;
        userMovedCameraRef.current = true;
        interactionRef.current = { active: true, lastAt: performance.now() };
      });

      // Synchronize manual user manipulation with UI state:
      // When user finishes rotating or panning with the mouse, inspect camera orientation
      controls.addEventListener('end', () => {
        interactionRef.current = { active: false, lastAt: performance.now() };
        if (transitionState.current.active) return;
        const detectedAngle = detectCurrentViewAngleFromCamera();
        const detectedFraming = detectCurrentFramingFromCamera();
        if (detectedAngle) {
          currentViewAngle.current = detectedAngle;
        }
        if (detectedFraming) {
          currentFramingMode.current = detectedFraming;
        }
        onCameraManualChangeRef.current?.(detectedFraming, detectedAngle);
      });

      // 5. MIRIZ v2 — Iluminación de estudio fotográfico.
      // a) Entorno HDR procedural (RoomEnvironment): da reflejos suaves y volumen
      //    a piel, cabello y tela. Antes la escena usaba luz ambiental plana (0.85)
      //    que "aplanaba" el modelo.
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      scene.environmentIntensity = 0.5;

      // b) Luz hemisférica: cielo neutro y rebote cálido del piso color hueso
      const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe9dfd0, 0.55);
      scene.add(hemiLight);

      // c) Luz principal (key) con sombra suave; su cámara de sombra se ajusta
      //    al tamaño real del avatar al cargarlo (ver fitShadowToModel).
      const keyLight = new THREE.DirectionalLight(0xfff6ec, 1.55);
      keyLight.position.set(1.6, 3.6, 2.6);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 0.1;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.025;
      keyLight.shadow.radius = 4;
      scene.add(keyLight);
      scene.add(keyLight.target);
      keyLightRef.current = keyLight;

      // d) Relleno frontal-izquierdo suave (sin sombra)
      const fillLight = new THREE.DirectionalLight(0xf2f5ff, 0.45);
      fillLight.position.set(-2.2, 1.8, 2.4);
      scene.add(fillLight);

      // e) Contraluz (rim) que separa la silueta y el cabello del fondo
      const rimLight = new THREE.DirectionalLight(0xffffff, 0.95);
      rimLight.position.set(-0.8, 3.0, -3.0);
      scene.add(rimLight);

      // Piso receptor de sombra real
      const groundGeo = new THREE.PlaneGeometry(8, 8);
      const groundMat = new THREE.ShadowMaterial({ opacity: 0.14 });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.001;
      ground.receiveShadow = true;
      scene.add(ground);

      // Sombra de contacto difusa bajo los pies (asienta al avatar en el piso)
      const shadowCanvas = document.createElement('canvas');
      shadowCanvas.width = 128;
      shadowCanvas.height = 128;
      const sctx = shadowCanvas.getContext('2d');
      if (sctx) {
        const grad = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, 'rgba(16,43,80,0.55)');
        grad.addColorStop(0.45, 'rgba(16,43,80,0.22)');
        grad.addColorStop(1, 'rgba(16,43,80,0)');
        sctx.fillStyle = grad;
        sctx.fillRect(0, 0, 128, 128);
      }
      const contactTex = new THREE.CanvasTexture(shadowCanvas);
      contactTex.colorSpace = THREE.SRGBColorSpace;
      const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.45 })
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.0005;
      contactShadow.scale.set(0.7, 0.7, 1);
      contactShadow.renderOrder = -1;
      scene.add(contactShadow);
      contactShadowRef.current = contactShadow;

      // Subtle minimalist boutique guide ring
      const ringGeo = new THREE.RingGeometry(0.5, 0.52, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x102b50,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.001;
      scene.add(ring);

      // 6. Animation loop with smooth camera interpolation
      let isRunning = true;

      const timer = new THREE.Timer();
      let isOnScreen = true;
      const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
      const breathAxis = new THREE.Vector3(1, 0, 0);
      const sphA = new THREE.Spherical();
      const sphB = new THREE.Spherical();
      const offsetA = new THREE.Vector3();
      const offsetB = new THREE.Vector3();
      const breathQuat = new THREE.Quaternion();

      const animate = () => {
        if (!isRunning) return;
        animationFrameIdRef.current = requestAnimationFrame(animate);
        timer.update();
        const dt = Math.min(timer.getDelta(), 0.1);

        // MIRIZ v2: no dibujar si el probador está pausado, oculto o fuera de pantalla
        // (ahorra batería en celulares y CPU en laptops).
        if (isPausedRef.current || document.hidden || !isOnScreen) return;

        // Transición de cámara independiente de los FPS (antes: lerp fijo 0.08 por cuadro,
        // que se sentía más rápido en monitores de 120/144 Hz y más lento en celulares)
        // MIRIZ v3: transición ORBITAL (coordenadas esféricas alrededor del avatar).
        // Antes la cámara se movía en línea recta: de "Frente" a "Espalda" atravesaba
        // el cuerpo. Ahora gira alrededor de la figura y ajusta distancia y altura a la vez.
        if (transitionState.current.active && cameraRef.current && controlsRef.current) {
          const { targetPos, targetLookAt } = transitionState.current;
          const k = 1 - Math.exp(-dt * 6.5);
          const target = controlsRef.current.target;
          const current = sphA.setFromVector3(offsetA.subVectors(cameraRef.current.position, target));
          const goal = sphB.setFromVector3(offsetB.subVectors(targetPos, targetLookAt));
          let dTheta = goal.theta - current.theta;
          dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta)); // camino más corto
          current.theta += dTheta * k;
          current.phi += (goal.phi - current.phi) * k;
          current.radius += (goal.radius - current.radius) * k;
          target.lerp(targetLookAt, k);
          cameraRef.current.position.copy(target).add(offsetA.setFromSpherical(current));

          if (
            Math.abs(dTheta) < 0.002 &&
            Math.abs(goal.phi - current.phi) < 0.002 &&
            Math.abs(goal.radius - current.radius) < 0.002 &&
            target.distanceTo(targetLookAt) < 0.002
          ) {
            cameraRef.current.position.copy(targetPos);
            target.copy(targetLookAt);
            transitionState.current.active = false;
          }
        }

        // Evita que el avatar "se escape" del encuadre al arrastrar con dos dedos o clic derecho
        if (controlsRef.current) {
          const t = controlsRef.current.target;
          const h = modelDimensions.current.height;
          t.x = THREE.MathUtils.clamp(t.x, -h * 0.25, h * 0.25);
          t.z = THREE.MathUtils.clamp(t.z, -h * 0.25, h * 0.25);
          t.y = THREE.MathUtils.clamp(t.y, h * 0.05, h * 0.95);
        }

        // Transición animada de postura
        const anim = poseAnimRef.current;
        if (anim) {
          const t = Math.min(1, (performance.now() - anim.start) / anim.duration);
          const e = easeInOut(t);
          anim.bones.forEach((b, i) => b.quaternion.slerpQuaternions(anim.from[i], anim.to[i], e));
          if (t >= 1) poseAnimRef.current = null;
        }

        // Respiración sutil (≈ 15 respiraciones/min, ±0,7°) para que el avatar no se vea "congelado"
        const chest = breathingBoneRef.current;
        if (chest) {
          const rest = originalBoneTransforms.current.get(chest.uuid);
          if (rest) {
            const amp = idleMotionRef.current ? 0.012 : 0;
            const angle = amp * Math.sin(timer.getElapsed() * (Math.PI * 2) / 4.2);
            if (amp === 0 && chest.quaternion.equals(rest.quaternion)) {
              // nada que hacer
            } else if (chest.parent) {
              const parentWorld = new THREE.Quaternion();
              chest.parent.getWorldQuaternion(parentWorld);
              breathQuat.setFromAxisAngle(breathAxis, -angle);
              const local = parentWorld.clone().invert().multiply(breathQuat).multiply(parentWorld);
              chest.quaternion.copy(local.multiply(rest.quaternion));
            }
          }
        }

        if (controlsRef.current) {
          controlsRef.current.update();
        }
        if (rendererRef.current && sceneRef.current && cameraRef.current) {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
        }
      };

      const intersectionObserver = new IntersectionObserver((entries) => {
        isOnScreen = entries.some((e) => e.isIntersecting);
      });
      intersectionObserver.observe(container);

      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      animationFrameIdRef.current = requestAnimationFrame(animate);

      // 7. Stabilized ResizeObserver: only re-measures on whole-pixel dimension differences
      let lastWidth = initialWidth;
      let lastHeight = initialHeight;

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const newWidth = Math.floor(entry.contentRect.width);
          const newHeight = Math.floor(entry.contentRect.height);
          if (newWidth > 50 && newHeight > 50) {
            // Only update buffer if size changed by at least 1 whole pixel
            if (Math.abs(newWidth - lastWidth) >= 1 || Math.abs(newHeight - lastHeight) >= 1) {
              lastWidth = newWidth;
              lastHeight = newHeight;
              if (cameraRef.current && rendererRef.current) {
                cameraRef.current.aspect = newWidth / newHeight;
                cameraRef.current.updateProjectionMatrix();
                rendererRef.current.setSize(newWidth, newHeight, false);
                // MIRIZ v2: recalcular encuadre al rotar el celular o redimensionar
                if (activeModelRef.current) refreshFramingForViewport(true);
              }
            }
          }
        }
      });
      resizeObserver.observe(container);

      // 8. Tab visibilitychange listener: ensures clean refresh when returning from background
      const handleVisibilityChange = () => {
        if (!document.hidden && rendererRef.current && sceneRef.current && cameraRef.current) {
          if (controlsRef.current) {
            controlsRef.current.update();
          }
          rendererRef.current.render(sceneRef.current, cameraRef.current);
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      // Cleanup on unmount
      return () => {
        isRunning = false;
        disposeDerivedAtlases();
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        envTexture.dispose();
        pmrem.dispose();
        contactTex.dispose();
        if (animationFrameIdRef.current) {
          cancelAnimationFrame(animationFrameIdRef.current);
          animationFrameIdRef.current = null;
        }
        controls.dispose();
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // Load, inspect and render GLB only when modelArrayBuffer actually changes
    useEffect(() => {
      if (!modelArrayBuffer) {
        if (activeModelRef.current && sceneRef.current) {
          disposeDerivedAtlases();
          sceneRef.current.remove(activeModelRef.current);
          activeModelRef.current = null;
        }
        loadedBufferRef.current = null;
        originalBoneTransforms.current.clear();
        detectedArmBones.current = {};
        activeSkeletons.current = [];
        allBonesRef.current = [];
        breathingBoneRef.current = null;
        poseAnimRef.current = null;
        garmentMaterialsRef.current = [];
        canApplyPoseRef.current = false;
        currentPoseRef.current = 'original';
        return;
      }

      // Skip duplicate parsing if the exact same ArrayBuffer was already loaded
      if (loadedBufferRef.current === modelArrayBuffer) {
        return;
      }

      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!scene || !camera || !controls) return;

      const loader = new GLTFLoader();
      let isCancelled = false;

      try {
        loader.parse(
          modelArrayBuffer.slice(0),
          '',
          (gltf) => {
            if (isCancelled) return;

            const root = gltf.scene || gltf.scenes[0];
            if (!root) {
              onErrorRef.current?.('El archivo GLB no contiene una escena 3D válida.');
              return;
            }

            // Cleanup previous model only after new one is parsed successfully
            disposeDerivedAtlases();
            if (activeModelRef.current) {
              scene.remove(activeModelRef.current);
              activeModelRef.current.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  const mesh = child as THREE.Mesh;
                  mesh.geometry?.dispose();
                  if (Array.isArray(mesh.material)) {
                    mesh.material.forEach((mat) => mat.dispose());
                  } else if (mesh.material) {
                    mesh.material.dispose();
                  }
                }
              });
              activeModelRef.current = null;
            }

            originalBoneTransforms.current.clear();
            detectedArmBones.current = {};
            activeSkeletons.current = [];
            canApplyPoseRef.current = false;
            currentPoseRef.current = 'original';

            let meshCount = 0;
            let skinnedMeshCount = 0;
            let vertexCount = 0;
            const collectedBones: THREE.Bone[] = [];
            const collectedSkeletons: THREE.Skeleton[] = [];
            const meshesInspection: MeshInspectionInfo[] = [];

            // Traverse and inspect all meshes, skinning, and skeletons
            root.traverse((child) => {
              if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
                const skinnedMesh = child as THREE.SkinnedMesh;
                skinnedMeshCount++;
                meshCount++;
                skinnedMesh.castShadow = true;
                skinnedMesh.receiveShadow = true;
                skinnedMesh.frustumCulled = false; // Prevents disappearing parts when posed

                if (skinnedMesh.skeleton && !collectedSkeletons.includes(skinnedMesh.skeleton)) {
                  collectedSkeletons.push(skinnedMesh.skeleton);
                }

                let vCount = 0;
                if (skinnedMesh.geometry) {
                  const pos = skinnedMesh.geometry.attributes.position;
                  if (pos) {
                    vCount = pos.count;
                    vertexCount += pos.count;
                  }
                }

                // Clone material(s) so each mesh has an isolated instance
                if (Array.isArray(skinnedMesh.material)) {
                  skinnedMesh.material = skinnedMesh.material.map((m) => (m ? m.clone() : m));
                } else if (skinnedMesh.material) {
                  skinnedMesh.material = skinnedMesh.material.clone();
                }

                const sMatList = Array.isArray(skinnedMesh.material) ? skinnedMesh.material : [skinnedMesh.material];
                const sMatNames = sMatList.map((m) => m?.name || '');
                const sRole = classifyMeshRole(skinnedMesh.name, sMatNames);

                meshesInspection.push({
                  name: skinnedMesh.name || `SkinnedMesh_${skinnedMeshCount}`,
                  isSkinned: true,
                  vertexCount: vCount,
                  bonesCount: skinnedMesh.skeleton ? skinnedMesh.skeleton.bones.length : 0,
                  materialNames: sMatNames,
                  role: sRole
                });
              } else if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                meshCount++;
                mesh.castShadow = true;
                mesh.receiveShadow = true;

                // Clone material(s) so each mesh has an isolated instance
                if (Array.isArray(mesh.material)) {
                  mesh.material = mesh.material.map((m) => (m ? m.clone() : m));
                } else if (mesh.material) {
                  mesh.material = mesh.material.clone();
                }

                let vCount = 0;
                if (mesh.geometry) {
                  const pos = mesh.geometry.attributes.position;
                  if (pos) {
                    vCount = pos.count;
                    vertexCount += pos.count;
                  }
                }

                const mMatList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                const mMatNames = mMatList.map((m) => m?.name || '');
                const mRole = classifyMeshRole(mesh.name, mMatNames);

                meshesInspection.push({
                  name: mesh.name || `StaticMesh_${meshCount}`,
                  isSkinned: false,
                  vertexCount: vCount,
                  bonesCount: 0,
                  materialNames: mMatNames,
                  role: mRole
                });
              }

              if ((child as THREE.Bone).isBone) {
                const bone = child as THREE.Bone;
                collectedBones.push(bone);
                originalBoneTransforms.current.set(bone.uuid, {
                  quaternion: bone.quaternion.clone(),
                  position: bone.position.clone()
                });
              }
            });

            // Verify geometry
            if (meshCount === 0) {
              onErrorRef.current?.('El archivo no contiene mallas 3D ni geometrías renderizables.');
              return;
            }

            activeSkeletons.current = collectedSkeletons;
            allBonesRef.current = collectedBones;
            poseAnimRef.current = null;

            // MIRIZ v2: hueso del pecho para la respiración (Mixamo, RPM, Avaturn, VRM, Blender)
            const findBone = (patterns: RegExp[]) => {
              for (const re of patterns) {
                const hit = collectedBones.find((b) => re.test(b.name.toLowerCase()));
                if (hit) return hit;
              }
              return null;
            };
            breathingBoneRef.current = findBone([
              /upperchest|upper_chest/, /spine2$|spine_02|spine\.002|spine02/, /chest/, /spine1$|spine_01|spine\.001|spine01/
            ]);

            // ==============================================================
            // RIGGING & ARM HIERARCHY DETECTION (Mixamo, Blender, DAZ, VRM)
            // ==============================================================
            let leftShoulder: THREE.Bone | undefined;
            let leftArm: THREE.Bone | undefined;
            let leftForeArm: THREE.Bone | undefined;
            let leftHand: THREE.Bone | undefined;

            let rightShoulder: THREE.Bone | undefined;
            let rightArm: THREE.Bone | undefined;
            let rightForeArm: THREE.Bone | undefined;
            let rightHand: THREE.Bone | undefined;

            collectedBones.forEach((bone) => {
              const name = bone.name.toLowerCase();

              const isLeft =
                name.includes('left') ||
                name.includes('_l') ||
                name.includes('.l') ||
                name.startsWith('l_') ||
                name.startsWith('l.') ||
                name.includes(':left') ||
                name.includes('larm') ||
                name.includes('lshldr') ||
                name.includes('lhand') ||
                name.includes('lcollar') ||
                (name.startsWith('l') && (name.includes('arm') || name.includes('shldr') || name.includes('hand')));

              const isRight =
                name.includes('right') ||
                name.includes('_r') ||
                name.includes('.r') ||
                name.startsWith('r_') ||
                name.startsWith('r.') ||
                name.includes(':right') ||
                name.includes('rarm') ||
                name.includes('rshldr') ||
                name.includes('rhand') ||
                name.includes('rcollar') ||
                (name.startsWith('r') && (name.includes('arm') || name.includes('shldr') || name.includes('hand')));

              const side = isLeft && !isRight ? 'left' : isRight && !isLeft ? 'right' : isLeft ? 'left' : 'right';

              const isShoulder =
                (name.includes('shoulder') ||
                  name.includes('clavicle') ||
                  name.includes('collar') ||
                  name.includes('collarbone') ||
                  (name.includes('shldr') && !name.includes('bend'))) &&
                !name.includes('forearm') &&
                !name.includes('hand');

              const isForeArm =
                (name.includes('forearm') ||
                  name.includes('fore_arm') ||
                  name.includes('lowerarm') ||
                  name.includes('lower_arm') ||
                  name.includes('forearmbend') ||
                  name.includes('elbow')) &&
                !name.includes('finger') &&
                !name.includes('hand');

              const isHand =
                (name.includes('hand') || name.includes('wrist') || name.includes('palm')) &&
                !name.includes('finger') &&
                !name.includes('thumb') &&
                !name.includes('index') &&
                !name.includes('middle') &&
                !name.includes('ring') &&
                !name.includes('pinky');

              const isUpperArm =
                (name.includes('upperarm') ||
                  name.includes('upper_arm') ||
                  name.includes('bicep') ||
                  name.includes('uparm') ||
                  name.includes('shldrbend') ||
                  (name.includes('arm') &&
                    !isForeArm &&
                    !isShoulder &&
                    !isHand &&
                    !name.includes('finger'))) &&
                !isShoulder &&
                !isForeArm &&
                !isHand;

              if (side === 'left') {
                if (isUpperArm && !leftArm) leftArm = bone;
                else if (isForeArm && !leftForeArm) leftForeArm = bone;
                else if (isHand && !leftHand) leftHand = bone;
                else if (isShoulder && !leftShoulder) leftShoulder = bone;
              } else {
                if (isUpperArm && !rightArm) rightArm = bone;
                else if (isForeArm && !rightForeArm) rightForeArm = bone;
                else if (isHand && !rightHand) rightHand = bone;
                else if (isShoulder && !rightShoulder) rightShoulder = bone;
              }
            });

            // Fallback hierarchy discovery: if upper arm wasn't matched by exact string,
            // check child bones of detected shoulder
            if (!leftArm && leftShoulder) {
              const armCandidate = leftShoulder.children.find(
                (c) => (c as THREE.Bone).isBone && c !== leftForeArm && c !== leftHand
              ) as THREE.Bone | undefined;
              if (armCandidate) leftArm = armCandidate;
            }
            if (!rightArm && rightShoulder) {
              const armCandidate = rightShoulder.children.find(
                (c) => (c as THREE.Bone).isBone && c !== rightForeArm && c !== rightHand
              ) as THREE.Bone | undefined;
              if (armCandidate) rightArm = armCandidate;
            }

            // Discover forearms from upper arm children if missing
            if (leftArm && !leftForeArm) {
              const foreCandidate = leftArm.children.find((c) => (c as THREE.Bone).isBone) as
                | THREE.Bone
                | undefined;
              if (foreCandidate) leftForeArm = foreCandidate;
            }
            if (rightArm && !rightForeArm) {
              const foreCandidate = rightArm.children.find((c) => (c as THREE.Bone).isBone) as
                | THREE.Bone
                | undefined;
              if (foreCandidate) rightForeArm = foreCandidate;
            }

            // Discover hands from forearm children if missing
            if (leftForeArm && !leftHand) {
              const handCandidate = leftForeArm.children.find((c) => (c as THREE.Bone).isBone) as
                | THREE.Bone
                | undefined;
              if (handCandidate) leftHand = handCandidate;
            }
            if (rightForeArm && !rightHand) {
              const handCandidate = rightForeArm.children.find((c) => (c as THREE.Bone).isBone) as
                | THREE.Bone
                | undefined;
              if (handCandidate) rightHand = handCandidate;
            }

            const hasSkeleton = collectedBones.length > 0 || collectedSkeletons.length > 0;
            const hasArmBones = Boolean(leftArm && rightArm);
            const canPose = Boolean(hasSkeleton && skinnedMeshCount > 0 && hasArmBones);

            detectedArmBones.current = {
              leftShoulder,
              leftArm,
              leftForeArm,
              leftHand,
              rightShoulder,
              rightArm,
              rightForeArm,
              rightHand
            };
            canApplyPoseRef.current = canPose;

            let riggingStatus: 'rigged_compatible' | 'rigged_no_arm_bones' | 'static_mesh_only' =
              'static_mesh_only';

            if (canPose) {
              riggingStatus = 'rigged_compatible';
            } else if (hasSkeleton) {
              riggingStatus = 'rigged_no_arm_bones';
            } else {
              riggingStatus = 'static_mesh_only';
            }

            // Ground model: calculate BoundingBox to center on (0, 0, 0) and place feet at Y=0
            const box = new THREE.Box3().setFromObject(root);
            const size = new THREE.Vector3();
            box.getSize(size);
            const center = new THREE.Vector3();
            box.getCenter(center);

            root.position.x = -center.x;
            root.position.y = -box.min.y;
            root.position.z = -center.z;

            scene.add(root);
            activeModelRef.current = root;
            loadedBufferRef.current = modelArrayBuffer;

            // MIRIZ D1: el adaptador se prepara con el modelo en reposo (antes de la postura natural)
            bodyShaperRef.current?.dispose();
            bodyShaperRef.current = null;
            armAbductionExtraRef.current = 0;
            try {
              bodyShaperRef.current = new AvatarBodyShaper(root, collectedBones);
            } catch (err) {
              console.warn('MIRIZ D1: no se pudo preparar la silueta adaptable', err);
            }
            applyBodyShape(bodyMeasurementsRef.current, false, false);

            // Automatic Natural Pose: If the model has compatible arm rigging,
            // automatically apply the natural relaxed posture immediately upon loading!
            let hasPosedNaturally = false;
            if (canPose) {
              executeApplyPose('natural', false); // sin animación: evita ver la T-pose al cargar
              hasPosedNaturally = true;
            }

            // MIRIZ v2: materiales más realistas + color de la prenda seleccionada
            const garmentMeshCount = tuneMaterialsForRealism(
              root,
              rendererRef.current?.capabilities.getMaxAnisotropy() || 1
            );
            applyGarmentColor(currentGarmentColorRef.current);

            // Apply custom skin tone and hair color if provided
            // MIRIZ v3: el avatar se muestra recién cuando su piel y cabello están listos
            // (antes se veía un instante el cabello castaño original de la textura).
            if (currentSkinToneRef.current || currentHairColorRef.current) {
              root.visible = false;
              const reveal = () => { root.visible = true; };
              const fallback = window.setTimeout(reveal, 2500);
              applyCustomColors(currentSkinToneRef.current, currentHairColorRef.current)
                .finally(() => { window.clearTimeout(fallback); reveal(); });
            }

            // MIRIZ v2: encuadre calculado DESPUÉS de la postura natural (el ancho
            // con brazos abiertos en T-pose alejaba demasiado la cámara) y
            // considerando la proporción del lienzo.
            const height = Math.max(size.y, 0.5);
            referenceHeightRef.current = height;
            const posedBox = new THREE.Box3().setFromObject(root);
            const posedSize = new THREE.Vector3();
            posedBox.getSize(posedSize);
            modelSizeRef.current = {
              height,
              width: Math.max(posedSize.x, posedSize.z * 0.8)
            };
            userMovedCameraRef.current = false;
            const fullBodyRadius = computeFullBodyRadius();

            modelDimensions.current = {
              height,
              fullBodyRadius,
              torsoY: height * 0.50,
              chestY: height * 0.65,
              center: new THREE.Vector3(0, height * 0.50, 0)
            };

            // Sombra: la cámara de sombra se ajusta al avatar (más nítida que el
            // volumen por defecto de 10 × 10 m) y la sombra de contacto a sus pies.
            const key = keyLightRef.current;
            if (key) {
              const half = Math.max(height * 0.75, 0.6);
              const cam = key.shadow.camera;
              cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
              cam.near = 0.1; cam.far = height * 6;
              key.position.set(height * 0.95, height * 2.1, height * 1.55);
              key.target.position.set(0, height * 0.45, 0);
              key.target.updateMatrixWorld();
              cam.updateProjectionMatrix();
            }
            if (contactShadowRef.current) {
              const footprint = Math.max(height * 0.36, 0.3);
              contactShadowRef.current.scale.set(footprint, footprint * 0.75, 1);
            }

            // Set initial camera coordinates (Cuerpo completo, Frente)
            const initialTarget = new THREE.Vector3(0, height * 0.50, 0);
            camera.position.set(0, height * 0.52, fullBodyRadius);
            camera.near = 0.05;
            camera.far = fullBodyRadius * 12;
            camera.updateProjectionMatrix();

            controls.target.copy(initialTarget);
            controls.minDistance = fullBodyRadius * 0.22;
            controls.maxDistance = fullBodyRadius * 3;
            controls.update();

            // MIRIZ D1: encuadre según la estatura de la silueta adaptada (sin animación al cargar)
            if (bodyShaperRef.current?.supported) {
              applyShapeFraming(computeBodyShapeTargets(bodyMeasurementsRef.current), true);
            }

            transitionState.current.active = false;
            currentFramingMode.current = 'cuerpo-completo';
            currentViewAngle.current = 'frente';

            // Report comprehensive technical diagnostics to parent safely
            onModelLoadedRef.current?.({
              meshCount,
              skinnedMeshCount,
              vertexCount,
              heightUnits: Number(height.toFixed(2)),
              name: modelName,
              hasSkeleton,
              boneCount: collectedBones.length,
              boneNames: collectedBones.map((b) => b.name),
              riggingStatus,
              armBoneNames: {
                left: leftArm?.name,
                right: rightArm?.name
              },
              armChains: {
                leftShoulder: leftShoulder?.name,
                leftArm: leftArm?.name,
                leftForeArm: leftForeArm?.name,
                leftHand: leftHand?.name,
                rightShoulder: rightShoulder?.name,
                rightArm: rightArm?.name,
                rightForeArm: rightForeArm?.name,
                rightHand: rightHand?.name
              },
              meshesInfo: meshesInspection,
              animationClipsCount: gltf.animations?.length || 0,
              canApplyNaturalPose: canPose,
              activePose: hasPosedNaturally ? 'natural' : 'original',
              hasPosedArmsNaturally: hasPosedNaturally,
              garmentMeshCount
            });
            setModelVersion((v) => v + 1);
          },
          (err: ErrorEvent | Error) => {
            if (isCancelled) return;
            console.error('Error al procesar GLB en Three.js:', err);
            onErrorRef.current?.(
              'No se pudo procesar la geometría 3D del archivo. Verifica que sea un GLB válido.'
            );
          }
        );
      } catch (err: unknown) {
        console.error('Error de carga en GLTFLoader:', err);
        onErrorRef.current?.('Error interno al leer el modelo GLB.');
      }

      return () => {
        isCancelled = true;
      };
    }, [modelArrayBuffer, modelName]);

    // Re-apply skin tone and hair color whenever props change dynamically
    useEffect(() => {
      if (skinTone !== undefined) currentSkinToneRef.current = skinTone;
      if (hairColor !== undefined) currentHairColorRef.current = hairColor;
      applyCustomColors(skinTone, hairColor);
    }, [skinTone, hairColor]);

    // MIRIZ v2: recolorear la ropa del avatar cuando cambia la prenda o el color elegido
    useEffect(() => {
      currentGarmentColorRef.current = garmentColor;
      applyGarmentColor(garmentColor);
    }, [garmentColor]);

    // MIRIZ v5: zoom hacia el dedo/cursor (solo donde se pide: el personalizador)
    useEffect(() => {
      if (controlsRef.current) controlsRef.current.zoomToCursor = zoomToCursor;
    }, [zoomToCursor]);

    // MIRIZ v5: teclado (accesibilidad, sin botones extra): +/− acercan, ←/→ giran 20°
    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!keyboardControls) return;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      if (e.key === '+' || e.key === '=') { zoomBy(0.85); e.preventDefault(); return; }
      if (e.key === '-' || e.key === '_') { zoomBy(1.18); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const sign = e.key === 'ArrowLeft' ? -1 : 1;
        const lookAt = (transitionState.current.active ? transitionState.current.targetLookAt : controls.target).clone();
        const pos = (transitionState.current.active ? transitionState.current.targetPos : camera.position).clone();
        const offset = pos.sub(lookAt).applyAxisAngle(new THREE.Vector3(0, 1, 0), sign * THREE.MathUtils.degToRad(20));
        userMovedCameraRef.current = true;
        jumpOrGlide(lookAt.clone().add(offset), lookAt, prefersReducedMotion());
        e.preventDefault();
      }
    };

    // MIRIZ v4: OrbitControls fija touch-action:none en el lienzo; se ajusta al modo pedido
    useEffect(() => {
      if (rendererRef.current) rendererRef.current.domElement.style.touchAction = touchAction;
    }, [touchAction]);

    // Handle autoRotate prop changes
    useEffect(() => {
      if (controlsRef.current) {
        controlsRef.current.autoRotate = Boolean(autoRotate);
        controlsRef.current.autoRotateSpeed = 1.2;
      }
    }, [autoRotate]);

    // ===== MIRIZ v3: acoplar prendas y peinados externos al esqueleto del avatar =====
    // El GLB externo debe exportarse desde el MISMO avatar (MetaPerson) o con el mismo
    // esqueleto: sus huesos se buscan por nombre y la malla se re-enlaza a los huesos
    // del avatar, así sigue la postura y la respiración sin "flotar" ni atravesar.
    const normalizeBoneName = (n: string) => n.toLowerCase().replace(/^mixamorig[:_]?/, '').replace(/[^a-z0-9]/g, '');

    const detachSlot = (slot: 'top' | 'hair') => {
      attachedRef.current[slot].forEach((obj) => {
        // MIRIZ A1: la prenda deja de seguir la silueta antes de liberarse
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) bodyShaperRef.current?.unregisterGarment(obj as THREE.SkinnedMesh);
        obj.parent?.remove(obj);
        obj.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry?.dispose();
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat?.dispose());
        });
      });
      attachedRef.current[slot] = [];
      if (slot === 'hair') {
        hairTintRef.current.forEach((h) => h.neutralMap?.dispose());
        hairTintRef.current = [];
      }
    };

    const setBaseTopVisible = (visible: boolean) => {
      garmentMaterialsRef.current.forEach(({ material }) => {
        activeModelRef.current?.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh && attachedRef.current.top.every((o) => o !== m) && (m.material === material)) m.visible = visible;
        });
      });
    };

    const applyHairTint = (hex?: string) => {
      hairTintRef.current.forEach((entry) => {
        if (!hex) { entry.material.map = entry.originalMap; entry.material.color.set(0xffffff); return; }
        if (entry.originalMap && !entry.neutralMap) entry.neutralMap = createNeutralDetailMap(entry.originalMap);
        entry.material.map = entry.neutralMap || entry.originalMap;
        entry.material.color.set(naturalHairHex(hex)).multiplyScalar(entry.neutralMap ? 1.1 : 1);
        entry.material.needsUpdate = true;
      });
    };

    const attachAsset = async (url: string, slot: 'top' | 'hair', isStale: () => boolean) => {
      const avatar = activeModelRef.current;
      if (!avatar) return;
      const bonesByName = new Map<string, THREE.Bone>();
      allBonesRef.current.forEach((b) => bonesByName.set(normalizeBoneName(b.name), b));
      const gltf = await new GLTFLoader().loadAsync(url);
      if (isStale()) return;
      const anchor = allBonesRef.current.length
        ? (avatar.getObjectByProperty('isSkinnedMesh', true)?.parent || avatar)
        : avatar;
      const added: THREE.Object3D[] = [];
      const meshes: THREE.Mesh[] = [];
      gltf.scene.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh); });
      meshes.forEach((mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          const sm = mesh as THREE.SkinnedMesh;
          const mapped = sm.skeleton.bones.map((b) => bonesByName.get(normalizeBoneName(b.name)));
          if (mapped.some((b) => !b)) {
            console.warn(`MIRIZ: ${url} usa huesos que el avatar no tiene; se omite ${sm.name}`);
            return;
          }
          const skeleton = new THREE.Skeleton(mapped as THREE.Bone[], sm.skeleton.boneInverses);
          sm.frustumCulled = false;
          anchor.add(sm);
          sm.bind(skeleton, sm.bindMatrix);
          activeSkeletons.current.push(skeleton);
          // MIRIZ A1: la prenda recibe la misma silueta D1 que el cuerpo (busto, cintura y cadera);
          // estatura, hombros, postura natural, respiración y giro ya los sigue por los huesos.
          if (slot === 'top') {
            const shaper = bodyShaperRef.current;
            if (shaper?.supported && !shaper.registerGarment(sm)) {
              console.warn(`MIRIZ A1: ${sm.name} no comparte el esqueleto del avatar; no seguirá busto, cintura ni cadera`);
            }
          }
        } else {
          // Malla rígida (p. ej. un peinado sin rig): se fija a la cabeza en su posición de reposo
          const head = allBonesRef.current.find((b) => /^head$|:head$|_head$/.test(b.name.toLowerCase()));
          avatar.updateMatrixWorld(true);
          (head || anchor).attach(mesh);
        }
        added.push(mesh);
      });
      attachedRef.current[slot] = added;

      const mats: THREE.MeshStandardMaterial[] = [];
      added.forEach((o) => {
        const m = (o as THREE.Mesh).material;
        (Array.isArray(m) ? m : [m]).forEach((mat) => {
          if ((mat as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) mats.push(mat as THREE.MeshStandardMaterial);
        });
      });
      if (slot === 'top') {
        // la prenda nueva se suma al sistema de color de prenda y oculta el polo base
        mats.forEach((mat) => {
          mat.envMapIntensity = 0.35;
          garmentMaterialsRef.current.push({ material: mat, originalColor: mat.color.clone(), originalMap: mat.map, neutralMap: null });
        });
        setBaseTopVisible(false);
        applyGarmentColor(currentGarmentColorRef.current);
        applyGarmentEase(); // MIRIZ A2: holgura de la talla y postura de brazos con la prenda puesta
      } else {
        mats.forEach((mat) => {
          mat.envMapIntensity = 0.6;
          if (mat.transparent || mat.alphaTest > 0) { mat.side = THREE.DoubleSide; mat.alphaTest = Math.max(mat.alphaTest, 0.35); }
          hairTintRef.current.push({ material: mat, originalMap: mat.map, neutralMap: null });
        });
        applyHairTint(currentHairColorRef.current);
      }
    };

    useEffect(() => {
      let stale = false;
      // quitar prenda anterior (y sus materiales del sistema de color)
      const previousTop = new Set<THREE.Material>();
      attachedRef.current.top.forEach((o) => {
        const m = (o as THREE.Mesh).material;
        (Array.isArray(m) ? m : [m]).forEach((mat) => mat && previousTop.add(mat));
      });
      garmentMaterialsRef.current = garmentMaterialsRef.current.filter((g) => !previousTop.has(g.material));
      const hadTop = attachedRef.current.top.length > 0;
      detachSlot('top');
      setBaseTopVisible(true);
      if (hadTop) applyGarmentEase(); // MIRIZ A2: sin prenda 3D, los brazos vuelven a la postura del cuerpo solo
      if (topAssetUrl && activeModelRef.current) {
        attachAsset(topAssetUrl, 'top', () => stale).catch((err) => {
          console.warn('MIRIZ: no se pudo cargar la prenda 3D; se muestra el polo base', err);
          setBaseTopVisible(true);
        });
      }
      return () => { stale = true; };
    }, [topAssetUrl, modelVersion]);

    useEffect(() => {
      let stale = false;
      detachSlot('hair');
      if (hairAssetUrl && activeModelRef.current) {
        attachAsset(hairAssetUrl, 'hair', () => stale).catch((err) =>
          console.warn('MIRIZ: no se pudo cargar el peinado 3D', err)
        );
      }
      return () => { stale = true; };
    }, [hairAssetUrl, modelVersion]);

    useEffect(() => {
      applyHairTint(hairColor);
    }, [hairColor]);

    // MIRIZ A2: al cambiar de talla (o de prenda) cambia solo la prenda
    const garmentKey = garmentContoursKey(garmentContours);
    useEffect(() => {
      if (!activeModelRef.current) return;
      applyGarmentEase();
    }, [garmentKey, modelVersion]);

    // MIRIZ D1: al cambiar las medidas confirmadas (o al volver al avatar estándar) se adapta la silueta
    const bodyKey = bodyShapeKey(computeBodyShapeTargets(bodyMeasurements));
    useEffect(() => {
      if (!activeModelRef.current) return;
      applyBodyShape(bodyMeasurementsRef.current, true, true);
    }, [bodyKey, modelVersion]);

    return (
      <div
        ref={containerRef}
        className="w-full h-full min-w-0 relative cursor-grab active:cursor-grabbing select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#102B50]"
        style={{ width: '100%', height: '100%', touchAction }}
        tabIndex={keyboardControls ? 0 : undefined}
        role={keyboardControls ? 'application' : undefined}
        aria-label={keyboardControls ? 'Vista 3D del avatar. Usa + y − para acercar o alejar, y las flechas para girar.' : undefined}
        onKeyDown={keyboardControls ? handleKeyDown : undefined}
      />
    );
  }
);
