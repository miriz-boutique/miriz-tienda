// MIRIZ M1.1 · Ventana «Mis medidas» que se abre SOBRE el probador. No navega a otra página: la prenda,
// el color, la talla, la cantidad y el visor 3D siguen intactos debajo.
import React, { useEffect, useRef } from 'react';
import { Ruler, X } from 'lucide-react';
import { BodyMeasurementsForm } from './BodyMeasurementsForm';

interface MeasurementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const MeasurementsModal: React.FC<MeasurementsModalProps> = ({ isOpen, onClose, onSaved }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs animate-fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mm-title"
        data-testid="measurements-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-white shadow-2xl border border-gray-200 rounded-t-2xl sm:rounded-2xl flex flex-col max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh]"
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-[#E9E9EC]">
          <div>
            <h2 id="mm-title" className="font-editorial text-xl font-semibold text-[#102B50] flex items-center gap-2">
              <Ruler className="w-4 h-4" /> Mis medidas
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">Son las mismas de Mi cuenta y del personalizador. Solo tú puedes verlas.</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Cerrar mis medidas" data-testid="measurements-modal-close"
            className="p-2 -mr-2 rounded-lg text-gray-500 hover:bg-gray-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-6 py-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <BodyMeasurementsForm variant="modal" from="probador" onSaved={() => { onSaved?.(); onClose(); }} />
        </div>
      </div>
    </div>
  );
};
