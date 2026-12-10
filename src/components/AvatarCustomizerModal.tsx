import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Sparkles, 
  Upload, 
  Check, 
  RotateCw, 
  Ruler, 
  User as UserIcon, 
  Eye, 
  Save, 
  HelpCircle,
  AlertCircle
} from 'lucide-react';
import { UserAvatar, BodyMeasurements } from '../types';
import { BodyMeasurementsForm, type MeasurementsPending } from './measurements/BodyMeasurementsForm'; // MIRIZ M1.1
import { 
  ThreeCanvasViewer, 
  ThreeCanvasViewerHandle 
} from './ThreeCanvasViewer';
import { 
  SKIN_TONE_PALETTE, 
  HAIR_COLOR_PALETTE, 
  saveUserAvatar 
} from '../services/avatarService';
import { 
  loadAvatarModel, 
  saveAvatarModel, 
  loadModelFromIndexedDB,
  loadBundledDefaultModel,
  isSameAsDefaultModel
} from '../utils/modelStorage';

interface AvatarCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  initialAvatar?: UserAvatar | null;
  initialModelBuffer?: ArrayBuffer | null;
  initialModelName?: string;
  /** MIRIZ v3: true solo si el modelo activo fue subido por la clienta */
  initialModelIsCustom?: boolean;
  onSaved: (avatar: UserAvatar) => void;
  /** MIRIZ D1: medidas confirmadas (o null = avatar estándar), las mismas que usa el probador */
  bodyMeasurements?: BodyMeasurements | null;
}

export const AvatarCustomizerModal: React.FC<AvatarCustomizerModalProps> = ({
  isOpen,
  onClose,
  userId,
  initialAvatar,
  initialModelBuffer,
  initialModelName,
  initialModelIsCustom = false,
  onSaved,
  bodyMeasurements
}) => {
  // MIRIZ v3: solo un GLB subido por la clienta se guarda en el navegador.
  // Antes se copiaba también el avatar predeterminado, y luego la papelera lo borraba.
  const [isCustomModel, setIsCustomModel] = useState<boolean>(false);
  // MIRIZ v7: el personalizador es parte de la tienda (siempre modo clienta). Los
  // modelos de prueba se manejan en el Portal administrativo › Probador técnico.
  // Identification & Appearance state
  const [avatarName, setAvatarName] = useState('Mi Avatar MIRIZ');
  const [skinTone, setSkinTone] = useState<string>(SKIN_TONE_PALETTE[2].hex); // Trigueño Cálido
  const [hairColor, setHairColor] = useState<string>(HAIR_COLOR_PALETTE[1].hex); // Castaño Oscuro
  const [isDefault, setIsDefault] = useState<boolean>(true);

  // MIRIZ M1.1: las medidas ya no son estados del personalizador. El paso 4 usa el formulario único
  // (BodyMeasurementsForm), que informa aquí si la clienta cambió o confirmó sus medidas.
  const [pendingMeasurements, setPendingMeasurements] = useState<MeasurementsPending>({ state: 'none' });
  const [saveMessage, setSaveMessage] = useState<{ tone: 'error' | 'warn'; text: string } | null>(null);
  // Si la apariencia se guardó pero las medidas no, el reintento reutiliza el mismo avatar (no crea otro)
  // y la pantalla de origen se actualiza al cerrar.
  const createdAvatarIdRef = useRef<string | null>(null);
  const savedButNotNotifiedRef = useRef<UserAvatar | null>(null);

  // 3D Model file buffer state
  const [modelBuffer, setModelBuffer] = useState<ArrayBuffer | null>(null);
  const [modelFileName, setModelFileName] = useState<string>('model.glb');
  const [loadingModel, setLoadingModel] = useState<boolean>(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  // MIRIZ v5: vista del visor (Cuerpo | Rostro) y reglas del acercamiento automático
  const [viewMode, setViewMode] = useState<'cuerpo' | 'rostro'>('cuerpo');
  const [showPinchHint, setShowPinchHint] = useState<boolean>(false);
  const autoFocusDoneRef = useRef<boolean>(false);   // ya hubo (o se descartó) el acercamiento automático
  const keptBodyRef = useRef<boolean>(false);        // la clienta eligió "Cuerpo" a mano
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // References
  const viewerRef = useRef<ThreeCanvasViewerHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // MIRIZ v6: modelo del personalizador.
  // • Clienta: el que muestra el probador (avatar oficial) o, si se abre desde
  //   "Mi cuenta", el avatar oficial de GitHub. Nunca un GLB local.
  // • Administradora: además puede usar su modelo de prueba guardado en el navegador.
  const loadCustomizerModel = async () => {
    setLoadingModel(true);
    setModelError(null);
    try {
      if (initialModelBuffer && initialModelBuffer.byteLength > 0) {
        setIsCustomModel(false); // en la tienda nunca se guarda un GLB propio
        setModelBuffer(initialModelBuffer);
        setModelFileName(initialModelName || initialAvatar?.modelReference || 'model.glb');
        return;
      }

      let saved = null as Awaited<ReturnType<typeof loadModelFromIndexedDB>>;
      let custom = false;
      // Avatar oficial de MIRIZ (GitHub)
      if (!saved || !saved.data || saved.data.byteLength === 0) {
        saved = await loadBundledDefaultModel();
        custom = false;
      }
      setIsCustomModel(custom);
      if (saved && saved.data && saved.data.byteLength > 0) {
        setModelBuffer(saved.data);
        setModelFileName(saved.name || 'model.glb');
      } else {
        setModelBuffer(null);
      }
    } catch (err) {
      console.warn('Error loading model for customizer:', err);
      setModelBuffer(null);
    } finally {
      setLoadingModel(false);
    }
  };

  // Initialize or reset form when modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (initialAvatar) {
      setAvatarName(initialAvatar.name || 'Mi Avatar MIRIZ');
      setSkinTone(initialAvatar.skinTone || SKIN_TONE_PALETTE[2].hex);
      setHairColor(initialAvatar.hairColor || HAIR_COLOR_PALETTE[1].hex);
      setIsDefault(Boolean(initialAvatar.isDefault));
      setModelFileName(initialAvatar.modelReference || 'model.glb');
    } else {
      setAvatarName(`Mi Silueta ${new Date().toLocaleDateString('es-PE', { month: 'short', day: 'numeric' })}`);
      setSkinTone(SKIN_TONE_PALETTE[2].hex);
      setHairColor(HAIR_COLOR_PALETTE[1].hex);
      setIsDefault(true);
      setModelFileName('model.glb');
    }

    setPendingMeasurements({ state: 'none' });
    setSaveMessage(null);
    createdAvatarIdRef.current = null;
    savedButNotNotifiedRef.current = null;

    loadCustomizerModel();
  }, [isOpen, initialAvatar, initialModelBuffer, initialModelName, initialModelIsCustom]);

  // MIRIZ v5: cada apertura empieza en "Cuerpo" con las reglas reiniciadas
  useEffect(() => {
    if (!isOpen) return;
    setViewMode('cuerpo');
    autoFocusDoneRef.current = false;
    keptBodyRef.current = false;
    // Pista "Pellizca para acercar": solo en pantallas táctiles y solo la primera vez
    let seen = false;
    try { seen = window.localStorage.getItem('miriz_pinch_hint') === '1'; } catch { /* sin almacenamiento */ }
    const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
    if (touch && !seen) {
      setShowPinchHint(true);
      try { window.localStorage.setItem('miriz_pinch_hint', '1'); } catch { /* sin almacenamiento */ }
      const t = window.setTimeout(() => setShowPinchHint(false), 4500);
      return () => window.clearTimeout(t);
    }
    setShowPinchHint(false);
  }, [isOpen]);

  // MIRIZ v4: mientras el personalizador está abierto, la página de fondo no se
  // desplaza (evita una segunda barra de scroll detrás del modal en celulares).
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // MIRIZ v4: al tocar un campo, se centra en la zona de opciones para que el
  // teclado del celular no lo tape (ni al botón Guardar).
  const keepFieldVisible = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.currentTarget;
    window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  };

  // MIRIZ v5: selector Cuerpo | Rostro
  const selectView = (mode: 'cuerpo' | 'rostro') => {
    setViewMode(mode);
    setShowPinchHint(false);
    if (mode === 'cuerpo') keptBodyRef.current = true; // respetar su decisión
    viewerRef.current?.focusView(mode);
  };

  // MIRIZ v5: acercamiento automático al rostro, una sola vez por apertura y solo con
  // el primer color de cabello. No interrumpe un giro manual ni contradice "Cuerpo".
  const autoFocusFaceOnce = () => {
    if (autoFocusDoneRef.current) return;
    autoFocusDoneRef.current = true;
    if (keptBodyRef.current || viewMode !== 'cuerpo') return;
    if (viewerRef.current?.isUserInteracting(4000)) return;
    setViewMode('rostro');
    viewerRef.current?.focusView('rostro');
  };

  // MIRIZ v7: la carga de archivos GLB se trasladó al Portal administrativo (Probador técnico).

  // MIRIZ M1.1: cerrar el personalizador. Si la apariencia ya se guardó (y solo faltaron las medidas),
  // la pantalla de origen se entera ahora para mostrar el avatar actualizado.
  const handleClose = () => {
    const pending = savedButNotNotifiedRef.current;
    savedButNotNotifiedRef.current = null;
    if (pending) onSaved(pending);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveUserId = userId || 'guest';
    setSaveMessage(null);

    // Medidas con errores o una medida por quitar sin confirmar: no se guarda nada todavía.
    if (pendingMeasurements.state === 'invalid') {
      setSaveMessage({ tone: 'error', text: `${pendingMeasurements.message} No se guardó ningún cambio.` });
      return;
    }

    setIsSaving(true);
    const avatarId = initialAvatar?.id || createdAvatarIdRef.current || `avatar_${Date.now()}`;
    createdAvatarIdRef.current = avatarId;
    const avatarData: UserAvatar = {
      id: avatarId,
      userId: effectiveUserId,
      name: avatarName.trim() || 'Mi Avatar 3D',
      isDefault,
      skinTone,
      hairColor,
      hairStyle: initialAvatar?.hairStyle || 'base',
      modelReference: modelFileName,
      createdAt: initialAvatar?.createdAt || new Date().toISOString()
    };

    // 1. Apariencia del avatar (nombre, piel, cabello): como siempre.
    try {
      if (effectiveUserId !== 'guest') {
        await saveUserAvatar(avatarData);
      }
      if (modelBuffer && isCustomModel) {
        await saveAvatarModel(avatarId, modelFileName, modelBuffer);
      }
    } catch (err: any) {
      console.error('Error saving avatar:', err);
      setSaveMessage({
        tone: 'error',
        text: pendingMeasurements.state === 'ready'
          ? 'No se pudo guardar el avatar y tampoco tus medidas. Revisa tu conexión e inténtalo nuevamente.'
          : 'No se pudo guardar el avatar. Revisa tu conexión e inténtalo nuevamente.'
      });
      setIsSaving(false);
      return;
    }

    // 2. Medidas personales: solo si la clienta las cambió o las confirmó (avatarMeasurements/{uid}).
    if (pendingMeasurements.state === 'ready' && effectiveUserId !== 'guest') {
      try {
        await pendingMeasurements.commit();
      } catch (err) {
        console.error('Error saving measurements:', err);
        savedButNotNotifiedRef.current = avatarData;
        setSaveMessage({
          tone: 'warn',
          text: 'Tu avatar se guardó correctamente, pero tus medidas no se pudieron guardar. Pulsa «Guardar avatar» para intentarlo de nuevo o «Cancelar» para salir sin guardarlas.'
        });
        setIsSaving(false);
        return;
      }
    }

    savedButNotNotifiedRef.current = null;
    setIsSaving(false);
    onSaved(avatarData);
    onClose();
  };

  // MIRIZ v4 — distribución responsive:
  //  • Celulares y tabletas (< 1024 px): hoja a pantalla completa con UNA sola zona de
  //    desplazamiento; el visor queda fijo (sticky) arriba y el botón Guardar fijo abajo.
  //  • Computadora (≥ 1024 px, prefijo lg:): se conservan las clases originales
  //    (dos columnas, visor a la izquierda y opciones a la derecha).
  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-3 lg:p-4 bg-black/60 backdrop-blur-xs animate-fade-in overflow-hidden lg:overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white shadow-2xl border border-gray-200 overflow-hidden flex flex-col h-screen supports-[height:100dvh]:h-[100dvh] rounded-none sm:rounded-2xl sm:h-[94vh] sm:supports-[height:100dvh]:h-[94dvh] lg:h-auto lg:supports-[height:100dvh]:h-auto lg:max-h-[92vh] lg:my-auto">
        
        {/* Modal Header (compacto en celulares) */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-4 border-b border-gray-200 flex items-center justify-between gap-3 bg-[#FAF8F5] flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex w-9 h-9 rounded-full bg-[#102B50] text-[#FAF8F5] items-center justify-center shadow-xs flex-shrink-0">
              <Sparkles className="w-5 h-5 text-[#FAF8F5]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg sm:text-2xl font-semibold text-[#102B50] truncate">
                {initialAvatar ? 'Editar Avatar 3D' : 'Crear y Personalizar Avatar 3D'}
              </h2>
              <p className="hidden sm:block text-xs text-gray-500">
                Personaliza la apariencia estética y registra tus medidas para el Probador Virtual.
              </p>
              <p className="sm:hidden text-[11px] text-gray-500 leading-tight">
                Apariencia y medidas para tu probador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 sm:w-auto sm:h-auto p-2 flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer flex-shrink-0"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: única zona de desplazamiento en celulares; 2 columnas en computadora */}
        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto overscroll-contain flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-gray-200">
          
          {/* LEFT: 3D Live Viewer — sticky arriba en celulares */}
          <div className="lg:col-span-5 bg-[#FAF8F5] flex flex-col min-w-0 sticky top-0 z-20 lg:static shadow-[0_6px_12px_-8px_rgba(16,43,80,0.35)] lg:shadow-none lg:min-h-[580px] px-3 pt-2 pb-2.5 sm:p-4 lg:p-5">
            <div className="flex items-center justify-between mb-1.5 lg:mb-2">
              <span className="text-[11px] font-semibold text-[#102B50] uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#102B50]" />
                <span>Vista Previa 3D en Vivo</span>
              </span>
              <button
                type="button"
                onClick={() => setAutoRotate(!autoRotate)}
                className={`text-[11px] font-medium px-2.5 py-1.5 lg:py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                  autoRotate 
                    ? 'bg-[#102B50] text-white' 
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                <RotateCw className={`w-3 h-3 ${autoRotate ? 'animate-spin' : ''}`} />
                <span>360° Giro</span>
              </button>
            </div>

            {/* Canvas Box: ~32 % de la altura útil en celulares; tamaño original en computadora */}
            <div className="relative w-full min-w-0 h-[32vh] supports-[height:100dvh]:h-[32dvh] min-h-[190px] max-h-[340px] lg:h-auto lg:supports-[height:100dvh]:h-auto lg:max-h-none lg:flex-1 lg:min-h-[320px] bg-gradient-to-b from-[#F5F2EB] to-[#EAE6DD] rounded-xl overflow-hidden border border-gray-200 shadow-inner flex items-center justify-center">
              {modelBuffer ? (
                <>
                  <ThreeCanvasViewer
                    ref={viewerRef}
                    modelArrayBuffer={modelBuffer}
                    modelName={modelFileName}
                    skinTone={skinTone}
                    hairColor={hairColor}
                    bodyMeasurements={bodyMeasurements /* MIRIZ D1 */}
                    autoRotate={autoRotate}
                    zoomToCursor
                    keyboardControls
                    onCameraManualChange={(framing) => {
                      // si la clienta se aleja con los dedos/rueda hasta el cuerpo completo,
                      // el selector lo refleja (sin mover la cámara)
                      if (framing === 'cuerpo-completo') setViewMode('cuerpo');
                      setShowPinchHint(false);
                    }}
                  />

                  {/* MIRIZ v5: selector Cuerpo | Rostro (reemplaza "Restablecer vista", "−" y "+") */}
                  <div
                    role="group"
                    aria-label="Vista del avatar"
                    className="absolute bottom-2 left-2 lg:bottom-3 lg:left-3 z-10 flex p-0.5 bg-white/90 backdrop-blur-xs rounded-full border border-gray-200 shadow-xs"
                  >
                    {([
                      ['cuerpo', 'Cuerpo'],
                      ['rostro', 'Rostro'],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={viewMode === mode}
                        onClick={() => selectView(mode)}
                        className={`min-w-[68px] h-9 lg:h-7 px-3 rounded-full text-xs lg:text-[11px] font-semibold tracking-wide transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102B50] ${
                          viewMode === mode
                            ? 'bg-[#102B50] text-[#FAF8F5]'
                            : 'text-[#102B50]/70 hover:text-[#102B50]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Pista de gesto: solo pantallas táctiles, una sola vez */}
                  {showPinchHint && (
                    <div className="lg:hidden absolute bottom-2.5 right-2 z-10 px-2.5 py-1.5 bg-[#102B50]/85 text-[#FAF8F5] rounded-full text-[11px] font-medium pointer-events-none animate-fade-in">
                      Pellizca para acercar
                    </div>
                  )}

                </>
              ) : (
                <div className="p-4 lg:p-6 text-center space-y-3 max-w-xs">
                  {/* MIRIZ v6: la clienta ve "Preparando…" o un mensaje claro con "Reintentar" */}
                  <div className="w-12 h-12 rounded-full bg-white border border-gray-200 flex items-center justify-center mx-auto text-[#102B50]/60">
                    <RotateCw className={`w-6 h-6 ${loadingModel ? 'animate-spin' : ''}`} />
                  </div>
                  <h4 className="font-editorial text-base font-semibold text-[#102B50]">
                    {loadingModel ? 'Preparando tu avatar…' : 'Tu avatar no está disponible en este momento'}
                  </h4>
                  {!loadingModel && (
                    <>
                      <p className="text-xs text-gray-500 leading-relaxed">
                        Revisa tu conexión e inténtalo de nuevo. Puedes seguir editando tus datos.
                      </p>
                      <button
                        type="button"
                        onClick={() => loadCustomizerModel()}
                        className="w-full py-2 px-4 bg-[#102B50] text-[#FAF8F5] rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-[#1D4375] transition-colors cursor-pointer shadow-xs"
                      >
                        Reintentar
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* MIRIZ v7: sin entrada de archivo en la tienda */}


            {modelError && (
              <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-red-700 text-xs flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{modelError}</span>
              </div>
            )}
          </div>

          {/* RIGHT: Customization Options & Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 min-w-0 px-4 pt-4 pb-0 sm:px-6 sm:pt-6 lg:p-6 space-y-5 lg:overflow-y-auto">
            
            {/* 1. Name & Default */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#102B50] uppercase tracking-wider">
                1. Nombre del Avatar
              </label>
              <input
                type="text"
                required
                value={avatarName}
                onChange={(e) => setAvatarName(e.target.value)}
                onFocus={keepFieldVisible}
                placeholder="Ej. Mi Silueta Principal, Casual, Formal"
                className="w-full min-w-0 text-base lg:text-xs px-3.5 py-3 lg:py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:border-[#102B50] bg-[#FAF8F5] font-medium text-[#102B50]"
              />

              <label className="flex items-center gap-2.5 cursor-pointer pt-1 min-h-[40px] lg:min-h-0">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-5 h-5 lg:w-auto lg:h-auto rounded border-gray-300 text-[#102B50] focus:ring-[#102B50] flex-shrink-0"
                />
                <span className="text-sm lg:text-xs text-gray-700 font-medium">
                  Usar como avatar principal en el Probador 3D
                </span>
              </label>
            </div>

            {/* 2. Skin Tone Swatches */}
            <div className="space-y-2 pt-2 border-t border-gray-200">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#102B50] uppercase tracking-wider">
                  2. Tono de Piel <span className="hidden sm:inline">(Skin Tone)</span>
                </label>
                <span className="text-[11px] text-gray-500 font-medium text-right">
                  {SKIN_TONE_PALETTE.find(p => p.hex.toLowerCase() === skinTone.toLowerCase())?.name || 'Tono personalizado'}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-gray-500">
                Selecciona tu tono. El visor 3D actualiza inmediatamente las mallas corporales del avatar:
              </p>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {SKIN_TONE_PALETTE.map((tone) => {
                  const isSelected = skinTone.toLowerCase() === tone.hex.toLowerCase();
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSkinTone(tone.hex);
                        viewerRef.current?.setSkinTone(tone.hex);
                      }}
                      className={`flex items-center gap-2 p-2.5 lg:p-2 min-h-[48px] lg:min-h-0 min-w-0 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#102B50] bg-[#102B50]/5 ring-1 ring-[#102B50]'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <span 
                        className="w-6 h-6 lg:w-5 lg:h-5 rounded-full border border-black/15 shadow-2xs flex-shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: tone.hex }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-black stroke-2" />}
                      </span>
                      <span className="min-w-0 break-words text-xs lg:text-[11px] font-medium text-gray-700 leading-tight">
                        {tone.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Hair Color Swatches */}
            <div className="space-y-2 pt-2 border-t border-gray-200">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#102B50] uppercase tracking-wider">
                  3. Color de Cabello
                </label>
                <span className="text-[11px] text-gray-500 font-medium text-right">
                  {HAIR_COLOR_PALETTE.find(p => p.hex.toLowerCase() === hairColor.toLowerCase())?.name || 'Color personalizado'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {HAIR_COLOR_PALETTE.map((hair) => {
                  const isSelected = hairColor.toLowerCase() === hair.hex.toLowerCase();
                  return (
                    <button
                      key={hair.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setHairColor(hair.hex);
                        viewerRef.current?.setHairColor(hair.hex);
                        autoFocusFaceOnce();
                      }}
                      className={`flex items-center gap-2 p-2.5 lg:p-2 min-h-[48px] lg:min-h-0 min-w-0 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#102B50] bg-[#102B50]/5 ring-1 ring-[#102B50]'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <span 
                        className="w-6 h-6 lg:w-5 lg:h-5 rounded-full border border-black/15 shadow-2xs flex-shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: hair.hex }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white stroke-2" />}
                      </span>
                      <span className="min-w-0 break-words text-xs lg:text-[11px] font-medium text-gray-700 leading-tight">
                        {hair.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Mis medidas (MIRIZ M1.1: formulario único, mismas medidas de Mi cuenta y del probador) */}
            <div className="space-y-3 pt-2 border-t border-gray-200">
              <div>
                <label className="text-xs font-semibold text-[#102B50] uppercase tracking-wider flex items-start gap-1.5">
                  <Ruler className="w-3.5 h-3.5 text-[#102B50] flex-shrink-0 mt-px" />
                  <span>4. Mis medidas (opcional)</span>
                </label>
                <p className="text-[11px] text-gray-500 mt-1">Son tus medidas personales: las mismas de Mi cuenta y del probador. Cambiar la piel o el cabello no las modifica.</p>
              </div>
              <BodyMeasurementsForm
                variant="compact"
                from="personalizador"
                saveMode="parent"
                onPendingChange={setPendingMeasurements}
                onFieldFocus={keepFieldVisible}
              />
            </div>

            {/* Modal Actions Footer: fijo abajo en celulares (respeta el área segura) */}
            <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-6 lg:mx-0 px-4 sm:px-6 lg:px-0 pt-3 lg:pt-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:pb-0 bg-white/95 backdrop-blur-sm lg:bg-transparent lg:backdrop-blur-none lg:static border-t border-gray-200 flex flex-wrap items-center justify-end gap-3">
              {saveMessage && (
                <div role="alert" data-testid="customizer-save-message" data-tone={saveMessage.tone}
                  className={`w-full p-2.5 rounded-lg text-xs flex items-start gap-1.5 ${saveMessage.tone === 'error' ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-amber-50 border border-amber-200 text-amber-900'}`}>
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{saveMessage.text}</span>
                </div>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 lg:flex-none h-12 lg:h-auto px-4 py-2 border border-gray-200 rounded-lg text-sm lg:text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                aria-busy={isSaving}
                className="flex-[2] lg:flex-none h-12 lg:h-auto px-3 min-[360px]:px-6 py-2 bg-[#102B50] text-[#FAF8F5] rounded-lg text-[13px] min-[360px]:text-sm lg:text-xs whitespace-nowrap font-semibold uppercase tracking-wide min-[360px]:tracking-wider hover:bg-[#1D4375] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 disabled:cursor-wait"
              >
                {isSaving ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaving ? (<><span className="lg:hidden">Guardando…</span><span className="hidden lg:inline">Guardando…</span></>) : 'Guardar Avatar'}</span>
              </button>
            </div>

          </form>

        </div>

      </div>
    </div>
  );
};
