import React, { useState } from 'react';
import { Search, Heart, ShoppingBag, User, Menu, X, ArrowRight } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { currentPage, navigateTo, searchQuery, setSearchQuery } = useNavigation();
  const { cartCount, setIsCartDrawerOpen } = useCart();
  const { favoritesCount } = useFavorites();
  const { user, userProfile } = useAuth();
  
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (localSearch.trim()) {
      navigateTo('colecciones', { searchQuery: localSearch.trim() });
      setIsSearchOpen(false);
    }
  };

  const navLinks = [
    { label: 'Inicio', page: 'inicio' as const },
    { label: 'Colecciones', page: 'colecciones' as const },
    { label: 'Probador 3D', page: 'probador' as const },
    { label: 'Reseñas', page: 'resenas' as const },
    { label: 'Sobre nosotras', page: 'sobre-nosotras' as const },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E9E9EC] transition-all">
      {/* Top micro banner */}
      <div className="bg-[#102B50] text-[#FAF8F5] text-[12px] font-medium py-1.5 px-4 text-center tracking-wide">
        <span>Envíos a todo el Perú · Tu estilo, en tus manos</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
<div className="flex items-center justify-between h-20 gap-2 sm:gap-4">

          
          {/* Mobile menu trigger */}
          <div className="flex items-center lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 text-[#102B50] hover:text-[#1D4375] focus:outline-none"
              aria-label="Abrir menú"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {/* Brand Logo - MIRIZ strictly */}
          <div className="flex-shrink-0">
            <button
              onClick={() => navigateTo('inicio')}
              className="text-left group cursor-pointer focus:outline-none"
              aria-label="MIRIZ Inicio"
            >
              

<span className="font-editorial text-[26px] sm:text-4xl font-semibold tracking-[0.2em] sm:tracking-[0.25em] text-[#102B50] group-hover:text-[#1D4375] transition-colors block">


                MIRIZ
              </span>
            </button>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center space-x-8">
            {navLinks.map((link) => {
              const isActive = currentPage === link.page;
              return (
                <button
                  key={link.page}
                  onClick={() => navigateTo(link.page)}
                  className={`text-sm tracking-wider font-medium transition-colors relative py-1 focus:outline-none cursor-pointer ${
                    isActive
                      ? 'text-[#102B50] font-semibold'
                      : 'text-[#102B50]/70 hover:text-[#102B50]'
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#102B50] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Action icons */}
          <div className="flex items-center space-x-0.5 sm:space-x-5">
            {/* Search toggler / box */}
<div className="relative hidden sm:block">
              {isSearchOpen ? (
                <form onSubmit={handleSearchSubmit} className="flex items-center">
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      placeholder="Buscar prendas, bolsos..."
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      autoFocus
                      className="w-48 sm:w-64 pl-9 pr-8 py-1.5 text-xs bg-white border border-[#E9E9EC] rounded-full focus:outline-none focus:border-[#102B50] text-[#102B50]"
                    />
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setIsSearchOpen(false)}
                      className="absolute right-2.5 text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  className="p-2 text-[#102B50] hover:text-[#1D4375] transition-colors cursor-pointer"
                  title="Buscar productos"
                  aria-label="Buscar"
                >
                  <Search className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Account */}
            <button
              type="button"
              onClick={() => navigateTo('mi-cuenta')}
              className={`p-1.5 text-[#102B50] hover:text-[#1D4375] transition-colors cursor-pointer relative flex items-center gap-1.5 ${
                currentPage === 'mi-cuenta' ? 'text-[#102B50] font-semibold' : ''
              }`}
              title={user ? `Mi cuenta (${userProfile?.fullName || user.email})` : 'Iniciar sesión o registrarse'}
              aria-label="Mi cuenta"
            >
              {user ? (
                <div className="w-7 h-7 rounded-full bg-[#102B50] text-[#FAF8F5] flex items-center justify-center text-xs font-bold border border-[#E9E9EC]">
                  {userProfile?.fullName?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || 'U'}
                </div>
              ) : (
                <User className="w-5 h-5" />
              )}
            </button>

            {/* Favorites */}
            <button
              type="button"
              onClick={() => navigateTo('favoritos')}
              className="p-2 text-[#102B50] hover:text-[#1D4375] transition-colors cursor-pointer relative"
              title="Mis favoritos"
              aria-label="Favoritos"
            >
              <Heart className="w-5 h-5" />
              {favoritesCount > 0 && (
                <span className="absolute top-1 right-1 flex items-center justify-center w-4 h-4 text-[10px] font-bold text-white bg-[#102B50] rounded-full">
                  {favoritesCount}
                </span>
              )}
            </button>

            {/* Cart Button */}
            <button
              type="button"
              onClick={() => setIsCartDrawerOpen(true)}
              className="p-2 text-[#102B50] hover:text-[#1D4375] transition-colors cursor-pointer relative"
              title="Ver carrito de compras"
              aria-label="Carrito"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute top-1 right-1 flex items-center justify-center w-4 h-4 text-[10px] font-bold text-[#102B50] bg-[#F5DCE5] border border-[#102B50]/20 rounded-full">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-[#FAF8F5] border-b border-[#E9E9EC] px-4 pt-3 pb-6 space-y-3">
          <form onSubmit={handleSearchSubmit} className="mb-4">
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar productos..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-[#E9E9EC] rounded-lg text-[#102B50]"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3 pointer-events-none" />
            </div>
          </form>

          {navLinks.map((link) => (
            <button
              key={link.page}
              onClick={() => {
                navigateTo(link.page);
                setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between py-2 text-base font-medium border-b border-gray-100 ${
                currentPage === link.page ? 'text-[#102B50] font-bold' : 'text-[#102B50]/80'
              }`}
            >
              <span>{link.label}</span>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </button>
          ))}

          <div className="pt-2 flex justify-between">
            <button
              onClick={() => {
                navigateTo('mi-cuenta');
                setIsMobileMenuOpen(false);
              }}
              className="text-sm text-[#102B50] flex items-center gap-2 py-1 font-medium"
            >
              <User className="w-4 h-4" />
              <span>{user ? (userProfile?.fullName || 'Mi cuenta') : 'Iniciar sesión'}</span>
            </button>
            <button
              onClick={() => {
                navigateTo('favoritos');
                setIsMobileMenuOpen(false);
              }}
              className="text-sm text-[#102B50] flex items-center gap-2 py-1"
            >
              <Heart className="w-4 h-4" /> Favoritos ({favoritesCount})
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
