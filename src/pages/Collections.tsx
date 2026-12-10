import React, { useState, useMemo } from 'react';
import { Filter, X, Heart, SlidersHorizontal, ArrowUpDown } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { MainCategory, SubCategory, ClothingSize, Product } from '../types/index';
import { useNavigation } from '../context/NavigationContext';
import { canTryOnInStore } from '../config/garment3DAssets'; // MIRIZ catálogo etapa 1
import { imagesForColor } from '../config/productMedia';
import { useFavorites } from '../context/FavoritesContext';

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
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardColors((prev) => ({ ...prev, [product.id]: c.name }));
                                }}
                                className={`w-4 h-4 rounded-full border transition-all cursor-pointer ${
                                  isActive
                                    ? 'ring-2 ring-[#102B50] ring-offset-1 border-[#102B50] scale-110'
                                    : 'border-gray-300 hover:scale-105'
                                }`}
                                style={{ backgroundColor: c.hex }}
                                title={c.name}
                                aria-label={`Ver ${product.name} en color ${c.name}`}
                                aria-pressed={isActive}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Price & Action */}
                      <div className="pt-2 border-t border-[#E9E9EC]/70 flex items-center justify-between">
                        <div>
                          <span className="text-sm font-semibold font-mono text-[#102B50]">
                            S/ {product.basePrice.toFixed(2)}
                          </span>
                          <span className="block text-[10px] text-emerald-600 font-medium">
                            En stock
                          </span>
                        </div>

                        <button
                          onClick={() => handleProductClick(product.id)}
                          className="px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#102B50] hover:text-white text-[#102B50] text-xs font-semibold rounded border border-[#E9E9EC] transition-colors cursor-pointer"
                        >
                          Ver producto
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

    </div>
  );
};
