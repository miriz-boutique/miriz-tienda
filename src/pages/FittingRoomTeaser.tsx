import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ArrowLeft, 
  Upload, 
  RotateCw, 
  RotateCcw, 
  ZoomIn, 
  ZoomOut, 
  Ruler, 
  CheckCircle2, 
  AlertCircle, 
  Info, 
  Trash2, 
  Layers, 
  Box, 
  Compass,
  Maximize2,
  X,
  ChevronDown,
  ChevronUp,
  User,
  UserCheck,
  Sparkles,
  Eye
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useNavigation } from '../context/NavigationContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Product, UserAvatar } from '../types/index';
import { useMyMeasurements } from '../hooks/useMyMeasurements'; // MIRIZ M1.1
import { MeasurementsModal } from '../components/measurements/MeasurementsModal'; // MIRIZ M1.1
import { BODY_REFERENCE, BODY_SHAPE_LABELS, BODY_SHAPE_LIMITS, type GarmentEaseProfile } from '../utils/bodyShape'; // MIRIZ D1 + A2
import { resolveGarment3D, isTryOnBlocked, PROBADOR_3D_URL, PROBADOR_3D_BUILD, PRODUCT_TO_VISOR_TOP, visorTopToProductId, visorPieceToProductId, visorPieceOfProduct, purchasableVisorIds, visorColorId, isApproxProduct } from '../config/garment3DAssets'; // MIRIZ A2 + catálogo etapa 1 + Probador 3D v2
import { computeGarmentEase, formatEase } from '../utils/garmentEase'; // MIRIZ A2
import { 
  ThreeCanvasViewer, 
  ThreeCanvasViewerHandle, 
  ModelStats,
  FramingMode,
  ViewAngle,
  AvatarPose,
  type BodyShapeInfo
} from '../components/ThreeCanvasViewer';
import { 
  saveModelToIndexedDB, 
  loadModelFromIndexedDB, 
  loadAvatarModel,
  loadBundledDefaultModel,
  clearModelFromIndexedDB,
  deleteAvatarModel,
  isSameAsDefaultModel
} from '../utils/modelStorage';
import { 
  getUserAvatars, 
  deleteUserAvatar,
  saveVisorAvatar,
  pickVisorSnapshot,
  MAX_USER_AVATARS,
  SKIN_TONE_PALETTE, 
  HAIR_COLOR_PALETTE 
} from '../services/avatarService';
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal';
import { AuthModal } from '../components/AuthModal';
// MIRIZ v8: si el catálogo no tiene ningún producto publicado, se muestra un aviso
// en lugar del probador (evita errores con un catálogo vacío).
export const FittingRoomTeaser: React.FC = () => {
  const { products } = useCatalog();
  const { navigateTo } = useNavigation();
  if (products.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#102B50]">Probador no disponible por ahora</h1>
        <p className="text-sm text-gray-600">Estamos actualizando nuestro catálogo. Vuelve en unos minutos.</p>
        <button
          type="button"
          onClick={() => navigateTo('inicio')}
          className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
        >
          Volver al inicio
        </button>
      </div>
    );
  }
  return <FittingRoomTeaserContent />;
};

const FittingRoomTeaserContent: React.FC = () => {
  const { selectedProductId, tryOnSelection, navigateTo, showToast } = useNavigation();
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { products: catalogProducts } = useCatalog(); // MIRIZ v8: catálogo de Firestore (o respaldo)
  // MIRIZ catálogo etapa 1: las prendas que solo se prueban con un GLB validado (prod-013) no se
  // listan en el probador mientras ese GLB no esté aprobado. El resto del catálogo, igual que antes.
  const products = useMemo(() => catalogProducts.filter((p) => !isTryOnBlocked(p)), [catalogProducts]);
  const probadorIframeRef = useRef<HTMLIFrameElement | null>(null);
  // Commercial selected product
  const [selectedProduct, setSelectedProduct] = useState<Product>(() => {
    if (selectedProductId) {
      const match = products.find((p) => p.id === selectedProductId);
      if (match) return match;
    }
    return products.find((p) => p.category === 'Prendas') || products[0];
  });

  // MIRIZ v3: color y talla llegan desde la ficha del producto ("Probar en mi avatar")
  const initialTryOn = tryOnSelection && tryOnSelection.productId === selectedProduct.id ? tryOnSelection : null;
  const [selectedSize, setSelectedSize] = useState<string>(() =>
    initialTryOn?.size ? initialTryOn.size : ''
  );
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(() => {
    const idx = initialTryOn?.colorName
      ? selectedProduct.colors.findIndex(
          (c) => c.name.trim().toLowerCase() === initialTryOn.colorName!.trim().toLowerCase()
        )
      : -1;
    return idx >= 0 ? idx : 0;
  });
  // MIRIZ v8: si el catálogo se actualiza (Firestore), usar la versión vigente de la prenda.
  // Si la prenda dejó de publicarse, pasar a la primera prenda disponible.
  useEffect(() => {
    const fresh = products.find((p) => p.id === selectedProduct?.id);
    if (fresh) {
      if (fresh !== selectedProduct) {
        setSelectedProduct(fresh);
        if (selectedColorIndex >= fresh.colors.length) setSelectedColorIndex(0);
      }
      return;
    }
    const firstGarment = products.find((p) => p.category === 'Prendas') || products[0];
    if (firstGarment && firstGarment.id !== selectedProduct?.id) {
      setSelectedProduct(firstGarment);
      setSelectedSize(firstGarment.sizes[0] || 'M');
      setSelectedColorIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);

  // 3D Avatar state
  const [modelBuffer, setModelBuffer] = useState<ArrayBuffer | null>(null);
  const [modelName, setModelName] = useState<string>('');
  // MIRIZ v3: 'default' = avatar MIRIZ desde GitHub · 'custom' = GLB subido por la clienta
  const [modelSource, setModelSource] = useState<'default' | 'custom'>('default');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  // MIRIZ v6: la descarga del avatar oficial falló (se muestra "Reintentar")
  const [avatarLoadFailed, setAvatarLoadFailed] = useState<boolean>(false);
  // Valores actuales para efectos asíncronos y un turno por carga (evita que una
  // descarga lenta pise a otra más reciente)
  const modelSourceRef = useRef<'default' | 'custom'>('default');
  modelSourceRef.current = modelSource;
  const loadTurnRef = useRef(0);
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('Preparando tu avatar…');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Camera & view states
  const [activeFramingMode, setActiveFramingMode] = useState<FramingMode>('cuerpo-completo');
  const [activeViewAngle, setActiveViewAngle] = useState<ViewAngle>('frente');
  const [activePose, setActivePose] = useState<AvatarPose>('original');

  // UI state
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isTechDetailsOpen, setIsTechDetailsOpen] = useState<boolean>(false);
  const [isPhotoZoomModalOpen, setIsPhotoZoomModalOpen] = useState<boolean>(false);

  // User Avatars state from Firestore
  // MIRIZ v7: la tienda es SIEMPRE la experiencia de clienta, también para administradoras.
  // Las herramientas técnicas (modelos de prueba, información del visor) viven en el
  // Portal administrativo › "Probador técnico".
  const { user, loading: authLoading } = useAuth();
  // MIRIZ M1.1: los avatares se guardan junto a la cuenta a la que pertenecen (avatarsUid) y solo se
  // muestran si esa cuenta es la actual. Así, al cerrar sesión o cambiar de cuenta, ni un solo cuadro
  // muestra el avatar de la cuenta anterior.
  const [userAvatarsState, setUserAvatars] = useState<UserAvatar[]>([]);
  const [activeAvatarState, setActiveAvatar] = useState<UserAvatar | null>(null);
  const [avatarsUid, setAvatarsUid] = useState<string | null>(null);
  // MIRIZ M1.1: medidas personales confirmadas de avatarMeasurements/{uid} (fuente única, en vivo).
  const myMeasurements = useMyMeasurements();
  const [isMeasurementsOpen, setIsMeasurementsOpen] = useState<boolean>(false);

  // ===== MIRIZ Probador 3D v2 · puente tienda ⇄ visor (postMessage, protocolo B40/B41) =====
  // La tienda es la dueña del catálogo, el stock y el carrito; el visor es la dueña del avatar y la
  // prueba. Cada lado solo recibe mensajes del otro (origen y ventana verificados).
  const visorOrigin = useMemo(() => new URL(PROBADOR_3D_URL).origin, []);
  const visorSrc = useMemo(
    () => `${PROBADOR_3D_URL}?embed=1&theme=light&origin=${encodeURIComponent(window.location.origin)}&v=${PROBADOR_3D_BUILD}`,
    []
  );
  const [visorReady, setVisorReady] = useState<boolean>(false);
  const [visorTimedOut, setVisorTimedOut] = useState<boolean>(false);
  /** Hueco que el visor reserva (en píxeles del iframe) para la ficha comercial; null = ficha debajo del visor. */
  const [slot, setSlot] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  /** Prenda superior que muestra el visor ahora (id del visor, color y talla). */
  type VisorPiece = { id: string; colorId: string; color: string; size: string; name: string };
  const [visorLook, setVisorLook] = useState<{ sup: VisorPiece | null; inf: VisorPiece | null } | null>(null);
  const visorTop = visorLook?.sup ?? null;
  /** El visor muestra una prenda superior de demostración (no es producto de la tienda). */
  const demoTop = Boolean(visorTop && !visorTopToProductId(visorTop.id));
  const lastVisorKeyRef = useRef<string>('');
  const baselineKeyRef = useRef<string | null>(null);
  const postToVisor = React.useCallback((msg: Record<string, unknown>) => {
    probadorIframeRef.current?.contentWindow?.postMessage({ target: 'miriz-probador', ...msg }, visorOrigin);
  }, [visorOrigin]);

  // Estado actual para el listener (evita datos viejos dentro del evento)
  const bridgeRef = useRef({ products, selectedProduct, selectedColorIndex, selectedSize });
  bridgeRef.current = { products, selectedProduct, selectedColorIndex, selectedSize };

  // ===== MIRIZ B47 · «Guardar mi avatar» del visor → perfil de la clienta (colección avatars, máx. 3) =====
  const [saveChoice, setSaveChoice] = useState<{ snapshot: any; avatars: UserAvatar[] } | null>(null);
  const [saveBusy, setSaveBusy] = useState<boolean>(false);
  const authPurposeRef = useRef<'customize' | 'save' | 'banner'>('customize');
  const visorSaveRef = useRef<(snapshot: any) => void>(() => {});
  const loadedVisorAvatarRef = useRef<string>('');

  useEffect(() => {
    const t = window.setTimeout(() => setVisorTimedOut(true), 25000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== probadorIframeRef.current?.contentWindow || e.origin !== visorOrigin) return;
      const d = e.data as any;
      if (!d || d.source !== 'miriz-probador') return;
      const cur = bridgeRef.current;

      if (d.type === 'ready') {
        setVisorReady(true);
        // Solo se compra lo que la tienda vende; el resto de piezas del visor son de demostración
        postToVisor({ type: 'config', purchasable: purchasableVisorIds() });
        postToVisor({ type: 'tab', name: 'prendas' });
        return;
      }

      if (d.type === 'slot') {
        const r = d.rect;
        setSlot(r && [r.x, r.y, r.w, r.h].every((n: unknown) => typeof n === 'number' && Number.isFinite(n)) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null);
        return;
      }

      if (d.type === 'state') {
        const sup = d.sup as VisorPiece | null;
        const inf = d.inf as VisorPiece | null;
        setVisorLook({ sup: sup ?? null, inf: inf ?? null });

        const curPiece = visorPieceOfProduct(cur.selectedProduct.id);
        const activeFromVisor = curPiece?.kind === 'inf' ? inf : sup;
        if (!activeFromVisor) return;
        const key = `${curPiece?.kind ?? 'sup'}|${activeFromVisor.id}|${activeFromVisor.colorId}|${activeFromVisor.size}`;
        if (baselineKeyRef.current === null && !curPiece) {
          baselineKeyRef.current = key;
          return;
        }
        if (key === baselineKeyRef.current) return;
        baselineKeyRef.current = '';
        if (key === lastVisorKeyRef.current) return;
        lastVisorKeyRef.current = key;

        const pid = visorPieceToProductId(activeFromVisor.id);
        const prod = pid ? cur.products.find((p) => p.id === pid) : undefined;
        if (!prod) return;
        const keep = visorPieceOfProduct(cur.selectedProduct.id)?.visorId === activeFromVisor.id ? cur.selectedProduct : prod;
        const ci = keep.colors.findIndex((c) => visorColorId(activeFromVisor.id, c.name) === activeFromVisor.colorId);
        if (keep.id !== cur.selectedProduct.id) setSelectedProduct(keep);
        setSelectedColorIndex(ci >= 0 ? ci : 0);
        if (activeFromVisor.size && (keep.sizes.includes(activeFromVisor.size as any) || activeFromVisor.size === 'XL')) {
          setSelectedSize(activeFromVisor.size);
        }
        return;
      }

      if (d.type === 'add-to-cart') {
        const items: Array<{ kind: 'sup' | 'inf'; id: string; colorId: string; size: string; name: string }> = Array.isArray(d.items) ? d.items : [];
        const added: string[] = [];
        const demo: string[] = [];
        const problems: string[] = [];
        const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
        for (const it of items) {
          const pid = visorPieceOfProduct(cur.selectedProduct?.id)?.visorId === it.id ? cur.selectedProduct.id : visorPieceToProductId(it.id);
          const prod = pid ? cur.products.find((p) => p.id === pid) : undefined;
          if (!prod) { demo.push(it.name); continue; }
          const color = prod.colors.find((c) => visorColorId(it.id, c.name) === it.colorId);
          const variant = color ? prod.variants.find((v) => same(v.colorName, color.name) && v.size === it.size) : undefined;
          if (!variant) { problems.push(`${it.name}: ${color?.name ?? it.colorId} en talla ${it.size} no está a la venta`); continue; }
          if (variant.stock <= 0) { problems.push(`${it.name}: ${variant.colorName} talla ${variant.size} está agotado`); continue; }
          addToCart(prod, { name: variant.colorName, hex: variant.colorHex }, variant.size, 1);
          added.push(`${prod.name} (talla ${variant.size})`);
        }
        let message = '';
        if (added.length) message = `Agregado al carrito: ${added.join(', ')}.`;
        if (demo.length) message += `${message ? ' ' : ''}${demo.join(', ')}: prenda solo de exhibición, no forma parte del catálogo.`;
        if (problems.length) message += `${message ? ' ' : ''}${problems.join('. ')}.`;
        postToVisor({ type: 'added', ok: added.length > 0, message });
        if (added.length) {
          showToast(`Agregado al carrito: ${added.join(', ')}.`, {
            actionLabel: 'Ver carrito',
            onAction: () => setIsCartDrawerOpen(true)
          });
        }
        return;
      }

      if (d.type === 'avatar-save-request') {
        visorSaveRef.current(d.snapshot);
        return;
      }

      if (d.type === 'avatar-saved') {
        showToast('Tu avatar se guardó en este navegador.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visorOrigin, postToVisor]);

  // Tienda → visor: medidas CONFIRMADAS de la clienta (avatarMeasurements/{uid}); nunca valores de ejemplo
  // Se envían ANTES que `select` para que la talla elegida de la prenda no sea sobrescrita.
  const confirmedValues = myMeasurements.status === 'confirmed' ? myMeasurements.values : null;
  const confirmedKey = confirmedValues ? JSON.stringify(confirmedValues) : '';
  useEffect(() => {
    if (!visorReady || !confirmedValues) return;
    const v: Record<string, number> = {};
    if (confirmedValues.heightCm) v.height = confirmedValues.heightCm;
    if (confirmedValues.bustCm) v.bust = confirmedValues.bustCm;
    if (confirmedValues.waistCm) v.waist = confirmedValues.waistCm;
    if (confirmedValues.hipCm) v.hips = confirmedValues.hipCm;
    if (confirmedValues.shoulderCm) v.shoulders = confirmedValues.shoulderCm;
    if (Object.keys(v).length) postToVisor({ type: 'measures', values: v });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visorReady, confirmedKey, postToVisor]);

  // Tienda → visor: prenda, color y talla elegidos (p. ej. al llegar desde «Probar en mi avatar 3D»)
  useEffect(() => {
    if (!visorReady) return;
    const piece = visorPieceOfProduct(selectedProduct.id);
    if (!piece) return;
    const color = selectedProduct.colors[selectedColorIndex];
    if (!color) return;
    const colorId = visorColorId(piece.visorId, color.name);
    const effectiveSize = selectedSize || undefined;
    const key = `${piece.kind}|${piece.visorId}|${colorId}|${effectiveSize ?? ''}`;
    if (key === lastVisorKeyRef.current) return;
    lastVisorKeyRef.current = key;
    baselineKeyRef.current = '';
    const payload = effectiveSize
      ? { id: piece.visorId, colorId, size: effectiveSize }
      : { id: piece.visorId, colorId };
    postToVisor(
      piece.kind === 'inf'
        ? { type: 'select', inf: payload }
        : { type: 'select', sup: payload }
    );
  }, [visorReady, selectedProduct, selectedColorIndex, selectedSize, postToVisor]);
  // MIRIZ D1: silueta del avatar con las medidas CONFIRMADAS (M1.1). Solo en memoria: no se guarda nada.
  const [useMyShape, setUseMyShape] = useState<boolean>(true);
  const [bodyShapeInfo, setBodyShapeInfo] = useState<BodyShapeInfo | null>(null);
  const shapeMeasurements =
    user && myMeasurements.status === 'confirmed' && myMeasurements.uid === user.uid && useMyShape
      ? myMeasurements.values
      : null;
  // ===== MIRIZ A2: prenda 3D del producto y holgura de la talla elegida =====
  // El cuerpo sale SOLO de las medidas (D1); la talla solo cambia el contorno de la prenda.
  const garment3D = resolveGarment3D(selectedProduct);
  const [garmentEaseApplied, setGarmentEaseApplied] = useState<GarmentEaseProfile | null>(null);
  const avatarBody = bodyShapeInfo?.supported ? bodyShapeInfo.targets.values : BODY_REFERENCE;
  const sizeEase =
    garment3D && bodyShapeInfo?.supported !== false
      ? computeGarmentEase(selectedProduct, selectedSize || selectedProduct.sizes[0] || 'M', avatarBody)
      : null;
  const garmentContours = sizeEase?.status === 'ok' ? sizeEase.contours : null;
  const currentUid = user?.uid ?? null;
  const avatarsAreCurrent = avatarsUid !== null && avatarsUid === currentUid;
  const userAvatars = avatarsAreCurrent ? userAvatarsState : [];
  const currentUidRef = useRef<string | null>(currentUid);
  currentUidRef.current = currentUid;
  const activeAvatar = avatarsAreCurrent ? activeAvatarState : null;
  const [isAvatarDropdownOpen, setIsAvatarDropdownOpen] = useState<boolean>(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState<boolean>(false);

  // Default fallback session avatar for instant live customization
  const defaultSessionAvatar: UserAvatar = {
    id: 'session_avatar',
    userId: user ? user.uid : 'guest',
    name: 'Mi Silueta MIRIZ',
    isDefault: true,
    skinTone: '#E0AC69', // Trigueño Cálido
    hairColor: '#3B2219', // Castaño Oscuro
    modelReference: modelName || 'model.glb',
    createdAt: new Date().toISOString()
  };

  // Fetch avatars for logged-in user and set default
  // MIRIZ M1.1: al cambiar de cuenta se limpian de inmediato los avatares de la cuenta anterior y se
  // ignora cualquier respuesta atrasada (isMounted).
  useEffect(() => {
    let isMounted = true;
    setUserAvatars([]);
    setActiveAvatar(null);
    setAvatarsUid(null);
    setIsAvatarDropdownOpen(false);
    setIsMeasurementsOpen(false);
    setIsCustomizerOpen(false);
    async function fetchUserAvatars() {
      if (currentUid) {
        try {
          const list = await getUserAvatars(currentUid);
          if (isMounted) {
            setUserAvatars(list);
            setActiveAvatar(list.length > 0 ? list.find((a) => a.isDefault) || list[0] : null);
            setAvatarsUid(currentUid);
          }
        } catch (e) {
          console.warn('Avatars query notice:', e);
        }
      }
    }
    fetchUserAvatars();
    return () => {
      isMounted = false;
    };
  }, [currentUid]);

  const handleSelectAvatar = async (avatar: UserAvatar) => {
    setActiveAvatar(avatar);
    setIsAvatarDropdownOpen(false);
    try {
      // MIRIZ v7: en la tienda el avatar es siempre el oficial; la piel, el cabello y
      // las medidas del avatar elegido vienen de Firebase.
    } catch (e) {
      console.warn('Notice loading avatar model:', e);
    }
    if (avatar.visorSnapshot) {
      try { loadedVisorAvatarRef.current = avatar.id; postToVisor({ type: 'load-avatar', snapshot: JSON.parse(avatar.visorSnapshot) }); } catch { /* snapshot ilegible: se ignora */ }
    }
    showToast(`Silueta activa: "${avatar.name}"`);
  };

  const handleAvatarSaved = async (savedAvatar: UserAvatar) => {
    setIsCustomizerOpen(false);
    const uidAtSave = currentUid;
    if (!uidAtSave) return;
    try {
      const list = await getUserAvatars(uidAtSave);
      if (currentUidRef.current !== uidAtSave) return; // la cuenta cambió mientras se guardaba
      setUserAvatars(list);
    } catch (e) {
      console.warn('Notice refreshing avatars:', e);
    }
    setActiveAvatar(savedAvatar);
    setAvatarsUid(uidAtSave);
    try {
      // MIRIZ v7: el avatar 3D sigue siendo el oficial (ver handleSelectAvatar)
    } catch (e) {
      console.warn('Notice loading model for avatar:', e);
    }
    showToast(`Avatar "${savedAvatar.name}" guardado y aplicado en el probador.`);
  };

  // ---- B47: guardar el avatar del visor en el perfil ----
  const finishVisorSave = (saved: UserAvatar, total: number, verb: string) => {
    setSaveChoice(null);
    setUserAvatars((prev) => {
      const rest = prev.filter((x) => x.id !== saved.id);
      return [saved, ...rest];
    });
    if (currentUid) setAvatarsUid(currentUid);
    setActiveAvatar(saved);
    loadedVisorAvatarRef.current = saved.id;
    const message = `${verb} en tu perfil (${total}/${MAX_USER_AVATARS} avatares).`;
    postToVisor({ type: 'avatar-result', ok: true, message });
    showToast(message);
    // refresca desde Firebase para que Mi cuenta muestre exactamente lo mismo
    if (currentUid) getUserAvatars(currentUid).then((l) => { if (currentUidRef.current === currentUid) setUserAvatars(l); }).catch(() => {});
  };
  const failVisorSave = (e: unknown) => {
    setSaveChoice(null);
    const msg = e instanceof Error && e.message === 'AVATAR_LIMIT'
      ? `Ya tienes ${MAX_USER_AVATARS} avatares: elige cuál reemplazar.`
      : 'No se pudo guardar el avatar en tu perfil. Inténtalo de nuevo.';
    postToVisor({ type: 'avatar-result', ok: false, message: msg });
    showToast(msg);
  };
  visorSaveRef.current = async (snapshot: any) => {
    if (!snapshot || typeof snapshot !== 'object') return;
    if (!user) {
      postToVisor({ type: 'avatar-result', ok: false, message: 'Inicia sesión para guardar tu avatar en tu perfil.' });
      authPurposeRef.current = 'save';
      setIsAuthModalOpen(true);
      return;
    }
    try {
      const list = await getUserAvatars(user.uid);
      if (list.length >= MAX_USER_AVATARS) { setSaveChoice({ snapshot, avatars: list }); return; }   // el visor espera la elección
      const saved = await saveVisorAvatar(user.uid, snapshot);
      finishVisorSave(saved, list.length + 1, 'Avatar guardado');
    } catch (e) { failVisorSave(e); }
  };
  const replaceVisorAvatar = async (avatarId: string) => {
    if (!user || !saveChoice || saveBusy) return;
    setSaveBusy(true);
    try {
      const target = saveChoice.avatars.find((a) => a.id === avatarId);
      const saved = await saveVisorAvatar(user.uid, saveChoice.snapshot, { replaceId: avatarId });
      finishVisorSave(saved, saveChoice.avatars.length, `Reemplazaste «${target?.name ?? 'tu avatar'}»`);
    } catch (e) { failVisorSave(e); } finally { setSaveBusy(false); }
  };
  const deleteAndSaveVisorAvatar = async (avatarId: string) => {
    if (!user || !saveChoice || saveBusy) return;
    setSaveBusy(true);
    try {
      const target = saveChoice.avatars.find((a) => a.id === avatarId);
      await deleteUserAvatar(avatarId, user.uid);
      const saved = await saveVisorAvatar(user.uid, saveChoice.snapshot);
      finishVisorSave(saved, saveChoice.avatars.length, `Eliminaste «${target?.name ?? 'un avatar'}» y guardaste el nuevo`);
    } catch (e) { failVisorSave(e); } finally { setSaveBusy(false); }
  };
  const cancelVisorSave = () => {
    setSaveChoice(null);
    postToVisor({ type: 'avatar-result', ok: false, message: 'No se guardó: tus 3 avatares siguen igual.' });
  };

  // El visor muestra el mismo avatar del perfil (principal, o el primero con apariencia del probador)
  useEffect(() => {
    if (!visorReady || !avatarsAreCurrent) return;
    const pick = pickVisorSnapshot(userAvatars);
    if (!pick || loadedVisorAvatarRef.current === pick.id) return;
    loadedVisorAvatarRef.current = pick.id;
    postToVisor({ type: 'load-avatar', snapshot: pick.snapshot });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visorReady, avatarsAreCurrent, userAvatars, postToVisor]);

  // References
  const viewerRef = useRef<ThreeCanvasViewerHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ===== MIRIZ v6: qué avatar se carga =====
  // • Clienta (o mientras se verifica el rol): SIEMPRE el avatar oficial de GitHub.
  //   Los GLB guardados antes en el navegador se IGNORAN; no se borran.
  // • Administradora verificada: si tiene un modelo de prueba guardado
  //   (IndexedDB "miriz_3d_db" › "models" › clave "active_avatar"), se usa ese.
  const loadOfficialAvatar = React.useCallback(async () => {
    const turn = ++loadTurnRef.current;
    setIsLoadingModel(true);
    setLoadingMessage('Preparando tu avatar…');
    setErrorMessage(null);
    setAvatarLoadFailed(false);
    try {
      const official = await loadBundledDefaultModel();
      if (turn !== loadTurnRef.current) return;
      if (official?.data?.byteLength) {
        setModelSource('default');
        setModelName(official.name);
        setModelBuffer(official.data);
      } else {
        setModelBuffer(null);
        setIsLoadingModel(false);
        setAvatarLoadFailed(true);
      }
    } catch (err) {
      if (turn !== loadTurnRef.current) return;
      console.warn('MIRIZ: no se pudo descargar el avatar oficial', err);
      setModelBuffer(null);
      setIsLoadingModel(false);
      setAvatarLoadFailed(true);
    }
  }, []);

  // MIRIZ v7: la tienda siempre carga el avatar oficial de GitHub. Los GLB guardados
  // antes en este navegador (IndexedDB) se ignoran aquí y NO se borran: los usa el
  // "Probador técnico" del portal como modelos de prueba.
  // MIRIZ Probador 3D v2: el avatar ahora vive dentro del visor; ya no se descarga el avatar v1.

  // MIRIZ v7: la tienda no acepta archivos. Se cancela el comportamiento por defecto
  // de arrastrar y soltar para que el navegador no abra el archivo ni saque a la
  // clienta de la tienda. La carga de modelos de prueba está en el portal.
  const preventFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleModelLoaded = React.useCallback((stats: ModelStats) => {
    setModelStats(stats);
    setIsLoadingModel(false);
    setErrorMessage(null);
    setActiveFramingMode('cuerpo-completo');
    setActiveViewAngle('frente');
    setActivePose(stats.activePose || 'original');
  }, []);

  const handleCameraManualChange = React.useCallback(
    (detectedFraming: FramingMode | null, detectedAngle: ViewAngle | null) => {
      if (detectedAngle) {
        setActiveViewAngle(detectedAngle);
      }
      if (detectedFraming) {
        setActiveFramingMode(detectedFraming);
      }
    },
    []
  );

  const handleModelError = React.useCallback((msg: string) => {
    // la clienta ve un mensaje claro y "Reintentar" (sin detalles técnicos)
    console.warn('MIRIZ: no se pudo mostrar el avatar', msg);
    setIsLoadingModel(false);
    setModelStats(null);
    setModelBuffer(null);
    setAvatarLoadFailed(true);
  }, []);

  // MIRIZ v3: personalizar exige sesión, pero sin salir del probador
  // (antes se enviaba a "Mi cuenta" y se perdían prenda, color y talla).
  const handleOpenCustomizer = () => {
    if (!user) {
      authPurposeRef.current = 'customize';
      setIsAuthModalOpen(true);
      return;
    }
    if (userAvatars.length >= MAX_USER_AVATARS && !userAvatars.some((a) => a.id === activeAvatar?.id)) {
      showToast(`Ya tienes ${MAX_USER_AVATARS} avatares. Elimina uno en Mi cuenta o reemplázalo desde «Guardar mi avatar».`);
      return;
    }
    setIsCustomizerOpen(true);
  };

  // Camera framing mode triggers
  const handleSelectFramingMode = (mode: FramingMode) => {
    setActiveFramingMode(mode);
    viewerRef.current?.setFramingMode(mode);
  };

  // Camera angle triggers
  const handleSelectAngle = (angle: ViewAngle) => {
    setActiveViewAngle(angle);
    viewerRef.current?.setCameraAngle(angle);
  };

  // Zoom and reset
  const handleZoomIn = () => viewerRef.current?.zoomIn();
  const handleZoomOut = () => viewerRef.current?.zoomOut();

  const handleResetView = () => {
    setActiveFramingMode('cuerpo-completo');
    setActiveViewAngle('frente');
    viewerRef.current?.resetView();
    showToast('Vista restablecida a cuerpo completo frontal.');
  };

  // Natural A-pose / Original T-pose toggle
  const handleTogglePose = (targetPose: AvatarPose) => {
    if (!modelStats?.canApplyNaturalPose) {
      showToast('Este modelo no contiene rigging de brazos para modificar postura.');
      return;
    }

    const applied = viewerRef.current?.applyPose(targetPose);
    if (applied) {
      setActivePose(targetPose);
      showToast(
        targetPose === 'natural'
          ? 'Postura natural (A-pose) activada.'
          : 'Postura original (T-pose) restaurada.'
      );
    }
  };



  return (
    <div className="max-w-[1536px] mx-auto px-2 sm:px-5 lg:px-6 py-2 sm:py-3 space-y-2">
      {/* MIRIZ v7: la tienda no tiene entradas de archivo (ver Portal › Probador técnico) */}

      {/* Botón compacto de regreso + aviso discreto de sesión + carga del visor */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigateTo('colecciones')}
            className="inline-flex items-center justify-center p-2 border border-[#E9E9EC] rounded-lg bg-white text-gray-600 hover:text-[#102B50] hover:border-[#102B50] transition-colors cursor-pointer shrink-0"
            title="Volver a colecciones"
            aria-label="Volver a colecciones"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {!authLoading && !user && (
            <div className="flex items-center gap-2 bg-white border border-[#E9E9EC] rounded-lg px-2.5 py-1.5 text-[11px] sm:text-xs text-[#102B50]/80 min-w-0">
              <User className="w-3.5 h-3.5 text-[#102B50] shrink-0 hidden sm:block" />
              <span className="sm:hidden truncate">Guarda tu avatar y medidas</span>
              <span className="hidden sm:inline">Inicia sesión para guardar tu avatar y medidas.</span>
              <button
                type="button"
                onClick={() => {
                  authPurposeRef.current = 'banner';
                  setIsAuthModalOpen(true);
                }}
                className="px-2.5 py-0.5 rounded bg-[#FAF8F5] hover:bg-[#102B50] text-[#102B50] hover:text-[#FAF8F5] border border-[#102B50]/20 font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                Iniciar sesión
              </button>
            </div>
          )}
        </div>

        {!visorReady && !visorTimedOut ? (
          <div className="inline-flex items-center gap-2 bg-[#FAF8F5] border border-[#E9E9EC] px-3 py-1.5 rounded-lg text-xs text-[#102B50] font-medium">
            <RotateCw className="w-4 h-4 text-[#102B50] animate-spin" />
            <span>{loadingMessage}</span>
          </div>
        ) : null}
      </div>

      {/* Probador: visor nuevo único (avatar, prendas y botón de agregar) ocupando todo el espacio */}
      <div className="min-w-0 bg-white rounded-2xl border border-[#E9E9EC] p-1 sm:p-1.5 shadow-sm">
        <div className="relative w-full h-[clamp(520px,calc(100dvh-180px),960px)] rounded-xl overflow-hidden border border-[#E9E9EC] bg-[#FAF8F5]" data-testid="fr-visor-frame">
          <iframe
            ref={probadorIframeRef}
            src={visorSrc}
            title="Probador Virtual 3D MIRIZ"
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="eager"
            data-testid="fr-visor"
          />
          {!visorReady && !visorTimedOut && (
            <div
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#FAF8F5] text-[#102B50]"
              role="status"
              aria-live="polite"
              data-testid="fr-visor-loading"
            >
              <RotateCw className="w-7 h-7 animate-spin text-[#102B50]" />
              <p className="text-sm font-medium tracking-wide">Cargando tu probador 3D…</p>
            </div>
          )}
          {!visorReady && visorTimedOut && (
            <div role="alert" data-testid="fr-visor-timeout" className="absolute inset-x-3 bottom-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              El probador 3D está tardando en responder. Recarga la página (Ctrl+F5). Si sigue igual, es posible que el visor publicado no sea la versión {PROBADOR_3D_BUILD}.
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL LIGHTBOX PARA AMPLIAR LA FOTOGRAFÍA COMERCIAL            */}
      {/* ============================================================== */}
      {isPhotoZoomModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsPhotoZoomModalOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl relative space-y-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Detalles de confección física
                </span>
                <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                  {selectedProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPhotoZoomModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[4/3] sm:aspect-[16/10] bg-[#FAF8F5] rounded-xl overflow-hidden flex items-center justify-center border border-gray-200">
              <img
                src={selectedProduct.images[0]}
                alt={selectedProduct.name}
                className="max-h-full max-w-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="text-xs text-gray-600 bg-[#FAF8F5] p-3 rounded-xl border border-gray-200 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#102B50] flex-shrink-0 mt-0.5" />
              <div>
                <p>
                  <strong>Material y detalles:</strong> {selectedProduct.mainFabric}.
                  {selectedProduct.decorativeMaterials && selectedProduct.decorativeMaterials.length > 0 && (
                    <span> Detalles ornamentales con {selectedProduct.decorativeMaterials.join(', ')}.</span>
                  )}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Fotografía referencial del producto. El avatar 3D muestra una representación aproximada.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3D Avatar Customizer Modal reutilizada */}
      <AvatarCustomizerModal
        key={currentUid ?? 'visitante'}
        isOpen={isCustomizerOpen}
        onClose={() => setIsCustomizerOpen(false)}
        userId={user?.uid || 'guest'}
        initialAvatar={activeAvatar || defaultSessionAvatar}
        initialModelBuffer={modelBuffer}
        initialModelName={modelName}
        initialModelIsCustom={modelSource === 'custom'}
        onSaved={handleAvatarSaved}
        bodyMeasurements={shapeMeasurements /* MIRIZ D1 */}
      />

      {/* MIRIZ M1.1: «Mis medidas» en una ventana sobre el probador (no se pierde la prenda elegida) */}
      <MeasurementsModal
        isOpen={isMeasurementsOpen}
        onClose={() => setIsMeasurementsOpen(false)}
        onSaved={() => showToast('Tus medidas se guardaron.')}
      />

      {/* MIRIZ B47: con 3 avatares guardados, la clienta elige cuál reemplazar o eliminar */}
      {saveChoice && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="avatar-limit-title" data-testid="avatar-limit-modal">
          <div className="w-full max-w-md rounded-2xl bg-[#FAF8F5] p-5 shadow-xl">
            <h3 id="avatar-limit-title" className="font-editorial text-xl font-semibold text-[#102B50]">Ya tienes {MAX_USER_AVATARS} avatares guardados</h3>
            <p className="mt-1 text-sm text-gray-600">Elige cuál reemplazar con tu avatar actual, o elimina uno para guardar el nuevo. No se crean más de {MAX_USER_AVATARS}.</p>
            <ul className="mt-4 space-y-2">
              {saveChoice.avatars.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E9E9EC] bg-white p-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: a.skinTone }} aria-hidden="true" />
                    <span className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: a.hairColor }} aria-hidden="true" />
                    <span className="truncate text-sm font-semibold text-[#102B50]">{a.name}{a.isDefault ? ' · principal' : ''}</span>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" disabled={saveBusy} onClick={() => replaceVisorAvatar(a.id)} data-testid="avatar-replace" className="rounded-lg bg-[#102B50] px-3 py-1.5 text-xs font-semibold text-[#FAF8F5] hover:bg-[#1D4375] disabled:opacity-50">Reemplazar</button>
                    <button type="button" disabled={saveBusy} onClick={() => deleteAndSaveVisorAvatar(a.id)} data-testid="avatar-delete" className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">Eliminar</button>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" disabled={saveBusy} onClick={cancelVisorSave} className="mt-4 w-full rounded-xl border border-[#102B50]/20 py-2 text-sm font-semibold text-[#102B50] hover:bg-white disabled:opacity-50">Cancelar</button>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        message="Inicia sesión para personalizar y guardar tu avatar. Tu prenda, color y talla se mantienen."
        onSuccess={() => {
          setIsAuthModalOpen(false);
          if (authPurposeRef.current === 'banner') {
            authPurposeRef.current = 'customize';
            return;
          }
          if (authPurposeRef.current === 'save') {
            authPurposeRef.current = 'customize';
            showToast('Sesión iniciada. Pulsa de nuevo «Guardar mi avatar».');
            return;
          }
          setIsCustomizerOpen(true);
        }}
      />

    </div>
  );
};
