import React, { useState } from 'react';
import { ArrowRight, BookOpen, Check } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { ReturnPolicyModal } from './common/ReturnPolicyModal';
import { SizeGuideModal } from './common/SizeGuideModal';

export const Footer: React.FC = () => {
  const { navigateTo, showToast } = useNavigation();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [showReturnPolicy, setShowReturnPolicy] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (email && email.includes('@')) {
      setSubscribed(true);
      showToast('¡Gracias por suscribirte a las novedades de MIRIZ!');
      setEmail('');
    }
  };

  return (
    <footer className="bg-[#102B50] text-[#FAF8F5] pt-16 pb-12 border-t border-[#102B50]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-14 border-b border-white/10">
          
          {/* Brand & Slogan */}
          <div className="lg:col-span-2 space-y-4">
            <span className="font-editorial text-3xl font-semibold tracking-[0.25em] text-[#FAF8F5] block">
              MIRIZ
            </span>
            <p className="font-editorial italic text-lg text-[#F5DCE5]">
              Tu estilo, en tus manos.
            </p>
            <p className="text-sm text-[#DCE7F4]/80 max-w-sm leading-relaxed">
              Boutique de moda femenina moderna: básicos versátiles, prendas de temporada y accesorios para diferentes estilos y ocasiones, con probador virtual 3D.
            </p>
          </div>

          {/* Explorar */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold tracking-wider uppercase text-[#F5DCE5]">
              Explorar
            </h4>
            <ul className="space-y-2 text-sm text-[#DCE7F4]/80">
              <li>
                <button
                  onClick={() => navigateTo('inicio')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Inicio
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateTo('colecciones')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Colecciones
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateTo('probador')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Probador 3D
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateTo('resenas')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Reseñas
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateTo('sobre-nosotras')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Sobre nosotras
                </button>
              </li>
            </ul>
          </div>

          {/* Ayuda & Guía */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold tracking-wider uppercase text-[#F5DCE5]">
              Ayuda
            </h4>
            <ul className="space-y-2 text-sm text-[#DCE7F4]/80">
              <li>
                <button
                  type="button"
                  onClick={() => setShowReturnPolicy(true)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Cambios y devoluciones
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setShowSizeGuide(true)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Guía de tallas
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateTo('probador')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Orientación del probador 3D
                </button>
              </li>
              <li className="pt-1">
                <button
                  type="button"
                  onClick={() => navigateTo('libro-reclamaciones')}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold text-[#F5DCE5] transition-colors cursor-pointer text-left"
                  data-testid="footer-complaint-book"
                >
                  <BookOpen className="w-4 h-4 flex-shrink-0" />
                  <span>Libro de Reclamaciones (Demo)</span>
                </button>
              </li>
              {/* MIRIZ v7: el acceso al Portal administrativo está en Mi cuenta (solo administradoras) */}
            </ul>
          </div>

          {/* Newsletter */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold tracking-wider uppercase text-[#F5DCE5]">
              Recibe novedades
            </h4>
            <p className="text-xs text-[#DCE7F4]/80 leading-relaxed">
              Sé la primera en conocer nuevas colecciones y prendas de temporada.
            </p>
            {subscribed ? (
              <div className="flex items-center gap-2 text-xs text-[#F5DCE5] bg-white/5 p-2.5 rounded-lg border border-white/10">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>¡Suscripción confirmada!</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="Tu correo electrónico"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-lg px-3.5 py-2 text-xs text-white placeholder:text-[#DCE7F4]/50 focus:outline-none focus:border-[#F5DCE5]"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 top-1.5 p-1 bg-[#F5DCE5] text-[#102B50] rounded hover:bg-white transition-colors"
                    title="Suscribirse"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Bottom copyright & legal */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[#DCE7F4]/60 gap-4">
          <p>© {new Date().getFullYear()} MIRIZ. Todos los derechos reservados.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <span>Perú · Envíos nacionales</span>
          </div>
        </div>
      </div>

      <ReturnPolicyModal
        isOpen={showReturnPolicy}
        onClose={() => setShowReturnPolicy(false)}
      />
      <SizeGuideModal
        isOpen={showSizeGuide}
        onClose={() => setShowSizeGuide(false)}
      />
    </footer>
  );
};
