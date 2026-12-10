import React from 'react';
import { Sparkles, Heart, Eye, Truck } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';

export const AboutUs: React.FC = () => {
  const { navigateTo } = useNavigation();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <button onClick={() => navigateTo('inicio')} className="hover:text-[#102B50]">
          Inicio
        </button>
        <span>/</span>
        <span className="text-[#102B50] font-medium">Sobre nosotras</span>
      </div>

      {/* Title Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
          Nuestra identidad
        </span>
        <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#102B50]">
          Sobre nosotras
        </h1>
        <p className="font-editorial italic text-xl text-[#102B50]/80">
          "Tu estilo, en tus manos."
        </p>
      </div>

      {/* Main Editorial Story & Image */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <h2 className="font-editorial text-3xl font-semibold text-[#102B50]">
            Quiénes somos
          </h2>
          <div className="space-y-4 text-sm sm:text-base text-[#102B50]/80 leading-relaxed">
            <p>
              <strong>MIRIZ</strong> es una boutique de moda femenina moderna para mujeres que buscan prendas y accesorios para diferentes estilos, ocasiones y temporadas.
            </p>
            <p>
              Creemos que un buen guardarropa empieza por prendas versátiles: básicos modernos, piezas de temporada y accesorios que se combinan con facilidad. Por eso cuidamos que cada producto tenga información clara y que puedas visualizar las prendas compatibles en nuestro probador virtual 3D.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden border border-[#E9E9EC] shadow-md bg-[#EDE0D7] aspect-[4/3]">
            <img
              src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/sobre-nosotras.jpg"
              alt="Moda femenina MIRIZ"
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      </div>

      {/* Secciones de Probador, Propuesta, Prendas y Envíos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
        
        {/* Probador virtual */}
        <div className="p-8 rounded-2xl bg-white border border-[#E9E9EC] space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#F5DCE5] text-[#102B50] flex items-center justify-center">
            <Eye className="w-5 h-5" />
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
            Probador virtual 3D
          </h3>
          <p className="text-sm text-[#102B50]/75 leading-relaxed">
            Entendemos que comprar moda en línea requiere seguridad. Nuestro probador virtual 3D es una herramienta de <strong>visualización y orientación referencial</strong>, respaldada por tablas de medidas completas de cada prenda para facilitar tu elección de talla de forma informada.
          </p>
        </div>

        {/* Nuestra propuesta */}
        <div className="p-8 rounded-2xl bg-white border border-[#E9E9EC] space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#DCE7F4] text-[#102B50] flex items-center justify-center">
            <Heart className="w-5 h-5" />
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
            Nuestra propuesta
          </h3>
          <p className="text-sm text-[#102B50]/75 leading-relaxed">
            Reunimos básicos versátiles, prendas de temporada y accesorios para acompañarte tanto en el día a día como en momentos especiales.
          </p>
        </div>

        {/* Prendas y accesorios */}
        <div className="p-8 rounded-2xl bg-white border border-[#E9E9EC] space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#F5DCE5] text-[#102B50] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
            Prendas y accesorios
          </h3>
          <p className="text-sm text-[#102B50]/75 leading-relaxed">
            Nuestro catálogo se organiza en tres familias: <strong>Prendas</strong> (polos, tops y prendas de temporada), <strong>Bolsos de tela</strong> y <strong>Bisutería</strong> (collares, gargantillas y pulseras). Cada ficha detalla el material de cada producto.
          </p>
        </div>

        {/* Envíos a todo el Perú */}
        <div className="p-8 rounded-2xl bg-white border border-[#E9E9EC] space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#DCE7F4] text-[#102B50] flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
            Envíos a todo el Perú
          </h3>
          <p className="text-sm text-[#102B50]/75 leading-relaxed">
            Completa tus datos, elige tu tipo de envío y el método de pago que prefieras.
          </p>
        </div>

      </div>

      {/* Valores */}
      <div className="rounded-2xl bg-[#102B50] text-[#FAF8F5] p-8 sm:p-12 space-y-6">
        <h3 className="font-editorial text-3xl font-semibold text-[#FAF8F5] text-center">
          Nuestros valores
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center pt-4">
          <div className="space-y-2">
            <h4 className="font-editorial text-xl font-medium text-[#F5DCE5]">Versatilidad</h4>
            <p className="text-xs text-[#DCE7F4]/80 leading-relaxed">
              Prendas que se adaptan a tu estilo, a la ocasión y a la temporada.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-editorial text-xl font-medium text-[#F5DCE5]">Transparencia</h4>
            <p className="text-xs text-[#DCE7F4]/80 leading-relaxed">
              Información clara sobre materiales, tallas y medidas en centímetros.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-editorial text-xl font-medium text-[#F5DCE5]">Experiencia cercana</h4>
            <p className="text-xs text-[#DCE7F4]/80 leading-relaxed">
              Atención dedicada, políticas claras de compra y herramientas digitales fáciles de usar.
            </p>
          </div>
        </div>

        <div className="text-center pt-4">
          <button
            onClick={() => navigateTo('colecciones')}
            className="px-6 py-3 bg-[#FAF8F5] text-[#102B50] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-white transition-colors"
          >
            Explorar nuestro catálogo
          </button>
        </div>
      </div>

    </div>
  );
};
