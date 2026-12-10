import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { notifyNewCustomer } from '../services/makeNotify';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, UserRole } from '../types/index';
import { clearCheckoutDraft, readCheckoutDraft } from '../utils/checkoutDraft';
/** MIRIZ v8: horas leídas del token de Firebase tras la confirmación de identidad. */
export interface AdminTokenTimes {
  authTimeMs: number;
  serverNowMs: number;
}

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateUserProfileData: (data: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * MIRIZ v7 (Portal administrativo): vuelve a confirmar la identidad con Firebase.
   * Contraseña → reauthenticateWithCredential · Google → reauthenticateWithPopup.
   * MIRIZ v8: tras confirmar, fuerza la renovación del token de Firebase (el mismo que
   * usa Firestore) y devuelve, leídos de ESE token:
   *  - authTimeMs: auth_time (lo que verán las reglas como request.auth.token.auth_time)
   *  - serverNowMs: iat del token recién emitido (hora del servidor de Google), para
   *    alinear el contador del portal aunque el reloj del equipo esté desfasado.
   */
  reauthenticate: (method: 'password' | 'google', password?: string) => Promise<AdminTokenTimes>;
  /** Hora (ms) de la última confirmación de identidad registrada por Firebase, o null. */
  getAuthTimeMs: () => Promise<number | null>;
  /** Métodos de acceso de la cuenta: 'password', 'google.com'… */
  authProviders: string[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapAuthError(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Este correo electrónico ya está registrado. Por favor, inicia sesión.';
    case 'auth/invalid-email':
      return 'El formato de correo electrónico no es válido.';
    case 'auth/operation-not-allowed':
      return 'El proveedor de correo y contraseña debe habilitarse en la consola de Firebase. Puedes usar Inicio con Google mientras tanto.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/user-disabled':
      return 'Esta cuenta ha sido deshabilitada por el administrador.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Correo o contraseña incorrectos. Por favor, verifica tus datos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Inténtalo de nuevo en unos minutos o restablece tu contraseña.';
    case 'auth/popup-closed-by-user':
      return 'La ventana de inicio con Google se cerró antes de completar la autenticación.';
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente. Por favor, habilita ventanas emergentes.';
    default:
      return err?.message || 'Ocurrió un error inesperado al procesar la solicitud.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  // Sync auth state listener
  useEffect(() => {
    let lastUid: string | null | undefined = undefined;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      const nextUid = currentUser?.uid ?? null;
      if (nextUid === null) {
        clearCheckoutDraft();
      } else {
        if (lastUid !== undefined && lastUid !== nextUid) {
          clearCheckoutDraft();
        } else {
          // Si había un borrador de otra cuenta en sessionStorage, se descarta.
          readCheckoutDraft(nextUid);
        }
      }
      lastUid = nextUid;
      setUser(currentUser);

      if (currentUser) {
        try {
          // 1. Verify if user is an actual authorized administrator in the secure /admins/{uid} collection
          let isAuthorizedAdmin = false;
          try {
            const adminDocRef = doc(db, 'admins', currentUser.uid);
            const adminSnap = await getDoc(adminDocRef);
            isAuthorizedAdmin = adminSnap.exists();
          } catch (e) {
            isAuthorizedAdmin = false;
          }
          setIsAdmin(isAuthorizedAdmin);

          // 2. Load or create User Profile in /users/{uid}
          const userDocRef = doc(db, 'users', currentUser.uid);
          const snap = await getDoc(userDocRef);

          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            
            // Correction: If user was previously assigned 'admin' erroneously in the public profile,
            // and is NOT in the secure /admins collection, sanitize their role back to 'cliente'
            if (!isAuthorizedAdmin && data.role !== 'cliente') {
              try {
                await updateDoc(userDocRef, {
                  role: 'cliente',
                  updatedAt: new Date().toISOString()
                });
                data.role = 'cliente';
              } catch (err) {
                data.role = 'cliente';
              }
            }

            // MIRIZ v8: el perfil de la tienda es SIEMPRE de clienta. La autorización
            // administrativa depende únicamente de isAdmin (/admins/{uid}).
            setUserProfile({
              ...data,
              role: 'cliente'
            });
          } else {
            // New user registration profile: ALWAYS assigned default role 'cliente'
            // (también para administradoras: las reglas de /users solo permiten 'cliente').
            const defaultRole: UserRole = 'cliente';

            const newProfile: UserProfile = {
              userId: currentUser.uid,
              fullName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Clienta MIRIZ',
              email: currentUser.email || '',
              phone: currentUser.phoneNumber || '',
              role: defaultRole,
              // Firestore no acepta campos undefined: la foto solo se incluye si existe
              ...(currentUser.photoURL ? { photoUrl: currentUser.photoURL } : {}),
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              addresses: []
            };

            await setDoc(userDocRef, newProfile);
            setUserProfile(newProfile);             // Semana 10: bienvenida vía Make solo para cuentas nuevas de Google
            // (las de correo y contraseña avisan desde registerWithEmail).
            if (currentUser.providerData.some((p) => p.providerId === 'google.com') && newProfile.email) {
              notifyNewCustomer({ correo: newProfile.email, nombre: newProfile.fullName, metodo: 'Google' });
            }
          }
        } catch (error) {
          console.error('Error fetching or creating user profile in Firestore:', error);
          // Fallback safe client profile
          setUserProfile({
            userId: currentUser.uid,
            fullName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Clienta MIRIZ',
            email: currentUser.email || '',
            role: 'cliente',
            createdAt: new Date().toISOString()
          });
          setIsAdmin(false);
        }
      } else {
        setUserProfile(null);
        setIsAdmin(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user) {
        try {
          await updateFirebaseProfile(cred.user, { displayName: fullName.trim() });
        } catch (e) {
          console.warn('Could not update Auth displayName', e);
        }

        // Rule 1: Every public registration receives strictly 'cliente'
        const initialRole: UserRole = 'cliente';

        const newProfile: UserProfile = {
          userId: cred.user.uid,
          fullName: fullName.trim(),
          email: cred.user.email || email.trim(),
          phone: '',
          role: initialRole,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          addresses: []
        };

        const userDocRef = doc(db, 'users', cred.user.uid);
        await setDoc(userDocRef, newProfile);
        setUserProfile(newProfile);
        setIsAdmin(false);         // Semana 10: bienvenida vía Make, solo después de que Firebase creó la cuenta y el perfil.
        notifyNewCustomer({ correo: newProfile.email, nombre: newProfile.fullName, metodo: 'Correo' });
      }
    } catch (err: any) {
      throw new Error(mapAuthError(err));
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      throw new Error(mapAuthError(err));
    }
  };

  const loginWithGoogle = async () => {
    // MIRIZ v8.1: solo el flujo de autenticación con Google y sus errores.
    // onAuthStateChanged es la ÚNICA fuente de perfil e isAdmin: consulta /admins/{uid},
    // crea /users/{uid} si falta (siempre role "cliente", photoUrl solo si existe)
    // y mantiene userProfile.role = "cliente".
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      throw new Error(mapAuthError(err));
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err: any) {
      throw new Error(mapAuthError(err));
    }
  };

  const updateUserProfileData = async (data: Partial<UserProfile>) => {
    if (!user || !userProfile) throw new Error('No hay sesión de usuaria activa.');

    try {
      const userDocRef = doc(db, 'users', user.uid);
      const updatePayload: Record<string, any> = {
        updatedAt: new Date().toISOString()
      };

      if (data.fullName !== undefined) updatePayload.fullName = data.fullName.trim();
      if (data.phone !== undefined) updatePayload.phone = data.phone.trim();
      if (data.addresses !== undefined) updatePayload.addresses = data.addresses;
      if (data.photoUrl !== undefined) updatePayload.photoUrl = data.photoUrl;

      // Notice: 'role', 'email', and 'createdAt' are strictly protected and cannot be self-modified by the client!

      await updateDoc(userDocRef, updatePayload);

      if (data.fullName && auth.currentUser) {
        try {
          await updateFirebaseProfile(auth.currentUser, { displayName: data.fullName.trim() });
        } catch (e) {
          console.warn('Could not update Auth displayName', e);
        }
      }

      setUserProfile((prev) => (prev ? { ...prev, ...updatePayload } : null));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const logout = async () => {
    clearCheckoutDraft();
    await signOut(auth);
    setUser(null);
    setUserProfile(null);
    setIsAdmin(false);
  };

  // ===== MIRIZ v7: confirmación de identidad para el Portal administrativo =====
  // No cambia el inicio de sesión ni la verificación en /admins: solo vuelve a
  // pedir la credencial de la MISMA cuenta. No hay contraseñas propias del portal.
  const authProviders = (user?.providerData || []).map((p) => p.providerId);

  const getAuthTimeMs = async (): Promise<number | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    const token = await current.getIdTokenResult(true); // token renovado tras la confirmación
    const t = Date.parse(token.authTime);
    return Number.isFinite(t) ? t : null;
  };

  const reauthenticate = async (method: 'password' | 'google', password?: string): Promise<AdminTokenTimes> => {
    const current = auth.currentUser;
    if (!current) throw new Error('Tu sesión terminó. Vuelve a iniciar sesión en la tienda.');
    try {
      if (method === 'password') {
        if (!current.email || !password) throw new Error('Escribe la contraseña de tu cuenta.');
        await reauthenticateWithCredential(current, EmailAuthProvider.credential(current.email, password));
      } else {
        await reauthenticateWithPopup(current, new GoogleAuthProvider());
      }
    } catch (error: any) {
      const code = error?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
        throw new Error('La contraseña no es correcta.');
      }
      if (code === 'auth/user-mismatch') {
        throw new Error('Elige la misma cuenta de Google con la que iniciaste sesión.');
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Se cerró la ventana de Google antes de confirmar.');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
      }
      throw new Error(error?.message || mapAuthError(error));
    }
    // MIRIZ v8: el token que usa Firestore debe llevar el NUEVO auth_time.
    // getIdToken(true) pide a Firebase un token recién emitido; el SDK de Firestore
    // usa automáticamente el token vigente de esta misma instancia de Auth.
    const refreshed = auth.currentUser;
    if (!refreshed) throw new Error('Tu sesión terminó. Vuelve a iniciar sesión en la tienda.');
    await refreshed.getIdToken(true);
    const token = await refreshed.getIdTokenResult(false);
    const authTimeMs = Date.parse(token.authTime);
    const serverNowMs = Date.parse(token.issuedAtTime);
    if (!Number.isFinite(authTimeMs) || !Number.isFinite(serverNowMs)) {
      throw new Error('Firebase no devolvió la hora de la confirmación. Inténtalo de nuevo.');
    }
    // El token recién emitido debe reflejar ESTA confirmación (auth_time reciente).
    if (serverNowMs - authTimeMs > 2 * 60 * 1000) {
      throw new Error('Firebase no actualizó la confirmación de identidad. Inténtalo de nuevo.');
    }
    return { authTimeMs, serverNowMs };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        isAdmin,
        registerWithEmail,
        loginWithEmail,
        loginWithGoogle,
        sendPasswordReset,
        updateUserProfileData,
        logout,
        reauthenticate,
        getAuthTimeMs,
        authProviders
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
