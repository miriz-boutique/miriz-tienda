import React from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useFavorites } from '../context/FavoritesContext';
import { useCart } from '../context/CartContext';
import { useNavigation } from '../context/NavigationContext';

export const FavoritesPage: React.FC = () => {
  const { favorites, toggleFavorite } = useFavorites();
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { navigateTo, showToast } = useNavigation();
  const { products } = useCatalog(); // MIRIZ v8: catálogo de Firestore (o respaldo)

  const favoriteProducts = products.filter((p) =>
    favorites.includes(p.id)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="border-b border-[#E9E9EC] pb-6">
        <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50]">
          Mis Favoritos
        </h1>
        <p className="text-sm text-[#102B50]/70 mt-1">
          {favoriteProducts.length}{' '}
          {favoriteProducts.length === 1 ? 'artículo guardado' : 'artículos guardados'}{' '}
          en tu lista de deseos.
        </p>
      </div>

      {favoriteProducts.length === 0 ? (
        <div className="rounded-2xl border border-[#E9E9EC] bg-white p-16 text-center max-w-xl mx-auto space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#F5DCE5]/40 flex items-center justify-center mx-auto text-[#102B50]">
            <Heart className="w-8 h-8 opacity-60" />
          </div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
            Aún no has guardado favoritos
          </h2>
          <p className="text-xs text-[#102B50]/70 max-w-sm mx-auto">
            Haz clic en el corazón de cualquier prenda o accesorio para tenerlo a mano cuando decidas tu compra.
          </p>
          <button
            onClick={() => navigateTo('colecciones')}
            className="mt-2 px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors"
          >
            Explorar colecciones
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {favoriteProducts.map((product) => (
            <div
              key={product.id}
              className="bg-white rounded-xl border border-[#E9E9EC] overflow-hidden flex flex-col justify-between hover:shadow-sm transition-all"
            >
              <div>
                <div className="relative aspect-[4/3] bg-white border-b border-[#E9E9EC]/60">
                  <img
                    src={product.images[0]}
                    alt={product.name}
                    className="w-full h-full object-contain p-3"
                    referrerPolicy="no-referrer"
                  />
                  <button
                    onClick={async () => {
                      const res = await toggleFavorite(product.id);
                      if (!res.success) {
                        showToast(res.error || 'No se pudo eliminar de favoritos.');
                      } else {
                        showToast('Eliminado de tus favoritos.');
                      }
                    }}
                    className="absolute top-2.5 right-2.5 p-1.5 bg-white/90 rounded-full text-red-500 hover:text-red-700 transition-colors cursor-pointer"
                    title="Quitar de favoritos"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    {product.category} · {product.subcategory}
                  </div>
                  <h3
                    onClick={() => navigateTo('producto', { productId: product.id })}
                    className="font-editorial text-lg font-semibold text-[#102B50] hover:text-[#1D4375] cursor-pointer truncate"
                  >
                    {product.name}
                  </h3>
                  <div className="font-mono text-sm font-semibold text-[#102B50]">
                    S/ {product.basePrice.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="p-4 pt-0 space-y-2">
                <button
                  onClick={() => {
                    addToCart(product, product.colors[0], product.sizes[0], 1);
                    showToast('Agregado al carrito', {
                      actionLabel: 'Ver carrito',
                      onAction: () => setIsCartDrawerOpen(true)
                    });
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Agregar al carrito</span>
                </button>
                <button
                  onClick={() => navigateTo('producto', { productId: product.id })}
                  className="w-full py-1.5 text-xs text-center text-[#102B50] hover:underline"
                >
                  Ver detalles
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
