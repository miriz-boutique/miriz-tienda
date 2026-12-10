import type { PaymentMethodId, ShippingAddress, ShippingMethodId } from '../types/index';

const CHECKOUT_DRAFT_KEY = 'miriz_checkout_draft_v1';

export interface CheckoutDraft {
  uid: string;
  address: ShippingAddress;
  shippingMethod: ShippingMethodId;
  paymentMethod: PaymentMethodId;
}

const VALID_SHIPPING: ShippingMethodId[] = ['estandar', 'express'];
const VALID_PAYMENT: PaymentMethodId[] = ['yape', 'plin', 'tarjeta'];

export const clearCheckoutDraft = () => {
  try {
    sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    /* almacenamiento no disponible */
  }
};

export const readCheckoutDraft = (uid?: string | null): CheckoutDraft | null => {
  if (!uid) return null;
  try {
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CheckoutDraft> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.uid !== uid) {
      if (parsed && parsed.uid && parsed.uid !== uid) {
        clearCheckoutDraft();
      }
      return null;
    }
    const a = parsed.address;
    if (!a || typeof a !== 'object') return null;
    const shippingMethod = VALID_SHIPPING.includes(parsed.shippingMethod as ShippingMethodId)
      ? (parsed.shippingMethod as ShippingMethodId)
      : 'estandar';
    const paymentMethod = VALID_PAYMENT.includes(parsed.paymentMethod as PaymentMethodId)
      ? (parsed.paymentMethod as PaymentMethodId)
      : 'yape';
    return {
      uid,
      address: {
        fullName: typeof a.fullName === 'string' ? a.fullName : '',
        phone: typeof a.phone === 'string' ? a.phone : '',
        department: typeof a.department === 'string' ? a.department : 'Lima',
        province: typeof a.province === 'string' ? a.province : 'Lima',
        district: typeof a.district === 'string' ? a.district : '',
        addressLine: typeof a.addressLine === 'string' ? a.addressLine : '',
        reference: typeof a.reference === 'string' ? a.reference : ''
      },
      shippingMethod,
      paymentMethod
    };
  } catch {
    return null;
  }
};

export const saveCheckoutDraft = (draft: CheckoutDraft) => {
  if (!draft.uid) return;
  try {
    const sanitized: CheckoutDraft = {
      uid: draft.uid,
      address: {
        fullName: draft.address.fullName,
        phone: draft.address.phone,
        department: draft.address.department,
        province: draft.address.province,
        district: draft.address.district,
        addressLine: draft.address.addressLine,
        reference: draft.address.reference || ''
      },
      shippingMethod: draft.shippingMethod,
      paymentMethod: draft.paymentMethod
    };
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(sanitized));
  } catch {
    /* almacenamiento no disponible */
  }
};
