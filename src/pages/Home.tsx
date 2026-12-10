import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, Heart, Box, ShieldCheck, Star, CheckCircle2, ZoomIn, ShoppingBag } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { MainCategory } from '../types';
import { fetchPublishedReviews, summarizeReviews } from '../services/reviewService';
import { PhotoLightbox } from '../components/common/PhotoLightbox';
import { ReviewCommentDisplay } from '../components/reviews/ReviewCommentDisplay';
import type { ProductReview } from '../types/postSale';

export const Home: React.FC = () => {
  const { navigateTo } = useNavigation();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number; title: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPublishedReviews()
      .then((list) => {
        if (!cancelled) setReviews(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReviewsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const reviewSummary = useMemo(() => summarizeReviews(reviews), [reviews]);

  const handleCategoryClick = (category: MainCategory) => {
    navigateTo('colecciones', { category, subcategory: null });
  };

  return (
    <div className="space-y-20 pb-20">
      
      {/* 1. Hero Principal */}
      <section className="relative overflow-hidden bg-[#FAF8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            
            {/* Left Column: Brand Statement & Actions */}
            <div className="lg:col-span-6 space-y-6 lg:pr-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#102B50]/70">
                <span className="w-6 h-[1px] bg-[#102B50]/40" />
                <span>Boutique de moda femenina</span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#102B50] font-semibold leading-[1.1] tracking-tight">
                Tu estilo,<br />
                <span className="italic font-normal text-[#102B50]/90">en tus manos.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#102B50]/80 leading-relaxed max-w-lg">
                Descubre prendas y accesorios femeninos para diferentes estilos, ocasiones y temporadas. Explora nuestras colecciones y prueba las prendas compatibles en nuestro probador virtual 3D.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => navigateTo('colecciones')}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-all shadow-sm cursor-pointer group"
                >
                  <span>Explorar colecciones</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>

                <button
                  onClick={() => navigateTo('probador')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white text-[#102B50] border border-[#102B50]/20 text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#FAF8F5] hover:border-[#102B50] transition-all cursor-pointer"
                >
                  <span>Conocer el probador 3D</span>
                </button>
              </div>

              {/* Quality micro callout */}
              <div className="pt-4 border-t border-[#E9E9EC] flex items-center gap-6 text-xs text-[#102B50]/70">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#102B50]" />
                  Básicos y prendas de temporada
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#102B50]" />
                  Guía de tallas orientativa
                </span>
              </div>
            </div>

            {/* Right Column: Editorial Hero Image */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-2xl overflow-hidden aspect-[4/3] bg-[#EDE0D7] shadow-lg border border-[#E9E9EC]">
                <img
                  src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/hero-realista.jpg"
                  alt="Moda femenina MIRIZ"
                  className="w-full h-full object-cover object-[center_top] transform hover:scale-102 transition-transform duration-700"
                  referrerPolicy="no-referrer"
                />
                
                {/* Floating pill badge */}
                <div className="absolute bottom-4 right-4 bg-[#FAF8F5]/90 backdrop-blur-md px-4 py-2 rounded-lg border border-white/40 shadow-sm text-xs font-editorial italic text-[#102B50]">
                  Tu estilo, en tus manos ♡
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 2. Nuestras Colecciones */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50]">
              Nuestras colecciones
            </h2>
            <p className="text-sm text-[#102B50]/70 mt-1">
              Básicos versátiles, prendas de temporada y accesorios para cada ocasión.
            </p>
          </div>
          <button
            onClick={() => navigateTo('colecciones')}
            className="text-xs font-semibold uppercase tracking-wider text-[#102B50] hover:text-[#1D4375] flex items-center gap-1 cursor-pointer"
          >
            <span>Ver todo el catálogo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          
          {/* Card 1: Prendas */}
          <div
            onClick={() => handleCategoryClick('Prendas')}
            className="group cursor-pointer rounded-xl bg-white border border-[#E9E9EC] overflow-hidden hover:shadow-md transition-all flex flex-col"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[#EDE0D7]">
              <img
                src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/coleccion-prendas.jpg"
                alt="Prendas MIRIZ"
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-[#102B50]/5 group-hover:bg-transparent transition-colors" />
            </div>
            <div className="p-5 flex items-center justify-between flex-1">
              <div>
                <h3 className="font-editorial text-2xl font-semibold text-[#102B50] group-hover:text-[#1D4375]">
                  Prendas
                </h3>
                <p className="text-xs text-[#102B50]/60 mt-0.5">Polos, tops y prendas de temporada</p>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] group-hover:bg-[#102B50] group-hover:text-white transition-colors">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Card 2: Bolsos */}
          <div
            onClick={() => navigateTo('colecciones', { category: 'Accesorios', subcategory: 'Bolsos' })}
            className="group cursor-pointer rounded-xl bg-white border border-[#E9E9EC] overflow-hidden hover:shadow-md transition-all flex flex-col"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[#EDE0D7]">
              <img
                src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/coleccion-bolsos.jpg"
                alt="Bolsos MIRIZ"
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-[#102B50]/5 group-hover:bg-transparent transition-colors" />
            </div>
            <div className="p-5 flex items-center justify-between flex-1">
              <div>
                <h3 className="font-editorial text-2xl font-semibold text-[#102B50] group-hover:text-[#1D4375]">
                  Bolsos
                </h3>
                <p className="text-xs text-[#102B50]/60 mt-0.5">Media luna, baguette y diseños esenciales</p>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] group-hover:bg-[#102B50] group-hover:text-white transition-colors">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Card 3: Aretes y accesorios */}
          <div
            onClick={() => navigateTo('colecciones', { category: 'Accesorios', subcategory: null })}
            className="group cursor-pointer rounded-xl bg-white border border-[#E9E9EC] overflow-hidden hover:shadow-md transition-all flex flex-col"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[#EDE0D7]">
              <img
                src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/coleccion-aretes.jpg"
                alt="Aretes y accesorios MIRIZ"
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-[#102B50]/5 group-hover:bg-transparent transition-colors" />
            </div>
            <div className="p-5 flex items-center justify-between flex-1">
              <div>
                <h3 className="font-editorial text-2xl font-semibold text-[#102B50] group-hover:text-[#1D4375]">
                  Aretes y accesorios
                </h3>
                <p className="text-xs text-[#102B50]/60 mt-0.5">Aretes, pinzas y detalles para tu look</p>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] group-hover:bg-[#102B50] group-hover:text-white transition-colors">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* 3. Nuestra Propuesta */}
      <section className="bg-white py-16 border-y border-[#E9E9EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
              Valores MIRIZ
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50] mt-1">
              Nuestra propuesta
            </h2>
            <p className="text-sm text-[#102B50]/70 mt-2">
              Moda femenina moderna: básicos versátiles, prendas de temporada y accesorios para combinar a tu manera.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="p-6 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F5DCE5] text-[#102B50] flex items-center justify-center">
                <Box className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                Experiencia digital
              </h3>
              <p className="text-xs text-[#102B50]/70 leading-relaxed">
                Probador virtual 3D con avatar personalizable y comparación orientativa de prendas y tallas.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE7F4] text-[#102B50] flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                Compra fácil
              </h3>
              <p className="text-xs text-[#102B50]/70 leading-relaxed">
                Elige tu prenda, talla y color, y completa tu pedido en pocos pasos con el método de pago que prefieras.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F5DCE5] text-[#102B50] flex items-center justify-center">
                <Heart className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                Estilo femenino
              </h3>
              <p className="text-xs text-[#102B50]/70 leading-relaxed">
                Diseños frescos pensados para acompañarte en tu día a día expresando tu toque personal.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE7F4] text-[#102B50] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                Información clara
              </h3>
              <p className="text-xs text-[#102B50]/70 leading-relaxed">
                Cada ficha muestra materiales, colores, tallas y medidas para que elijas con confianza.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Probador Virtual Teaser */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#102B50] text-[#FAF8F5] p-8 sm:p-12 lg:p-16 relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            <div className="lg:col-span-7 space-y-5">
              <span className="text-xs font-semibold tracking-widest uppercase text-[#F5DCE5]">
                Innovación MIRIZ
              </span>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight">
                Visualiza tu estilo en 3D
              </h2>
              <p className="text-sm sm:text-base text-[#DCE7F4]/80 leading-relaxed max-w-xl">
                Conoce nuestro probador virtual y descubre cómo previsualizar prendas compatibles sobre un avatar interactivo. Configura tu vista y compara de forma orientativa las medidas de cada prenda con las tuyas.
              </p>
              
              <div className="pt-2">
                <button
                  onClick={() => navigateTo('probador')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#FAF8F5] text-[#102B50] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-white transition-all shadow cursor-pointer group"
                >
                  <span>Conocer el probador 3D</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="w-full max-w-sm bg-white/10 backdrop-blur-md rounded-xl p-5 border border-white/20 text-center space-y-4">
                <div className="aspect-[4/3] rounded-lg bg-[#EDE0D7] overflow-hidden flex items-center justify-center border border-white/10">
                  <img
                    src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/banner-3d-realista.jpg"
                    alt="Previsualización de probador 3D"
                    className="w-full h-full object-cover object-[center_top]"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-left text-xs space-y-1">
                  <div className="font-semibold text-white">Probador Virtual 3D</div>
                  <div className="text-white/70">Malla 3D para polos y tops · Medidas referenciales por talla</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Lo que dicen nuestras clientas (Reseñas reales en vivo desde Firestore) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50]">
              Lo que dicen nuestras clientas
            </h2>
            <p className="text-sm text-[#102B50]/70 mt-1">
              Experiencias y opiniones verificadas de compras entregadas.
            </p>
            {reviewsLoaded && reviewSummary.count > 0 && (
              <div className="flex items-center gap-2 mt-2 text-xs text-[#102B50]" data-testid="home-reviews-summary">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${n <= Math.round(reviewSummary.average) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`}
                    />
                  ))}
                </div>
                <span className="font-mono font-bold tabular-nums">{reviewSummary.average.toFixed(1)}</span>
                <span className="text-gray-500">
                  ({reviewSummary.count} {reviewSummary.count === 1 ? 'reseña verificada' : 'reseñas verificadas'})
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => navigateTo('resenas')}
            className="text-xs font-semibold uppercase tracking-wider text-[#102B50] hover:text-[#1D4375] flex items-center gap-1 cursor-pointer"
          >
            <span>Ver sección de reseñas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {!reviewsLoaded ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-44 rounded-2xl border border-[#E9E9EC] bg-white animate-pulse" />
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-[#E9E9EC] bg-white p-12 text-center max-w-2xl mx-auto space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center mx-auto text-[#102B50]/60">
              <Star className="w-6 h-6 stroke-1" />
            </div>
            <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
              Pronto podrás ver las reseñas de nuestras clientas
            </h3>
            <p className="text-xs sm:text-sm text-[#102B50]/70 leading-relaxed max-w-md mx-auto">
              Estamos preparando este espacio para compartir las valoraciones auténticas de quienes reciben y disfrutan nuestras prendas y accesorios MIRIZ.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" data-testid="home-reviews-grid">
            {reviews.slice(0, 3).map((r) => (
              <article
                key={r.id}
                className="bg-white rounded-2xl border border-[#E9E9EC] p-6 flex flex-col justify-between space-y-4 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5" aria-label={`${r.rating} de 5 estrellas`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${n <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`}
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verificada
                    </span>
                  </div>
                  <ReviewCommentDisplay
                    comment={r.comment}
                    textClassName="text-sm text-[#102B50]/85 leading-relaxed line-clamp-4 whitespace-pre-wrap"
                  />
                  {r.photos && r.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {r.photos.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightbox({ photos: r.photos!, index: idx, title: `${r.productName} · ${r.authorName}` })}
                          className="group relative w-16 h-16 rounded-xl overflow-hidden border border-[#E9E9EC] bg-[#FAF8F5] cursor-pointer hover:border-[#102B50]/50 transition-colors"
                          aria-label={`Ver foto ${idx + 1} de ${r.authorName}`}
                        >
                          <img src={src} alt={`Foto ${idx + 1} de ${r.authorName}`} className="w-full h-full object-cover" />
                          <span className="absolute inset-0 bg-[#102B50]/0 group-hover:bg-[#102B50]/20 flex items-center justify-center transition-colors">
                            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 drop-shadow" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-gray-100 space-y-1">
                  <div className="text-sm font-semibold text-[#102B50]">{r.authorName}</div>
                  <button
                    type="button"
                    onClick={() => navigateTo('producto', { productId: r.productId })}
                    className="text-left text-xs text-gray-500 hover:text-[#102B50] hover:underline cursor-pointer block truncate w-full"
                  >
                    {r.productName}{r.colorName ? ` · ${r.colorName}` : ''}{r.size ? ` · Talla ${r.size}` : ''}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {lightbox && (
        <PhotoLightbox
          photos={lightbox.photos}
          initialIndex={lightbox.index}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}

    </div>
  );
};
