/**
 * MIRIZ C1.3.1 · Campos de los formularios de pago.
 * - DemoField: campo de texto con estados (vacío · formato · no aceptado · válido).
 * - CodeBoxes: código en casillas (un solo campo real: se puede escribir, borrar y pegar).
 * - TestDataBox: desplegable discreto «Ver datos de prueba» (cerrado por defecto) con «Copiar» y
 *   «Completar con datos de prueba».
 * Ningún componente guarda ni envía lo escrito; tampoco lo repite en los mensajes.
 */
import React, { useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Copy, ShieldAlert, XCircle } from 'lucide-react';
import { DEMO_DATA_WARNING } from '../../config/commerce';
import { NO_AUTOFILL, copyText, type FieldCheck } from './paymentDemo';

const BORDER: Record<string, string> = {
  idle: 'border-gray-200 focus-within:border-[#102B50]/50',
  empty: 'border-red-300',
  format: 'border-red-300',
  mismatch: 'border-amber-300',
  valid: 'border-emerald-400'
};

export const FieldMessage: React.FC<{ id: string; check: FieldCheck | null; guard?: string | null }> = ({ id, check, guard }) => {
  if (guard) {
    return (
      <p id={id} role="alert" className="mt-1 text-[11px] text-amber-800 flex items-start gap-1" data-field-state="guard">
        <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0 mt-px" /> {guard}
      </p>
    );
  }
  if (!check) return <p id={id} className="sr-only" />;
  const Icon = check.state === 'valid' ? CheckCircle2 : check.state === 'mismatch' ? AlertTriangle : XCircle;
  const color = check.state === 'valid' ? 'text-emerald-700' : check.state === 'mismatch' ? 'text-amber-800' : 'text-red-700';
  return (
    <p id={id} aria-live="polite" className={`mt-1 text-[11px] flex items-start gap-1 ${color}`} data-field-state={check.state}>
      <Icon className="w-3.5 h-3.5 flex-shrink-0 mt-px" /> {check.message}
    </p>
  );
};

interface DemoFieldProps {
  label: string;
  value: string;
  onChange: (raw: string) => void;
  check: FieldCheck;
  /** Mostrar el mensaje aunque no sea válido (tras salir del campo o intentar confirmar). */
  reveal: boolean;
  onBlur?: () => void;
  onFocus?: () => void;
  guard?: string | null;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  testId: string;
  mono?: boolean;
  className?: string;
}

export const DemoField: React.FC<DemoFieldProps> = ({
  label, value, onChange, check, reveal, onBlur, onFocus, guard, placeholder, inputMode, maxLength, testId, mono, className
}) => {
  const id = useId();
  const show = guard || check.state === 'valid' || reveal ? check : null;
  const state = guard ? 'mismatch' : show ? show.state : 'idle';
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1">{label}</label>
      <div className={`relative flex items-center rounded-lg border bg-[#FAF8F5] transition-colors ${BORDER[state]}`}>
        <input
          id={id}
          name={`miriz-demo-${testId}`}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onFocus={onFocus}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-invalid={show ? show.state !== 'valid' : undefined}
          aria-describedby={`${id}-msg`}
          data-testid={testId}
          {...NO_AUTOFILL}
          className={`w-full bg-transparent px-3 py-2.5 text-base sm:text-sm text-[#102B50] placeholder:text-gray-400 focus:outline-none ${mono ? 'font-mono tracking-wider' : ''}`}
        />
        {show?.state === 'valid' && !guard && <CheckCircle2 className="w-4 h-4 text-emerald-600 mr-3 flex-shrink-0" aria-hidden="true" />}
      </div>
      <FieldMessage id={`${id}-msg`} check={show} guard={guard} />
    </div>
  );
};

interface CodeBoxesProps {
  label: string;
  length: number;
  value: string;
  onChange: (raw: string) => void;
  check: FieldCheck;
  reveal: boolean;
  onBlur?: () => void;
  guard?: string | null;
  testId: string;
  autoFocus?: boolean;
}

/** Código en casillas. Por debajo hay UN solo campo: escribir, borrar y pegar funcionan como siempre. */
export const CodeBoxes: React.FC<CodeBoxesProps> = ({ label, length, value, onChange, check, reveal, onBlur, guard, testId, autoFocus }) => {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const show = guard || check.state === 'valid' || reveal ? check : null;
  const state = guard ? 'mismatch' : show ? show.state : 'idle';
  const boxBorder =
    state === 'valid' ? 'border-emerald-400' : state === 'mismatch' ? 'border-amber-300' : state === 'idle' ? 'border-gray-200' : 'border-red-300';
  return (
    <div>
      <label htmlFor={id} className="block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1">{label}</label>
      <div className="relative w-full max-w-[19rem]" onClick={() => ref.current?.focus()}>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} aria-hidden="true">
          {Array.from({ length }, (_, i) => {
            const active = focused && (i === value.length || (i === length - 1 && value.length === length));
            return (
              <span
                key={i}
                className={`h-11 rounded-lg border bg-[#FAF8F5] flex items-center justify-center font-mono text-lg text-[#102B50] transition-colors ${active ? 'border-[#102B50] ring-2 ring-[#102B50]/15' : boxBorder}`}
              >
                {value[i] ?? ''}
              </span>
            );
          })}
        </div>
        <input
          ref={ref}
          id={id}
          name={`miriz-demo-${testId}`}
          type="text"
          inputMode="numeric"
          value={value}
          maxLength={length * 3}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); onBlur?.(); }}
          aria-invalid={show ? show.state !== 'valid' : undefined}
          aria-describedby={`${id}-msg`}
          data-testid={testId}
          {...NO_AUTOFILL}
          className="absolute inset-0 w-full h-full opacity-0 cursor-text text-base"
        />
      </div>
      <FieldMessage id={`${id}-msg`} check={show} guard={guard} />
    </div>
  );
};

export interface TestDatum {
  label: string;
  value: string;
  /** Lo que se copia (si difiere de lo que se muestra). */
  copy?: string;
  /** Texto breve a la derecha (por ejemplo, el resultado de una tarjeta de prueba). */
  note?: string;
  /** Botón «Usar» propio de la fila (por ejemplo, cada tarjeta de prueba). */
  onUse?: () => void;
}

/** Desplegable discreto con los datos de prueba (cerrado por defecto). */
export const TestDataBox: React.FC<{
  items: TestDatum[];
  onUseAll?: () => void;
  useAllLabel?: string;
  summary?: string;
  /** Línea explicativa opcional dentro del desplegable. */
  hint?: string;
  testId?: string;
}> = ({ items, onUseAll, useAllLabel = 'Completar con datos de prueba', summary = 'Ver datos de prueba', hint, testId = 'test-data' }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const keyOf = (d: TestDatum) => `${d.label}|${d.copy ?? d.value}`;
  const doCopy = async (d: TestDatum) => {
    const k = keyOf(d);
    const done = await copyText(d.copy ?? d.value);
    setCopied(done ? k : `!${k}`);
    setTimeout(() => setCopied((c) => (c === k || c === `!${k}` ? null : c)), 1600);
  };
  return (
    <details className="group text-[11px]" data-testid={testId}>
      <summary className="list-none inline-flex items-center gap-1 cursor-pointer text-[#102B50]/80 hover:text-[#102B50] font-medium select-none" data-testid={`${testId}-toggle`}>
        {summary}
        <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-2 rounded-xl border border-[#E9E9EC] bg-[#FAF8F5] p-3 space-y-2">
        {hint && <p className="text-[11px] text-gray-600 leading-relaxed">{hint}</p>}
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {items.map((d) => (
            <li key={keyOf(d)} className="flex items-center justify-between gap-2 bg-white rounded-lg border border-[#E9E9EC] px-2.5 py-1.5 min-w-0">
              <span className="min-w-0">
                <span className="block text-[10px] uppercase tracking-wider text-gray-500 truncate">{d.label}</span>
                <span className="block font-mono text-xs text-[#102B50] truncate">{d.value}</span>
                {d.note && <span className="block text-[10px] text-gray-500 truncate">{d.note}</span>}
              </span>
              <span className="flex-shrink-0 flex items-center gap-0.5">
                {d.onUse && (
                  <button
                    type="button"
                    onClick={d.onUse}
                    className="text-[11px] font-semibold text-[#102B50] px-1.5 py-1 rounded hover:bg-[#FAF8F5] cursor-pointer"
                    data-testid={`${testId}-use-${d.copy ?? d.value}`}
                  >
                    Usar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void doCopy(d)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#102B50] px-1.5 py-1 rounded hover:bg-[#FAF8F5] cursor-pointer"
                  aria-label={`Copiar ${d.label}`}
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied === keyOf(d) ? 'Copiado' : copied === `!${keyOf(d)}` ? 'No se pudo' : 'Copiar'}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0 mt-px" /> {DEMO_DATA_WARNING}
          </p>
          {onUseAll && (
            <button type="button" onClick={onUseAll} className="text-[11px] font-semibold text-[#102B50] underline underline-offset-2 cursor-pointer" data-testid={`${testId}-use`}>
              {useAllLabel}
            </button>
          )}
        </div>
      </div>
    </details>
  );
};

/** Botón de copiar para una fila de datos (transferencia). */
export const CopyButton: React.FC<{ text: string; label: string }> = ({ text, label }) => {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  return (
    <button
      type="button"
      onClick={async () => {
        const done = await copyText(text);
        setState(done ? 'ok' : 'fail');
        setTimeout(() => setState('idle'), 1600);
      }}
      className="flex-shrink-0 inline-flex items-center gap-1 text-[11px] text-[#102B50] px-1.5 py-1 rounded hover:bg-white cursor-pointer"
      aria-label={`Copiar ${label}`}
    >
      <Copy className="w-3.5 h-3.5" /> {state === 'ok' ? 'Copiado' : state === 'fail' ? 'No se pudo' : 'Copiar'}
    </button>
  );
};
