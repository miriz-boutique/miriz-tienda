import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Filter, X, Heart, SlidersHorizontal, ArrowUpDown, ShoppingCart, User, Ruler } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { MainCategory, SubCategory, ClothingSize, Product } from '../types/index';
import { useNavigation } from '../context/NavigationContext';
import { canTryOnInStore } from '../config/garment3DAssets'; // MIRIZ catálogo etapa 1
import { imagesForColor } from '../config/productMedia';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { AuthModal } from '../components/AuthModal';

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const findVariant = (product: Product, colorName: string, size: string) =>
  product.variants.find((v) => sameText(v.colorName, colorName) && v.size === size);

const colorHasVariants = (product: Product, colorName: string) =>
  product.variants.some((v) => sameText(v.colorName, colorName));

const colorHasStock = (product: Product, colorName: string) =>
  product.variants.some((v) => sameText(v.colorName, colorName) && v.stock > 0);

const firstSizeFor = (product: Product, colorName: string, fallback: ClothingSize): ClothingSize =>
  product.sizes.find((sz) => (findVariant(product, colorName, sz)?.stock ?? 0) > 0) ||
  product.sizes.find((sz) => findVariant(product, colorName, sz)) ||
  fallback;

const productHasStock = (product: Product) =>
  product.status === 'activo' && product.variants.some((v) => v.stock > 0);

const productRequiresSize = (product: Product) =>
  product.sizes.some((sz) => sz !== 'Única');

export const Collections: React.FC = () => {
  const {
    categoryFilter,
    subcategoryFilter,
    searchQuery,
    setSearchQuery,
    navigateTo,
    showToast
  } = useNavigation();

  const { isFavorite, toggleFavorite } = useFavorites();
  const { products } = useCatalog(); // MIRIZ v8: catálogo de Firestore (o respaldo)
  const { user, loading: authLoading } = useAuth();
  const { addToCart, setIsCartDrawerOpen } = useCart();

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);
  const [quickAddColor, setQuickAddColor] = useState<{ name: string; hex: string } | null>(null);
  const [quickAddSize, setQuickAddSize] = useState<ClothingSize>('M');

  // Filter States
  const [selectedCategory, setSelectedCategory] = useState<MainCategory | 'all'>(
    categoryFilter || 'all'
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<SubCategory | 'all'>(
    subcategoryFilter || 'all'
  );
  const [maxPrice, setMaxPrice] = useState<number>(150);
  const [selectedColor, setSelectedColor] = useState<string | 'all'>('all');
  const [selectedSize, setSelectedSize] = useState<ClothingSize | 'all'>('all');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'recientes' | 'precio-asc' | 'precio-desc' | 'nombre'>('recientes');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState<boolean>(false);
  const [cardColors, setCardColors] = useState<Record<string, string>>({});

  // Sync when navigation provides category or subcategory
  React.useEffect(() => {
    if (categoryFilter) {
      setSelectedCategory(categoryFilter);
      setSelectedSubcategory(subcategoryFilter || 'all');
    } else if (subcategoryFilter) {
      setSelectedSubcategory(subcategoryFilter);
    }
  }, [categoryFilter, subcategoryFilter]);

  // Available unique colors across catalog
  const availableColors = useMemo(() => {
    const fallback = [
      { name: 'Rosa Pastel', hex: '#F5DCE5' },
      { name: 'Blanco Marfil', hex: '#FAF8F5' },
      { name: 'Azul Marino', hex: '#102B50' },
      { name: 'Azul Claro', hex: '#DCE7F4' },
      { name: 'Beige Natural', hex: '#EDE6DD' },
      { name: 'Negro Azabache', hex: '#1C1B1F' },
    ];
    if (!products.length) return fallback;
    const seen = new Map<string, { name: string; hex: string }>();
    products.forEach((p) => {
      p.colors.forEach((c) => {
        const key = c.name.trim().toLowerCase();
        if (key && !seen.has(key)) seen.set(key, c);
      });
    });
    return Array.from(seen.values());
  }, [products]);

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setMaxPrice(150);
    setSelectedColor('all');
    setSelectedSize('all');
    setInStockOnly(false);
    setSearchQuery('');
  };

  // Filter and Sort Logic
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = product.name.toLowerCase().includes(query);
        const matchesDesc = product.description.toLowerCase().includes(query);
        const matchesMaterials = product.decorativeMaterials.some((m) =>
          m.toLowerCase().includes(query)
        );
        const matchesCategory = product.category.toLowerCase().includes(query) ||
          product.subcategory.toLowerCase().includes(query);
        if (!matchesName && !matchesDesc && !matchesMaterials && !matchesCategory) {
          return false;
        }
      }

      // Category
      if (selectedCategory !== 'all' && product.category !== selectedCategory) {
        return false;
      }

      // Subcategory
      if (selectedSubcategory !== 'all' && product.subcategory !== selectedSubcategory) {
        return false;
      }

      // Max price
      if (product.basePrice > maxPrice) {
        return false;
      }

      // Color
      if (selectedColor !== 'all') {
        const hasColor = product.colors.some(
          (c) => c.name.toLowerCase() === selectedColor.toLowerCase()
        );
        if (!hasColor) return false;
      }

      // Size
      if (selectedSize !== 'all') {
        if (!product.sizes.includes(selectedSize)) return false;
      }

      // In stock
      if (inStockOnly && product.status !== 'activo') {
        return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'precio-asc') return a.basePrice - b.basePrice;
      if (sortBy === 'precio-desc') return b.basePrice - a.basePrice;
      if (sortBy === 'nombre') return a.name.localeCompare(b.name);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    selectedCategory,
    selectedSubcategory,
    maxPrice,
    selectedColor,
    selectedSize,
    inStockOnly,
    searchQuery,
    sortBy,
    products
  ]);

  const handleProductClick = (productId: string) => {
    navigateTo('producto', { productId });
  };

  const handleQuickAddClick = (
    e: React.MouseEvent,
    product: Product,
    activeColorName?: string
  ) => {
    e.stopPropagation();
    if (!productHasStock(product)) return;

    const needsSize = productRequiresSize(product);
    const preferredColor =
      (activeColorName && product.colors.find((c) => sameText(c.name, activeColorName))) ||
      product.colors.find((c) => colorHasStock(product, c.name)) ||
      product.colors[0];

    if (!needsSize) {
      const singleSize: ClothingSize = product.sizes[0] || 'Única';
      const directVariant = preferredColor
        ? findVariant(product, preferredColor.name, singleSize) ||
          product.variants.find((v) => sameText(v.colorName, preferredColor.name) && v.stock > 0)
        : product.variants.find((v) => v.stock > 0);

      if (directVariant && directVariant.stock > 0) {
        addToCart(
          product,
          { name: directVariant.colorName, hex: directVariant.colorHex },
          directVariant.size,
          1
        );
        showToast('Agregado al carrito', {
          actionLabel: 'Ver carrito',
          onAction: () => setIsCartDrawerOpen(true)
        });
        return;
      }
    }

    const chosenColor =
      (preferredColor && colorHasStock(product, preferredColor.name) ? preferredColor : null) ||
      product.colors.find((c) => colorHasStock(product, c.name)) ||
      product.colors.find((c) => colorHasVariants(product, c.name)) ||
      product.colors[0];

    const chosenSize = firstSizeFor(
      product,
      chosenColor.name,
      product.sizes[0] || 'M'
    );

    setQuickAddProduct(product);
    setQuickAddColor(chosenColor);
    setQuickAddSize(chosenSize);
  };

  const quickAddVariant = quickAddProduct && quickAddColor
    ? findVariant(quickAddProduct, quickAddColor.name, quickAddSize)
    : undefined;
  const quickAddStock = quickAddVariant ? Math.max(0, quickAddVariant.stock) : 0;
  const quickAddCanBuy = Boolean(quickAddVariant) && quickAddStock > 0;
  const quickAddNeedsSize = quickAddProduct ? productRequiresSize(quickAddProduct) : false;

  const handleConfirmQuickAdd = () => {
    if (!quickAddProduct || !quickAddCanBuy || !quickAddVariant) return;
    addToCart(
      quickAddProduct,
      { name: quickAddVariant.colorName, hex: quickAddVariant.colorHex },
      quickAddVariant.size,
      1
    );
    setQuickAddProduct(null);
    showToast('Agregado al carrito', {
      actionLabel: 'Ver carrito',
      onAction: () => setIsCartDrawerOpen(true)
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Breadcrumb & Header */}
      <div className="border-b border-[#E9E9EC] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <button onClick={() => navigateTo('inicio')} className="hover:text-[#102B50]">
            Inicio
          </button>
          <span>/</span>
          <span className="text-[#102B50] font-medium">Colecciones</span>
          {selectedCategory !== 'all' && (
            <>
              <span>/</span>
              <span className="text-[#102B50] font-medium">{selectedCategory}</span>
            </>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4">
          <div>
            <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50]">
              Colecciones
            </h1>
            <p className="text-sm text-[#102B50]/70 mt-1 max-w-xl">
              Descubre básicos versátiles, prendas de temporada y accesorios para diferentes estilos y ocasiones.
            </p>
          </div>

          {searchQuery && (
            <div className="inline-flex items-center gap-2 bg-[#F5DCE5]/40 text-[#102B50] px-3 py-1.5 rounded-lg text-xs">
              <span>Búsqueda: "{searchQuery}"</span>
              <button
                onClick={() => setSearchQuery('')}
                className="hover:text-red-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {!authLoading && !user && (
        <div className="bg-white border border-[#E9E9EC] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#102B50]/80">
          <span className="flex items-center gap-2">
            <User className="w-3.5 h-3.5 text-[#102B50] shrink-0" />
            <span>Inicia sesión para guardar tus favoritos y conservar tu carrito en cualquier dispositivo.</span>
          </span>
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="px-3 py-1 rounded-md bg-[#FAF8F5] hover:bg-[#102B50] text-[#102B50] hover:text-[#FAF8F5] border border-[#102B50]/20 font-semibold transition-colors cursor-pointer shrink-0"
          >
            Iniciar sesión
          </button>
        </div>
      )}

      {/* Main Section: Filters Sidebar + Products Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        
        {/* Mobile Filter Toggle */}
        <div className="lg:hidden flex items-center justify-between pb-2">
          <button
            onClick={() => setIsMobileFiltersOpen(!isMobileFiltersOpen)}
            className="flex items-center gap-2 px-4 py-2 border border-[#E9E9EC] rounded-lg text-xs font-semibold uppercase tracking-wider text-[#102B50] bg-white"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filtros</span>
          </button>

          <span className="text-xs text-gray-500 font-mono">
            {filteredProducts.length} productos
          </span>
        </div>

        {/* Sidebar Filters Desktop */}
        <aside
          className={`lg:block ${
            isMobileFiltersOpen ? 'block' : 'hidden'
          } bg-white lg:bg-transparent p-6 lg:p-0 rounded-xl border border-[#E9E9EC] lg:border-none shadow-sm lg:shadow-none space-y-6`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E9E9EC]">
            <h3 className="font-editorial text-xl font-semibold text-[#102B50] flex items-center gap-2">
              <Filter className="w-4 h-4" /> Filtros
            </h3>
            <button
              onClick={resetFilters}
              className="text-xs text-[#102B50]/70 hover:text-[#102B50] underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>

          {/* Categorías Principales */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">
              Líneas comerciales
            </label>
            <div className="space-y-1">
              <button
                onClick={() => {
                  setSelectedCategory('all');
                  setSelectedSubcategory('all');
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                  selectedCategory === 'all'
                    ? 'bg-[#102B50] text-white font-medium'
                    : 'text-gray-700 hover:bg-[#FAF8F5]'
                }`}
              >
                <span>Todas</span>
                <span className="font-mono text-[11px]">{products.length}</span>
              </button>

              {products.some((p) => p.category === 'Prendas') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Prendas');
                    setSelectedSubcategory('all');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedCategory === 'Prendas'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Prendas</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.category === 'Prendas').length}
                  </span>
                </button>
              )}

              {products.some((p) => p.category === 'Bolsos de tela') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Bolsos de tela');
                    setSelectedSubcategory('all');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedCategory === 'Bolsos de tela'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Bolsos de tela</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.category === 'Bolsos de tela').length}
                  </span>
                </button>
              )}

              {products.some((p) => p.category === 'Bisutería') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Bisutería');
                    setSelectedSubcategory('all');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedCategory === 'Bisutería'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Bisutería</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.category === 'Bisutería').length}
                  </span>
                </button>
              )}

              {products.some((p) => p.category === 'Accesorios') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Accesorios');
                    setSelectedSubcategory('all');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedCategory === 'Accesorios' && selectedSubcategory === 'all'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Accesorios</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.category === 'Accesorios').length}
                  </span>
                </button>
              )}

              {products.some((p) => p.subcategory === 'Bolsos') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Accesorios');
                    setSelectedSubcategory('Bolsos');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedSubcategory === 'Bolsos'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Bolsos</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.subcategory === 'Bolsos').length}
                  </span>
                </button>
              )}

              {products.some((p) => p.subcategory === 'Aretes') && (
                <button
                  onClick={() => {
                    setSelectedCategory('Accesorios');
                    setSelectedSubcategory('Aretes');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    selectedSubcategory === 'Aretes'
                      ? 'bg-[#102B50] text-white font-medium'
                      : 'text-gray-700 hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>Aretes</span>
                  <span className="font-mono text-[11px]">
                    {products.filter((p) => p.subcategory === 'Aretes').length}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Subcategorías cuando hay categoría seleccionada */}
          {selectedCategory !== 'all' && (
            <div className="space-y-2 pt-2 border-t border-[#E9E9EC]/70">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">
                Tipo de artículo
              </label>
              <div className="space-y-1">
                {selectedCategory === 'Prendas' && (
                  <>
                    <button
                      onClick={() => setSelectedSubcategory('Polos')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Polos' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Polos
                    </button>
                    <button
                      onClick={() => setSelectedSubcategory('Tops')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Tops' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Tops
                    </button>
                    {/* MIRIZ v8: nuevas subcategorías, solo si hay productos publicados en ellas */}
                    {(['Poleras', 'Blusas', 'Chompas', 'Pantalones', 'Faldas', 'Shorts'] as SubCategory[])
                      .filter((sub) => products.some((p) => p.subcategory === sub))
                      .map((sub) => (
                        <button
                          key={sub}
                          onClick={() => setSelectedSubcategory(sub)}
                          className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                            selectedSubcategory === sub ? 'font-bold text-[#102B50]' : 'text-gray-600'
                          }`}
                        >
                          · {sub}
                        </button>
                      ))}
                  </>
                )}

                {selectedCategory === 'Bolsos de tela' && (
                  <>
                    <button
                      onClick={() => setSelectedSubcategory('Pequeños')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Pequeños' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Pequeños
                    </button>
                    <button
                      onClick={() => setSelectedSubcategory('Grandes')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Grandes' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Grandes
                    </button>
                  </>
                )}

                {selectedCategory === 'Bisutería' && (
                  <>
                    <button
                      onClick={() => setSelectedSubcategory('Collares')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Collares' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Collares
                    </button>
                    <button
                      onClick={() => setSelectedSubcategory('Gargantillas')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Gargantillas' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Gargantillas
                    </button>
                    <button
                      onClick={() => setSelectedSubcategory('Pulseras')}
                      className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                        selectedSubcategory === 'Pulseras' ? 'font-bold text-[#102B50]' : 'text-gray-600'
                      }`}
                    >
                      · Pulseras
                    </button>
                    {(['Aretes'] as SubCategory[])
                      .filter((sub) => products.some((p) => p.subcategory === sub))
                      .map((sub) => (
                        <button
                          key={sub}
                          onClick={() => setSelectedSubcategory(sub)}
                          className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                            selectedSubcategory === sub ? 'font-bold text-[#102B50]' : 'text-gray-600'
                          }`}
                        >
                          · {sub}
                        </button>
                      ))}
                  </>
                )}

                {selectedCategory === 'Accesorios' && (
                  <>
                    {(['Bolsos', 'Aretes', 'Pinzas'] as SubCategory[])
                      .filter((sub) => products.some((p) => p.category === 'Accesorios' && p.subcategory === sub))
                      .map((sub) => (
                        <button
                          key={sub}
                          onClick={() => setSelectedSubcategory(sub)}
                          className={`w-full text-left px-2.5 py-1 rounded text-xs ${
                            selectedSubcategory === sub ? 'font-bold text-[#102B50]' : 'text-gray-600'
                          }`}
                        >
                          · {sub}
                        </button>
                      ))}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Rango de Precio */}
          <div className="space-y-2 pt-2 border-t border-[#E9E9EC]/70">
            <div className="flex justify-between items-center text-xs">
              <label className="font-semibold uppercase tracking-wider text-[#102B50]">
                Precio máximo
              </label>
              <span className="font-mono font-medium text-[#102B50]">
                S/ {maxPrice.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="30"
              max="150"
              step="5"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#102B50] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-gray-400 font-mono">
              <span>S/ 30.00</span>
              <span>S/ 150.00</span>
            </div>
          </div>

          {/* Colores */}
          <div className="space-y-2 pt-2 border-t border-[#E9E9EC]/70">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedColor('all')}
                className={`px-2 py-1 text-[11px] rounded border ${
                  selectedColor === 'all'
                    ? 'bg-[#102B50] text-white border-[#102B50]'
                    : 'bg-white text-gray-700 border-gray-200'
                }`}
              >
                Todos
              </button>
              {availableColors.map((col) => (
                <button
                  key={col.name}
                  onClick={() => setSelectedColor(col.name)}
                  title={col.name}
                  className={`w-6 h-6 rounded-full border transition-transform ${
                    selectedColor === col.name
                      ? 'scale-115 ring-2 ring-[#102B50]'
                      : 'border-gray-300 hover:scale-105'
                  }`}
                  style={{ backgroundColor: col.hex }}
                />
              ))}
            </div>
            {selectedColor !== 'all' && (
              <span className="text-xs text-gray-500 block">
                Seleccionado: {selectedColor}
              </span>
            )}
          </div>

          {/* Tallas */}
          <div className="space-y-2 pt-2 border-t border-[#E9E9EC]/70">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">
              Talla de prenda
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'XS', 'S', 'M', 'L', 'XL'] as const).map((sz) => (
                <button
                  key={sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors ${
                    selectedSize === sz
                      ? 'bg-[#102B50] text-white border-[#102B50] font-bold'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {sz === 'all' ? 'Todas' : sz}
                </button>
              ))}
            </div>
          </div>

          {/* Disponibilidad */}
          <div className="space-y-2 pt-2 border-t border-[#E9E9EC]/70">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#102B50] block">
              Disponibilidad
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded accent-[#102B50]"
              />
              <span>Sólo en stock disponible</span>
            </label>
          </div>
        </aside>

        {/* Product Grid Area */}
        <main className="lg:col-span-3 space-y-6">
          
          {/* Top Sort and Results bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-3.5 rounded-xl border border-[#E9E9EC]">
            <span className="text-xs text-gray-600 font-mono">
              Mostrando <strong className="text-[#102B50]">{filteredProducts.length}</strong> artículos
            </span>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
              <span className="text-xs text-gray-500">Ordenar por:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="text-xs bg-transparent border-0 font-medium text-[#102B50] focus:ring-0 cursor-pointer"
              >
                <option value="recientes">Más recientes</option>
                <option value="precio-asc">Menor precio</option>
                <option value="precio-desc">Mayor precio</option>
                <option value="nombre">Nombre (A - Z)</option>
              </select>
            </div>
          </div>

          {/* Empty state */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E9E9EC] p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center mx-auto text-gray-400">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
                No encontramos productos con estos filtros
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Prueba relajando el rango de precios, la selección de color o la búsqueda.
              </p>
              <button
                onClick={resetFilters}
                className="px-5 py-2 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredProducts.map((product) => {
                const fav = isFavorite(product.id);
                const chosenName = cardColors[product.id];
                const activeColorName =
                  chosenName && product.colors.some((c) => c.name === chosenName)
                    ? chosenName
                    : selectedColor !== 'all'
                      ? product.colors.find((c) => c.name.toLowerCase() === selectedColor.toLowerCase())?.name ?? product.colors[0]?.name
                      : product.colors[0]?.name;
                const displayImage =
                  (activeColorName ? imagesForColor(product, activeColorName)[0] : undefined) || product.images[0];
                const inStock = productHasStock(product);
                const requiresSize = productRequiresSize(product);

                return (
                  <div
                    key={product.id}
                    className="group bg-white rounded-xl border border-[#E9E9EC] overflow-hidden hover:shadow-md transition-all flex flex-col"
                  >
                    {/* Image slot */}
                    <div
                      onClick={() => handleProductClick(product.id)}
                      className="relative aspect-[4/3] bg-white border-b border-[#E9E9EC]/60 overflow-hidden cursor-pointer"
                    >
                      <img
                        src={displayImage}
                        alt={activeColorName ? `${product.name} · ${activeColorName}` : product.name}
                        className="w-full h-full object-contain p-3 group-hover:scale-104 transition-transform duration-500"
                        referrerPolicy="no-referrer"
                      />

                      {/* Favorite button */}
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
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
                        }}
                        className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-colors cursor-pointer ${
                          fav
                            ? 'bg-[#F5DCE5] text-[#102B50]'
                            : 'bg-white/80 text-gray-600 hover:text-[#102B50]'
                        }`}
                        title={fav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                        aria-label="Favorito"
                      >
                        <Heart
                          className={`w-4 h-4 ${fav ? 'fill-[#102B50]' : ''}`}
                        />
                      </button>

                      {/* 3D Compatible Badge if applicable */}
                      {canTryOnInStore(product) /* MIRIZ catálogo etapa 1 */ && (
                        <div className="absolute bottom-2.5 left-2.5 bg-[#102B50]/80 backdrop-blur-xs text-white text-[10px] font-medium px-2 py-0.5 rounded">
                          Probador 3D
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        {/* Category */}
                        <div className="text-[11px] uppercase tracking-wider text-gray-500 font-medium">
                          {product.category} · {product.subcategory}
                        </div>

                        {/* Title */}
                        <h3
                          onClick={() => handleProductClick(product.id)}
                          className="font-editorial text-xl font-semibold text-[#102B50] group-hover:text-[#1D4375] cursor-pointer mt-0.5"
                        >
                          {product.name}
                        </h3>

                        {/* Colors swatches interactive */}
                        <div className="flex items-center flex-wrap gap-2 mt-2">
                          {product.colors.map((c) => {
                            const isActive = activeColorName === c.name;
                            const hasStockColor = colorHasStock(product, c.name);
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardColors((prev) => ({ ...prev, [product.id]: c.name }));
                                }}
                                className={`relative w-4 h-4 rounded-full border transition-all cursor-pointer overflow-hidden ${
                                  isActive
                                    ? 'ring-2 ring-[#102B50] ring-offset-1 border-[#102B50] scale-110'
                                    : 'border-gray-300 hover:scale-105'
                                } ${!hasStockColor ? 'opacity-60' : ''}`}
                                style={{ backgroundColor: c.hex }}
                                title={hasStockColor ? c.name : `${c.name} · agotado`}
                                aria-label={`Ver ${product.name} en color ${c.name}`}
                                aria-pressed={isActive}
                              >
                                {!hasStockColor && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-1/2 top-[-1px] h-[calc(100%+2px)] w-[1.5px] -translate-x-1/2 rotate-45 bg-[#102B50]/70"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Price & Action */}
                      <div className="pt-2 border-t border-[#E9E9EC]/70 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-sm font-semibold font-mono text-[#102B50]">
                            S/ {product.basePrice.toFixed(2)}
                          </span>
                          <span className={`block text-[10px] font-medium ${inStock ? 'text-emerald-600' : 'text-red-600'}`}>
                            {inStock ? 'En stock' : 'Agotado'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleQuickAddClick(e, product, activeColorName)}
                            disabled={!inStock}
                            title={!inStock ? 'Agotado' : requiresSize ? 'Elegir talla/color y agregar' : 'Agregar al carrito'}
                            aria-label={!inStock ? `${product.name} agotado` : `Agregar ${product.name} al carrito`}
                            data-testid={`quick-add-${product.id}`}
                            className={`p-2 rounded border transition-colors ${
                              inStock
                                ? 'bg-[#102B50] text-[#FAF8F5] border-[#102B50] hover:bg-[#1D4375] cursor-pointer'
                                : 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                            }`}
                          >
                            <ShoppingCart className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleProductClick(product.id)}
                            className="px-3 py-2 bg-[#FAF8F5] hover:bg-[#102B50] hover:text-white text-[#102B50] text-xs font-semibold rounded border border-[#E9E9EC] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Ver producto
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Selector rápido de talla y color */}
      {quickAddProduct && quickAddColor && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[110] bg-[#102B50]/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setQuickAddProduct(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-title"
          data-testid="quick-add-modal"
        >
          <div
            className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-[#E9E9EC] shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={
                    imagesForColor(quickAddProduct, quickAddColor.name)[0] ||
                    quickAddProduct.images[0]
                  }
                  alt={quickAddProduct.name}
                  className="w-14 h-14 rounded-lg object-contain bg-[#FAF8F5] border border-[#E9E9EC] shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold block">
                    {quickAddProduct.category} · {quickAddProduct.subcategory}
                  </span>
                  <h3
                    id="quick-add-title"
                    className="font-editorial text-lg font-semibold text-[#102B50] truncate"
                  >
                    {quickAddProduct.name}
                  </h3>
                  <span className="font-mono text-sm font-bold text-[#102B50]">
                    S/ {(quickAddVariant?.price ?? quickAddProduct.basePrice).toFixed(2)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddProduct(null)}
                className="p-1.5 text-gray-400 hover:text-[#102B50] rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Cerrar selector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Color selector */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#102B50]">
                Color: <span className="text-gray-600">{quickAddColor.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {quickAddProduct.colors.map((color) => {
                  const exists = colorHasVariants(quickAddProduct, color.name);
                  const inStockColor = colorHasStock(quickAddProduct, color.name);
                  const isSelected = sameText(quickAddColor.name, color.name);
                  return (
                    <button
                      key={color.name}
                      type="button"
                      disabled={!exists}
                      onClick={() => {
                        setQuickAddColor(color);
                        const v = findVariant(quickAddProduct, color.name, quickAddSize);
                        if (!v || v.stock <= 0) {
                          setQuickAddSize(firstSizeFor(quickAddProduct, color.name, quickAddSize));
                        }
                      }}
                      title={!exists ? `${color.name} · no disponible` : !inStockColor ? `${color.name} · agotado` : color.name}
                      aria-label={color.name}
                      aria-pressed={isSelected}
                      className={`relative w-7 h-7 rounded-full border-2 transition-transform overflow-hidden ${
                        exists ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                      } ${
                        isSelected
                          ? 'scale-110 border-[#102B50] ring-2 ring-[#102B50]/30'
                          : 'border-gray-200 hover:scale-105'
                      }`}
                      style={{ backgroundColor: color.hex }}
                    >
                      {!inStockColor && (
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 top-[-2px] h-[calc(100%+4px)] w-[2px] -translate-x-1/2 rotate-45 bg-[#102B50]/70"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size selector */}
            {quickAddNeedsSize && (() => {
              const displaySizes: ClothingSize[] = quickAddProduct.sizes.includes('XL')
                ? quickAddProduct.sizes
                : [...quickAddProduct.sizes, 'XL'];
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wider text-[#102B50]">
                      Talla: <strong>{quickAddSize}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const pid = quickAddProduct.id;
                        setQuickAddProduct(null);
                        handleProductClick(pid);
                      }}
                      className="text-[11px] text-[#102B50] underline hover:text-[#1D4375] flex items-center gap-1 cursor-pointer"
                    >
                      <Ruler className="w-3 h-3" />
                      Ver ficha y medidas
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {displaySizes.map((sz) => {
                      const v = findVariant(quickAddProduct, quickAddColor.name, sz);
                      const soldOut = Boolean(v) && v!.stock <= 0;
                      const isSelected = quickAddSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          disabled={!v}
                          onClick={() => v && setQuickAddSize(sz)}
                          title={!v ? `Talla ${sz}: no disponible` : soldOut ? `Talla ${sz}: agotada` : `Talla ${sz}`}
                          className={`min-w-11 py-1.5 px-3 text-xs font-semibold rounded-lg border transition-all ${
                            !v
                              ? 'bg-[#FAF8F5] text-gray-300 border-[#E9E9EC] line-through cursor-not-allowed'
                              : isSelected
                                ? `bg-[#102B50] text-[#FAF8F5] border-[#102B50] cursor-pointer ${soldOut ? 'line-through' : ''}`
                                : `bg-white border-[#E9E9EC] hover:border-gray-400 cursor-pointer ${soldOut ? 'text-gray-400 line-through' : 'text-gray-700'}`
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="text-[11px] flex items-center justify-between pt-1">
              <span className={quickAddCanBuy ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                {!quickAddVariant
                  ? 'Combinación no disponible'
                  : quickAddStock > 0
                    ? `Stock disponible (${quickAddStock} uds)`
                    : 'Agotado en esta combinación'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleConfirmQuickAdd}
              disabled={!quickAddCanBuy}
              className="w-full py-3 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              data-testid="quick-add-confirm"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>{quickAddCanBuy ? 'Agregar al carrito' : quickAddVariant ? 'Agotado' : 'No disponible'}</span>
            </button>
          </div>
        </div>,
        document.body
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

    </div>
  );
};
