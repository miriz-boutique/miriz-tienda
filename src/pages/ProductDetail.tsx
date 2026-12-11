import React, { useState, useMemo, useEffect } from 'react';
import { 
  Heart, 
  ShoppingBag, 
  Sparkles, 
  Box, 
  Ruler, 
  Truck, 
  RotateCcw, 
  Check, 
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Plus,
  Minus,
  Star,
  CheckCircle2,
  ZoomIn,
  UserCheck
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { ClothingSize, Product } from '../types/index';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { useNavigation } from '../context/NavigationContext';
import { imagesForColor } from '../config/productMedia'; // MIRIZ catálogo etapa 1: fotos por color
import { canTryOnInStore } from '../config/garment3DAssets'; // MIRIZ catálogo etapa 1: probador solo con GLB validado
import { fetchPublishedReviews, summarizeReviews } from '../services/reviewService';
import { PhotoLightbox } from '../components/common/PhotoLightbox';
import { SizeGuideModal } from '../components/common/SizeGuideModal';
import { ReviewCommentDisplay } from '../components/reviews/ReviewCommentDisplay';
import type { ProductReview } from '../types/postSale';

// ---------------------------------------------------------------------------
// MIRIZ C1.1 · Variantes reales de color y talla
// La ficha solo deja comprar combinaciones que EXISTEN en `product.variants`.
// ---------------------------------------------------------------------------
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Variante exacta de un color y una talla (o undefined si esa combinación no existe). */
const findVariant = (product: Product, colorName: string, size: string) =>
  product.variants.find((v) => sameText(v.colorName, colorName) && v.size === size);

const colorHasVariants = (product: Product, colorName: string) =>
  product.variants.some((v) => sameText(v.colorName, colorName));

const colorHasStock = (product: Product, colorName: string) =>
  product.variants.some((v) => sameText(v.colorName, colorName) && v.stock > 0);

/** Primera talla del color con existencias; si todas están agotadas, la primera que exista. */
const firstSizeFor = (product: Product, colorName: string, fallback: ClothingSize): ClothingSize =>
  product.sizes.find((sz) => (findVariant(product, colorName, sz)?.stock ?? 0) > 0) ||
  product.sizes.find((sz) => findVariant(product, colorName, sz)) ||
  fallback;

/** Selección inicial válida: primer color con existencias (o el preferido) y su primera talla con existencias. */
const defaultSelection = (product: Product, preferColorName?: string) => {
  const ordered = preferColorName
    ? [...product.colors].sort((a, b) => Number(sameText(b.name, preferColorName)) - Number(sameText(a.name, preferColorName)))
    : product.colors;
  const color =
    ordered.find((c) => colorHasStock(product, c.name)) ||
    ordered.find((c) => colorHasVariants(product, c.name)) ||
    product.colors[0];
  return { color, size: firstSizeFor(product, color.name, product.sizes[0]) };
};

// MIRIZ v8: el producto sale del catálogo (Firestore o respaldo). Si ya no está publicado
// (por ejemplo, pasó a borrador), se muestra un aviso en lugar de otro producto.
export const ProductDetail: React.FC = () => {
  const { selectedProductId, navigateTo } = useNavigation();
  const { products, getProduct } = useCatalog();
  const product = selectedProductId ? getProduct(selectedProductId) : products[0];

  if (!product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#102B50]">Este producto ya no está disponible</h1>
        <p className="text-sm text-gray-600">Puede que se haya retirado del catálogo. Te invitamos a ver nuestras colecciones.</p>
        <button
          type="button"
          onClick={() => navigateTo('colecciones')}
          className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
        >
          Ver colecciones
        </button>
      </div>
    );
  }
  return <ProductDetailContent key={product.id} product={product} />;
};

const ProductDetailContent: React.FC<{ product: Product }> = ({ product }) => {
  const { navigateTo, showToast } = useNavigation();
  const { products } = useCatalog();
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();

  // Gallery state
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  // Variant selections
  // MIRIZ C1.1: la selección inicial es siempre una combinación que EXISTE en el inventario
  // (primer color con existencias y su primera talla con existencias).
  const [selectedColor, setSelectedColor] = useState(() => defaultSelection(product).color);
  const [selectedSize, setSelectedSize] = useState<ClothingSize>(() => defaultSelection(product).size);
  const [quantity, setQuantity] = useState(1);
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number; title: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setReviewsLoading(true);
    fetchPublishedReviews(product.id)
      .then((list) => {
        if (!cancelled) setProductReviews(list);
      })
      .catch(() => {
        if (!cancelled) setProductReviews([]);
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const reviewSummary = useMemo(() => summarizeReviews(productReviews), [productReviews]);

  // MIRIZ C1.1: si el catálogo se actualiza (Firestore en vivo), se conserva la selección mientras
  // siga siendo válida; si dejó de existir, se elige otra combinación válida.
  React.useEffect(() => {
    const color = product.colors.find((c) => sameText(c.name, selectedColor.name));
    if (!color || !findVariant(product, color.name, selectedSize)) {
      const d = defaultSelection(product, color?.name);
      setSelectedColor(d.color);
      setSelectedSize(d.size);
    } else if (color !== selectedColor) {
      setSelectedColor(color);
    }
    if (selectedImageIndex >= product.images.length) setSelectedImageIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  // MIRIZ catálogo etapa 1: la galería muestra las fotos del COLOR elegido (productMedia.ts); sin
  // configuración, las del producto. Si una foto no carga, se usa la principal del producto.
  const gallery = useMemo(() => imagesForColor(product, selectedColor.name), [product, selectedColor.name]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const safeSrc = (src?: string) => (src && !brokenImages[src] ? src : product.images[0]);
  const markBroken = (src?: string) => {
    if (src && src !== product.images[0]) setBrokenImages((b) => (b[src] ? b : { ...b, [src]: true }));
  };
  React.useEffect(() => {
    setSelectedImageIndex(0); // al cambiar de color se vuelve a la foto principal de ese color
  }, [selectedColor.name]);

  // MIRIZ C1.1: variante EXACTA del color y la talla elegidos (sin reemplazarla por otra).
  const currentVariant = useMemo(
    () => findVariant(product, selectedColor.name, selectedSize),
    [product, selectedColor, selectedSize]
  );

  const availableStock = currentVariant ? Math.max(0, currentVariant.stock) : 0;
  const unitPrice = currentVariant ? currentVariant.price : product.basePrice;
  const canBuy = Boolean(currentVariant) && availableStock > 0;
  const isFav = isFavorite(product.id);
  const showSizes = product.sizes.length > 0 && product.sizes[0] !== 'Única';
  const unavailableColors = product.colors.filter((c) => !colorHasStock(product, c.name));

  // La cantidad nunca supera las existencias de la variante elegida
  React.useEffect(() => {
    setQuantity((q) => Math.max(1, Math.min(q, availableStock || 1)));
  }, [availableStock]);

  const selectColor = (color: { name: string; hex: string }) => {
    if (!colorHasVariants(product, color.name)) return; // color sin ninguna variante
    setSelectedColor(color);
    const current = findVariant(product, color.name, selectedSize);
    if (current && current.stock > 0) return; // la talla actual existe y tiene stock
    setSelectedSize(firstSizeFor(product, color.name, selectedSize));
  };

  const selectSize = (size: ClothingSize) => {
    if (!findVariant(product, selectedColor.name, size)) return; // talla inexistente para el color
    setSelectedSize(size);
  };

  const handleAddToCart = () => {
    if (!canBuy || !currentVariant) return;
    addToCart(product, { name: currentVariant.colorName, hex: currentVariant.colorHex }, currentVariant.size, quantity);
    showToast('Agregado al carrito', {
      actionLabel: 'Ver carrito',
      onAction: () => setIsCartDrawerOpen(true)
    });
  };

  // MIRIZ C1.1: «Comprar ahora» agrega la selección exacta y abre «Finalizar compra».
  const handleBuyNow = () => {
    if (!canBuy || !currentVariant) return;
    addToCart(product, { name: currentVariant.colorName, hex: currentVariant.colorHex }, currentVariant.size, quantity);
    setIsCartDrawerOpen(false);
    navigateTo('checkout');
  };

  const stockBadge = !currentVariant
    ? { text: 'No disponible en esta combinación', cls: 'text-gray-600 bg-gray-100', dot: 'bg-gray-400' }
    : availableStock <= 0
      ? { text: 'Agotado', cls: 'text-red-700 bg-red-50', dot: 'bg-red-600' }
      : { text: `Stock disponible (${availableStock} uds)`, cls: 'text-emerald-700 bg-emerald-50', dot: 'bg-emerald-600' };

  const handleTryIn3D = () => {
    // Preserve product context and route to 3D fitting room
    // MIRIZ v3: el probador recibe también el color y la talla elegidos aquí
    navigateTo('probador', {
      productId: product.id,
      colorName: selectedColor?.name,
      size: selectedSize
    });
  };

  const handleToggleFav = async () => {
    const res = await toggleFavorite(product.id);
    if (!res.success) {
      showToast(res.error || 'No se pudo actualizar tus favoritos.');
      return;
    }
    if (res.isFavorite) {
      showToast(
        res.isGuest
          ? 'Guardado temporalmente. Inicia sesión para sincronizar.'
          : 'Guardado en tus favoritos.'
      );
    } else {
      showToast('Eliminado de tus favoritos.');
    }
  };

  // Related products
  const relatedProducts = useMemo(() => {
    return products.filter(
      (p) => p.id !== product.id && p.category === product.category
    ).slice(0, 4);
  }, [product, products]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <button onClick={() => navigateTo('inicio')} className="hover:text-[#102B50]">
          Inicio
        </button>
        <span>/</span>
        <button onClick={() => navigateTo('colecciones')} className="hover:text-[#102B50]">
          Colecciones
        </button>
        <span>/</span>
        <button
          onClick={() => navigateTo('colecciones', { category: product.category })}
          className="hover:text-[#102B50]"
        >
          {product.category}
        </button>
        <span>/</span>
        <span className="text-[#102B50] font-medium">{product.name}</span>
      </div>

      {/* Main PDP Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        
        {/* Left Column: Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-[4/3] sm:aspect-[1/1] lg:aspect-[4/3] bg-[#EDE0D7] rounded-2xl overflow-hidden border border-[#E9E9EC] shadow-sm">
            <img
              src={safeSrc(gallery[selectedImageIndex] || gallery[0])}
              onError={() => markBroken(gallery[selectedImageIndex] || gallery[0])}
              alt={`${product.name} · ${selectedColor.name}`}
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />

            {/* Favorite button */}
            <button
              onClick={handleToggleFav}
              className={`absolute top-4 right-4 p-2.5 rounded-full backdrop-blur-md transition-colors cursor-pointer ${
                isFav
                  ? 'bg-[#F5DCE5] text-[#102B50]'
                  : 'bg-white/80 text-gray-700 hover:text-[#102B50]'
              }`}
              title={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
              aria-label="Favorito"
            >
              <Heart className={`w-5 h-5 ${isFav ? 'fill-[#102B50]' : ''}`} />
            </button>
          </div>

          {/* Thumbnails */}
          {gallery.length > 1 && (
            <div className="flex gap-3">
              {gallery.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`w-20 h-20 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    selectedImageIndex === idx
                      ? 'border-[#102B50] ring-2 ring-[#102B50]/20'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={safeSrc(img)}
                    onError={() => markBroken(img)}
                    alt={`Vista ${idx + 1}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Header Info */}
          <div className="space-y-2 border-b border-[#E9E9EC] pb-5">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest font-semibold text-gray-500">
                {product.category} · {product.subcategory}
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full ${stockBadge.cls}`} data-testid="pd-stock">
                <span className={`w-1.5 h-1.5 rounded-full ${stockBadge.dot}`} />
                {stockBadge.text}
              </span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50] leading-tight">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 pt-1">
              <span className="font-mono text-2xl font-bold text-[#102B50]" data-testid="pd-price">
                S/ {unitPrice.toFixed(2)}
              </span>
              <span className="text-xs text-gray-400">Incluye IGV · Envío seguro</span>
            </div>
          </div>

          {/* Description */}
          <p className="text-sm text-[#102B50]/80 leading-relaxed">
            {product.description}
          </p>

          {/* Materials & Details Specs */}
          <div className="bg-[#FAF8F5] p-4 rounded-xl border border-[#E9E9EC] space-y-2.5 text-xs">
            <div>
              <span className="font-semibold text-[#102B50]">Material principal: </span>
              <span className="text-gray-600">{product.mainFabric}</span>
            </div>
            {product.decorativeMaterials.filter((m) => m.trim()).length > 0 && (
              <div>
                <span className="font-semibold text-[#102B50]">Detalles decorativos: </span>
                <span className="text-gray-600">
                  {product.decorativeMaterials.filter((m) => m.trim()).join(' · ')}
                </span>
              </div>
            )}
          </div>

          {/* Color Selector */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#102B50]">
                Color: <strong className="text-gray-600">{selectedColor.name}</strong>
              </span>
            </div>
            <div className="flex items-center gap-3">
              {product.colors.map((color) => {
                // MIRIZ C1.1: sin variantes = no se puede elegir · todas agotadas = se elige pero no se compra
                const exists = colorHasVariants(product, color.name);
                const inStock = colorHasStock(product, color.name);
                const label = !exists ? `${color.name} · no disponible` : !inStock ? `${color.name} · agotado` : color.name;
                return (
                  <button
                    key={color.name}
                    type="button"
                    onClick={() => selectColor(color)}
                    disabled={!exists}
                    className={`relative w-7 h-7 rounded-full border-2 transition-transform overflow-hidden ${
                      exists ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    } ${
                      sameText(selectedColor.name, color.name)
                        ? 'scale-115 border-[#102B50] ring-2 ring-[#102B50]/30'
                        : `border-white ${exists ? 'hover:scale-105' : ''}`
                    }`}
                    style={{ backgroundColor: color.hex }}
                    title={label}
                    aria-label={label}
                    aria-pressed={sameText(selectedColor.name, color.name)}
                    data-color-state={!exists ? 'sin-variante' : !inStock ? 'agotado' : 'disponible'}
                  >
                    {!inStock && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 top-[-2px] h-[calc(100%+4px)] w-[2px] -translate-x-1/2 rotate-45 bg-[#102B50]/70"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {unavailableColors.length > 0 && (
              <p className="text-[11px] text-gray-500">
                Sin existencias por ahora: {unavailableColors.map((c) => c.name).join(', ')}.
              </p>
            )}
          </div>

          {/* Size Selector */}
          {showSizes && (() => {
            const displaySizes: ClothingSize[] = product.sizes.includes('XL') ? product.sizes : [...product.sizes, 'XL'];
            return (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold uppercase tracking-wider text-[#102B50]">
                    Talla seleccionada: <strong>{selectedSize}</strong>
                  </span>
                  <button
                    onClick={() => setShowSizeModal(true)}
                    className="text-xs text-[#102B50] underline hover:text-[#1D4375] flex items-center gap-1 cursor-pointer"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    Guía de medidas
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {displaySizes.map((sz) => {
                    // MIRIZ C1.1: talla sin variante para el color elegido = desactivada; agotada = tachada
                    const v = findVariant(product, selectedColor.name, sz);
                    const soldOut = Boolean(v) && v!.stock <= 0;
                    const label = !v ? `Talla ${sz}: no disponible en ${selectedColor.name}` : soldOut ? `Talla ${sz}: agotada` : `Talla ${sz}`;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => selectSize(sz)}
                        disabled={!v}
                        title={label}
                        aria-label={label}
                        aria-pressed={selectedSize === sz}
                        data-size-state={!v ? 'sin-variante' : soldOut ? 'agotado' : 'disponible'}
                        className={`min-w-12 py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                          !v
                            ? 'bg-[#FAF8F5] text-gray-300 border-[#E9E9EC] line-through cursor-not-allowed'
                            : selectedSize === sz
                              ? `bg-[#102B50] text-[#FAF8F5] border-[#102B50] cursor-pointer ${soldOut ? 'line-through' : ''}`
                              : `bg-white border-[#E9E9EC] hover:border-gray-400 cursor-pointer ${soldOut ? 'text-gray-400 line-through' : 'text-gray-700'}`
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
                {displaySizes.some((sz) => !findVariant(product, selectedColor.name, sz)) && (
                  <p className="text-[11px] text-gray-500">
                    En {selectedColor.name}: tallas {displaySizes.filter((sz) => findVariant(product, selectedColor.name, sz)).join(', ') || '—'}.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Quantity Stepper */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#102B50] block">
              Cantidad
            </span>
            <div className="flex items-center border border-[#E9E9EC] rounded-lg bg-white w-32 justify-between px-2 py-1.5">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={!canBuy || quantity <= 1}
                className="p-1 text-gray-500 hover:text-[#102B50] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Disminuir cantidad"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-sm font-semibold text-[#102B50]" data-testid="pd-qty">
                {quantity}
              </span>
              <button
                onClick={() => setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))}
                disabled={!canBuy || quantity >= availableStock}
                className="p-1 text-gray-500 hover:text-[#102B50] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Aumentar cantidad"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="space-y-3 pt-2">
            <button
              onClick={handleAddToCart}
              disabled={!canBuy}
              className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-all shadow-sm cursor-pointer disabled:bg-gray-300 disabled:text-gray-600 disabled:shadow-none disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{canBuy ? 'Agregar al carrito' : currentVariant ? 'Agotado' : 'No disponible'}</span>
            </button>
            {!canBuy && (
              <p className="text-[11px] text-gray-500 text-center" role="status">
                {currentVariant
                  ? `${selectedColor.name}${showSizes ? ` en talla ${selectedSize}` : ''} está agotado por ahora. Prueba con otra talla o color.`
                  : 'Esta combinación no está a la venta. Elige otro color o talla.'}
              </p>
            )}

            <button
              onClick={handleBuyNow}
              disabled={!canBuy}
              className="w-full py-2.5 bg-white text-[#102B50] border border-[#E9E9EC] text-xs font-medium rounded-lg hover:bg-[#FAF8F5] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Comprar ahora (Checkout directo)
            </button>

            {canTryOnInStore(product) && (
              <button
                type="button"
                onClick={handleTryIn3D}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#FAF8F5] text-[#102B50] border border-[#102B50] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#F5DCE5]/30 transition-all cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#102B50]" />
                <span>Probar en mi avatar 3D</span>
              </button>
            )}
          </div>

          {/* Accordion Info Notes */}
          <div className="border-t border-[#E9E9EC] pt-4 space-y-3 text-xs text-gray-600">
            <div className="flex items-center gap-2 text-gray-700">
              <Truck className="w-4 h-4 text-[#102B50]" />
              <span>Envíos a todo el Perú en 2 a 5 días hábiles</span>
            </div>
            <div className="flex items-center gap-2 text-gray-700">
              <RotateCcw className="w-4 h-4 text-[#102B50]" />
              <span>Políticas claras para cambios y devoluciones</span>
            </div>
          </div>

        </div>
      </div>

      {/* Guía de Medidas Modal */}
      <SizeGuideModal
        isOpen={showSizeModal}
        onClose={() => setShowSizeModal(false)}
        productName={product.name}
        selectedSize={selectedSize}
        productMeasurements={product.measurements}
      />

      {/* Reseñas verificadas del producto */}
      <section className="pt-10 border-t border-[#E9E9EC] space-y-6" data-testid="product-reviews-section">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[#102B50]/60">
              Opiniones verificadas
            </span>
            <h2 className="font-editorial text-3xl font-semibold text-[#102B50]">
              Reseñas de clientas
            </h2>
          </div>

          {reviewSummary.count > 0 && (
            <div className="flex items-center gap-3 bg-white border border-[#E9E9EC] rounded-xl px-4 py-2.5 shadow-xs">
              <span className="font-editorial text-2xl font-semibold text-[#102B50] tabular-nums">
                {reviewSummary.average.toFixed(1)}
              </span>
              <div className="flex items-center gap-0.5" aria-label={`Promedio ${reviewSummary.average} de 5 estrellas`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${n <= Math.round(reviewSummary.average) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`}
                  />
                ))}
              </div>
              <span className="text-xs text-gray-500 tabular-nums">
                ({reviewSummary.count} {reviewSummary.count === 1 ? 'reseña' : 'reseñas'})
              </span>
            </div>
          )}
        </div>

        {reviewsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
            {[1, 2].map((k) => (
              <div key={k} className="h-36 rounded-2xl border border-[#E9E9EC] bg-white animate-pulse" />
            ))}
          </div>
        ) : productReviews.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-6 text-center space-y-2">
            <p className="text-sm text-[#102B50]/75">
              Aún no hay reseñas publicadas para esta prenda.
            </p>
            <p className="text-xs text-gray-500">
              Cuando recibas tu pedido en estado Entregado, podrás calificarla desde Mis pedidos.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {productReviews.map((r) => (
              <article
                key={r.id}
                className="bg-white rounded-2xl border border-[#E9E9EC] p-5 flex flex-col justify-between space-y-4 shadow-xs"
                data-testid="product-review-card"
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
                      {(r.updatedAt || r.createdAt)
                        ? new Date(r.updatedAt || r.createdAt).toLocaleDateString('es-PE', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })
                        : ''}
                    </span>
                  </div>

                  <ReviewCommentDisplay comment={r.comment} />

                  {r.photos && r.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1" data-testid={`pd-review-photos-${r.id}`}>
                      {r.photos.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightbox({ photos: r.photos!, index: idx, title: `${product.name} · ${r.authorName}` })}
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

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#102B50]">{r.authorName}</span>
                    {(r.colorName || r.size) && (
                      <span className="text-gray-400">
                        {' '}· {[r.colorName, r.size ? `Talla ${r.size}` : ''].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium flex-shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verificada
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Sección "También podría gustarte" */}
      {relatedProducts.length > 0 && (
        <section className="pt-10 border-t border-[#E9E9EC] space-y-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-editorial text-3xl font-semibold text-[#102B50]">
              También podría gustarte
            </h2>
            <button
              onClick={() => navigateTo('colecciones')}
              className="text-xs font-semibold uppercase tracking-wider text-[#102B50] hover:underline"
            >
              Ver más artículos
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((rel) => (
              <div
                key={rel.id}
                onClick={() => navigateTo('producto', { productId: rel.id })}
                className="group cursor-pointer bg-white rounded-xl border border-[#E9E9EC] overflow-hidden hover:shadow-sm transition-all"
              >
                <div className="aspect-[4/3] bg-white border-b border-[#E9E9EC]/60 overflow-hidden">
                  <img
                    src={imagesForColor(rel, rel.colors[0]?.name)[0] || rel.images[0]}
                    alt={rel.name}
                    className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-500"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    {rel.category}
                  </div>
                  <h4 className="font-editorial text-lg font-semibold text-[#102B50] group-hover:text-[#1D4375] truncate">
                    {rel.name}
                  </h4>
                  <div className="font-mono text-xs font-semibold text-[#102B50]">
                    S/ {rel.basePrice.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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
