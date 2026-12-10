/**
 * MIRIZ C1.3.1 · Ventanas del pago.
 * - ProcessingDialog: «Verificando…» con contador visual de 3:00.
 * - VerificationDialog: código del banco (solo con la tarjeta de prueba que lo pide); acepta cualquier
 *   código de 6 dígitos.
 * No hay conexión con ningún banco: todo ocurre en esta pantalla y no se guarda nada.
 */
import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, X } from 'lucide-react';
import { DEMO_TEST_DATA, formatSoles } from '../../config/commerce';
import { CodeBoxes } from './DemoFields';
import { checkCode, onlyDigits } from './paymentDemo';

const Shell: React.FC<{ onClose: () => void; labelledBy: string; children: React.ReactNode; testId: string }> = ({ onClose, labelledBy, children, testId }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#102B50]/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby={labelledBy} data-testid={testId}>
      <div className="w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl shadow-xl p-5 sm:p-6 space-y-4 max-h-[100dvh] overflow-y-auto">{children}</div>
    </div>
  );
};

interface ProcessingProps {
  title: string;
  message: string;
  successMessage: string;
  accent: string;
  phase: 'working' | 'success';
  totalCents: number;
  onCancel: () => void;
}

export const ProcessingDialog: React.FC<ProcessingProps> = ({ title, message, successMessage, accent, phase, totalCents, onCancel }) => {
  const [left, setLeft] = useState(180);
  useEffect(() => {
    if (phase !== 'working') return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [phase]);
  const pct = left / 180;
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <Shell onClose={phase === 'working' ? onCancel : () => undefined} labelledBy="demo-processing-title" testId="demo-processing">
      <div className="flex items-start justify-between gap-3">
        <h3 id="demo-processing-title" className="font-editorial text-xl font-semibold text-[#102B50]">{title}</h3>
        {phase === 'working' && (
          <button type="button" onClick={onCancel} className="p-1.5 rounded-lg text-gray-400 hover:text-[#102B50] cursor-pointer" aria-label="Cancelar">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
      <div className="flex flex-col items-center gap-3 py-2" aria-live="polite">
        {phase === 'working' ? (
          <div className="relative w-24 h-24">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="40" cy="40" r={R} fill="none" stroke="#E9E9EC" strokeWidth="6" />
              <circle cx="40" cy="40" r={R} fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono text-sm text-[#102B50]">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </span>
          </div>
        ) : (
          <span className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </span>
        )}
        <p className="text-sm text-[#102B50] text-center flex items-center gap-2" data-testid="demo-processing-status">
          {phase === 'working' && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
          {phase === 'working' ? message : successMessage}
        </p>
        <p className="text-xs text-gray-500">Monto: <b className="font-mono text-[#102B50]">{formatSoles(totalCents)}</b></p>
      </div>
      {phase === 'working' && (
        <button type="button" onClick={onCancel} className="w-full py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border border-[#E9E9EC] text-[#102B50] cursor-pointer" data-testid="demo-processing-cancel">
          Cancelar
        </button>
      )}
    </Shell>
  );
};

export const VerificationDialog: React.FC<{ totalCents: number; onVerify: () => void; onCancel: () => void }> = ({ totalCents, onVerify, onCancel }) => {
  const LENGTH = 6;
  const [code, setCode] = useState('');
  const [tried, setTried] = useState(false);
  const check = checkCode(code, LENGTH, 'código de verificación');
  const submit = () => {
    setTried(true);
    if (check.state !== 'valid') return;
    setCode('');
    onVerify();
  };
  return (
    <Shell onClose={onCancel} labelledBy="demo-verification-title" testId="demo-verification">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-[#102B50] text-white flex items-center justify-center flex-shrink-0"><KeyRound className="w-4 h-4" /></span>
          <div>
            <h3 id="demo-verification-title" className="font-editorial text-xl font-semibold text-[#102B50]">Verificación de tu banco</h3>
          </div>
        </div>
        <button type="button" onClick={onCancel} className="p-1.5 rounded-lg text-gray-400 hover:text-[#102B50] cursor-pointer" aria-label="Cancelar">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-xs text-gray-700 leading-relaxed">
        Ingresa el código de verificación de 6 dígitos para continuar con tu compra de <b className="font-mono">{formatSoles(totalCents)}</b>.
      </p>
      <CodeBoxes
        label="Código de verificación"
        length={LENGTH}
        value={code}
        onChange={(raw) => setCode(onlyDigits(raw).slice(0, LENGTH))}
        check={check}
        reveal={tried}
        testId="verification-code"
        autoFocus
      />
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setCode(DEMO_TEST_DATA.bankVerificationCode)}
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#102B50]/25 bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:bg-[#102B50] hover:text-white transition-colors cursor-pointer"
          data-testid="test-data-verification-use"
        >
          Completar con datos de prueba
        </button>
      </div>
      <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border border-[#E9E9EC] text-[#102B50] cursor-pointer">Cancelar</button>
        <button type="button" onClick={submit} className="px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider bg-[#102B50] text-white cursor-pointer" data-testid="verification-submit">Verificar</button>
      </div>
    </Shell>
  );
};
