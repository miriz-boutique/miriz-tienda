import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface PhotoLightboxProps {
  photos: string[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  photos,
  initialIndex = 0,
  title = 'Foto de clienta',
  onClose
}) => {
  const [index, setIndex] = useState(() => Math.max(0, Math.min(initialIndex, photos.length - 1)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (photos.length > 1 && e.key === 'ArrowLeft') setIndex((i) => (i - 1 + photos.length) % photos.length);
      if (photos.length > 1 && e.key === 'ArrowRight') setIndex((i) => (i + 1) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photos.length, onClose]);

  if (!photos.length) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#102B50]/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      data-testid="photo-lightbox"
    >
      <div
        className="relative max-w-3xl w-full bg-white rounded-2xl border border-[#E9E9EC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E9E9EC]">
          <span className="text-xs font-semibold text-[#102B50] truncate pr-4">
            {title}
            {photos.length > 1 && <span className="ml-2 font-mono text-gray-400">{index + 1} / {photos.length}</span>}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar imagen"
            className="p-1.5 rounded-lg text-gray-500 hover:text-[#102B50] hover:bg-[#FAF8F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative bg-[#FAF8F5] flex items-center justify-center min-h-[260px] max-h-[75vh]">
          <img
            src={photos[index]}
            alt={`${title} (${index + 1} de ${photos.length})`}
            className="max-h-[75vh] w-auto max-w-full object-contain"
          />

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
                aria-label="Foto anterior"
                className="absolute left-3 p-2 rounded-full bg-white/90 text-[#102B50] shadow hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % photos.length)}
                aria-label="Siguiente foto"
                className="absolute right-3 p-2 rounded-full bg-white/90 text-[#102B50] shadow hover:bg-white cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
