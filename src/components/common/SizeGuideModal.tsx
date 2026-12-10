import React, { useEffect, useRef } from 'react';
import { Ruler, X } from 'lucide-react';
import type { ClothingSize, ProductMeasurements } from '../../types/index';

interface SizeGuideRow {
  size: ClothingSize;
  peruRef: string;
  bustCm: string;
  waistCm: string;
  hipCm: string;
  shoulderCm: string;
}

const STANDARD_SIZE_GUIDE: SizeGuideRow[] = [
  { size: 'XS', peruRef: '34', bustCm: '80 – 84', waistCm: '60 – 64', hipCm: '86 – 90', shoulderCm: '34' },
  { size: 'S', peruRef: '36', bustCm: '85 – 89', waistCm: '65 – 69', hipCm: '91 – 95', shoulderCm: '35 – 36' },
  { size: 'M', peruRef: '38', bustCm: '90 – 95', waistCm: '70 – 75', hipCm: '96 – 101', shoulderCm: '37 – 38' },
  { size: 'L', peruRef: '40', bustCm: '96 – 102', waistCm: '76 – 82', hipCm: '102 – 108', shoulderCm: '39 – 40' },
  { size: 'XL', peruRef: '42', bustCm: '104 – 110', waistCm: '84 – 90', hipCm: '110 – 116', shoulderCm: '41 – 42' }
];

interface SizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName?: string;
  selectedSize?: ClothingSize;
  productMeasurements?: ProductMeasurements;
}

export const SizeGuideModal: React.FC<SizeGuideModalProps> = ({
  isOpen,
  onClose,
  productName,
  selectedSize,
  productMeasurements
}) => {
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

  const hasCustomRows = Boolean(
    productMeasurements &&
      productMeasurements.measurementsBySize &&
      productMeasurements.measurementsBySize.length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#102B50]/50 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="size-guide-title"
        data-testid="size-guide-modal"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full p-6 space-y-5 border border-[#E9E9EC] shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-start gap-3 border-b border-[#E9E9EC] pb-3">
          <div>
            <h3
              id="size-guide-title"
              className="font-editorial text-2xl font-semibold text-[#102B50] flex items-center gap-2"
            >
              <Ruler className="w-5 h-5 text-[#102B50]" />
              <span>{hasCustomRows ? 'Tabla de medidas de la prenda' : 'Guía de tallas MIRIZ'}</span>
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {productName
                ? `${productName} · Medidas orientativas en centímetros (cm)`
                : 'Tabla referencial de medidas por talla (XS, S, M, L, XL) en centímetros (cm)'}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de tallas"
            className="p-1.5 rounded-lg text-gray-400 hover:text-[#102B50] hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasCustomRows && productMeasurements ? (
          <div className="space-y-4">
            <div className="p-3 bg-[#FAF8F5] rounded-lg text-xs space-y-1 border border-[#E9E9EC]">
              <div>
                <strong>Criterio de medida: </strong>
                {productMeasurements.measurementMethod === 'plano'
                  ? 'Medida en plano (ancho de la prenda extendida) en cm.'
                  : 'Contorno completo de la prenda en cm.'}
              </div>
              <div>
                <strong>Tejido: </strong>
                {productMeasurements.fabricType}
              </div>
              {productMeasurements.fitReview?.status === 'validado' ? (
                <div>
                  <strong>Calce y elasticidad: </strong>
                  {productMeasurements.fitType ? `Calce ${productMeasurements.fitType}` : 'Calce sin definir'}
                  {' · '}
                  {productMeasurements.stretchLevel
                    ? `Elasticidad ${productMeasurements.stretchLevel}`
                    : 'Elasticidad sin definir'}
                </div>
              ) : (
                <div>
                  <strong>Calce y elasticidad: </strong>Pendientes de verificación.
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#102B50] border-b border-[#E9E9EC]">
                    <th className="p-2.5 font-semibold">Talla</th>
                    <th className="p-2.5 font-semibold">Busto (cm)</th>
                    <th className="p-2.5 font-semibold">Cintura (cm)</th>
                    <th className="p-2.5 font-semibold">Cadera (cm)</th>
                    <th className="p-2.5 font-semibold">Hombro (cm)</th>
                    <th className="p-2.5 font-semibold">Largo (cm)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9EC]">
                  {productMeasurements.measurementsBySize.map((row) => (
                    <tr
                      key={row.size}
                      className={selectedSize === row.size ? 'bg-[#F5DCE5]/30 font-bold' : ''}
                    >
                      <td className="p-2.5 font-mono text-[#102B50]">{row.size}</td>
                      <td className="p-2.5 font-mono">{row.bustCm ?? '—'}</td>
                      <td className="p-2.5 font-mono">{row.waistCm ?? '—'}</td>
                      <td className="p-2.5 font-mono">{row.hipCm ?? '—'}</td>
                      <td className="p-2.5 font-mono">{row.shoulderCm ?? '—'}</td>
                      <td className="p-2.5 font-mono">{row.totalLengthCm ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-gray-500 italic">
              * Estas cifras corresponden a las medidas registradas de la prenda. Comprueba la tabla antes de elegir tu talla.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-[#E9E9EC]">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#102B50] border-b border-[#E9E9EC]">
                    <th className="p-3 font-semibold">Talla</th>
                    <th className="p-3 font-semibold">Equiv.</th>
                    <th className="p-3 font-semibold">Busto (cm)</th>
                    <th className="p-3 font-semibold">Cintura (cm)</th>
                    <th className="p-3 font-semibold">Cadera (cm)</th>
                    <th className="p-3 font-semibold">Hombro (cm)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9EC]">
                  {STANDARD_SIZE_GUIDE.map((row) => (
                    <tr
                      key={row.size}
                      className={
                        selectedSize === row.size
                          ? 'bg-[#F5DCE5]/35 font-semibold text-[#102B50]'
                          : 'bg-white text-gray-700'
                      }
                    >
                      <td className="p-3 font-mono font-bold text-[#102B50]">{row.size}</td>
                      <td className="p-3 font-mono text-gray-500">{row.peruRef}</td>
                      <td className="p-3 font-mono">{row.bustCm}</td>
                      <td className="p-3 font-mono">{row.waistCm}</td>
                      <td className="p-3 font-mono">{row.hipCm}</td>
                      <td className="p-3 font-mono">{row.shoulderCm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3.5 bg-[#FAF8F5] rounded-xl border border-[#E9E9EC] text-xs space-y-1.5 text-gray-600">
              <div className="font-semibold text-[#102B50]">¿Cómo tomar tus medidas?</div>
              <ul className="space-y-1">
                <li>
                  <strong className="text-[#102B50]">Busto:</strong> rodea con cinta métrica la parte más llena del pecho en línea horizontal, sin apretar.
                </li>
                <li>
                  <strong className="text-[#102B50]">Cintura:</strong> mide el contorno por la zona más estrecha del torso, ligeramente sobre el ombligo.
                </li>
                <li>
                  <strong className="text-[#102B50]">Cadera:</strong> rodea la parte más ancha de la cadera con los pies juntos.
                </li>
              </ul>
            </div>

            <p className="text-[11px] text-gray-500 italic">
              * Medidas corporales referenciales en centímetros (cm). Si te encuentras entre dos tallas, te sugerimos elegir la mayor para un calce más cómodo.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};
