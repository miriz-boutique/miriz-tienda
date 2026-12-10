import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { ComplaintBookForm } from '../components/support/ComplaintBookForm';

export const ComplaintBookPage: React.FC = () => {
  const { navigateTo } = useNavigation();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8" data-testid="complaint-book-page">
      <div className="border-b border-[#E9E9EC] pb-6 space-y-3">
        <button
          type="button"
          onClick={() => navigateTo('inicio')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102B50] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver a la tienda
        </button>
        <div>
          <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
            Atención y Soporte MIRIZ
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50] mt-1">
            Libro de Reclamaciones
          </h1>
          <p className="text-sm text-[#102B50]/75 mt-2 max-w-2xl leading-relaxed">
            Hoja de reclamación virtual referencial para demostración académica. Al completar tu registro recibirás una constancia simulada con código correlativo.
          </p>
        </div>
      </div>

      <ComplaintBookForm />
    </div>
  );
};
