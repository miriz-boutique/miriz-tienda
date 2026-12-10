/**
 * MIRIZ v8 · Fase B — Tabla de medidas por talla (pestaña «Medidas de prendas»).
 * MIRIZ M1.2 — Calce, elasticidad, composición y revisión para la futura orientación de tallas.
 *  • Cuatro secciones plegables con resumen. Al cerrarlas se OCULTAN (no se desmontan): nada de lo escrito se pierde.
 *  • La distribución depende del ancho real del panel (container queries), no de la pantalla: funciona igual
 *    con cualquier ancho, zoom o vista previa.
 *  • Nada se completa ni se valida solo. «Validado» exige una confirmación explícita con una fuente justificable.
 * Formulario controlado: el borrador vive en AdminPreview.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock3, Info, Ruler, Save, ShieldCheck, Undo2, X } from 'lucide-react';
import { DEMO_MEASUREMENT_TEMPLATES } from '../../data/demoCatalog'; // MIRIZ catálogo etapa 1
import type {
  ComparableZone,
  FitConfidence,
  FitSource,
  FitType,
  Product,
  ProductMeasurementRow,
  ProductMeasurements,
  StretchLevel
} from '../../types/index';
import { MEASURE_FIELDS, fitReadiness, fitChangeReasons, compositionWarnings, zoneProblems } from '../../services/catalogService';
import {
  FIT_TYPE_OPTIONS,
  STRETCH_OPTIONS,
  CONFIDENCE_OPTIONS,
  SOURCE_OPTIONS,
  COMPARABLE_ZONES,
  FIT_LIMITS,
  STRETCH_TEST_SCALE,
  FIT_HYPOTHESES
} from '../../config/garmentFit';

const FIELD_LABEL: Record<(typeof MEASURE_FIELDS)[number], string> = {
  bustCm: 'Busto',
  waistCm: 'Cintura',
  hipCm: 'Cadera',
  shoulderCm: 'Hombro',
  totalLengthCm: 'Largo',
  sleeveLengthCm: 'Manga'
};

const input =
  'w-full min-w-0 text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5] text-[#102B50] focus:outline-none focus:border-[#102B50]/40';
const label = 'block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1';
const help = 'text-[11px] text-gray-500 mt-1 leading-snug';

/** Tabla nueva para un producto, con una fila vacía por talla. */
export const emptyMeasurements = (p: Product): ProductMeasurements => ({
  productId: p.id,
  measurementMethod: 'contorno',
  fabricType: p.mainFabric || '',
  elasticityNotes: '',
  measurementsBySize: p.sizes.map((size) => ({ size }))
});

/** Asegura una fila por cada talla del producto, en el orden del producto. */
export const alignRows = (m: ProductMeasurements, p: Product): ProductMeasurements => ({
  ...m,
  measurementsBySize: p.sizes.map((size) => m.measurementsBySize.find((r) => r.size === size) || { size })
});

interface Props {
  product: Product;
  value: ProductMeasurements | null;
  /** MIRIZ M1.2: la versión guardada (para marcar cambios por sección y avisar si se perderá la validación). */
  original?: ProductMeasurements | null;
  dirty: boolean;
  saving: boolean;
  errors: string[];
  notice?: string | null;
  onChange: (m: ProductMeasurements) => void;
  onSave: () => void;
  onDiscard: () => void;
}

type SectionId = 1 | 2 | 3 | 4;
const SECTION_TITLES: Record<SectionId, string> = {
  1: 'Tabla de medidas',
  2: 'Calce y elasticidad',
  3: 'Tejido y composición',
  4: 'Revisión para orientación de tallas'
};
/** A qué sección pertenece cada mensaje de error (por su prefijo). */
const sectionOfError = (e: string): SectionId =>
  /^(Calce|Elasticidad|Texto para la tienda)/.test(e) ? 2 : /^(Tejido|Composición)/.test(e) ? 3 : /^(Zonas|Validación|Notas)/.test(e) ? 4 : 1;

const fmtDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('es-PE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const MeasurementsEditor: React.FC<Props> = ({ product, value, original = null, dirty, saving, errors, notice, onChange, onSave, onDiscard }) => {
  const [open, setOpen] = useState<Record<SectionId, boolean>>({ 1: true, 2: false, 3: false, 4: false });
  const [validating, setValidating] = useState(false);

  // Una sección con error se abre sola.
  useEffect(() => {
    if (!errors.length) return;
    setOpen((o) => {
      const n = { ...o };
      errors.forEach((e) => { n[sectionOfError(e)] = true; });
      return n;
    });
  }, [errors]);

  const readiness = useMemo(() => (value ? fitReadiness(value) : { ready: false, missing: [] }), [value]);
  const compWarnings = useMemo(() => compositionWarnings(value?.composition, product.mainFabric), [value?.composition, product.mainFabric]);

  if (product.category !== 'Prendas') {
    return (
      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-8 text-center text-xs text-gray-500 space-y-2">
        <Ruler className="w-8 h-8 mx-auto opacity-50" />
        <p>Los bolsos y la bisutería no usan tabla de medidas corporales.</p>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="bg-white rounded-2xl border border-[#E9E9EC] p-8 text-center space-y-3">
        <Ruler className="w-8 h-8 mx-auto text-gray-400" />
        <p className="text-xs text-gray-600">«{product.name}» todavía no tiene tabla de medidas.</p>
        <button
          type="button"
          onClick={() => onChange(emptyMeasurements(product))}
          disabled={!product.sizes.length}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white cursor-pointer disabled:opacity-50"
        >
          Crear tabla de medidas
        </button>
        {/* MIRIZ catálogo etapa 1: tabla simulada preparada para este ID (orientativa para el probador A2) */}
        {DEMO_MEASUREMENT_TEMPLATES[product.id] && product.sizes.length > 0 && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onChange(alignRows(DEMO_MEASUREMENT_TEMPLATES[product.id], product))}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#102B50] text-[#102B50] cursor-pointer"
            >
              Cargar tabla de demostración
            </button>
            <p className="text-[11px] text-gray-500">Medidas simuladas del prototipo académico, pendientes de validación. Revísalas antes de guardar.</p>
          </div>
        )}
        {!product.sizes.length && <p className="text-[11px] text-amber-700">Primero elige sus tallas en «Productos».</p>}
      </div>
    );
  }

  const set = (patch: Partial<ProductMeasurements>) => {
    const next = { ...value, ...patch } as ProductMeasurements;
    (Object.keys(patch) as (keyof ProductMeasurements)[]).forEach((k) => { if (patch[k] === undefined) delete next[k]; });
    onChange(next);
  };

  const setRow = (size: ProductMeasurementRow['size'], field: (typeof MEASURE_FIELDS)[number], raw: string) => {
    const n = raw.trim() === '' ? undefined : Number(raw.replace(',', '.'));
    onChange({
      ...value,
      measurementsBySize: value.measurementsBySize.map((r) => {
        if (r.size !== size) return r;
        const next = { ...r } as ProductMeasurementRow;
        if (n === undefined || !Number.isFinite(n)) delete next[field];
        else next[field] = n;
        return next;
      })
    });
  };

  // ----- estado de la revisión -----
  const review = value.fitReview;
  const isValidated = review?.status === 'validado';
  const resetReasons =
    original?.fitReview?.status === 'validado' && sameJson(original.fitReview, review)
      ? fitChangeReasons(original, value, product.mainFabric, product.mainFabric)
      : [];
  const sectionChanged: Record<SectionId, boolean> = {
    1: !!original && (!sameJson(original.measurementsBySize, value.measurementsBySize) || original.measurementMethod !== value.measurementMethod),
    2: !!original && (original.fitType !== value.fitType || original.stretchLevel !== value.stretchLevel || original.elasticityNotes !== value.elasticityNotes),
    3: !!original && (original.fabricType !== value.fabricType || (original.composition || '') !== (value.composition || '')),
    4: !!original && (!sameJson(original.comparableZones, value.comparableZones) || !sameJson(original.zoneDefinitions, value.zoneDefinitions) || !sameJson(original.fitReview, review) || (original.technicalNotes || '') !== (value.technicalNotes || ''))
  };
  const sectionErrors: Record<SectionId, boolean> = { 1: false, 2: false, 3: false, 4: false };
  errors.forEach((e) => { sectionErrors[sectionOfError(e)] = true; });

  const zonesWithData = COMPARABLE_ZONES.filter((z) => value.measurementsBySize.some((r) => typeof r[z.key] === 'number'));
  const fitLabel = FIT_TYPE_OPTIONS.find((o) => o.value === value.fitType)?.label;
  const stretchLabel = STRETCH_OPTIONS.find((o) => o.value === value.stretchLevel)?.label;
  const zones = value.comparableZones || [];
  const hypothesis = FIT_HYPOTHESES[product.id];

  const summaries: Record<SectionId, string> = {
    1: `${value.measurementMethod === 'plano' ? 'En plano' : 'Contorno'} · ${value.measurementsBySize.length} tallas · ${
      MEASURE_FIELDS.filter((f) => value.measurementsBySize.some((r) => typeof r[f] === 'number')).map((f) => FIELD_LABEL[f].toLowerCase()).join(', ') || 'sin medidas'
    }`,
    2: `${fitLabel ? `Calce ${fitLabel.toLowerCase()}` : 'Calce sin definir'} · ${stretchLabel ? `elasticidad ${stretchLabel.toLowerCase()}` : 'elasticidad sin definir'}`,
    3: `${value.fabricType || 'Tejido sin registrar'} · ${value.composition?.trim() || 'composición sin registrar'}${compWarnings.length ? ' · ⚠ revisar' : ''}`,
    4: `${isValidated ? 'Validado' : 'Pendiente de validación'}${review?.confidence ? ` · confianza ${review.confidence}` : ''} · zonas: ${
      zones.length ? zones.map((z) => COMPARABLE_ZONES.find((c) => c.key === z)!.label.toLowerCase()).join(', ') : 'ninguna'
    }`
  };

  const toggleZone = (z: ComparableZone, on: boolean) => {
    const nextZones = on ? [...zones.filter((x) => x !== z), z] : zones.filter((x) => x !== z);
    const order = COMPARABLE_ZONES.map((c) => c.key);
    set({ comparableZones: nextZones.length ? nextZones.sort((a, b) => order.indexOf(a) - order.indexOf(b)) : undefined });
  };
  const setZoneDef = (z: ComparableZone, text: string) => {
    const defs = { ...(value.zoneDefinitions || {}) };
    if (text.trim()) defs[z] = text; else delete defs[z];
    set({ zoneDefinitions: Object.keys(defs).length ? defs : undefined });
  };

  // Funciones de dibujo (NO componentes): así React no recrea los campos en cada tecla y no se pierde el foco.
  const renderSection = (id: SectionId, children: React.ReactNode) => (
    <section className="bg-white rounded-2xl border border-[#E9E9EC] shadow-xs" data-testid={`me-section-${id}`}>
      <button
        type="button"
        data-testid={`me-toggle-${id}`}
        aria-expanded={open[id]}
        aria-controls={`me-panel-${id}`}
        onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))}
        className="w-full flex items-start gap-3 text-left px-4 py-3.5 cursor-pointer"
      >
        <ChevronDown className={`w-4 h-4 mt-0.5 flex-shrink-0 text-[#102B50] transition-transform ${open[id] ? 'rotate-180' : ''}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-[#102B50]">{id}. {SECTION_TITLES[id]}</span>
            {sectionChanged[id] && <span className="text-[10px] font-semibold text-amber-700">● con cambios</span>}
            {sectionErrors[id] && <span className="text-[10px] font-semibold text-red-700">⚠ revisar</span>}
          </span>
          <span data-testid={`me-summary-${id}`} className="block text-[11px] text-gray-500 mt-0.5 break-words">{summaries[id]}</span>
        </span>
      </button>
      {/* Oculta, NO desmontada: los campos conservan lo escrito al cerrar la sección. */}
      <div id={`me-panel-${id}`} data-testid={`me-panel-${id}`} hidden={!open[id]} className="px-4 pb-4 pt-1 border-t border-gray-100 space-y-4">
        {children}
      </div>
    </section>
  );

  const renderChoice = <T extends string>({ name, options, current, onPick, testPrefix }: {
    name: string; options: { value: T; label: string; help: string }[]; current: T | undefined; onPick: (v: T | undefined) => void; testPrefix: string;
  }) => (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {[...options, { value: '' as T, label: 'Sin definir', help: 'Todavía no hay información suficiente.' }].map((o) => {
        const on = (current ?? '') === o.value;
        return (
          <button
            key={o.value || 'none'}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.help}
            data-testid={`${testPrefix}-${o.value || 'none'}`}
            onClick={() => onPick(o.value ? o.value : undefined)}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              on ? 'bg-[#102B50] text-white border-[#102B50]' : o.value ? 'bg-[#FAF8F5] text-[#102B50] border-gray-200 hover:bg-white' : 'bg-white text-gray-500 border-dashed border-gray-300'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="@container space-y-4" data-testid="measurements-editor">
      {/* Barra de acciones: queda fija arriba mientras se desplaza el editor */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm rounded-2xl border border-[#E9E9EC] p-4 shadow-xs space-y-3" data-testid="me-actionbar">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="text-[11px] uppercase font-semibold tracking-wider text-gray-400">
              Ficha técnica de medidas · <span className="font-mono whitespace-nowrap">{product.id}</span>
            </span>
            <h2 className="font-editorial text-xl @lg:text-2xl font-semibold text-[#102B50] break-words">{product.name}</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span data-testid="me-status" data-status={isValidated ? 'validado' : 'pendiente'}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${isValidated ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                {isValidated ? <ShieldCheck className="w-3 h-3" /> : <Clock3 className="w-3 h-3" />}
                {isValidated ? 'Validado para orientación' : 'Pendiente de validación'}
              </span>
              {dirty && <span className="text-[11px] text-amber-700 font-medium" data-testid="me-dirty">● Cambios sin guardar</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="me-discard" onClick={onDiscard} disabled={saving || !dirty} className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <Undo2 className="w-3.5 h-3.5" /> Descartar cambios
            </button>
            <button type="button" data-testid="me-save" onClick={onSave} disabled={saving || !dirty} className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar medidas'}
            </button>
          </div>
        </div>
        {resetReasons.length > 0 && (
          <p data-testid="me-reset-warning" className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" />
            <span>Esta prenda está validada. Si guardas, volverá a «Pendiente de validación» porque cambió: {resetReasons.join(', ')}.</span>
          </p>
        )}
        {notice && <p data-testid="me-notice" className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{notice}</p>}
        {errors.length > 0 && (
          <div data-testid="me-errors" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
            <p className="font-semibold">No se guardó. Revisa:</p>
            <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------------ 1. Tabla */}
      {renderSection(1, <>
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor="me-method">Tipo de medición</label>
            <select id="me-method" data-testid="me-method" className={input} value={value.measurementMethod} onChange={(e) => set({ measurementMethod: e.target.value as ProductMeasurements['measurementMethod'] })}>
              <option value="contorno">Contorno completo de la prenda</option>
              <option value="plano">Medida en plano (ancho)</option>
            </select>
            {value.measurementMethod === 'plano' ? (
              <p className="text-[11px] text-amber-800 mt-1 leading-snug" data-testid="me-plano-warning">
                Medida en plano: el probador no la compara con las medidas de la clienta. Revisa que la guía de tallas de la ficha muestre el criterio correcto.
              </p>
            ) : (
              <p className={help}>Contorno completo = la vuelta entera. Si mediste la prenda extendida, elige «plano».</p>
            )}
          </div>
        </div>

        <div className="space-y-2" data-testid="me-table">
          {/* Encabezado: solo cuando el panel es ancho (vista de tabla) */}
          <div className="hidden @xl:grid grid-cols-[3.25rem_repeat(6,minmax(0,1fr))] gap-2 px-2 py-1.5 rounded-lg bg-[#FAF8F5] text-[11px] font-semibold text-[#102B50]">
            <span>Talla</span>
            {MEASURE_FIELDS.map((f) => <span key={f}>{FIELD_LABEL[f]} (cm)</span>)}
          </div>
          {value.measurementsBySize.map((row) => (
            <div key={row.size} data-testid={`me-row-${row.size}`}
              className="grid grid-cols-2 @sm:grid-cols-3 @xl:grid-cols-[3.25rem_repeat(6,minmax(0,1fr))] gap-2 p-2.5 @xl:p-1.5 rounded-xl @xl:rounded-none border border-gray-100 @xl:border-0 @xl:border-b @xl:border-gray-100 items-end">
              <div className="col-span-2 @sm:col-span-3 @xl:col-span-1 font-mono font-bold text-sm text-[#102B50] @xl:self-center">
                <span className="@xl:hidden text-[11px] font-sans font-semibold uppercase tracking-wider text-gray-400 mr-1">Talla</span>{row.size}
              </div>
              {MEASURE_FIELDS.map((f) => (
                <label key={f} className="min-w-0">
                  <span className="@xl:sr-only block text-[10px] font-semibold text-gray-500 mb-0.5">{FIELD_LABEL[f]} (cm)</span>
                  <input
                    className={input + ' !py-1.5 !px-2'}
                    inputMode="decimal"
                    defaultValue={row[f] !== undefined ? String(row[f]) : ''}
                    key={`${row.size}-${f}-${row[f] ?? ''}`}
                    onBlur={(e) => setRow(row.size, f, e.target.value)}
                    aria-label={`${FIELD_LABEL[f]} ${row.size}`}
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
        <p className={help}>Deja vacía una medida que no aplique (por ejemplo, manga en un top sin mangas).</p>
      </>)}

      {/* ------------------------------------------------------------------ 2. Calce y elasticidad */}
      {renderSection(2, <>
        {hypothesis && (
          <p data-testid="me-hypothesis" className="text-[11px] text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-lg px-3 py-2 leading-snug">
            <Info className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
            <span className="font-semibold">Hipótesis (no guardada, no es una fuente):</span> calce {hypothesis.fit} · elasticidad {hypothesis.stretch}. {hypothesis.basis}
          </p>
        )}
        <div>
          <div className={label}>Calce</div>
          {renderChoice<FitType>({ name: 'Calce', options: FIT_TYPE_OPTIONS, current: value.fitType, onPick: (v) => set({ fitType: v }), testPrefix: 'me-fit' })}
          <p className={help}>{FIT_TYPE_OPTIONS.find((o) => o.value === value.fitType)?.help || 'Elige solo si tienes evidencia (prenda medida, ficha o prueba de calce).'}</p>
        </div>
        <div>
          <div className={label}>Elasticidad</div>
          {renderChoice<StretchLevel>({ name: 'Elasticidad', options: STRETCH_OPTIONS, current: value.stretchLevel, onPick: (v) => set({ stretchLevel: v }), testPrefix: 'me-stretch' })}
          <p className={help}>{STRETCH_OPTIONS.find((o) => o.value === value.stretchLevel)?.help || 'Si no hay prueba física, ficha o dato del proveedor, déjala sin definir.'}</p>
        </div>
        <div>
          <label className={label} htmlFor="me-notes">Texto para la tienda (ajuste y elasticidad)</label>
          <textarea id="me-notes" data-testid="me-notes" rows={2} maxLength={400} className={input} value={value.elasticityNotes} onChange={(e) => set({ elasticityNotes: e.target.value })} />
          <p className={help}>Es el texto que la clienta ve en la guía de tallas de la ficha.</p>
        </div>
      </>)}

      {/* ------------------------------------------------------------------ 3. Tejido y composición */}
      {renderSection(3, <>
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor="me-fabric">Tejido</label>
            <input id="me-fabric" data-testid="me-fabric" className={input} maxLength={120} value={value.fabricType} onChange={(e) => set({ fabricType: e.target.value })} />
            <p className={help}>Estructura del tejido, por ejemplo «Rib elástico» o «Jersey».</p>
          </div>
          <div>
            <label className={label} htmlFor="me-composition">Composición verificada</label>
            <input id="me-composition" data-testid="me-composition" className={input} maxLength={FIT_LIMITS.composition} placeholder="Ej.: 95 % algodón, 5 % elastano"
              value={value.composition ?? ''} onChange={(e) => set({ composition: e.target.value ? e.target.value : undefined })} />
            <p className={help}>Solo porcentajes verificados (etiqueta, ficha técnica o proveedor). Si no los conoces, déjala vacía.</p>
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] text-xs" data-testid="me-mainfabric">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400">Tejido principal del producto (referencia)</span>
          <span className="text-[#102B50]">{product.mainFabric || 'Sin registrar'}</span>
          <span className="block text-[11px] text-gray-500 mt-1">Se edita en la pestaña «Productos».</span>
        </div>
        {compWarnings.length > 0 && (
          <div data-testid="me-comp-warnings" className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1">
            <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />Revisa la composición: no coincide con el tejido principal.</p>
            <ul className="list-disc pl-4">{compWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
      </>)}

      {/* ------------------------------------------------------------------ 4. Revisión */}
      {renderSection(4, <>
        <div>
          <div className={label}>Zonas que sirven para comparar con la clienta</div>
          <p className={help + ' !mt-0 mb-2'}>Una zona se puede habilitar solo si todas las tallas tienen esa medida y se indica qué parte de la prenda representa.</p>
          <div className="space-y-2">
            {COMPARABLE_ZONES.map((z) => {
              const hasData = zonesWithData.some((d) => d.key === z.key);
              const problems = zoneProblems(value, z.key);
              const canEnable = problems.length === 0;
              const on = zones.includes(z.key);
              const missingSizes = value.measurementsBySize.filter((r) => typeof r[z.key] !== 'number').map((r) => r.size);
              return (
                <div key={z.key} data-testid={`me-zone-row-${z.key}`} className="grid grid-cols-1 @lg:grid-cols-[9rem_minmax(0,1fr)] gap-2 p-2.5 rounded-xl border border-gray-100 items-start">
                  <label className={`flex items-center gap-2 text-xs font-semibold ${canEnable || on ? 'text-[#102B50]' : 'text-gray-400'} min-h-[40px]`}>
                    <input type="checkbox" data-testid={`me-zone-${z.key}`} className="w-4 h-4 accent-[#102B50]" checked={on} disabled={!on && !canEnable}
                      onChange={(e) => toggleZone(z.key, e.target.checked)} />
                    {z.label}
                  </label>
                  <div className="min-w-0">
                    <input data-testid={`me-zonedef-${z.key}`} className={input + ' !py-1.5'} maxLength={FIT_LIMITS.zoneDefinition} disabled={!hasData}
                      aria-label={`Qué parte de la prenda representa ${z.label}`}
                      placeholder={hasData ? `¿Qué parte de la prenda? Ej.: ${z.example}` : 'Sin medidas en la tabla'}
                      value={value.zoneDefinitions?.[z.key] ?? ''} onChange={(e) => setZoneDef(z.key, e.target.value)} />
                    <p className="text-[11px] mt-1 text-gray-500">
                      {!hasData ? 'La tabla no tiene esta medida.' : missingSizes.length ? `Faltan datos en: ${missingSizes.join(', ')}.` : `Datos en ${value.measurementsBySize.length} de ${value.measurementsBySize.length} tallas.`}
                      {on && !canEnable && <span className="block text-red-700">{problems.map((p) => p.replace(/^Zonas: /, '')).join(' ')}</span>}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-3 rounded-xl border border-[#E9E9EC] space-y-2" data-testid="me-review">
          {isValidated ? (
            <div className="text-xs text-emerald-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" />Validado para la futura orientación de tallas</p>
              <p>Confianza {review?.confidence} · Fuente: {SOURCE_OPTIONS.find((s) => s.value === review?.source)?.label}{review?.sourceDetail ? ` — «${review.sourceDetail}»` : ''}</p>
              <p className="text-gray-500">{review?.reviewedAt ? `Validado el ${fmtDate(review.reviewedAt)}.` : 'La validación se registrará al guardar.'}</p>
            </div>
          ) : (
            <div className="text-xs text-[#102B50] space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5"><Clock3 className="w-4 h-4 text-amber-700" />Pendiente de validación</p>
              {review?.resetReason && (
                <p data-testid="me-reset-info" className="text-amber-900">Volvió a pendiente{review.resetAt ? ` el ${fmtDate(review.resetAt)}` : ''}. {review.resetReason}.</p>
              )}
              {readiness.missing.length > 0 ? (
                <div data-testid="me-readiness">
                  <p className="text-gray-600">Para poder validarla falta:</p>
                  <ul className="list-disc pl-4 text-gray-600">{readiness.missing.map((m) => <li key={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</li>)}</ul>
                </div>
              ) : (
                <p className="text-gray-600" data-testid="me-readiness">Los datos están completos. Completar los campos no la valida: confírmalo con una fuente justificable.</p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {!isValidated && (
              <button type="button" data-testid="me-validate-open" disabled={!readiness.ready} onClick={() => setValidating(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Marcar como validado…
              </button>
            )}
            {isValidated && (
              <button type="button" data-testid="me-set-pending" onClick={() => set({ fitReview: { ...review!, status: 'pendiente', resetReason: 'La administradora la marcó como pendiente', resetAt: new Date().toISOString() } })}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] cursor-pointer">
                Volver a «Pendiente»
              </button>
            )}
          </div>
        </div>

        <div>
          <label className={label} htmlFor="me-tech-notes">Notas técnicas (públicas)</label>
          <textarea id="me-tech-notes" data-testid="me-tech-notes" rows={2} maxLength={FIT_LIMITS.technicalNotes} className={input}
            value={value.technicalNotes ?? ''} onChange={(e) => set({ technicalNotes: e.target.value ? e.target.value : undefined })} />
          <p className="text-[11px] text-amber-800 mt-1 leading-snug" data-testid="me-tech-warning">
            Se guardan junto al producto, y los productos activos son públicos: cualquiera podría leerlas. No escribas datos internos, de proveedores, costos ni personales.
          </p>
        </div>

        <details className="text-xs text-gray-600" data-testid="me-protocol">
          <summary className="cursor-pointer font-semibold text-[#102B50]">¿Cómo validar sin inventar? (referencia provisional)</summary>
          <ul className="list-disc pl-4 mt-2 space-y-1">
            <li>Mide una prenda física por talla, extendida y sin estirar. Ancho × 2 = contorno (o elige «plano»).</li>
            <li>Elasticidad: marca 10 cm a la altura del busto y estira suavemente hasta donde el tejido vuelve sin deformarse.</li>
            <li>Sin prenda física, ficha técnica confiable ni dato del proveedor, deja los campos pendientes.</li>
          </ul>
          <table className="mt-2 text-[11px] border-collapse">
            <tbody>
              {STRETCH_TEST_SCALE.map((s) => (
                <tr key={s.level} className="border-t border-gray-100"><td className="pr-3 py-1 font-semibold capitalize">{s.level}</td><td className="py-1">{s.range}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-gray-500">Escala provisional: punto de partida, no una fórmula definitiva.</p>
        </details>
      </>)}

      {validating && (
        <ValidateDialog
          product={product}
          value={value}
          onCancel={() => setValidating(false)}
          onConfirm={(confidence, source, sourceDetail) => {
            set({ fitReview: { status: 'validado', confidence, source, sourceDetail: sourceDetail.trim() } });
            setValidating(false);
          }}
        />
      )}
    </div>
  );
};

/** Confirmación EXPLÍCITA de la validación, con una fuente justificable (D4). */
const ValidateDialog: React.FC<{
  product: Product;
  value: ProductMeasurements;
  onCancel: () => void;
  onConfirm: (c: FitConfidence, s: FitSource, detail: string) => void;
}> = ({ product, value, onCancel, onConfirm }) => {
  const [confidence, setConfidence] = useState<FitConfidence | ''>('');
  const [source, setSource] = useState<FitSource | ''>('');
  const [detail, setDetail] = useState('');
  const [checked, setChecked] = useState(false);
  const ok = !!confidence && !!source && detail.trim().length >= FIT_LIMITS.sourceDetailMin && checked;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const zonesText = (value.comparableZones || []).map((z) => `${COMPARABLE_ZONES.find((c) => c.key === z)!.label} (${value.zoneDefinitions?.[z]})`).join(' · ');
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="me-validate-title">
      <div data-testid="me-validate-dialog" className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <h3 id="me-validate-title" className="font-editorial text-xl font-semibold text-[#102B50]">Validar «{product.name}»</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">Solo con información verificable. Las hipótesis del editor no cuentan como fuente.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Cerrar" className="p-1.5 -mr-1.5 rounded-lg text-gray-500 hover:bg-gray-100 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-5 py-4 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-0.5 text-[#102B50]">
            <p>Calce: <strong>{FIT_TYPE_OPTIONS.find((o) => o.value === value.fitType)?.label}</strong> · Elasticidad: <strong>{STRETCH_OPTIONS.find((o) => o.value === value.stretchLevel)?.label}</strong></p>
            <p>Composición: <strong>{value.composition}</strong> · Medición: <strong>{value.measurementMethod}</strong></p>
            <p>Zonas: <strong>{zonesText}</strong></p>
          </div>
          <div>
            <div className={label}>Nivel de confianza</div>
            <div role="radiogroup" aria-label="Nivel de confianza" className="flex flex-wrap gap-2">
              {CONFIDENCE_OPTIONS.map((o) => (
                <button key={o.value} type="button" role="radio" aria-checked={confidence === o.value} data-testid={`me-confidence-${o.value}`} onClick={() => setConfidence(o.value)}
                  className={`min-h-[44px] px-4 rounded-lg border text-xs font-semibold cursor-pointer ${confidence === o.value ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-[#FAF8F5] text-[#102B50] border-gray-200'}`}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={label} htmlFor="me-source">Fuente de la información</label>
            <select id="me-source" data-testid="me-source" className={input} value={source} onChange={(e) => setSource(e.target.value as FitSource | '')}>
              <option value="">Elige la fuente…</option>
              {SOURCE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="me-source-detail">Detalle de la fuente</label>
            <textarea id="me-source-detail" data-testid="me-source-detail" rows={2} maxLength={FIT_LIMITS.sourceDetail} className={input}
              placeholder="Ej.: Prenda talla M medida el 28/10; prueba de elasticidad en busto." value={detail} onChange={(e) => setDetail(e.target.value)} />
            <p className={help}>Qué prenda, ficha o proveedor y cuándo (mínimo {FIT_LIMITS.sourceDetailMin} caracteres). Se guarda con el producto y es público: sin datos personales ni costos.</p>
          </div>
          <label className="flex items-start gap-2 text-[#102B50] cursor-pointer">
            <input type="checkbox" data-testid="me-validate-check" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#102B50]" />
            <span>Confirmo que revisé el calce, la elasticidad, la composición y las zonas de esta prenda con la fuente indicada.</span>
          </label>
        </div>
        <div className="sticky bottom-0 bg-white flex justify-end gap-2 px-5 py-4 border-t border-gray-100 pb-[max(16px,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onCancel} className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] cursor-pointer">Cancelar</button>
          <button type="button" data-testid="me-validate-apply" disabled={!ok} onClick={() => ok && onConfirm(confidence as FitConfidence, source as FitSource, detail)}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            Marcar como validado
          </button>
        </div>
      </div>
    </div>
  );
};
