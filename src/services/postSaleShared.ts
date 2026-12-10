/**
 * MIRIZ B0 · Utilidades compartidas por los servicios de posventa (archivo NUEVO).
 * Copias locales de los ayudantes de orderService.ts para no modificar ese archivo.
 */

/** Quita los `undefined` (Firestore no los acepta) sin tocar valores especiales como serverTimestamp(). */
export const clean = <T,>(value: T): T => {
  if (Array.isArray(value)) return value.map((v) => clean(v)) as unknown as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) out[k] = clean(v);
    });
    return out as T;
  }
  return value;
};

/** Timestamp de Firestore (o texto) → ISO. */
export const toIso = (v: any): string | undefined => {
  if (!v) return undefined;
  if (typeof v === 'string') return v;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  return undefined;
};

/** Timestamp de Firestore → milisegundos (o null). */
export const toMs = (v: any): number | null => {
  if (!v) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  return null;
};

export const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Margen para reiniciar una ventana de 24 h. Si el reloj del equipo va adelantado, esperar unos minutos
 * de más evita que las reglas rechacen el reinicio (el servidor decide con su propia hora).
 */
export const WINDOW_RESET_MARGIN_MS = 10 * 60 * 1000;

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const randomCode = (length: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
};

export const ymd = (d = new Date()) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

export const byNewest = <T extends { createdAt: string }>(a: T, b: T) => (b.createdAt || '').localeCompare(a.createdAt || '');

/** Error con un mensaje listo para mostrar. */
export class PostSaleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PostSaleError';
  }
}

/** Mensaje claro para errores de posventa. */
export const describePostSaleError = (err: any, who: 'cliente' | 'administradora' | 'visitante'): string => {
  if (err instanceof PostSaleError) return err.message;
  const code = err?.code || '';
  if (code === 'permission-denied') {
    if (who === 'administradora') {
      return 'Firestore rechazó la operación. Si tu acceso del portal está por vencer, pulsa «Renovar acceso» y vuelve a intentarlo.';
    }
    return 'No se pudo guardar. Revisa los datos e inténtalo de nuevo; si continúa, vuelve a iniciar sesión.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'No hay conexión con Firestore. Revisa tu conexión e inténtalo de nuevo.';
  if (code === 'aborted') return 'Hubo operaciones simultáneas. Vuelve a intentarlo.';
  return err?.message || 'No se pudo completar la operación.';
};
