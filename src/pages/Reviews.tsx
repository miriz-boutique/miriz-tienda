import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Star, ShieldCheck, CheckCircle2, RefreshCw, ZoomIn } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useAuth } from '../context/AuthContext';
import { fetchPublishedReviews, summarizeReviews } from '../services/reviewService';
import { describePostSaleError } from '../services/postSaleShared';
import { PhotoLightbox } from '../components/common/PhotoLightbox';
import { AuthModal } from '../components/AuthModal';
import { ReviewCommentDisplay } from '../components/reviews/ReviewCommentDisplay';
import type { ProductReview } from '../types/postSale';

type RatingFilter = 'todas' | '5' | '4' | '3';

const formatReviewDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '';

export const Reviews: React.FC = () => {
  const { navigateTo, showToast } = useNavigation();
  const { user } = useAuth();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<RatingFilter>('todas');
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number; title: string } | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPublishedReviews();
      setReviews(list);
    } catch (e) {
      setError(describePostSaleError(e, 'visitante'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPublishedReviews()
      .then((list) => {
        if (!cancelled) setReviews(list);
      })
      .catch((e) => {
        if (!cancelled) setError(describePostSaleError(e, 'visitante'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => summarizeReviews(reviews), [reviews]);

  const filteredReviews = useMemo(() => {
    if (activeFilter === 'todas') return reviews;
    const stars = Number(activeFilter);
    return reviews.filter((r) => r.rating === stars);
  }, [reviews, activeFilter]);

  const filters: { id: RatingFilter; label: string; count: number }[] = [
    { id: 'todas', label: 'Todas', count: reviews.length },
    { id: '5', label: '5★', count: summary.distribution[4] },
    { id: '4', label: '4★', count: summary.distribution[3] },
    { id: '3', label: '3★', count: summary.distribution[2] }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12" data-testid="reviews-page">
      {/* Header */}
      <div className="border-b border-[#E9E9EC] pb-6 space-y-2">
        <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
          Comunidad MIRIZ
        </span>
        <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50]">
          Reseñas
        </h1>
        <p className="text-sm text-[#102B50]/70 max-w-2xl leading-relaxed">
          En MIRIZ valoramos la honestidad y la calidad de cada prenda entregada. Las opiniones provienen exclusivamente de compras confirmadas y recibidas por nuestras clientas.
        </p>
      </div>

      {/* Policy banner */}
      <div className="bg-white rounded-2xl p-6 border border-[#E9E9EC] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#102B50]">
              Política de Transparencia en Reseñas
            </h3>
            <p className="text-xs text-gray-500">
              Solo se habilitan calificaciones para pedidos registrados como "Entregados" en Mi Cuenta.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              showToast('Inicia sesión para ver tus pedidos');
              setAuthOpen(true);
              return;
            }
            navigateTo('mi-cuenta', { accountSection: 'pedidos' });
          }}
          className="text-xs font-semibold uppercase tracking-wider text-[#102B50] hover:underline cursor-pointer flex-shrink-0"
        >
          Consultar mis pedidos
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-6" aria-busy="true">
          <div className="h-32 rounded-2xl border border-[#E9E9EC] bg-white animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-48 rounded-2xl border border-[#E9E9EC] bg-white animate-pulse" />
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center max-w-xl mx-auto space-y-3">
          <p className="text-sm font-semibold text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#102B50] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer hover:bg-[#1D4375]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reintentar
          </button>
        </div>
      )}

      {/* Real Empty State (only when Firestore truly has 0 published reviews) */}
      {!loading && !error && reviews.length === 0 && (
        <div className="rounded-2xl border border-[#E9E9EC] bg-white p-12 sm:p-16 text-center max-w-2xl mx-auto space-y-5" data-testid="reviews-empty">
          <div className="w-14 h-14 rounded-full bg-[#F5DCE5]/40 flex items-center justify-center mx-auto text-[#102B50]">
            <Star className="w-7 h-7 stroke-1" />
          </div>

          <h2 className="font-editorial text-3xl font-semibold text-[#102B50]">
            Aún no hay reseñas registradas
          </h2>

          <p className="text-sm text-[#102B50]/75 leading-relaxed max-w-md mx-auto">
            Estamos recopilando las primeras valoraciones de compras entregadas. Si ya recibiste tu pedido, podrás dejar tu opinión directamente desde la sección <strong>Mis Pedidos</strong> en tu cuenta.
          </p>

          <div className="pt-2 flex justify-center gap-4">
            <button
              type="button"
              onClick={() => navigateTo('colecciones')}
              className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
            >
              Explorar catálogo
            </button>
          </div>
        </div>
      )}

      {/* Live Published Reviews */}
      {!loading && !error && reviews.length > 0 && (
        <div className="space-y-8" data-testid="reviews-live">
          {/* Summary + Filters */}
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-6 sm:p-8 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 flex items-center gap-5">
              <div className="space-y-1">
                <div className="font-editorial text-5xl font-semibold text-[#102B50] tabular-nums leading-none" data-testid="reviews-average">
                  {summary.average.toFixed(1)}
                </div>
                <div className="flex items-center gap-1 pt-1" aria-label={`Promedio ${summary.average} de 5 estrellas`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-4 h-4 ${
                        n <= Math.round(summary.average) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-gray-500 pt-0.5 tabular-nums">
                  Basado en {summary.count} {summary.count === 1 ? 'reseña verificada' : 'reseñas verificadas'}
                </p>
              </div>
            </div>

            {/* Distribution bars */}
            <div className="lg:col-span-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution[star - 1];
                const pct = summary.count ? Math.round((count / summary.count) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-8 font-mono text-[#102B50] font-semibold tabular-nums">{star}★</span>
                    <div className="flex-1 h-2 bg-[#FAF8F5] rounded-full overflow-hidden border border-[#E9E9EC]">
                      <div className="h-full bg-[#102B50] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono text-gray-500 tabular-nums">{count}</span>
                  </div>
                );
              })}
            </div>

            {/* Rating Filters */}
            <div className="lg:col-span-4 flex flex-col sm:items-end gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#102B50]/60">
                Filtrar por calificación
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar reseñas por estrellas">
                {filters.map((f) => {
                  const active = activeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveFilter(f.id)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#102B50] text-white border-[#102B50]'
                          : 'bg-[#FAF8F5] text-[#102B50] border-[#E9E9EC] hover:border-[#102B50]/40'
                      }`}
                      data-testid={`reviews-filter-${f.id}`}
                    >
                      {f.label} <span className="opacity-70 font-mono">({f.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Review Cards */}
          {filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-[#E9E9EC] bg-white p-10 text-center space-y-3">
              <p className="text-sm text-[#102B50]">
                Aún no hay reseñas publicadas con {activeFilter} estrellas.
              </p>
              <button
                type="button"
                onClick={() => setActiveFilter('todas')}
                className="px-4 py-2 rounded-lg bg-[#102B50] text-white text-xs font-semibold cursor-pointer"
              >
                Ver todas las reseñas
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="reviews-grid">
              {filteredReviews.map((r) => (
                <article
                  key={r.id}
                  className="bg-white rounded-2xl border border-[#E9E9EC] p-6 flex flex-col justify-between space-y-5 shadow-xs"
                  data-testid="review-card"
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
                      <span className="text-[11px] font-mono text-gray-400 tabular-nums">
                        {formatReviewDate(r.updatedAt || r.createdAt)}
                      </span>
                    </div>

                    <ReviewCommentDisplay comment={r.comment} />

                    {r.photos && r.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1" data-testid={`review-photos-${r.id}`}>
                        {r.photos.map((src, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightbox({ photos: r.photos!, index: idx, title: `${r.productName} · ${r.authorName}` })}
                            className="group relative w-18 h-18 rounded-xl overflow-hidden border border-[#E9E9EC] bg-[#FAF8F5] cursor-pointer hover:border-[#102B50]/50 transition-colors"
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

                  <div className="pt-4 border-t border-gray-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#102B50]">{r.authorName}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Compra verificada
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('producto', { productId: r.productId })}
                      className="text-left text-xs text-gray-600 hover:text-[#102B50] hover:underline cursor-pointer block"
                    >
                      {r.productName}
                      {(r.colorName || r.size) && (
                        <span className="text-gray-400">
                          {' '}· {[r.colorName, r.size ? `Talla ${r.size}` : ''].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* How it works 3-step guide */}
      <div className="pt-6 border-t border-[#E9E9EC]">
        <h3 className="font-editorial text-2xl font-semibold text-[#102B50] mb-6 text-center">
          ¿Cómo funciona nuestro sistema de reseñas?
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-2">
            <span className="font-mono text-xs text-[#102B50]/60">01</span>
            <h4 className="font-editorial text-lg font-semibold text-[#102B50]">
              Compra confirmada
            </h4>
            <p className="text-xs text-gray-500 leading-relaxed">
              Eliges tu prenda o accesorio con la talla y color de tu preferencia a través de la tienda web.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-2">
            <span className="font-mono text-xs text-[#102B50]/60">02</span>
            <h4 className="font-editorial text-lg font-semibold text-[#102B50]">
              Recepción del pedido
            </h4>
            <p className="text-xs text-gray-500 leading-relaxed">
              Una vez que tu paquete llega a destino y se marca como entregado, se habilita la opción de reseña.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white border border-[#E9E9EC] space-y-2">
            <span className="font-mono text-xs text-[#102B50]/60">03</span>
            <h4 className="font-editorial text-lg font-semibold text-[#102B50]">
              Opinión verificada
            </h4>
            <p className="text-xs text-gray-500 leading-relaxed">
              Compartes tu experiencia sobre tela, acabados y ajuste para ayudar a otras clientas.
            </p>
          </div>
        </div>
      </div>

      {lightbox && (
        <PhotoLightbox
          photos={lightbox.photos}
          initialIndex={lightbox.index}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        message="Inicia sesión para ver tus pedidos"
        onSuccess={() => {
          setAuthOpen(false);
          navigateTo('mi-cuenta', { accountSection: 'pedidos' });
        }}
      />
    </div>
  );
};
