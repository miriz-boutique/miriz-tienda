import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff, Lock, User, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'register';
  message?: string;
  onSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'login',
  message,
  onSuccess
}) => {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, sendPasswordReset } = useAuth();
  const { showToast } = useNavigation();

  const [activeTab, setActiveTab] = useState<'login' | 'register' | 'forgot'>(defaultTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
      setError(null);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (activeTab === 'forgot') {
        if (!email.trim()) {
          setError('Ingresa tu correo para recuperar la contraseña.');
          setLoading(false);
          return;
        }
        await sendPasswordReset(email);
        showToast('Enlace de recuperación enviado a tu correo.');
        setActiveTab('login');
      } else if (activeTab === 'register') {
        if (!fullName.trim()) {
          setError('Por favor, ingresa tu nombre completo.');
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('Las contraseñas no coinciden.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('La contraseña debe tener al menos 6 caracteres.');
          setLoading(false);
          return;
        }
        await registerWithEmail(fullName, email, password);
        showToast('¡Cuenta creada exitosamente en MIRIZ!');
        onClose();
        if (onSuccess) onSuccess();
      } else {
        await loginWithEmail(email, password);
        showToast('¡Sesión iniciada correctamente!');
        onClose();
        if (onSuccess) onSuccess();
      }
    } catch (err: any) {
      setError(err?.message || 'Error al procesar la autenticación.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      showToast('¡Acceso con Google completado!');
      onClose();
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Error al iniciar sesión con Google.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#102B50]/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 border border-[#E9E9EC] shadow-2xl z-10 space-y-5">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <span className="font-editorial text-2xl font-semibold text-[#102B50]">
              MIRIZ
            </span>
            <p className="text-xs text-gray-500 mt-0.5">
              {message || 'Tu estilo, en tus manos.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-[#102B50] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        {activeTab !== 'forgot' && (
          <div className="flex border-b border-[#E9E9EC]">
            <button
              onClick={() => {
                setActiveTab('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold uppercase tracking-wider text-center border-b-2 transition-colors cursor-pointer ${
                activeTab === 'login'
                  ? 'border-[#102B50] text-[#102B50]'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => {
                setActiveTab('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold uppercase tracking-wider text-center border-b-2 transition-colors cursor-pointer ${
                activeTab === 'register'
                  ? 'border-[#102B50] text-[#102B50]'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              Crear cuenta
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {activeTab === 'register' && (
            <div>
              <label className="text-xs font-semibold text-[#102B50] block mb-1">
                Nombre completo
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="Ej. Valeria Torres"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                />
                <User className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3" />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#102B50] block mb-1">
              Correo electrónico
            </label>
            <div className="relative">
              <input
                type="email"
                required
                placeholder="valeria@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
              />
              <Mail className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3" />
            </div>
          </div>

          {activeTab !== 'forgot' && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-[#102B50]">
                  Contraseña
                </label>
                {activeTab === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('forgot');
                      setError(null);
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
                  className="w-full text-xs pl-8 pr-8 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                />
                <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'register' && (
            <div>
              <label className="text-xs font-semibold text-[#102B50] block mb-1">
                Confirmar contraseña
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] focus:outline-none focus:border-[#102B50] text-[#102B50]"
                />
                <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3" />
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>
                {loading
                  ? 'Procesando...'
                  : activeTab === 'register'
                  ? 'Crear cuenta'
                  : activeTab === 'forgot'
                  ? 'Enviar enlace de recuperación'
                  : 'Iniciar sesión'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeTab === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setError(null);
              }}
              className="w-full text-xs text-gray-500 hover:underline text-center block pt-1"
            >
              Volver al inicio de sesión
            </button>
          )}
        </form>

        {activeTab !== 'forgot' && (
          <div className="space-y-3 pt-2 border-t border-gray-100">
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
              disabled={loading}
              className="w-full py-2 px-4 border border-[#E9E9EC] rounded-lg text-xs font-medium text-[#102B50] hover:bg-[#FAF8F5] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
      </div>
    </div>,
    document.body
  );
};
