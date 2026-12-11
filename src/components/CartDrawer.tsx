import React, { useState } from 'react';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight, User } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useNavigation } from '../context/NavigationContext';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import { imagesForColor } from '../config/productMedia';

export const CartDrawer: React.FC = () => {
  const {
    items,
    removeFromCart,
    updateQuantity,
    cartCount,
    subtotal,
    isCartDrawerOpen,
    setIsCartDrawerOpen
  } = useCart();
  const { navigateTo } = useNavigation();
  const { user, loading: authLoading } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  if (!isCartDrawerOpen) return null;

  const handleCheckoutClick = () => {
    setIsCartDrawerOpen(false);
    // MIRIZ C1: «Continuar al pedido» abre «Finalizar compra»
    navigateTo('checkout');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#102B50]/40 backdrop-blur-xs transition-opacity"
        onClick={() => setIsCartDrawerOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-[#FAF8F5] shadow-2xl flex flex-col border-l border-[#E9E9EC]">
          
          {/* Header */}
          <div className="px-6 py-5 border-b border-[#E9E9EC] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#102B50]" />
              <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
                Tu Carrito
              </h2>
              <span className="text-xs text-gray-500 font-mono">
                ({cartCount} {cartCount === 1 ? 'artículo' : 'artículos'})
              </span>
            </div>
            <button
              onClick={() => setIsCartDrawerOpen(false)}
              className="p-1.5 text-gray-400 hover:text-[#102B50] rounded-lg transition-colors cursor-pointer"
              aria-label="Cerrar carrito"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!authLoading && !user && (
            <div className="px-5 sm:px-6 py-2.5 bg-[#FAF8F5] border-b border-[#E9E9EC] flex items-center justify-between gap-2.5 text-[11px] text-[#102B50]/80">
              <span className="flex items-center gap-1.5 min-w-0 leading-snug">
                <User className="w-3.5 h-3.5 text-[#102B50] shrink-0" />
                <span>Inicia sesión para guardar tu carrito y comprar más rápido.</span>
              </span>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="px-2.5 py-1 rounded-md bg-white hover:bg-[#102B50] text-[#102B50] hover:text-[#FAF8F5] border border-[#102B50]/20 font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                Iniciar sesión
              </button>
            </div>
          )}

          {/* Items list */}
          <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E9E9EC]/70">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#F5DCE5]/40 flex items-center justify-center text-[#102B50]">
                  <ShoppingBag className="w-8 h-8 opacity-60" />
                </div>
                <h3 className="font-editorial text-xl font-medium text-[#102B50]">
                  Tu carrito está vacío
                </h3>
                <p className="text-xs text-[#102B50]/70 max-w-xs leading-relaxed">
                  Explora nuestras prendas y accesorios para comenzar tu selección.
                </p>
                <button
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigateTo('colecciones');
                  }}
                  className="mt-2 px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold tracking-wider uppercase rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
                >
                  Explorar colecciones
                </button>
              </div>
            ) : (
              items.map((item) => {
                const thumb = imagesForColor(item.product, item.selectedColor?.name)?.[0] || item.product.images?.[0];
                return (
                <div key={item.id} className="py-4 flex gap-4 items-start">
                  {/* Thumbnail */}
                  <img
                    src={thumb}
                    alt={item.product.name}
                    className="w-20 h-24 object-cover rounded-md border border-[#E9E9EC] bg-white flex-shrink-0"
                    referrerPolicy="no-referrer"
                  />

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-semibold text-[#102B50] truncate">
                      {item.product.name}
                    </h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {item.product.category} · {item.product.subcategory}
                    </p>

                    {/* Color & Size */}
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-600">
                      <span className="flex items-center gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-gray-300"
                          style={{ backgroundColor: item.selectedColor.hex }}
                        />
                        {item.selectedColor.name}
                      </span>
                      <span>·</span>
                      <span className="font-medium">Talla {item.selectedSize}</span>
                    </div>

                    {/* Price and Quantity Stepper */}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center border border-[#E9E9EC] rounded bg-white">
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          className="p-1 text-gray-500 hover:text-[#102B50] transition-colors"
                          aria-label="Disminuir cantidad"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-mono font-medium text-[#102B50]">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          className="p-1 text-gray-500 hover:text-[#102B50] transition-colors"
                          aria-label="Aumentar cantidad"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-xs text-gray-400 block line-through">
                          {item.quantity > 1 ? `S/ ${item.unitPrice.toFixed(2)} c/u` : ''}
                        </span>
                        <span className="text-sm font-semibold font-mono text-[#102B50]">
                          S/ {(item.unitPrice * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Remove line */}
                  <button
                    onClick={() => removeFromCart(item.id)}
                    className="p-1 text-gray-400 hover:text-red-500 transition-colors self-start"
                    title="Eliminar del carrito"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                );
              })
            )}
          </div>

          {/* Footer calculation */}
          {items.length > 0 && (
            <div className="px-6 py-5 bg-white border-t border-[#E9E9EC] space-y-4">
              <div className="space-y-1.5 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono font-medium text-[#102B50]">
                    S/ {subtotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Envío estimado</span>
                  <span className="text-gray-400">Calculado en checkout</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-[#102B50] pt-2 border-t border-gray-100">
                  <span>Total estimado</span>
                  <span className="font-mono">S/ {subtotal.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  onClick={handleCheckoutClick}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors shadow-sm cursor-pointer"
                >
                  <span>Continuar al pedido</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigateTo('colecciones');
                  }}
                  className="w-full py-2 text-xs text-center text-[#102B50] hover:underline cursor-pointer"
                >
                  Seguir comprando
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        message="Inicia sesión para guardar tu carrito y confirmar tus pedidos."
      />
    </div>
  );
};
