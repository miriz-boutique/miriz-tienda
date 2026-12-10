import React, { useEffect, useRef } from 'react';
import { CalendarClock, CheckCircle2, ClipboardList, Mail, RotateCcw, X } from 'lucide-react';
import {
  PROBLEM_POLICY_TEXT,
  RETURN_POLICY_TEXT,
  RETURN_WINDOW_DAYS,
  SERVICE_WINDOW_DAYS
} from '../../config/postSale';

interface ReturnPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReturnPolicyModal: React.FC<ReturnPolicyModalProps> = ({ isOpen, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#102B50]/50 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="return-policy-title"
        data-testid="return-policy-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl border border-[#E9E9EC] shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[#E9E9EC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h2 id="return-policy-title" className="font-editorial text-2xl font-semibold text-[#102B50]">
                Política de cambios y devoluciones
              </h2>
              <p className="text-xs text-gray-500">
                Información clara sobre plazos, condiciones, solicitud y canales de atención MIRIZ
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar política de cambios y devoluciones"
            className="p-1.5 rounded-lg text-gray-400 hover:text-[#102B50] hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-4 text-xs text-[#102B50]/85 leading-relaxed">
          {/* 1. Plazo de cambios */}
          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[#102B50] text-sm">
              <CalendarClock className="w-4 h-4 text-[#102B50]" />
              <span>Plazo de cambios y devoluciones</span>
            </div>
            <p>
              <strong>Cambios o devoluciones ordinarias:</strong> hasta <strong>{RETURN_WINDOW_DAYS} días calendario</strong> contados desde la fecha de entrega de tu pedido.
            </p>
            <p className="text-gray-600">
              <strong>Fallas, daños o error en el pedido:</strong> te recomendamos reportarlo dentro de los <strong>{SERVICE_WINDOW_DAYS} días calendario</strong> posteriores a la entrega (también puedes registrarlo después para su evaluación).
            </p>
          </div>

          {/* 2. Condiciones */}
          <div className="p-4 rounded-xl bg-white border border-[#E9E9EC] space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#102B50] text-sm">
              <CheckCircle2 className="w-4 h-4 text-[#102B50]" />
              <span>Condiciones de las prendas y accesorios</span>
            </div>
            <p>{RETURN_POLICY_TEXT}</p>
            <ul className="list-disc pl-5 space-y-1 text-gray-600">
              <li>La prenda no debe haber sido lavada, usada, planchada ni alterada.</li>
              <li>Los cambios de talla o color están sujetos a disponibilidad de stock vigente al momento de la revisión.</li>
              <li>En bisutería (aretes, collares, pulseras) y accesorios para el cabello, por higiene solo proceden cambios o reposiciones ante defecto de fábrica o error de envío.</li>
            </ul>
          </div>

          {/* 3. Cómo solicitarlo */}
          <div className="p-4 rounded-xl bg-white border border-[#E9E9EC] space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#102B50] text-sm">
              <ClipboardList className="w-4 h-4 text-[#102B50]" />
              <span>¿Cómo solicitar un cambio o devolución?</span>
            </div>
            <ol className="list-decimal pl-5 space-y-1.5 text-gray-700">
              <li>
                Ingresa a <strong>Mi cuenta › Mis pedidos</strong> y ubica el pedido en estado <strong>Entregado</strong>.
              </li>
              <li>
                Selecciona la opción de cambio, devolución o reporte de problema, elige el motivo y la solución que prefieras (cambio de talla/color, reposición o reembolso).
              </li>
              <li>
                Nuestro equipo evaluará tu solicitud y coordinará contigo el recojo o entrega correspondiente.
              </li>
            </ol>
            <p className="text-[11px] text-gray-500 pt-1">{PROBLEM_POLICY_TEXT}</p>
          </div>

          {/* 4. Contacto */}
          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[#102B50] text-sm">
              <Mail className="w-4 h-4 text-[#102B50]" />
              <span>Contacto de atención posventa</span>
            </div>
            <p>
              <strong>Correo de atención:</strong>{' '}
              <a href="mailto:hola@miriz.pe" className="text-[#102B50] underline font-medium">
                hola@miriz.pe
              </a>
            </p>
            <p className="text-gray-600">
              <strong>Horario de atención:</strong> Lunes a sábado de 9:00 a. m. a 6:00 p. m. (Perú).
            </p>
            <p className="text-gray-500">
              También puedes revisar el estado de tus solicitudes en <strong>Mi cuenta › Soporte y devoluciones</strong>.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E9E9EC] bg-white rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
