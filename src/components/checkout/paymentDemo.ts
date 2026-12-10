/**
 * MIRIZ C1.3.1 · Lógica de los formularios de pago (sin interfaz). Sitio de demostración académica.
 *
 * - Yape y Plin: cualquier celular de 9 dígitos que empiece con 9 y cualquier código de 6 dígitos.
 * - Tarjeta: titular, vencimiento futuro y CVV libres (con su formato). El NÚMERO solo puede ser una de las
 *   tarjetas de prueba de TEST_CARDS, y la tarjeta elegida decide el resultado.
 * - GUARDIA DEL NÚMERO DE TARJETA: el campo solo conserva lo que coincide con el comienzo de alguna tarjeta de
 *   prueba; si se escribe o pega otra cosa, se vacía. Así una tarjeta real nunca se puede completar.
 * - Transferencia: cualquier número de operación de 4 a 20 caracteres (letras, números y guiones).
 * - Los mensajes nunca repiten lo que se escribió. Nada de esto se guarda ni se envía: los valores viven solo
 *   en el estado del formulario.
 */
import { TEST_CARDS, type CardBrand, type TestCard } from '../../config/commerce';

export type FieldState = 'empty' | 'format' | 'mismatch' | 'valid';
export interface FieldCheck {
  state: FieldState;
  message: string;
}

export const onlyDigits = (s: string) => s.replace(/\D/g, '');

// ---------------------------------------------------------------------------
// Tarjetas
// ---------------------------------------------------------------------------
/** Marca según el comienzo del número (solo para mostrarla y para el largo del CVV). */
export const cardBrand = (digits: string): CardBrand | null => {
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  return null;
};
export const cardLength = (digits: string) => (cardBrand(digits) === 'amex' ? 15 : 16);
export const cvvLength = (digits: string) => (cardBrand(digits) === 'amex' ? 4 : 3);

/** Control de dígitos de las tarjetas (algoritmo de Luhn). */
export const luhnOk = (digits: string) => {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
};

export const findTestCard = (digits: string): TestCard | undefined => TEST_CARDS.find((c) => c.number === digits);

/** Guardia del número de tarjeta: solo se conserva el comienzo de alguna tarjeta de prueba. */
export const guardCardNumber = (raw: string): { digits: string; violated: boolean } => {
  const digits = onlyDigits(raw);
  if (!digits) return { digits: '', violated: false };
  return TEST_CARDS.some((c) => c.number.startsWith(digits)) ? { digits, violated: false } : { digits: '', violated: true };
};

// ---------------------------------------------------------------------------
// Formatos de presentación
// ---------------------------------------------------------------------------
export const formatPhone = (d: string) => [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(' ');
/** 4-4-4-4 (Visa y Mastercard) o 4-6-5 (American Express). */
export const formatCardNumber = (d: string) => {
  if (cardBrand(d) === 'amex') return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(' ');
  return (d.match(/.{1,4}/g) || []).join(' ');
};
/** «1230» → «12/30»; respeta lo que se borra. */
export const formatExpiry = (raw: string) => {
  const d = onlyDigits(raw).slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`;
};
export const normalizeHolder = (raw: string) =>
  raw.toUpperCase().replace(/[^A-ZÁÉÍÓÚÜÑ ]/g, '').replace(/\s{2,}/g, ' ').replace(/^\s+/, '').slice(0, 26);
export const normalizeOperation = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);

// ---------------------------------------------------------------------------
// Validaciones (cada una devuelve estado + mensaje comprensible)
// ---------------------------------------------------------------------------
const ok = (message: string): FieldCheck => ({ state: 'valid', message });
const empty = (message: string): FieldCheck => ({ state: 'empty', message });
const format = (message: string): FieldCheck => ({ state: 'format', message });
const mismatch = (message: string): FieldCheck => ({ state: 'mismatch', message });

export const checkPhone = (digits: string): FieldCheck => {
  if (!digits) return empty('Ingresa tu número de celular.');
  if (digits.length !== 9 || digits[0] !== '9') return format('El celular debe tener 9 dígitos y empezar con 9.');
  return ok('Celular válido.');
};

/** Código numérico de longitud fija (aprobación, autorización o verificación). */
export const checkCode = (digits: string, length: number, what = 'código'): FieldCheck => {
  if (!digits) return empty(`Ingresa el ${what} de ${length} dígitos.`);
  if (!/^\d+$/.test(digits) || digits.length !== length) return format(`El ${what} tiene ${length} dígitos.`);
  return ok(`${what.charAt(0).toUpperCase()}${what.slice(1)} completo.`);
};

export const checkHolder = (value: string): FieldCheck => {
  const v = value.trim();
  if (!v) return empty('Ingresa el nombre del titular.');
  if (v.replace(/ /g, '').length < 2) return format('El nombre debe tener al menos 2 letras.');
  return ok('Nombre válido.');
};

export const checkCardNumber = (digits: string): FieldCheck => {
  if (!digits) return empty('Ingresa el número de tarjeta.');
  const len = cardLength(digits);
  if (digits.length < len) return format(`El número de tarjeta tiene ${len} dígitos.`);
  if (!luhnOk(digits) || !findTestCard(digits)) return mismatch('Usa una de las tarjetas de prueba de la tienda.');
  return ok('Tarjeta válida.');
};

export const checkExpiry = (value: string, now = new Date()): FieldCheck => {
  if (!value) return empty('Ingresa la fecha de vencimiento (MM/AA).');
  const m = /^(\d{2})\/(\d{2})$/.exec(value);
  if (!m) return format('Usa el formato MM/AA.');
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return format('El mes debe estar entre 01 y 12.');
  const endOfMonth = new Date(year, month, 0, 23, 59, 59);
  if (endOfMonth < now) return format('La tarjeta está vencida.');
  if (year > now.getFullYear() + 20) return format('Revisa el año de vencimiento.');
  return ok('Fecha válida.');
};

export const checkCvv = (digits: string, cardDigits: string): FieldCheck => {
  const len = cvvLength(cardDigits);
  if (!digits) return empty(`Ingresa el CVV de ${len} dígitos.`);
  if (!/^\d+$/.test(digits) || digits.length !== len) return format(`El CVV tiene ${len} dígitos.`);
  return ok('CVV completo.');
};

export const checkOperation = (value: string): FieldCheck => {
  if (!value) return empty('Ingresa el número de operación.');
  const alnum = value.replace(/-/g, '');
  if (value.length > 20 || alnum.length < 4 || !/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(value)) {
    return format('Usa de 4 a 20 letras o números (puedes incluir guiones).');
  }
  return ok('Número de operación válido.');
};

export const GUARD_MESSAGE = {
  card: 'Esta tienda solo acepta las tarjetas de prueba. Usa «Completar con datos de prueba».'
};

/** Cuota referencial en céntimos (redondeo hacia arriba al céntimo). */
export const installmentCents = (totalCents: number, n: number) => Math.ceil(totalCents / n);

/** Copia un texto al portapapeles (con alternativa para navegadores sin la API moderna). */
export const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* se intenta la alternativa */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const done = document.execCommand('copy');
    document.body.removeChild(ta);
    return done;
  } catch {
    return false;
  }
};

/** Atributos para que el navegador y los gestores de contraseñas no ofrezcan ni guarden datos de pago. */
export const NO_AUTOFILL = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other'
} as const;
