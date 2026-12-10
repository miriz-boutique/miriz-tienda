/**
 * MIRIZ v7 — Probador técnico (solo Portal administrativo).
 *
 * Reúne las herramientas de desarrollo que antes estaban dentro de la tienda (v6):
 *  • Cargar un modelo GLB de prueba (botón o arrastrar y soltar) y quitarlo.
 *  • Volver al avatar oficial de GitHub.
 *  • Encuadres, ángulos y zoom del visor.
 *  • Vista previa de color de prenda y prenda 3D acoplada (asset3D.garment3DAsset).
 *  • Tono de piel y color de cabello (para revisar la máscara capilar).
 *  • Información técnica del visor (mallas, esqueleto, materiales).
 *  • MIRIZ A1: prenda 3D independiente de prueba (polo básico o un GLB local), silueta de
 *    prueba con las 5 medidas de D1 (no se guarda nada) y giro de 360°.
 *  • MIRIZ A2: «Según el producto» usa la asignación local por ID (garment3DAssets) y la talla elegida
 *    aplica la holgura de la tabla de medidas a la prenda 3D.
 *
 * Reutiliza el mismo visor (ThreeCanvasViewer), el mismo almacenamiento de modelos
 * (modelStorage, clave IndexedDB "active_avatar") y las mismas paletas de la tienda.
 * Los modelos de prueba viven solo en el navegador de quien los carga: la tienda
 * siempre muestra el avatar oficial a todas las clientas.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, RotateCw, Trash2, Cloud, ZoomIn, ZoomOut, RotateCcw, Info, Shirt, Ruler, Repeat } from 'lucide-react';
import {
  ThreeCanvasViewer,
  ThreeCanvasViewerHandle,
  ModelStats,
  FramingMode,
  ViewAngle,
  BodyShapeInfo
} from '../ThreeCanvasViewer';
import { GARMENT_3D_ASSETS, resolveGarment3D, resolvePendingGarment3D } from '../../config/garment3DAssets'; // MIRIZ A1 + A2 + catálogo etapa 1
import { computeGarmentEase, formatEase } from '../../utils/garmentEase'; // MIRIZ A2
import { BODY_REFERENCE, BODY_SHAPE_LABELS, BODY_SHAPE_LIMITS, type BodyShapeKey } from '../../utils/bodyShape'; // MIRIZ A1
import {
  loadBundledDefaultModel,
  loadModelFromIndexedDB,
  saveModelToIndexedDB,
  clearModelFromIndexedDB,
  isSameAsDefaultModel,
  MIRIZ_AVATAR_URL
} from '../../utils/modelStorage';
import { SKIN_TONE_PALETTE, HAIR_COLOR_PALETTE } from '../../services/avatarService';
import { useCatalog } from '../../context/CatalogContext';
import type { BodyMeasurements, Product } from '../../types/index';
import { ViewerTechInfo } from './ViewerTechInfo.tsx';

const FRAMINGS: { id: FramingMode; label: string }[] = [
  { id: 'cuerpo-completo', label: 'Cuerpo completo' },
  { id: 'parte-superior', label: 'Parte superior' },
  { id: 'detalles', label: 'Detalles' }
];
const ANGLES: { id: ViewAngle; label: string }[] = [
  { id: 'frente', label: 'Frente' },
  { id: '3/4', label: '3/4' },
  { id: 'lateral', label: 'Lateral' },
  { id: 'espalda', label: 'Espalda' }
];

// MIRIZ A1: siluetas de prueba (cm). Solo viven en esta pantalla: no se guardan ni tocan M1.1.
const SHAPE_KEYS: BodyShapeKey[] = ['heightCm', 'bustCm', 'waistCm', 'hipCm', 'shoulderCm'];
const SHAPE_PRESETS: { id: string; label: string; m: Record<BodyShapeKey, number> }[] = [
  { id: 'estandar', label: 'Estándar', m: { ...BODY_REFERENCE } },
  { id: 'menuda', label: 'Menuda', m: { heightCm: 150, bustCm: 80, waistCm: 61, hipCm: 88, shoulderCm: 33 } },
  { id: 'curvilinea', label: 'Curvilínea', m: { heightCm: 162, bustCm: 106, waistCm: 76, hipCm: 116, shoulderCm: 38 } },
  { id: 'alta', label: 'Alta y delgada', m: { heightCm: 186, bustCm: 82, waistCm: 62, hipCm: 90, shoulderCm: 41 } },
  { id: 'amplia', label: 'Talla amplia', m: { heightCm: 158, bustCm: 120, waistCm: 104, hipCm: 130, shoulderCm: 42 } }
];
type GarmentMode = 'producto' | 'base' | 'archivo' | string; // string = id de GARMENT_3D_ASSETS

/**
 * MIRIZ v8: `products` es el catálogo completo del portal (incluye borradores, para
 * probarlos antes de publicarlos). Sin esa lista se usa el catálogo de la tienda.
 */
export const TechnicalFittingRoom: React.FC<{ products?: Product[] }> = ({ products: adminProducts }) => {
  const { products: storeProducts } = useCatalog();
  const viewerRef = useRef<ThreeCanvasViewerHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadTurnRef = useRef(0);

  const [modelBuffer, setModelBuffer] = useState<ArrayBuffer | null>(null);
  const [modelName, setModelName] = useState<string>('');
  const [source, setSource] = useState<'oficial' | 'prueba'>('oficial');
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [message, setMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const garments = (adminProducts ?? storeProducts).filter((p) => p.category === 'Prendas');
  const [productId, setProductId] = useState<string>(garments[0]?.id || '');
  const [colorIndex, setColorIndex] = useState<number>(0);
  const [skinTone, setSkinTone] = useState<string>(SKIN_TONE_PALETTE[2].hex);
  const [hairColor, setHairColor] = useState<string>(HAIR_COLOR_PALETTE[1].hex);
  const [framing, setFraming] = useState<FramingMode>('cuerpo-completo');
  const [angle, setAngle] = useState<ViewAngle>('frente');

  const product = garments.find((p) => p.id === productId) || garments[0];

  // ===== MIRIZ A1: prenda 3D independiente, silueta de prueba y giro =====
  const [garmentMode, setGarmentMode] = useState<GarmentMode>('producto');
  const [localGarment, setLocalGarment] = useState<{ name: string; url: string } | null>(null);
  const garmentInputRef = useRef<HTMLInputElement>(null);
  const [shapeOn, setShapeOn] = useState<boolean>(false);
  const [shape, setShape] = useState<Record<BodyShapeKey, number>>({ ...BODY_REFERENCE });
  const [shapeInfo, setShapeInfo] = useState<BodyShapeInfo | null>(null);
  const [spin, setSpin] = useState<boolean>(false);
  const [size, setSize] = useState<string>(''); // MIRIZ A2: talla para la holgura ('' = primera)

  useEffect(() => () => { if (localGarment) URL.revokeObjectURL(localGarment.url); }, [localGarment]);

  const topAssetUrl: string | undefined =
    garmentMode === 'producto'
      ? resolveGarment3D(product)?.url ?? resolvePendingGarment3D(product)?.url // etapa 1: GLB por validar (solo portal)
      : garmentMode === 'base'
        ? undefined
        : garmentMode === 'archivo'
          ? localGarment?.url
          : GARMENT_3D_ASSETS.find((g) => g.id === garmentMode)?.url;
  const testMeasurements: BodyMeasurements | null = shapeOn ? { ...shape } : null;
  // MIRIZ A2: holgura de la talla elegida sobre el cuerpo que muestra el avatar (solo con prenda 3D)
  const activeSize = product?.sizes.includes(size as any) ? size : product?.sizes[0] || '';
  const ease = topAssetUrl && product
    ? computeGarmentEase(product, activeSize, shapeInfo?.supported ? shapeInfo.targets.values : BODY_REFERENCE)
    : null;

  const loadGarmentFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.glb')) {
      setMessage('La prenda debe ser un archivo .glb exportado con el esqueleto del avatar.');
      return;
    }
    setMessage(null);
    setLocalGarment({ name: file.name, url: URL.createObjectURL(file) });
    setGarmentMode('archivo');
  };

  const showOfficial = useCallback(async () => {
    const turn = ++loadTurnRef.current;
    setLoading(true);
    setMessage(null);
    const official = await loadBundledDefaultModel().catch(() => null);
    if (turn !== loadTurnRef.current) return;
    if (official?.data?.byteLength) {
      setSource('oficial');
      setModelName(official.name);
      setModelBuffer(official.data);
    } else {
      setLoading(false);
      setModelBuffer(null);
      setMessage('No se pudo descargar el avatar oficial desde GitHub. Revisa la conexión o la URL configurada.');
    }
  }, []);

  // Al abrir: el modelo de prueba guardado en este navegador, o el oficial
  useEffect(() => {
    (async () => {
      let saved = await loadModelFromIndexedDB();
      if (saved?.data && (await isSameAsDefaultModel(saved.data))) saved = null; // copia del oficial
      if (saved?.data?.byteLength) {
        ++loadTurnRef.current;
        setSource('prueba');
        setModelName(saved.name);
        setModelBuffer(saved.data);
      } else {
        showOfficial();
      }
    })().catch(() => showOfficial());
  }, [showOfficial]);

  const loadTestFile = async (file: File) => {
    setMessage(null);
    if (!file.name.toLowerCase().endsWith('.glb')) {
      setMessage('Selecciona un archivo con extensión .glb (glTF binario).');
      return;
    }
    try {
      setLoading(true);
      const buffer = await file.arrayBuffer();
      if (buffer.byteLength < 12 || new DataView(buffer).getUint32(0, true) !== 0x46546c67) {
        throw new Error('El archivo no tiene la cabecera de un GLB válido.');
      }
      await saveModelToIndexedDB(file, buffer); // clave "active_avatar" (solo este navegador)
      ++loadTurnRef.current;
      setSource('prueba');
      setModelName(file.name);
      setModelBuffer(buffer);
    } catch (err: any) {
      setLoading(false);
      setMessage(err?.message || 'No se pudo leer el archivo.');
    }
  };

  const removeTestModel = async () => {
    await clearModelFromIndexedDB(); // borra SOLO la clave "active_avatar"
    await showOfficial();
  };

  const selectFraming = (f: FramingMode) => {
    setFraming(f);
    viewerRef.current?.setFramingMode(f);
  };
  const selectAngle = (a: ViewAngle) => {
    setAngle(a);
    viewerRef.current?.setCameraAngle(a);
  };

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
      active ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
    }`;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-5 shadow-xs space-y-1">
        <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">Probador técnico</h3>
        <p className="text-xs text-gray-500 leading-relaxed">
          Prueba modelos 3D, revisa su información técnica y prepara la integración de prendas y peinados.
          Los modelos de prueba se guardan solo en este navegador; la tienda siempre muestra el avatar oficial.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Visor */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                source === 'prueba'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {source === 'prueba' ? 'Modelo de prueba' : 'Avatar oficial'} · <span className="font-mono">{modelName || '—'}</span>
            </span>
            <div className="flex flex-wrap gap-2 ml-auto">
              <button type="button" onClick={() => fileInputRef.current?.click()} className={chip(false) + ' inline-flex items-center gap-1.5'}>
                <Upload className="w-3.5 h-3.5" /> Cargar modelo de prueba
              </button>
              {source === 'prueba' ? (
                <button type="button" onClick={removeTestModel} className={chip(false) + ' inline-flex items-center gap-1.5 hover:!border-red-300 hover:!text-red-700'}>
                  <Trash2 className="w-3.5 h-3.5" /> Quitar modelo de prueba
                </button>
              ) : (
                <button type="button" onClick={showOfficial} className={chip(false) + ' inline-flex items-center gap-1.5'}>
                  <Cloud className="w-3.5 h-3.5" /> Recargar oficial
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,model/gltf-binary"
              className="hidden"
              aria-label="Cargar modelo GLB de prueba"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadTestFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {message && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{message}</div>
          )}

          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) loadTestFile(f);
            }}
            className={`relative w-full min-w-0 aspect-[4/5] max-h-[620px] rounded-xl overflow-hidden border ${
              isDragging ? 'border-dashed border-2 border-[#102B50] bg-blue-50/50' : 'border-[#E9E9EC] bg-[#FAF8F5]'
            }`}
          >
            {modelBuffer && (
              <ThreeCanvasViewer
                ref={viewerRef}
                modelArrayBuffer={modelBuffer}
                modelName={modelName}
                skinTone={skinTone}
                hairColor={hairColor}
                garmentColor={product?.colors[colorIndex]?.hex}
                topAssetUrl={topAssetUrl}
                garmentContours={ease?.status === 'ok' ? ease.contours : null}
                bodyMeasurements={testMeasurements}
                onBodyShapeApplied={setShapeInfo}
                autoRotate={spin}
                onModelLoaded={(s) => { setStats(s); setLoading(false); setFraming('cuerpo-completo'); setAngle('frente'); }}
                onError={(m) => { setLoading(false); setStats(null); setMessage(m); }}
                onCameraManualChange={(f, a) => { if (f) setFraming(f); if (a) setAngle(a); }}
              />
            )}
            {loading && (
              <div className="absolute inset-0 z-20 bg-[#FAF8F5]/90 flex flex-col items-center justify-center gap-2 text-xs text-[#102B50]">
                <RotateCw className="w-5 h-5 animate-spin" />
                <span>Cargando modelo…</span>
              </div>
            )}
            {!modelBuffer && !loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center p-6 text-xs text-gray-500">
                <Upload className="w-6 h-6 text-[#102B50]" />
                <span>Arrastra aquí un archivo .glb o usa «Cargar modelo de prueba».</span>
              </div>
            )}
            {modelBuffer && (
              <div className="absolute top-3 right-3 flex flex-col gap-1 bg-white/90 p-1 rounded-xl border border-gray-200">
                <button type="button" title="Acercar" onClick={() => viewerRef.current?.zoomIn()} className="p-1.5 rounded-lg hover:bg-[#FAF8F5]"><ZoomIn className="w-4 h-4" /></button>
                <button type="button" title="Alejar" onClick={() => viewerRef.current?.zoomOut()} className="p-1.5 rounded-lg hover:bg-[#FAF8F5]"><ZoomOut className="w-4 h-4" /></button>
                <button type="button" title="Restablecer" onClick={() => { viewerRef.current?.resetView(); setFraming('cuerpo-completo'); setAngle('frente'); }} className="p-1.5 rounded-lg hover:bg-[#FAF8F5]"><RotateCcw className="w-4 h-4" /></button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {FRAMINGS.map((f) => (
                <button key={f.id} type="button" disabled={!modelBuffer} onClick={() => selectFraming(f.id)} className={chip(framing === f.id)}>{f.label}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {ANGLES.map((a) => (
                <button key={a.id} type="button" disabled={!modelBuffer} onClick={() => selectAngle(a.id)} className={chip(angle === a.id)}>{a.label}</button>
              ))}
              <button type="button" disabled={!modelBuffer} aria-pressed={spin} onClick={() => setSpin((v) => !v)} className={chip(spin) + ' inline-flex items-center gap-1.5'}>
                <Repeat className="w-3.5 h-3.5" /> Giro 360°
              </button>
            </div>
          </div>
        </div>

        {/* Ajustes de prueba */}
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">Prenda en el avatar</h4>
            <select
              value={productId}
              onChange={(e) => { setProductId(e.target.value); setColorIndex(0); setSize(''); }}
              className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5] text-[#102B50]"
              aria-label="Producto"
            >
              {garments.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.status === 'borrador' ? ' (borrador)' : ''}</option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              {product?.colors.map((c, i) => (
                <button key={c.name} type="button" onClick={() => setColorIndex(i)} className={chip(colorIndex === i) + ' inline-flex items-center gap-1.5'}>
                  <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
            {/* MIRIZ A2: talla → holgura de la prenda 3D */}
            {product && product.sizes.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-gray-500">Talla:</span>
                {product.sizes.map((sz) => (
                  <button key={sz} type="button" aria-pressed={activeSize === sz} onClick={() => setSize(sz)} className={chip(activeSize === sz)}>{sz}</button>
                ))}
              </div>
            )}
            {ease && (
              <p className="text-[11px] text-gray-600" data-testid="tfr-ease">
                {ease.status === 'ok' && ease.zones.length
                  ? <>Holgura talla {activeSize}: {ease.zones.map((z) => `${z.label} ${z.garmentCm} − ${Math.round(z.bodyCm * 10) / 10} = ${formatEase(z.easeCm)}`).join(' · ')}{ease.validated ? '' : ' (medidas pendientes de validación)'}.</>
                  : <>Sin holgura para la talla {activeSize} ({ease.status}); la prenda se muestra ceñida.</>}
              </p>
            )}
            <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
              <span>
                Prenda 3D acoplada:{' '}
                {resolveGarment3D(product) ? <code className="break-all">{resolveGarment3D(product)!.url}</code> : 'ninguna (se usa el polo base del avatar con el color elegido)'}
                {resolveGarment3D(product)?.source === 'local' ? ' (asignación local por ID en garment3DAssets.ts)' : ''}
                {!resolveGarment3D(product) && resolvePendingGarment3D(product) ? (
                  <> En revisión: <code className="break-all">{resolvePendingGarment3D(product)!.url}</code> — <strong>pendiente de validación</strong>; en la tienda no aparece «Probar en mi avatar» hasta aprobarla.</>
                ) : null}.
              </span>
            </p>
          </div>

          {/* MIRIZ A1: prenda 3D independiente */}
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#102B50] inline-flex items-center gap-1.5">
              <Shirt className="w-3.5 h-3.5" /> Prenda 3D independiente (A1)
            </h4>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setGarmentMode('producto')} className={chip(garmentMode === 'producto')}>Según el producto</button>
              <button type="button" onClick={() => setGarmentMode('base')} className={chip(garmentMode === 'base')}>Polo base del avatar</button>
              {GARMENT_3D_ASSETS.map((g) => (
                <button key={g.id} type="button" onClick={() => setGarmentMode(g.id)} className={chip(garmentMode === g.id)}>{g.label}</button>
              ))}
              <button type="button" onClick={() => garmentInputRef.current?.click()} className={chip(garmentMode === 'archivo') + ' inline-flex items-center gap-1.5'}>
                <Upload className="w-3.5 h-3.5" /> {localGarment ? localGarment.name : 'Prenda .glb local'}
              </button>
              <input
                ref={garmentInputRef}
                type="file"
                accept=".glb,model/gltf-binary"
                className="hidden"
                aria-label="Cargar prenda GLB de prueba"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) loadGarmentFile(f);
                  e.target.value = '';
                }}
              />
            </div>
            <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
              <span>
                En uso: {topAssetUrl ? <code className="break-all">{garmentMode === 'archivo' ? localGarment?.name : topAssetUrl}</code> : 'camiseta base del avatar (outfit_top)'}.
                El color elegido arriba se aplica también a la prenda independiente. Nada de esto cambia la tienda.
              </span>
            </p>
          </div>

          {/* MIRIZ A1: silueta de prueba con las 5 medidas de D1 */}
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#102B50] inline-flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5" /> Silueta de prueba (D1)
              </h4>
              <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                <input type="checkbox" checked={shapeOn} onChange={(e) => setShapeOn(e.target.checked)} className="accent-[#102B50]" />
                Aplicar
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {SHAPE_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => { setShape({ ...p.m }); setShapeOn(true); }}
                  className={chip(shapeOn && SHAPE_KEYS.every((k) => shape[k] === p.m[k]))}>{p.label}</button>
              ))}
            </div>
            <div className="space-y-2">
              {SHAPE_KEYS.map((k) => (
                <label key={k} className="grid grid-cols-[72px_1fr_56px] items-center gap-2 text-xs text-gray-600">
                  <span>{BODY_SHAPE_LABELS[k]}</span>
                  <input
                    type="range"
                    min={BODY_SHAPE_LIMITS[k].min}
                    max={BODY_SHAPE_LIMITS[k].max}
                    step={1}
                    value={shape[k]}
                    onChange={(e) => { setShape((s) => ({ ...s, [k]: Number(e.target.value) })); setShapeOn(true); }}
                    className="w-full accent-[#102B50]"
                    aria-label={`${BODY_SHAPE_LABELS[k]} (cm)`}
                  />
                  <span className="text-right font-mono text-[#102B50]">{shape[k]} cm</span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-gray-500">
              {!shapeOn
                ? 'Avatar estándar. Estas medidas son solo de prueba: no se guardan en la cuenta.'
                : shapeInfo?.supported === false
                  ? `Este modelo no admite la silueta adaptable (${shapeInfo.reason}).`
                  : 'Silueta aplicada al avatar y a la prenda (busto, cintura, cadera, estatura y hombros).'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">Piel y cabello</h4>
            <div className="flex flex-wrap gap-1.5">
              {SKIN_TONE_PALETTE.map((t) => (
                <button key={t.id} type="button" title={t.name} aria-label={t.name} aria-pressed={skinTone === t.hex} onClick={() => setSkinTone(t.hex)}
                  className={`w-7 h-7 rounded-full border-2 ${skinTone === t.hex ? 'border-[#102B50]' : 'border-white shadow-xs'}`} style={{ backgroundColor: t.hex }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HAIR_COLOR_PALETTE.map((h) => (
                <button key={h.id} type="button" title={h.name} aria-label={h.name} aria-pressed={hairColor === h.hex} onClick={() => setHairColor(h.hex)}
                  className={`w-7 h-7 rounded-full border-2 ${hairColor === h.hex ? 'border-[#102B50]' : 'border-white shadow-xs'}`} style={{ backgroundColor: h.hex }} />
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs text-[11px] text-gray-500 space-y-1">
            <p><b className="text-[#102B50]">Avatar oficial:</b> <code className="break-all">{MIRIZ_AVATAR_URL}</code></p>
            <p>Para publicar un avatar nuevo para todas las clientas, súbanlo a GitHub con otro nombre y actualicen esta URL en <code>modelStorage.ts</code>.</p>
          </div>

          <ViewerTechInfo modelStats={stats} defaultOpen />
        </div>
      </div>
    </div>
  );
};
