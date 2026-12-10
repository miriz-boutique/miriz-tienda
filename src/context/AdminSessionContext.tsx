/**
 * MIRIZ v7 — Sesión del Portal administrativo.
 *
 * Una sola cuenta, dos experiencias:
 *  • La tienda funciona siempre como clienta (también para administradoras).
 *  • El portal se abre solo si: la cuenta está en /admins (isAdmin) Y confirmó su
 *    identidad con Firebase (reautenticación) hace menos de 30 minutos.
 *
 * Por qué "30 minutos desde la confirmación" y no "30 minutos de inactividad":
 * Firebase registra la hora de la última confirmación de identidad en el token
 * (auth_time). Las reglas de Firestore de la Fase B usarán ESA hora para aceptar
 * cambios administrativos. Si el portal usara inactividad, podría mostrarse abierto
 * mientras Firestore ya rechaza los cambios. Usamos el mismo criterio en ambos lados.
 *
 * Renovación: en los últimos 5 minutos el portal ofrece "Renovar acceso" (vuelve a
 * confirmar la identidad sin salir). Al vencer, el portal se bloquea y pide confirmar
 * de nuevo; la sesión de clienta en la tienda sigue abierta.
 *
 * Nada de esto se guarda en el navegador: al recargar o cerrar la pestaña hay que
 * confirmar otra vez. No existe ninguna contraseña propia del portal.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

/** Ventana de acceso tras confirmar la identidad (debe coincidir con firestore.rules en la Fase B). */
export const ADMIN_SESSION_MINUTES = 30;
const WINDOW_MS = ADMIN_SESSION_MINUTES * 60 * 1000;
/** Margen para que el portal se bloquee un poco ANTES que las reglas (relojes desfasados). */
const SAFETY_MARGIN_MS = 60 * 1000;
/** Desde cuándo se ofrece "Renovar acceso". */
export const RENEW_WARNING_MS = 5 * 60 * 1000;

type LockReason = 'none' | 'expired' | 'exited';

interface AdminSessionContextType {
  /** true si el portal puede mostrarse ahora mismo */
  isPortalActive: boolean;
  /** milisegundos restantes de la ventana actual (0 si no hay acceso) */
  remainingMs: number;
  /** por qué está bloqueado el portal (para mostrar el mensaje adecuado) */
  lockReason: LockReason;
  /** confirma la identidad con Firebase y abre (o renueva) el portal */
  confirmIdentity: (method: 'password' | 'google', password?: string) => Promise<void>;
  /** "Salir del portal": cierra solo el acceso administrativo, no la sesión de la tienda */
  exitPortal: () => void;
  /** MIRIZ v8: auth_time del token de Firebase (hora del servidor, ms) de la confirmación vigente */
  tokenAuthTimeMs: number | null;
}

const AdminSessionContext = createContext<AdminSessionContextType | undefined>(undefined);

export const AdminSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAdmin, reauthenticate } = useAuth();
  // Momento en que se confirmó la identidad, expresado en la hora de ESTE equipo
  // (v8: calculado desde auth_time del token y corregido por el desfase de reloj).
  const [confirmedAt, setConfirmedAt] = useState<number | null>(null);
  const [lockReason, setLockReason] = useState<LockReason>('none');
  const [now, setNow] = useState<number>(() => Date.now());
  const [tokenAuthTimeMs, setTokenAuthTimeMs] = useState<number | null>(null);

  // Al cambiar de cuenta o cerrar sesión, el acceso administrativo se pierde
  useEffect(() => {
    setConfirmedAt(null);
    setTokenAuthTimeMs(null);
    setLockReason('none');
  }, [user?.uid]);

  // Reloj del portal (solo corre mientras hay una ventana abierta)
  useEffect(() => {
    if (confirmedAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [confirmedAt]);

  const expiresAt = confirmedAt !== null ? confirmedAt + WINDOW_MS - SAFETY_MARGIN_MS : 0;
  const remainingMs = Math.max(0, expiresAt - now);
  const isPortalActive = Boolean(user && isAdmin && confirmedAt !== null && remainingMs > 0);

  // Marcar el vencimiento para mostrar "Tu acceso venció"
  useEffect(() => {
    if (confirmedAt !== null && remainingMs === 0) {
      setConfirmedAt(null);
      setTokenAuthTimeMs(null);
      setLockReason('expired');
    }
  }, [confirmedAt, remainingMs]);

  const confirmIdentity = useCallback(
    async (method: 'password' | 'google', password?: string) => {
      if (!isAdmin) throw new Error('Esta cuenta no tiene permisos administrativos.');
      // MIRIZ v8: el contador parte del auth_time del token (el mismo que leen las reglas
      // de Firestore), convertido a la hora de este equipo con el desfase medido contra
      // la hora del servidor de Google (iat del token recién emitido).
      const { authTimeMs, serverNowMs } = await reauthenticate(method, password);
      const t = Date.now();
      const clockSkewMs = t - serverNowMs; // >0 si el reloj del equipo va adelantado
      const confirmedLocal = Math.min(t, authTimeMs + clockSkewMs);
      setNow(t);
      setConfirmedAt(confirmedLocal);
      setTokenAuthTimeMs(authTimeMs);
      setLockReason('none');
    },
    [isAdmin, reauthenticate]
  );

  const exitPortal = useCallback(() => {
    setConfirmedAt(null);
    setTokenAuthTimeMs(null);
    setLockReason('exited');
  }, []);

  const value = useMemo(
    () => ({ isPortalActive, remainingMs, lockReason, confirmIdentity, exitPortal, tokenAuthTimeMs }),
    [isPortalActive, remainingMs, lockReason, confirmIdentity, exitPortal, tokenAuthTimeMs]
  );

  return <AdminSessionContext.Provider value={value}>{children}</AdminSessionContext.Provider>;
};

export const useAdminSession = () => {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) throw new Error('useAdminSession must be used within an AdminSessionProvider');
  return ctx;
};
