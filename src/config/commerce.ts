/**
 * MIRIZ C1 · Configuración comercial centralizada.
 *
 * Para cambiar montos de envío, métodos de pago o límites del pedido, edite SOLO este archivo.
 * Los montos se manejan en CÉNTIMOS (enteros) para evitar errores de redondeo:
 * S/ 10.00 = 1000.
 */
import type { PaymentMethodId, ShippingMethodId } from '../types/index';

export interface ShippingOption {
  id: ShippingMethodId;
  label: string;
  description: string;
  priceCents: number;
}

/** Envío. Sin envío gratis por ahora. */
export const SHIPPING_OPTIONS: Record<ShippingMethodId, ShippingOption> = {
  estandar: { id: 'estandar', label: 'Envío estándar', description: 'Entrega estimada de 3 a 5 días hábiles.', priceCents: 1000 },
  express: { id: 'express', label: 'Envío express', description: 'Entrega estimada de 1 a 2 días hábiles.', priceCents: 2000 }
};

export interface PaymentMethodOption {
  id: PaymentMethodId;
  /** Nombre visible para la clienta. */
  label: string;
  /** Línea breve bajo el nombre. */
  hint: string;
  /** Tipo de panel que se despliega al elegirlo. */
  kind: 'billetera' | 'tarjeta';
}

/**
 * MIRIZ C1.3.1 · Métodos de pago (sitio de demostración académica).
 * - No hay pasarela ni conexión con Yape, Plin, bancos ni procesadores: no se procesa ningún pago.
 * - Los formularios aceptan datos de prueba con formato válido (celular, códigos).
 *   La tarjeta solo acepta las tarjetas de prueba de TEST_CARDS: una tarjeta real no se puede completar.
 * - Lo que se escribe vive solo en la memoria del formulario: no se envía a Firestore, no se guarda en el
 *   navegador y no se registra. En Firestore solo se guarda el ID del método, como en C1.
 * - Flujo definitivo: al completar el checkout de demostración el pedido queda «Confirmado» y el stock
 *   se descuenta en el servidor. Ningún texto debe afirmar que se cobró o verificó un pago real.
 */
export const PAYMENT_METHODS: PaymentMethodOption[] = [
  { id: 'yape', label: 'Yape', hint: 'Celular y código de aprobación', kind: 'billetera' },
  { id: 'plin', label: 'Plin', hint: 'Banco, celular y código de autorización', kind: 'billetera' },
  { id: 'tarjeta', label: 'Tarjeta de crédito o débito', hint: 'Visa, Mastercard o American Express', kind: 'tarjeta' }
];

export const paymentLabel = (id: string) => PAYMENT_METHODS.find((p) => p.id === id)?.label || id;

/** ÚNICA aclaración del checkout (bajo los métodos de pago). El carrito tiene la suya. */
export const DEMO_PAYMENT_NOTE =
  'Sitio de demostración académica: no se procesan pagos y tus datos de pago no se guardan ni se envían.';
/** Se conserva el nombre anterior por compatibilidad. */
export const SIMULATED_PAYMENT_NOTICE = DEMO_PAYMENT_NOTE;

/** Línea breve dentro de «Ver datos de prueba» (desplegable, cerrado por defecto). */
export const DEMO_DATA_WARNING = 'No escribas tarjetas, códigos ni claves reales.';

export type CardBrand = 'visa' | 'mastercard' | 'amex';
export type CardOutcome = 'aprobada' | 'verificacion' | 'rechazada';
export interface TestCard {
  number: string;
  brand: CardBrand;
  outcome: CardOutcome;
  /** Texto breve del resultado (se muestra en «Ver tarjetas de prueba»). */
  result: string;
}

/**
 * TARJETAS DE PRUEBA (números públicos que usan las tiendas en su modo de pruebas).
 * Son las ÚNICAS que acepta el formulario y deciden el resultado, como en una pasarela en modo de pruebas.
 */
export const TEST_CARDS: TestCard[] = [
  { number: '4111111111111111', brand: 'visa', outcome: 'aprobada', result: 'Aprobada' },
  { number: '5555555555554444', brand: 'mastercard', outcome: 'aprobada', result: 'Aprobada' },
  { number: '378282246310005', brand: 'amex', outcome: 'aprobada', result: 'Aprobada' },
  { number: '4000000000003220', brand: 'visa', outcome: 'verificacion', result: 'Pide código del banco' },
  { number: '4000000000009995', brand: 'visa', outcome: 'rechazada', result: 'Fondos insuficientes' }
];

export const CARD_BRAND_LABEL: Record<CardBrand, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express' };

/**
 * Valores de ejemplo para «Completar con datos de prueba» (cualquier otro valor con formato válido
 * también se acepta, salvo el número de tarjeta, que debe ser de TEST_CARDS).
 */
export const DEMO_TEST_DATA = {
  phone: '900000000',
  approvalCode: '000000',
  cardHolder: 'CLIENTA MIRIZ',
  cardExpiry: '12/30',
  cardCvv: '123',
  cardCvvAmex: '1234',
  bankVerificationCode: '000000',
  operationNumber: '000123456'
};

/** Bancos que se muestran (solo como texto) en la autorización de Plin. No se guardan. */
export const PLIN_BANKS = ['Interbank', 'BBVA', 'Scotiabank', 'BanBif', 'Otro banco'];

/** Cuotas de tarjeta de crédito (referenciales, sin intereses). */
export const CARD_INSTALLMENTS = [1, 3, 6, 12];

/** Datos bancarios INUTILIZABLES (cuentas en ceros). Se muestran con un único distintivo «Datos de demostración». */
export const DEMO_BANK_DETAILS = {
  bank: 'Banco MIRIZ',
  holder: 'MIRIZ Boutique',
  ruc: '00000000000',
  accountType: 'Cuenta corriente en soles',
  account: '000-0000000-0-00',
  cci: '000-000-000000000000-00',
  currency: 'Soles (S/)'
};

/** Límites del pedido (deben coincidir con las reglas de pedidos de firestore.rules). */
export const ORDER_LIMITS = {
  maxLines: 30,
  /** Productos distintos por pedido. */
  maxDistinctProducts: 10
};

/**
 * MIRIZ · Seguimiento SIMULADO (demostración, sin Cloud Functions).
 * Tras confirmarse la compra, el pedido pasa solo a «Enviado» y luego a «Entregado». Lo hace la app de la
 * clienta cuando abre «Mis pedidos». Cada transición espera 5000 ms (5 segundos).
 */
export const SIM_SHIP_AFTER_MS = 5000; // 5 segundos desde la compra hasta «Enviado»
export const SIM_DELIVER_AFTER_MS = 5000; // 5 segundos desde «Enviado» hasta «Entregado»

export const toCents = (soles: number) => Math.round(soles * 100);
export const formatSoles = (cents: number) => `S/ ${(cents / 100).toFixed(2)}`;
