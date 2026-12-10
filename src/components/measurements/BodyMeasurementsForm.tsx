// MIRIZ M1.1 · Formulario ÚNICO de medidas personales (Mi cuenta, personalizador y probador).
// Lee y guarda solo avatarMeasurements/{uid} mediante useMyMeasurements. Abrirlo nunca escribe nada.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Info, Loader2, RotateCcw } from 'lucide-react';
import { useMyMeasurements, type MyMeasurements } from '../../hooks/useMyMeasurements';
import {
  MEASUREMENT_FIELDS,
  MAIN_MEASUREMENT_KEYS,
  PREFERRED_SIZE_OPTIONS,
  type BodyMeasurementKey
} from '../../config/measurements';
import {
  validMeasurement,
  parseMeasurementNumber,
  validPreferredSize,
  countMainMeasurements,
  hasAnyMeasurement,
  sameMeasurements,
  type MeasurementField,
  type MeasurementsUpdatedFrom,
  type LegacyMeasurementRecord
} from '../../services/measurementsService';
import type { BodyMeasurements } from '../../types/index';

/** Estado del formulario cuando lo guarda otra pantalla (personalizador: botón «Guardar avatar»). */
export type MeasurementsPending =
  | { state: 'none' }
  | { state: 'invalid'; message: string }
  | { state: 'ready'; summary: string; commit: () => Promise<void> };

interface BodyMeasurementsFormProps {
  /** page = Mi cuenta · compact = personalizador (plegable) · modal = ventana del probador. */
  variant: 'page' | 'compact' | 'modal';
  from: MeasurementsUpdatedFrom;
  /** button = el formulario tiene su propio botón · parent = lo guarda la pantalla que lo contiene. */
  saveMode?: 'button' | 'parent';
  onPendingChange?: (p: MeasurementsPending) => void;
  /** Se llama después de guardar con éxito (modo button). */
  onSaved?: () => void;
  /** Personalizador móvil: mantener visible el campo sobre el teclado. */
  onFieldFocus?: (e: React.FocusEvent<HTMLElement>) => void;
}

type Draft = Record<MeasurementField, string>;
const FIELD_KEYS: MeasurementField[] = [...MEASUREMENT_FIELDS.map((f) => f.key), 'preferredSize'];
const emptyDraft = (): Draft => Object.fromEntries(FIELD_KEYS.map((k) => [k, ''])) as Draft;
const toDraft = (m: BodyMeasurements): Draft =>
  Object.fromEntries(FIELD_KEYS.map((k) => [k, m[k] === undefined ? '' : String(m[k])])) as Draft;
const fieldLabel = (k: MeasurementField) => (k === 'preferredSize' ? 'talla habitual' : MEASUREMENT_FIELDS.find((f) => f.key === k)!.label.toLowerCase());

const fmtDate = (ms: number | null) =>
  ms === null
    ? 'fecha desconocida'
    : new Date(ms).toLocaleString('es-PE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

/** Resumen corto: «Estatura 170 · Busto 90 · Cintura 66 · Cadera 96». */
export function summarizeMeasurements(m: BodyMeasurements): string {
  const parts = MEASUREMENT_FIELDS.filter((f) => m[f.key] !== undefined).map((f) => `${f.short} ${m[f.key]}`);
  if (m.preferredSize) parts.push(`Talla ${m.preferredSize}`);
  return parts.length ? parts.join(' · ') : 'Sin registrar';
}

/** Interpreta el borrador: valores válidos y errores por campo. */
function readDraft(draft: Draft) {
  const values: BodyMeasurements = {};
  const errors: Partial<Record<MeasurementField, string>> = {};
  for (const f of MEASUREMENT_FIELDS) {
    const text = draft[f.key].trim();
    if (!text) continue;
    const v = validMeasurement(f.key, text);
    if (v !== undefined) values[f.key] = v;
    else if (parseMeasurementNumber(text) === undefined) errors[f.key] = 'Escribe solo el número en centímetros, por ejemplo 88 u 88,5.';
    else errors[f.key] = `Revisa este valor: esperábamos entre ${f.min} y ${f.max} cm.`;
  }
  const size = validPreferredSize(draft.preferredSize);
  if (size) values.preferredSize = size;
  return { values, errors };
}

export const BodyMeasurementsForm: React.FC<BodyMeasurementsFormProps> = (props) => {
  const m = useMyMeasurements();
  // Cada cuenta tiene su propio formulario: al cambiar de cuenta, React lo crea de nuevo y no queda
  // ningún valor escrito por la cuenta anterior.
  return <FormForAccount key={m.uid ?? 'sin-sesion'} m={m} {...props} />;
};

const FormForAccount: React.FC<BodyMeasurementsFormProps & { m: MyMeasurements }> = ({
  m, variant, from, saveMode = 'button', onPendingChange, onSaved, onFieldFocus
}) => {
  const compact = variant === 'compact';
  const [expanded, setExpanded] = useState(!compact);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  /** Valores cargados en el formulario (para saber si hay cambios sin guardar). */
  const [baseline, setBaseline] = useState<BodyMeasurements>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [touched, setTouched] = useState<Partial<Record<MeasurementField, boolean>>>({});
  const [confirmIntent, setConfirmIntent] = useState(false);
  const [approvedRemovals, setApprovedRemovals] = useState<MeasurementField[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const loadedKey = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  /** Tras guardar, los datos nuevos que lleguen deben cargarse en el formulario. */
  const reloadAfterSaveRef = useRef(false);

  const records: LegacyMeasurementRecord[] = m.status === 'review' ? m.records : [];
  const selected = m.status === 'review' ? records.find((r) => r.id === selectedId) || records.find((r) => r.id === m.mostRecentId) || records[0] : null;
  const sourceValues: BodyMeasurements = m.status === 'confirmed' ? m.values : selected ? selected.values : {};
  const confirmedValues: BodyMeasurements = m.status === 'confirmed' ? m.values : {};

  // Cargar el borrador cuando llegan (o cambian) los datos y no hay cambios sin guardar.
  useEffect(() => {
    if (m.status === 'loading' || m.status === 'signed-out' || m.status === 'error') return;
    if (loadedKey.current === m.dataKey) return;
    if (dirtyRef.current && loadedKey.current !== null && !reloadAfterSaveRef.current) return;
    reloadAfterSaveRef.current = false;
    loadedKey.current = m.dataKey;
    setDraft(toDraft(sourceValues));
    setBaseline(sourceValues);
    setTouched({});
    setApprovedRemovals([]);
    setConfirmIntent(false);
    dirtyRef.current = false;
  }, [m.dataKey, m.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const { values, errors } = useMemo(() => readDraft(draft), [draft]);
  const errorList = Object.entries(errors) as [MeasurementField, string][];
  // Cambios = valores interpretados distintos de los guardados (66,5 y 66.5 son lo mismo), o texto con errores.
  const dirty = errorList.length > 0 || !sameMeasurements(values, baseline);
  dirtyRef.current = dirty;
  const removals = FIELD_KEYS.filter((k) => confirmedValues[k] !== undefined && values[k] === undefined && !errors[k]);
  const pendingRemovals = removals.filter((k) => !approvedRemovals.includes(k));
  const mainCount = countMainMeasurements(values);
  const isReview = m.status === 'review';

  const confirmedFrom = isReview ? m.sourceIds : undefined;
  const canSubmit = !saving && errorList.length === 0 && pendingRemovals.length === 0 && hasAnyMeasurement(values)
    && (isReview || dirty) && (m.status === 'empty' || m.status === 'review' || m.status === 'confirmed');
  // Quitar TODAS las medidas confirmadas también es válido (si la clienta lo confirmó).
  const canSubmitEmptying = !saving && m.status === 'confirmed' && dirty && !hasAnyMeasurement(values) && errorList.length === 0 && pendingRemovals.length === 0;

  const commit = async () => {
    await m.save(values, { from, confirmedFrom });
  };

  // Personalizador: informa a la pantalla si hay algo que guardar con «Guardar avatar».
  useEffect(() => {
    if (saveMode !== 'parent' || !onPendingChange) return;
    if (m.status !== 'empty' && m.status !== 'review' && m.status !== 'confirmed') { onPendingChange({ state: 'none' }); return; }
    if (errorList.length > 0) { onPendingChange({ state: 'invalid', message: 'Revisa las medidas marcadas antes de guardar.' }); return; }
    if (pendingRemovals.length > 0) { onPendingChange({ state: 'invalid', message: `Confirma si quieres quitar tu medida de ${fieldLabel(pendingRemovals[0])}.` }); return; }
    const wants = isReview ? confirmIntent : dirty;
    if (!wants || (!hasAnyMeasurement(values) && m.status !== 'confirmed')) { onPendingChange({ state: 'none' }); return; }
    onPendingChange({ state: 'ready', summary: summarizeMeasurements(values), commit });
  }, [saveMode, m.status, m.dataKey, draft, confirmIntent, approvedRemovals.join(','), errorList.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const setField = (k: MeasurementField, v: string) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setTouched((t) => ({ ...t, [k]: true }));
    setSavedAt(null);
    setSaveError(null);
    if (isReview && saveMode === 'parent') setConfirmIntent(true);
  };

  const pickRecord = (r: LegacyMeasurementRecord) => {
    setSelectedId(r.id);
    setDraft(toDraft(r.values));
    setBaseline(r.values);
    setTouched({});
    setSavedAt(null);
    dirtyRef.current = false;
  };

  const submit = async () => {
    if (!(canSubmit || canSubmitEmptying)) return;
    setSaving(true);
    setSaveError(null);
    try {
      reloadAfterSaveRef.current = true;
      await commit();
      setSavedAt(Date.now());
      dirtyRef.current = false;
      setApprovedRemovals([]);
      onSaved?.();
    } catch (e) {
      reloadAfterSaveRef.current = false;
      console.warn('Medidas: no se pudieron guardar', e);
      setSaveError(e instanceof Error && /sesión/.test(e.message) ? e.message : 'No se pudieron guardar tus medidas. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------- estados sin formulario
  if (m.status === 'signed-out') {
    return <div data-testid="mf-root" data-status="signed-out" className="text-xs text-gray-500">Inicia sesión para registrar tus medidas.</div>;
  }
  if (m.status === 'loading') {
    return (
      <div data-testid="mf-root" data-status="loading" className="flex items-center gap-2 text-xs text-gray-500 py-3" role="status">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando tus medidas…
      </div>
    );
  }
  if (m.status === 'error') {
    return (
      <div data-testid="mf-root" data-status="error" className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2" role="alert">
        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-px" />
        <div className="space-y-1.5">
          <p>{m.message}</p>
          <button type="button" onClick={m.retry} className="font-semibold underline cursor-pointer">Reintentar</button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- personalizador plegado
  const summary = summarizeMeasurements(m.status === 'confirmed' ? m.values : values);
  if (compact && !expanded) {
    return (
      <div data-testid="mf-root" data-status={m.status} data-expanded="false" className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-gray-200 bg-[#FAF8F5]">
        <div className="min-w-0 text-xs text-[#102B50]">
          {isReview ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800"><Info className="w-3.5 h-3.5" /> Tienes medidas guardadas por revisar</span>
          ) : m.status === 'empty' ? (
            <span className="text-gray-500">Aún no registras tus medidas.</span>
          ) : (
            <span data-testid="mf-summary" className="font-medium">{summary}</span>
          )}
          {saveMode === 'parent' && (isReview ? confirmIntent : dirty) && (
            <span className="block text-[11px] text-emerald-700 mt-0.5">Se guardarán al pulsar «Guardar avatar».</span>
          )}
        </div>
        <button type="button" data-testid="mf-expand" onClick={() => setExpanded(true)} className="min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-lg border border-[#102B50]/30 text-xs font-semibold text-[#102B50] hover:bg-white cursor-pointer">
          {isReview ? 'Revisar' : m.status === 'empty' ? 'Registrar' : 'Editar'}
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------- formulario
  const inputCls = (bad: boolean) =>
    `w-full min-w-0 ${compact ? 'text-base lg:text-xs px-3 py-2.5 lg:px-2.5 lg:py-1.5' : 'text-base sm:text-sm px-3 py-2.5'} rounded-lg border ${bad ? 'border-red-400 bg-red-50/40' : 'border-[#E9E9EC] bg-[#FAF8F5]'} font-mono text-[#102B50] focus:outline-none focus:ring-2 focus:ring-[#102B50]/20`;
  const sizeOptions = [...PREFERRED_SIZE_OPTIONS, ...(values.preferredSize && !PREFERRED_SIZE_OPTIONS.includes(values.preferredSize) ? [values.preferredSize] : [])];

  return (
    <div data-testid="mf-root" data-status={m.status} data-kind={isReview ? m.kind : ''} className="space-y-4">
      {/* Avisos de la transición */}
      {isReview && m.kind === 'single' && selected && (
        <Notice testId="mf-notice-single">
          Encontramos medidas guardadas en una versión anterior de MIRIZ ({selected.originLabel}, {fmtDate(selected.updatedAtMs)}). Revísalas y confírmalas para usarlas en el probador.
          {selected.doubtful.length > 0 && ' Las marcadas con «¿Es tu medida?» coinciden con los valores de ejemplo del formulario anterior: si son correctas, consérvalas.'}
        </Notice>
      )}
      {isReview && m.kind === 'example' && selected && (
        <Notice testId="mf-notice-example">
          Estas medidas vienen de una versión anterior de MIRIZ ({selected.originLabel}). Coinciden con los valores de ejemplo que mostraba el formulario anterior, así que podrían ser tuyas o no. Revísalas: si son correctas, confírmalas; si no, cámbialas.
        </Notice>
      )}
      {isReview && m.kind === 'conflict' && (
        <div className="space-y-2.5">
          <Notice testId="mf-notice-conflict">
            Encontramos {records.length} registros distintos de tus medidas. Elige el que quieras usar y corrige lo que haga falta. No los usaremos en el probador hasta que confirmes.
            {records.some((r) => r.doubtful.length > 0) && ' Las marcadas con «¿Es tu medida?» coinciden con los valores de ejemplo del formulario anterior: si son correctas, consérvalas.'}
          </Notice>
          <div className={`grid gap-2.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {records.map((r) => {
              const active = r.id === selected?.id;
              return (
                <div key={r.id} data-testid={`mf-record-${r.id}`} data-active={active ? 'true' : 'false'} className={`p-3 rounded-xl border text-xs ${active ? 'border-[#102B50] bg-[#DCE7F4]/30' : 'border-[#E9E9EC] bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="font-semibold text-[#102B50]">{r.originLabel}</span>
                    {r.id === m.mostRecentId && <span className="px-1.5 py-0.5 rounded bg-[#F5DCE5] text-[#102B50] text-[10px] font-semibold">Más reciente</span>}
                  </div>
                  <div className="text-[11px] text-gray-500 mb-2">Guardado: {fmtDate(r.updatedAtMs)}</div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                    {FIELD_KEYS.map((k) => {
                      const v = r.values[k];
                      const differs = records.some((o) => o.values[k] !== v);
                      return (
                        <React.Fragment key={k}>
                          <dt className="text-gray-500">{k === 'preferredSize' ? 'Talla' : MEASUREMENT_FIELDS.find((f) => f.key === k)!.short}</dt>
                          <dd className={`text-right font-mono ${differs ? 'font-bold text-[#102B50]' : 'text-gray-700'}`}>{v === undefined ? '—' : k === 'preferredSize' ? v : `${v} cm`}</dd>
                        </React.Fragment>
                      );
                    })}
                  </dl>
                  <button type="button" data-testid={`mf-use-${r.id}`} disabled={active} onClick={() => pickRecord(r)}
                    className="mt-2.5 w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#102B50]/30 text-xs font-semibold text-[#102B50] hover:bg-white disabled:opacity-60 disabled:cursor-default cursor-pointer">
                    {active ? 'En el formulario' : 'Usar este registro'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {isReview && m.incomplete && (
        <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-2">
          No pudimos revisar las medidas guardadas en tus avatares.
          <button type="button" onClick={m.retry} className="inline-flex items-center gap-1 font-semibold text-[#102B50] underline cursor-pointer"><RotateCcw className="w-3 h-3" />Reintentar</button>
        </div>
      )}
      {m.status === 'empty' && (
        <p className="text-xs text-gray-500">Aún no registras tus medidas. Puedes guardar solo las que tengas a mano y completarlas después.</p>
      )}
      {m.status === 'confirmed' && (
        <p data-testid="mf-updated" className="text-[11px] text-gray-500">Actualizadas el {fmtDate(m.updatedAtMs).replace(/\.?$/, '.')}</p>
      )}

      {/* Campos */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
        {MEASUREMENT_FIELDS.map((f) => {
          const err = errors[f.key];
          const isDoubt = !!selected && !touched[f.key] && selected.doubtful.includes(f.key) && draft[f.key] !== '';
          const removal = removals.includes(f.key);
          const id = `mf-${f.key}`;
          return (
            <div key={f.key} className="min-w-0">
              <label htmlFor={id} className="text-[11px] font-semibold text-[#102B50] block mb-1">
                {f.label} <span className="font-normal text-gray-400">(cm){!f.main ? ' · opcional' : ''}</span>
              </label>
              <input
                id={id}
                data-testid={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Sin registrar"
                value={draft[f.key]}
                onChange={(e) => setField(f.key, e.target.value)}
                onFocus={onFieldFocus}
                aria-invalid={!!err}
                aria-describedby={`${id}-msg`}
                className={inputCls(!!err)}
              />
              <div id={`${id}-msg`} className="min-h-0">
                {err && <p data-testid={`mf-err-${f.key}`} className="text-[11px] text-red-700 mt-1 leading-snug">{err}</p>}
                {!err && isDoubt && (
                  <p data-testid={`mf-doubt-${f.key}`} className="text-[11px] text-amber-800 mt-1 leading-snug">¿Es tu medida? Revísala.</p>
                )}
                {removal && (
                  <RemovalNotice
                    field={f.key}
                    label={fieldLabel(f.key)}
                    approved={approvedRemovals.includes(f.key)}
                    onApprove={() => setApprovedRemovals((a) => [...a, f.key])}
                    onUndo={() => { setField(f.key, String(confirmedValues[f.key])); setApprovedRemovals((a) => a.filter((x) => x !== f.key)); }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Talla habitual (opcional) */}
      <div>
        <div className="text-[11px] font-semibold text-[#102B50] mb-1">Talla habitual <span className="font-normal text-gray-400">· opcional, solo orientativa</span></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Talla habitual">
          {sizeOptions.map((sz) => {
            const on = values.preferredSize === sz;
            return (
              <button key={sz} type="button" data-testid={`mf-size-${sz}`} aria-pressed={on}
                onClick={() => setField('preferredSize', on ? '' : sz)}
                className={`min-w-[48px] min-h-[44px] lg:min-h-[36px] px-3 py-1 text-sm lg:text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${on ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-[#FAF8F5] text-gray-700 border-[#E9E9EC] hover:bg-gray-100'}`}>
                {sz}
              </button>
            );
          })}
        </div>
        {!!selected && !touched.preferredSize && selected.doubtful.includes('preferredSize') && values.preferredSize && (
          <p data-testid="mf-doubt-preferredSize" className="text-[11px] text-amber-800 mt-1">¿Es tu talla habitual? Revísala.</p>
        )}
        {removals.includes('preferredSize') && (
          <RemovalNotice field="preferredSize" label="talla habitual" approved={approvedRemovals.includes('preferredSize')}
            onApprove={() => setApprovedRemovals((a) => [...a, 'preferredSize'])}
            onUndo={() => { setField('preferredSize', String(confirmedValues.preferredSize)); setApprovedRemovals((a) => a.filter((x) => x !== 'preferredSize')); }} />
        )}
      </div>

      {/* Avance y ayuda */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
        <span data-testid="mf-progress">{mainCount} de {MAIN_MEASUREMENT_KEYS.length} medidas principales</span>
        <button type="button" onClick={() => setShowHelp((s) => !s)} aria-expanded={showHelp} className="inline-flex items-center gap-1 font-semibold text-[#102B50] cursor-pointer">
          ¿Cómo medir? <ChevronDown className={`w-3 h-3 transition-transform ${showHelp ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {showHelp && (
        <ul className="text-[11px] text-gray-600 space-y-1 p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC]">
          {MEASUREMENT_FIELDS.map((f) => <li key={f.key}><strong className="text-[#102B50]">{f.label}:</strong> {f.help}</li>)}
          <li className="text-gray-500">Usa una cinta métrica flexible, sin apretar. Puedes usar decimales, por ejemplo 88,5.</li>
        </ul>
      )}

      {/* Guardado */}
      {saveMode === 'button' ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 pt-1">
          <button type="button" data-testid="mf-save" onClick={submit} disabled={!(canSubmit || canSubmitEmptying)} aria-busy={saving}
            className="min-h-[44px] px-5 py-2.5 bg-[#102B50] text-[#FAF8F5] rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-[#1D4375] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-2">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {saving ? 'Guardando…' : isReview ? 'Confirmar medidas' : m.status === 'confirmed' ? 'Guardar cambios' : 'Guardar medidas'}
          </button>
          <div className="text-[11px]" aria-live="polite">
            {savedAt && !dirty && <span data-testid="mf-saved" className="inline-flex items-center gap-1 text-emerald-700 font-semibold"><CheckCircle2 className="w-3.5 h-3.5" />Medidas guardadas · {fmtTime(savedAt)}</span>}
            {dirty && !saving && m.status === 'confirmed' && <span data-testid="mf-unsaved" className="text-amber-800">Tienes cambios sin guardar.</span>}
            {isReview && <span className="text-gray-500">Se usarán en el probador cuando las confirmes.</span>}
            {saveError && <span data-testid="mf-save-error" className="block text-red-700">{saveError}</span>}
          </div>
        </div>
      ) : (
        isReview && (
          <label className="flex items-start gap-2 p-3 rounded-xl border border-[#102B50]/20 bg-white text-xs text-[#102B50] cursor-pointer">
            <input type="checkbox" data-testid="mf-confirm-intent" checked={confirmIntent} onChange={(e) => setConfirmIntent(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#102B50]" />
            <span>Confirmar estas medidas al pulsar «Guardar avatar». <span className="text-gray-500">Así se usarán en el probador.</span></span>
          </label>
        )
      )}

      {compact && (
        <button type="button" onClick={() => setExpanded(false)} className="text-[11px] font-semibold text-gray-500 underline cursor-pointer">Ocultar medidas</button>
      )}
    </div>
  );
};

const Notice: React.FC<{ testId: string; children: React.ReactNode }> = ({ testId, children }) => (
  <div data-testid={testId} className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-start gap-2 leading-relaxed">
    <Info className="w-4 h-4 flex-shrink-0 mt-px" />
    <p>{children}</p>
  </div>
);

const RemovalNotice: React.FC<{ field: MeasurementField; label: string; approved: boolean; onApprove: () => void; onUndo: () => void }> = ({ field, label, approved, onApprove, onUndo }) => (
  <div data-testid={`mf-removal-${field}`} data-approved={approved ? 'true' : 'false'} className="mt-1 text-[11px] leading-snug text-[#102B50]">
    {approved ? (
      <span>Se quitará tu {label} al guardar. <button type="button" onClick={onUndo} className="font-semibold underline cursor-pointer">Deshacer</button></span>
    ) : (
      <span>
        ¿Quitar tu {label}?{' '}
        <button type="button" data-testid={`mf-remove-${field}`} onClick={onApprove} className="font-semibold underline cursor-pointer">Sí, quitar</button>{' · '}
        <button type="button" data-testid={`mf-undo-${field}`} onClick={onUndo} className="font-semibold underline cursor-pointer">Deshacer</button>
      </span>
    )}
  </div>
);
