import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  User as UserIcon, 
  ShoppingBag, 
  Sparkles, 
  Heart, 
  RotateCcw, 
  LogOut, 
  Eye, 
  EyeOff, 
  Mail, 
  Lock, 
  Plus, 
  MapPin, 
  Check, 
  Ruler, 
  ShieldCheck, 
  ArrowRight,
  Info,
  Trash2,
  Edit2,
  Star,
  CheckCircle2,
  BookOpen,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import { useFavorites } from '../context/FavoritesContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { MyOrders } from '../components/account/MyOrders'; // MIRIZ C1
import { CaseList } from '../components/account/OrderSupport';
import { ComplaintBookForm } from '../components/support/ComplaintBookForm';
import { UserAvatar } from '../types/index';
import type { ComplaintEntry, SupportCase } from '../types/postSale';
import { COMPLAINT_KIND_LABEL, COMPLAINT_STATUS_LABEL, RETURN_POLICY_TEXT } from '../config/postSale';
import { subscribeMyCases } from '../services/caseService';
import { complaintDisplayCode, subscribeMyComplaints } from '../services/complaintService';
import { BodyMeasurementsForm } from '../components/measurements/BodyMeasurementsForm'; // MIRIZ M1.1
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal';
import { 
  getUserAvatars, 
  deleteUserAvatar, 
  setAvatarAsDefault, 
  MAX_USER_AVATARS,
  SKIN_TONE_PALETTE, 
  HAIR_COLOR_PALETTE 
} from '../services/avatarService';

// MIRIZ M1.1: «Mi cuenta» se crea de nuevo para cada cuenta (ver AccountPage al final del archivo).
const AccountPageForAccount: React.FC = () => {
  const { 
    user, 
    userProfile, 
    loading: authLoading, 
    registerWithEmail, 
    loginWithEmail, 
    loginWithGoogle, 
    sendPasswordReset, 
    updateUserProfileData, 
    logout,
    isAdmin
  } = useAuth();

  const { navigateTo, showToast, accountSection, setAccountSection, pendingDeepLink } = useNavigation();
  const { favorites, toggleFavorite } = useFavorites();
  const { products } = useCatalog(); // MIRIZ v8
  const { addToCart } = useCart();

  // Active view in Mi Cuenta when logged in
  const activeSection = accountSection;
  const setActiveSection = setAccountSection;
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [myComplaints, setMyComplaints] = useState<ComplaintEntry[]>([]);
  const [myCases, setMyCases] = useState<SupportCase[]>([]);

  // Login / Register form states for non-logged in users
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>(() => (pendingDeepLink ? 'login' : 'register'));
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit profile states
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [addressCity, setAddressCity] = useState('Lima');
  const [addressDistrict, setAddressDistrict] = useState('Santiago de Surco');
  const [savingProfile, setSavingProfile] = useState(false);

  // MIRIZ M1.1: las medidas viven en el formulario único <BodyMeasurementsForm> (avatarMeasurements/{uid}).

  // User 3D Avatars state
  const [userAvatars, setUserAvatars] = useState<UserAvatar[]>([]);
  const [loadingAvatars, setLoadingAvatars] = useState<boolean>(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState<boolean>(false);
  const [editingAvatar, setEditingAvatar] = useState<UserAvatar | null>(null);
  const [avatarPendingDelete, setAvatarPendingDelete] = useState<UserAvatar | null>(null);
const [deletingAvatar, setDeletingAvatar] = useState(false);

  // Fetch avatars for current authenticated user
  const fetchAvatars = async () => {
    if (!user) return;
    setLoadingAvatars(true);
    try {
      const list = await getUserAvatars(user.uid);
      setUserAvatars(list);
    } catch (err) {
      console.warn('Error fetching avatars:', err);
    } finally {
      setLoadingAvatars(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchAvatars();
      const offCases = subscribeMyCases(user.uid, setMyCases, () => setMyCases([]));
      const offComplaints = subscribeMyComplaints(user.uid, setMyComplaints, () => setMyComplaints([]));
      return () => {
        offCases();
        offComplaints();
      };
    } else {
      setUserAvatars([]);
      setMyCases([]);
      setMyComplaints([]);
    }
  }, [user]);

  useEffect(() => {
    if (user && pendingDeepLink && activeSection !== 'pedidos') {
      setActiveSection('pedidos');
    }
  }, [user, pendingDeepLink, activeSection, setActiveSection]);

  const handleOpenEditAvatar = (avatar: UserAvatar) => {
    // MIRIZ B47: los avatares guardados desde el Probador 3D se editan allí mismo (mismo avatar, sin copias)
    if (avatar.visorSnapshot) {
      showToast('Este avatar se edita en el Probador 3D: cámbialo y pulsa «Guardar mi avatar».');
      navigateTo('probador');
      return;
    }
    setEditingAvatar(avatar);
    setIsCustomizerOpen(true);
  };

  const handleSetDefaultAvatar = async (avatarId: string) => {
    if (!user) return;
    try {
      await setAvatarAsDefault(avatarId, user.uid);
      await fetchAvatars();
      showToast('Avatar establecido como principal para el Probador 3D.');
    } catch (e) {
      showToast('Error al actualizar el avatar principal.');
    }
  };

 const handleDeleteAvatar = (avatar: UserAvatar) => {
  setAvatarPendingDelete(avatar);
};

const confirmDeleteAvatar = async () => {
  if (!user || !avatarPendingDelete || deletingAvatar) return;

  setDeletingAvatar(true);

  try {
    await deleteUserAvatar(avatarPendingDelete.id, user.uid);
    await fetchAvatars();
    showToast('Avatar 3D eliminado correctamente.');
    setAvatarPendingDelete(null);
  } catch (e) {
    console.error('Error deleting avatar:', e);
    showToast('Error al eliminar el avatar.');
  } finally {
    setDeletingAvatar(false);
  }
};

  const handleAvatarSaved = async (saved: UserAvatar) => {
    await fetchAvatars();
    showToast(`¡Avatar "${saved.name}" guardado exitosamente!`);
  };

  // Initialize editable fields when profile loads
  useEffect(() => {
    if (userProfile) {
      setEditName(userProfile.fullName || '');
      setEditPhone(userProfile.phone || '');
      if (userProfile.addresses && userProfile.addresses.length > 0) {
        setAddressLine(userProfile.addresses[0].addressLine || '');
        setAddressDistrict(userProfile.addresses[0].district || 'Santiago de Surco');
      }
    }
  }, [userProfile]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormLoading(true);

    try {
      if (authTab === 'forgot') {
        if (!email.trim()) {
          setFormError('Ingresa tu correo para recibir el enlace.');
          setFormLoading(false);
          return;
        }
        await sendPasswordReset(email);
        showToast('Enlace de recuperación enviado. Revisa tu bandeja de entrada.');
        setAuthTab('login');
      } else if (authTab === 'register') {
        if (!fullName.trim()) {
          setFormError('Por favor, ingresa tu nombre completo.');
          setFormLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setFormError('Las contraseñas no coinciden.');
          setFormLoading(false);
          return;
        }
        if (password.length < 6) {
          setFormError('La contraseña debe tener al menos 6 caracteres.');
          setFormLoading(false);
          return;
        }
        await registerWithEmail(fullName, email, password);
        showToast('¡Bienvenida a MIRIZ! Tu cuenta ha sido creada.');
      } else {
        await loginWithEmail(email, password);
        showToast('¡Sesión iniciada con éxito!');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Error en la autenticación.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setFormLoading(true);
    try {
      await loginWithGoogle();
      showToast('¡Acceso con Google completado con éxito!');
    } catch (err: any) {
      setFormError(err?.message || 'Error al conectar con Google.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const addresses = [
        {
          id: 'addr-default',
          title: 'Casa',
          fullName: editName,
          phone: editPhone,
          department: 'Lima',
          province: 'Lima',
          district: addressDistrict,
          addressLine: addressLine,
          isDefault: true
        }
      ];

      await updateUserProfileData({
        fullName: editName,
        phone: editPhone,
        addresses
      });
      showToast('Tus datos personales se han actualizado correctamente.');
    } catch (err: any) {
      showToast('Error al actualizar los datos.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('Sesión cerrada correctamente.');
  };

  // Get favorite products
  const favoriteProducts = products.filter((p) => favorites.includes(p.id));

  // Loading state
  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="inline-block w-8 h-8 border-2 border-[#102B50] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs text-gray-500 font-medium">Verificando sesión segura...</p>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 1: NOT LOGGED IN — LOGIN & REGISTRATION
  // -------------------------------------------------------------
  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        <div className="border-b border-[#E9E9EC] pb-6 space-y-1">
          <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
            Bienvenida a MIRIZ
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50]">
            Mi Cuenta
          </h1>
          <p className="text-sm text-[#102B50]/70">
            Regístrate o inicia sesión para guardar tus avatares 3D, medidas corporales y pedidos.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          
          {/* Left Column: Visual Editorial Card & Real Benefits */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl bg-white border border-[#E9E9EC] overflow-hidden shadow-xs">
              <div className="aspect-[4/5] bg-[#EDE0D7] relative overflow-hidden">
                <img
                  src="https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/site/mi-cuenta-realista.jpg"
                  alt="Moda Femenina MIRIZ"
                  className="w-full h-full object-cover object-[center_top]"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#102B50]/80 via-transparent to-transparent flex items-end p-6">
                  <div>
                    <span className="font-editorial italic text-white text-xl block">
                      Tu estilo, en tus manos.
                    </span>
                    <p className="text-white/80 text-xs mt-1">
                      Únete a MIRIZ y vive una experiencia de moda conectada.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-[#102B50]">
                      Guarda tus avatares y medidas
                    </h4>
                    <p className="text-xs text-gray-500 leading-relaxed mt-0.5">
                      Registra tus proporciones corporales voluntarias para orientar tu elección de tallas en las prendas.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
                    <Heart className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-[#102B50]">
                      Tus favoritos siempre contigo
                    </h4>
                    <p className="text-xs text-gray-500 leading-relaxed mt-0.5">
                      Guarda prendas y accesorios para encontrarlos en cualquier dispositivo.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-[#102B50]">
                      Seguimiento de compras
                    </h4>
                    <p className="text-xs text-gray-500 leading-relaxed mt-0.5">
                      Consulta el estado de preparación y despacho de tus pedidos.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Explore without signing up banner */}
            <div className="p-5 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold text-[#102B50] block">¿Solo deseas explorar la tienda?</span>
                <span className="text-gray-500">Puedes ver todo el catálogo y probar el carrito sin registrarte.</span>
              </div>
              <button
                onClick={() => navigateTo('colecciones')}
                className="text-[#102B50] font-semibold underline hover:text-[#1D4375] ml-4 flex-shrink-0 cursor-pointer"
              >
                Ir a Colecciones
              </button>
            </div>
          </div>

          {/* Right Column: Authentication Form Matching PDF Page 5 */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E9E9EC] p-8 shadow-sm space-y-6">
            {pendingDeepLink && (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#102B50]/15 px-4 py-3 text-xs text-[#102B50]">
                {pendingDeepLink === 'resena' && 'Inicia sesión para abrir el formulario «Califica tu pedido» de tu último pedido entregado.'}
                {pendingDeepLink === 'problema' && 'Inicia sesión para reportar un problema con tu pedido.'}
                {pendingDeepLink === 'ayuda' && 'Inicia sesión para hablar con MIRIZ sobre tu pedido o consulta.'}
                {pendingDeepLink === 'pedidos' && 'Inicia sesión para revisar el detalle y seguimiento de tus pedidos.'}
              </div>
            )}
            
            {/* Tabs */}
            {authTab !== 'forgot' && (
              <div className="flex border-b border-[#E9E9EC]">
                <button
                  onClick={() => {
                    setAuthTab('register');
                    setFormError(null);
                  }}
                  className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider text-center border-b-2 transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'border-[#102B50] text-[#102B50]'
                      : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
                >
                  Crear cuenta
                </button>
                <button
                  onClick={() => {
                    setAuthTab('login');
                    setFormError(null);
                  }}
                  className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider text-center border-b-2 transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'border-[#102B50] text-[#102B50]'
                      : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
                >
                  Iniciar sesión
                </button>
              </div>
            )}

            {authTab === 'forgot' && (
              <div className="border-b border-[#E9E9EC] pb-3">
                <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
                  Recuperar contraseña
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Ingresa tu correo registrado y te enviaremos un enlace seguro para restablecerla.
                </p>
              </div>
            )}

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authTab === 'register' && (
                <div>
                  <label className="text-xs font-semibold text-[#102B50] block mb-1">
                    Nombre completo *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="Ej. Valeria Torres"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full text-xs pl-8 pr-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                    />
                    <UserIcon className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3.5" />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-[#102B50] block mb-1">
                  Correo electrónico *
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="valeria@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs pl-8 pr-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                  />
                  <Mail className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3.5" />
                </div>
              </div>

              {authTab !== 'forgot' && (
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-semibold text-[#102B50]">
                      Contraseña *
                    </label>
                    {authTab === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('forgot');
                          setFormError(null);
                        }}
                        className="text-[11px] text-[#102B50] hover:underline"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Mínimo 6 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full text-xs pl-8 pr-8 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                    />
                    <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3.5" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-3 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {authTab === 'register' && (
                <div>
                  <label className="text-xs font-semibold text-[#102B50] block mb-1">
                    Confirmar contraseña *
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      placeholder="Repite tu contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full text-xs pl-8 pr-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                    />
                    <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3.5" />
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={formLoading}
                  className="w-full py-3 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>
                    {formLoading
                      ? 'Procesando...'
                      : authTab === 'register'
                      ? 'Crear cuenta'
                      : authTab === 'forgot'
                      ? 'Enviar enlace de recuperación'
                      : 'Iniciar sesión'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {authTab === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setFormError(null);
                  }}
                  className="w-full text-xs text-gray-500 hover:underline text-center block pt-1"
                >
                  Volver al inicio de sesión
                </button>
              )}
            </form>

            {authTab !== 'forgot' && (
              <div className="space-y-4 pt-3 border-t border-gray-100">
                <div className="relative text-center">
                  <span className="bg-white px-2 text-[11px] text-gray-400 relative z-10">
                    o continúa con
                  </span>
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-100" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={formLoading}
                  className="w-full py-2.5 px-4 border border-[#E9E9EC] rounded-lg text-xs font-medium text-[#102B50] hover:bg-[#FAF8F5] transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continuar con Google</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 text-[11px] text-gray-400 justify-center">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Autenticación real respaldada por Firebase · Datos protegidos</span>
            </div>
          </div>

        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: AUTHENTICATED USER — DASHBOARD "MI CUENTA"
  // -------------------------------------------------------------
  const initials = userProfile?.fullName
    ? userProfile.fullName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : user.email?.[0].toUpperCase() || 'M';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Header */}
      <div className="border-b border-[#E9E9EC] pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-widest uppercase text-[#102B50]/60">
            Área Personal
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102B50]">
            Mi Cuenta
          </h1>
          <p className="text-sm text-[#102B50]/70 mt-1">
            Gestiona tus datos personales, medidas de prendas, avatares y pedidos.
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E9E9EC] rounded-lg text-xs font-medium text-gray-600 hover:text-red-600 hover:border-red-200 transition-colors bg-white self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {/* Main Grid: Sidebar Menu + Active Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column: User Card & Menu strictly per Section 6 */}
        <aside className="lg:col-span-4 space-y-6">
          
          {/* User Info Card */}
          <div className="bg-white rounded-2xl border border-[#E9E9EC] p-6 shadow-xs flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-[#102B50] text-[#FAF8F5] flex items-center justify-center font-editorial text-xl font-bold flex-shrink-0 shadow-xs">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-editorial text-xl font-semibold text-[#102B50] truncate">
                {userProfile?.fullName || 'Clienta MIRIZ'}
              </h3>
              <p className="text-xs text-gray-500 truncate mt-0.5">
                {user.email}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider uppercase bg-[#FAF8F5] text-[#102B50] border border-[#E9E9EC]">
                  Cliente
                </span>
                <button
                  onClick={() => setActiveSection('datos')}
                  className="text-[11px] text-[#102B50] hover:underline cursor-pointer"
                >
                  Editar perfil
                </button>
              </div>
            </div>
          </div>

          {/* Lateral Menu Strictly per Section 6:
              1. Mis pedidos
              2. Mis avatares (con medidas dentro)
              3. Mis favoritos
              4. Datos personales
              5. Cambios y devoluciones
              6. Cerrar sesión
          */}
          <nav className="bg-white rounded-2xl border border-[#E9E9EC] p-3 shadow-xs space-y-1">
            <button
              onClick={() => setActiveSection('pedidos')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                activeSection === 'pedidos'
                  ? 'bg-[#102B50] text-white shadow-xs'
                  : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Mis pedidos</span>
            </button>

            <button
              onClick={() => setActiveSection('avatares')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                activeSection === 'avatares'
                  ? 'bg-[#102B50] text-white shadow-xs'
                  : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Mis avatares y medidas</span>
            </button>

            <button
              onClick={() => setActiveSection('favoritos')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                activeSection === 'favoritos'
                  ? 'bg-[#102B50] text-white shadow-xs'
                  : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
              }`}
            >
              <div className="flex items-center gap-3">
                <Heart className="w-4 h-4" />
                <span>Mis favoritos</span>
              </div>
              <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                activeSection === 'favoritos' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {favorites.length}
              </span>
            </button>

            <button
              onClick={() => setActiveSection('datos')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                activeSection === 'datos'
                  ? 'bg-[#102B50] text-white shadow-xs'
                  : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span>Datos personales</span>
            </button>

            <button
              onClick={() => setActiveSection('devoluciones')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                activeSection === 'devoluciones'
                  ? 'bg-[#102B50] text-white shadow-xs'
                  : 'text-[#102B50]/80 hover:bg-[#FAF8F5]'
              }`}
              data-testid="account-tab-support"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Soporte y devoluciones</span>
            </button>

            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          </nav>

          {/* MIRIZ v7: acceso discreto al Portal administrativo. Solo aparece para cuentas
              registradas en /admins; al entrar se pide confirmar la identidad con Firebase. */}
          {isAdmin && (
            <div className="mt-3 pt-3 border-t border-[#E9E9EC]">
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-medium tracking-wide text-[#102B50]/60 hover:text-[#102B50] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Portal administrativo</span>
              </button>
            </div>
          )}

        </aside>

        {/* Right Column: Active Content */}
        <main className="lg:col-span-8 bg-white rounded-2xl border border-[#E9E9EC] p-6 sm:p-8 shadow-xs">
          
          {/* TAB 1: MIS PEDIDOS (Section 12) */}
          {/* MIRIZ C1: pedidos reales de la clienta */}
          {activeSection === 'pedidos' && <MyOrders />}

          {/* TAB 2: MIS AVATARES Y MEDIDAS (Sections 10 & 11) */}
          {activeSection === 'avatares' && (
            <div className="space-y-8">
              
              {/* Header */}
              <div className="border-b border-[#E9E9EC] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
                      Mis Avatares y Medidas
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#102B50]/10 text-[#102B50]">
                      {userAvatars.length}/{MAX_USER_AVATARS} {userAvatars.length === 1 ? 'avatar' : 'avatares'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Gestiona múltiples siluetas 3D, tonos de piel, cabello y tus medidas corporales para el probador virtual.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('probador')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FAF8F5] border border-[#102B50]/20 rounded-xl text-xs font-semibold text-[#102B50] hover:bg-[#F5DCE5]/30 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ir al Probador 3D</span>
                  </button>
                </div>
              </div>

              {/* Section 10: Avatares List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase font-semibold tracking-wider text-gray-500 flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-[#102B50]" />
                    <span>Siluetas y Modelos 3D Guardados</span>
                  </h3>
                  {userAvatars.length > 0 && (
                    <span className="text-[11px] text-gray-400">
                      Puedes seleccionar cuál usar como principal en el probador
                    </span>
                  )}
                </div>

                {loadingAvatars ? (
                  <div className="p-8 text-center bg-[#FAF8F5] rounded-2xl border border-gray-200">
                    <div className="w-6 h-6 border-2 border-[#102B50] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <p className="text-xs text-gray-500">Cargando tus avatares guardados…</p>
                  </div>
                ) : userAvatars.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#FAF8F5] border border-[#E9E9EC] text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-white border border-[#E9E9EC] flex items-center justify-center mx-auto text-[#102B50] shadow-2xs">
                      <Sparkles className="w-6 h-6 text-[#102B50]/70" />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                      <h4 className="font-editorial text-lg font-semibold text-[#102B50]">
                        Aún no tienes avatares 3D guardados
                      </h4>
                      <p className="text-xs text-gray-500 leading-relaxed">
                        Crea tu silueta MIRIZ: elige tu tono de piel y color de cabello. Tus medidas se guardan una sola vez en «Mis Medidas Personales».
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('probador')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-xl hover:bg-[#1D4375] transition-colors shadow-xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Crear mi primer avatar 3D</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {userAvatars.map((av) => {
                      const skinMatch = SKIN_TONE_PALETTE.find(
                        (p) => p.hex.toLowerCase() === av.skinTone?.toLowerCase()
                      );
                      const hairMatch = HAIR_COLOR_PALETTE.find(
                        (p) => p.hex.toLowerCase() === av.hairColor?.toLowerCase()
                      );

                      return (
                        <div
                          key={av.id}
                          className={`p-5 rounded-2xl border transition-all ${
                            av.isDefault
                              ? 'bg-gradient-to-br from-[#FAF8F5] to-white border-[#102B50] shadow-xs ring-1 ring-[#102B50]/20'
                              : 'bg-white border-[#E9E9EC] hover:border-gray-300 hover:shadow-xs'
                          }`}
                        >
                          {/* Card Top: Title & Badges */}
                          <div className="flex items-start justify-between gap-2 mb-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-editorial text-lg font-semibold text-[#102B50]">
                                  {av.name}
                                </h4>
                                {av.isDefault && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#102B50] text-[#FAF8F5]">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    <span>Principal en Probador</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Default Star Button */}
                            {!av.isDefault && (
                              <button
                                type="button"
                                onClick={() => handleSetDefaultAvatar(av.id)}
                                title="Establecer como principal"
                                className="text-gray-400 hover:text-[#102B50] p-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer text-[11px] font-medium flex items-center gap-1"
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Hacer principal</span>
                              </button>
                            )}
                          </div>

                          {/* Appearance chips */}
                          <div className="flex flex-wrap items-center gap-2 py-2 border-y border-gray-100 text-[11px] text-gray-600">
                            <div className="flex items-center gap-1.5 bg-[#FAF8F5] px-2.5 py-1 rounded-md border border-gray-200">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/15 shadow-2xs"
                                style={{ backgroundColor: av.skinTone }}
                              />
                              <span className="font-medium text-[#102B50]">
                                {skinMatch?.name || 'Tono piel'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 bg-[#FAF8F5] px-2.5 py-1 rounded-md border border-gray-200">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/15 shadow-2xs"
                                style={{ backgroundColor: av.hairColor }}
                              />
                              <span className="font-medium text-[#102B50]">
                                {hairMatch?.name || 'Cabello'}
                              </span>
                            </div>
                          </div>

                          {/* Card Actions */}
                          <div className="mt-4 pt-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!av.isDefault) {
                                  handleSetDefaultAvatar(av.id);
                                }
                                navigateTo('probador');
                              }}
                              className="px-3.5 py-1.5 bg-[#102B50] text-[#FAF8F5] rounded-lg text-xs font-semibold hover:bg-[#1D4375] transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Probar en 3D</span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditAvatar(av)}
                                className="p-1.5 text-gray-600 hover:text-[#102B50] hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                                title="Editar avatar y medidas"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAvatar(av)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar avatar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 11: Medidas Personales Voluntarias Form (Matching PDF Page 16) */}
              <div className="space-y-4 pt-4 border-t border-[#E9E9EC]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-editorial text-xl font-semibold text-[#102B50] flex items-center gap-2">
                      <Ruler className="w-4 h-4" />
                      <span>Mis Medidas Personales</span>
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Regístralas una sola vez: son las mismas en Mi cuenta, en el personalizador y en el probador virtual, donde puedes compararlas con las medidas de cada prenda.
                    </p>
                  </div>
                </div>

                <div className="bg-[#DCE7F4]/30 p-3.5 rounded-xl border border-[#102B50]/15 flex items-start gap-2.5 text-xs text-[#102B50]">
                  <ShieldCheck className="w-4 h-4 text-[#102B50] flex-shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Privacidad garantizada:</strong> Tus medidas son estrictamente privadas. Solo tú puedes consultarlas y utilizarlas en el probador virtual para comparar con la tabla de medidas de cada prenda.
                  </p>
                </div>

                <div className="pt-2">
                  <BodyMeasurementsForm variant="page" from="mi-cuenta" />
                </div>
              </div>

            </div>
          )}

          {/* TAB 3: MIS FAVORITOS (Section 8) */}
          {activeSection === 'favoritos' && (
            <div className="space-y-6">
              <div className="border-b border-[#E9E9EC] pb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
                    Mis Favoritos
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Prendas y accesorios guardados en tu cuenta ({favoriteProducts.length}).
                  </p>
                </div>
              </div>

              {favoriteProducts.length === 0 ? (
                <div className="py-12 text-center space-y-3 max-w-sm mx-auto">
                  <div className="w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center mx-auto text-gray-400">
                    <Heart className="w-6 h-6 stroke-1" />
                  </div>
                  <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                    No tienes productos favoritos aún
                  </h3>
                  <p className="text-xs text-gray-500">
                    Explora nuestras colecciones y pulsa el corazón en las prendas que más te gusten.
                  </p>
                  <button
                    onClick={() => navigateTo('colecciones')}
                    className="px-5 py-2 bg-[#102B50] text-white text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors"
                  >
                    Ver colecciones
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {favoriteProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className="border border-[#E9E9EC] rounded-xl p-3 flex gap-3 items-center hover:shadow-xs transition-shadow"
                    >
                      <img
                        src={prod.images[0]}
                        alt={prod.name}
                        className="w-16 h-18 object-cover rounded-lg flex-shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] uppercase tracking-wider text-gray-400">
                          {prod.category}
                        </span>
                        <h4
                          onClick={() => navigateTo('producto', { productId: prod.id })}
                          className="font-editorial text-base font-semibold text-[#102B50] hover:text-[#1D4375] cursor-pointer truncate"
                        >
                          {prod.name}
                        </h4>
                        <span className="text-xs font-mono font-bold text-[#102B50] block mt-0.5">
                          S/ {prod.basePrice.toFixed(2)}
                        </span>
                        <div className="flex items-center gap-3 mt-2">
                          <button
                            onClick={() => {
                              addToCart(prod, prod.colors[0], prod.sizes[0], 1);
                              showToast(`"${prod.name}" agregado al carrito.`);
                            }}
                            className="text-[11px] font-semibold text-[#102B50] hover:underline"
                          >
                            Agregar al carrito
                          </button>
                          <button
                            onClick={async () => {
                              const res = await toggleFavorite(prod.id);
                              if (!res.success) {
                                showToast(res.error || 'No se pudo quitar de favoritos.');
                              } else {
                                showToast('Eliminado de tus favoritos.');
                              }
                            }}
                            className="text-[11px] text-gray-400 hover:text-red-600 cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DATOS PERSONALES (Section 7) */}
          {activeSection === 'datos' && (
            <div className="space-y-6">
              <div className="border-b border-[#E9E9EC] pb-4">
                <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
                  Datos Personales
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Actualiza tu información de contacto y direcciones de envío.
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-xl">
                <div>
                  <label className="text-xs font-semibold text-[#102B50] block mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#102B50] block mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user.email || ''}
                    className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-gray-100 text-gray-500 cursor-not-allowed"
                  />
                  <span className="text-[10px] text-gray-400 mt-1 block">
                    Vinculado a tu proveedor de autenticación Firebase.
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#102B50] block mb-1">
                    Teléfono celular (opcional)
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej. +51 987 654 321"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                  />
                </div>

                <div className="pt-2 border-t border-[#E9E9EC]">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#102B50] mb-3">
                    Dirección de entrega predeterminada
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="text-[11px] text-gray-600 block mb-1">
                        Distrito / Provincia
                      </label>
                      <input
                        type="text"
                        value={addressDistrict}
                        onChange={(e) => setAddressDistrict(e.target.value)}
                        placeholder="Ej. Santiago de Surco, Lima"
                        className="w-full text-xs px-3.5 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-[#102B50]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-gray-600 block mb-1">
                        Dirección (Calle / Av. / N°)
                      </label>
                      <input
                        type="text"
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        placeholder="Ej. Av. Primavera 123, Dpto. 401"
                        className="w-full text-xs px-3.5 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-[#102B50]"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingProfile ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 5: SOPORTE, CAMBIOS Y DEVOLUCIONES + LIBRO DE RECLAMACIONES */}
          {activeSection === 'devoluciones' && (
            <div className="space-y-8" data-testid="account-support-section">
              <div className="border-b border-[#E9E9EC] pb-4">
                <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">
                  Soporte, Cambios y Devoluciones
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Revisa tus solicitudes, políticas de cambios y el Libro de Reclamaciones.
                </p>
              </div>

              {/* Libro de Reclamaciones (Demostración académica) */}
              <div className="rounded-2xl border border-[#102B50]/20 bg-[#FAF8F5] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#102B50] text-white flex items-center justify-center flex-shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                        Libro de Reclamaciones
                      </h3>
                      <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                        Registra un reclamo o queja y obtén tu constancia al instante.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowComplaintForm((prev) => !prev)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#102B50] text-white text-xs font-semibold hover:bg-[#1D4375] transition-colors cursor-pointer flex-shrink-0"
                    data-testid="account-toggle-complaint-form"
                  >
                    <span>{showComplaintForm ? 'Ocultar formulario' : 'Registrar hoja de reclamación'}</span>
                    {showComplaintForm ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                {showComplaintForm && (
                  <div className="pt-2">
                    <ComplaintBookForm
                      compact
                      onSuccess={(r) => showToast(`Constancia ${r.displayCode} registrada.`)}
                    />
                  </div>
                )}
              </div>

              {/* My registered complaints */}
              {myComplaints.length > 0 && (
                <div className="space-y-3" data-testid="account-my-complaints">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102B50]">
                    Tus hojas registradas en el Libro de Reclamaciones
                  </h3>
                  <ul className="space-y-2.5">
                    {myComplaints.map((c) => (
                      <li key={c.id} className="rounded-xl border border-[#E9E9EC] bg-white p-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#102B50]">{complaintDisplayCode(c)}</span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded bg-sky-50 text-sky-800">
                            {COMPLAINT_STATUS_LABEL[c.status]}
                          </span>
                        </div>
                        <p className="text-gray-600">
                          <strong className="text-[#102B50]">{COMPLAINT_KIND_LABEL[c.kind]}:</strong> {c.item.description}
                        </p>
                        <p className="text-gray-500 line-clamp-2">{c.detail}</p>
                        {c.response && (
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                            <strong>Respuesta MIRIZ:</strong> {c.response}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Support Cases */}
              {myCases.length > 0 && (
                <div className="space-y-3">
                  <CaseList cases={myCases} />
                </div>
              )}

              {/* Policy & redirect to My Orders for order-specific help */}
              <div className="rounded-2xl border border-[#E9E9EC] p-5 space-y-3 bg-white">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center text-[#102B50] flex-shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-editorial text-lg font-semibold text-[#102B50]">
                      Política de cambios, devoluciones y atención
                    </h3>
                    <p className="text-xs text-gray-600 leading-relaxed">{RETURN_POLICY_TEXT}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                  <span className="text-[11px] text-gray-500">
                    Para reportar un problema o hablar con MIRIZ sobre una compra, abre «Mis pedidos».
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveSection('pedidos')}
                    className="px-4 py-2 rounded-lg border border-[#102B50] text-xs font-semibold text-[#102B50] hover:bg-[#FAF8F5] cursor-pointer"
                  >
                    Ir a Mis pedidos
                  </button>
                </div>
              </div>
            </div>
          )}

        </main>

      </div>

      {/* 3D Avatar Customizer Modal */}
      {user && (
        <AvatarCustomizerModal
          isOpen={isCustomizerOpen}
          onClose={() => setIsCustomizerOpen(false)}
          userId={user.uid}
          initialAvatar={editingAvatar}
          onSaved={handleAvatarSaved}
        />
      )}
      {avatarPendingDelete && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[110] bg-[#102B50]/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-avatar-title"
        >
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E9E9EC] shadow-2xl p-6">
            <h3
              id="delete-avatar-title"
              className="font-editorial text-xl font-semibold text-[#102B50]"
            >
              Eliminar avatar
            </h3>

            <p className="text-sm text-gray-600 mt-2 leading-relaxed">
              ¿Segura que deseas eliminar
              <strong> “{avatarPendingDelete.name}”</strong>?
              Esta acción no se puede deshacer.
            </p>

            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                disabled={deletingAvatar}
                onClick={() => setAvatarPendingDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#E9E9EC] text-sm font-medium text-[#102B50] hover:bg-[#FAF8F5] disabled:opacity-50"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={deletingAvatar}
                onClick={confirmDeleteAvatar}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {deletingAvatar ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

// MIRIZ M1.1: al cambiar de cuenta (cerrar sesión y entrar con otra), «Mi cuenta» se crea de nuevo.
// Así no queda en pantalla ningún dato de la cuenta anterior (medidas, dirección, avatares, formularios)
// y una respuesta atrasada de esa cuenta ya no puede cambiar lo que ve la nueva.
export const AccountPage: React.FC = () => {
  const { user } = useAuth();
  return <AccountPageForAccount key={user?.uid ?? 'sin-sesion'} />;
};
