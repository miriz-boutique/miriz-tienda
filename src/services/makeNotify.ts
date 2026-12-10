/**
 * MIRIZ · Avisos a Make (semana 10): pedido YA confirmado por el servidor y clienta recién registrada.
 *
 * Reglas:
 * - Se llama SOLO después de que placeOrder respondió bien y solo si el pedido es nuevo (created = true).
 * - Make solo registra (Google Sheets) y avisa (Gmail). No confirma pedidos, no toca stock ni Firebase.
 * - Si Make falla o la URL está vacía, la compra NO se ve afectada: esta función nunca lanza errores.
 * - Se envía como formulario simple (sin preflight CORS) y con keepalive, para que no se pierda al cambiar de pantalla.
 */
import { SHIPPING_OPTIONS, paymentLabel } from '../config/commerce';
import type { Order } from '../types/index';

/** Pegar aquí la URL del Custom webhook de Make (empieza con https://hook.). Vacía = no se envía nada. */
export const MAKE_ORDER_WEBHOOK_URL = 'https://hook.us2.make.com/nbybfwken7q5oa3nmijeb6fv80rrxplf';

/** Pegar aquí la URL del webhook de estados de Make. Vacía = no se envía nada. */
export const MAKE_STATUS_WEBHOOK_URL = '';

export type OrderStatusWebhookValue = 'preparando' | 'en camino' | 'entregado';

export interface ConfirmedOrderNotice {
  pedido: string; // código visible del pedido (ej. MZ-…)
  correo: string;
  nombre: string;
  productos: string; // "Polo básico (Negro, M) x1; …"
  prendas: number; // total de unidades
  total: number; // en soles, ej. 129.9
  envio: string;
  pago: string;
  estado: string;
}

/** Pegar aquí la URL del 2.º Custom webhook de Make (registro de clientas). Vacía = no se envía nada. */
export const MAKE_SIGNUP_WEBHOOK_URL = 'https://hook.us2.make.com/2pesh2b54t2u2q73vx9s6vcrzdbo1dyc';

export interface NewCustomerNotice {
  correo: string;
  nombre: string;
  metodo: 'Correo' | 'Google';
}

/** Envío común: formulario simple, sin esperar respuesta y sin lanzar errores nunca. */
const send = (url: string, data: object): void => {
  if (!url) return;
  try {
    const body = new URLSearchParams();
    Object.entries(data).forEach(([k, v]) => body.append(k, String(v ?? '')));
    void fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, body }).catch(() => {
      /* el aviso es secundario: el dato ya quedó registrado en Firebase */
    });
  } catch {
    /* idem */
  }
};

export const notifyOrderConfirmed = (o: ConfirmedOrderNotice): void => {
  if (!MAKE_ORDER_WEBHOOK_URL.trim()) return;
  try {
    const payload: ConfirmedOrderNotice = {
      pedido: o.pedido,
      correo: o.correo,
      nombre: o.nombre,
      productos: o.productos,
      prendas: o.prendas,
      total: o.total,
      envio: o.envio,
      pago: o.pago,
      estado: o.estado
    };
    void fetch(MAKE_ORDER_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify(payload)
    }).catch(() => {
      /* el aviso es secundario: el dato ya quedó registrado en Firebase */
    });
  } catch {
    /* idem */
  }
};

/**
 * Bienvenida: se llama SOLO cuando Firebase ya creó la cuenta y el perfil de la clienta.
 * No envía contraseñas ni datos sensibles: solo correo, nombre y método de registro.
 */
export const notifyNewCustomer = (c: NewCustomerNotice): void =>
  send(MAKE_SIGNUP_WEBHOOK_URL, { ...c, correo: c.correo.trim().toLowerCase(), nombre: c.nombre.trim() });

/**
 * Aviso de cambio de estado desde el Portal administrativo ("preparando", "en camino" o "entregado").
 * Se llama SOLO después de que Firestore confirmó el cambio de estado. Falla en silencio sin romper la UI.
 */
export const notifyOrderStatus = (order: Order, estado: OrderStatusWebhookValue): void => {
  if (!MAKE_STATUS_WEBHOOK_URL.trim()) return;
  try {
    const items = Array.isArray(order.items) ? order.items : [];
    const payload = {
      pedido: order.code,
      correo: order.customerEmail || '',
      nombre: order.customerName || order.shippingAddress?.fullName || '',
      productos: items.map((l) => `${l.productName} (${l.colorName}, ${l.size}) x${l.quantity}`).join('; '),
      prendas: items.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0),
      total: (order.totalCents || 0) / 100,
      envio: SHIPPING_OPTIONS[order.shippingMethod]?.label || order.shippingMethod || '',
      pago: paymentLabel(order.paymentMethod || ''),
      estado
    };
    void fetch(MAKE_STATUS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify(payload)
    }).catch(() => {
      /* el aviso es secundario: el cambio de estado ya quedó registrado en Firebase */
    });
  } catch {
    /* idem */
  }
};