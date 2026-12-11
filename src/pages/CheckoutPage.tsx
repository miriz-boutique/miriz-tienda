/**
 * MIRIZ · Finalizar compra (flujo definitivo de pedidos).
 * - Los visitantes ven su carrito; para CONFIRMAR deben iniciar sesión (el carrito se conserva).
 * - Antes de enviar, la app revisa producto, variante, precio y stock (aviso temprano para la clienta).
 * - La compra la confirma el SERVIDOR (función placeOrder): vuelve a validar todo contra el catálogo,
 *   crea el pedido «Confirmado» y descuenta el stock en una sola transacción.
 * - Un ID fijo por intento: un doble clic, una recarga o una respuesta perdida no duplican el pedido
 *   ni el descuento.
 * - El carrito se vacía SOLO después de que el servidor confirma la compra.
 * - Pago en un sitio de demostración académica: Yape, Plin y tarjetas de prueba. Lo escrito vive
 *   solo en el formulario: no se envía ni se guarda. Nunca se indica que se hizo o verificó un cobro real.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, ShoppingBag, AlertTriangle, Info } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import { AuthModal } from '../components/AuthModal';
import { imagesForColor } from '../config/productMedia';
import { DEMO_PAYMENT_NOTE, PAYMENT_METHODS, SHIPPING_OPTIONS, formatSoles, paymentLabel, toCents } from '../config/commerce';
import {
  computeTotals,
  describeOrderError,
  newOrderId,
  placeOrder,
  PlaceOrderError,
  revalidateCart,
  STATUS_LABEL,
  validateCheckout,
  type CartIssue
} from '../services/orderService';
import { notifyOrderConfirmed } from '../services/makeNotify'; // semana 10: aviso a Make (solo registra y avisa)
import type { OrderItem, OrderStatus, PaymentMethodId, ShippingAddress, ShippingMethodId } from '../types/index';
import { PaymentMethodPicker } from '../components/checkout/PaymentMethodPicker';
import { WalletPayment, type WalletState } from '../components/checkout/WalletPayment';
import { CardPayment, type CardState } from '../components/checkout/CardPayment';
import { ProcessingDialog, VerificationDialog } from '../components/checkout/DemoDialogs';
import { WALLET_ACCENT } from '../components/checkout/PaymentInstructions';
import { clearCheckoutDraft, readCheckoutDraft, saveCheckoutDraft } from '../utils/checkoutDraft';

// v2: el código del pedido lo genera el servidor; el intento solo guarda el ID.
const ATTEMPT_KEY = 'miriz_checkout_attempt_v2';

interface Attempt {
  orderId: string;
  signature: string;
}

const readAttempt = (): Attempt | null => {
  try {
    const raw = sessionStorage.getItem(ATTEMPT_KEY);
    return raw ? (JSON.parse(raw) as Attempt) : null;
  } catch {
    return null;
  }
};
const saveAttempt = (a: Attempt | null) => {
  try {
    if (a) sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(a));
    else sessionStorage.removeItem(ATTEMPT_KEY);
  } catch {
    /* almacenamiento no disponible */
  }
};

const label = 'block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1';
const input =
  'w-full text-base sm:text-sm px-3 py-2.5 rounded-lg border border-gray-200 bg-[#FAF8F5] text-[#102B50] focus:outline-none focus:border-[#102B50]/40';
const card = 'bg-white rounded-2xl border border-[#E9E9EC] p-5 sm:p-6 shadow-xs space-y-4';

/** Qué muestra la confirmación del pedido. */
type DoneFlow = 'registrado';
interface Done {
  code: string;
  totalCents: number;
  paymentMethod: PaymentMethodId;
  flow: DoneFlow;
  /** Copia de las líneas del pedido creado (para mostrar los productos). */
  lines: OrderItem[];
  /** Estado que devolvió el servidor («confirmado»; un reintento de un pedido antiguo podría traer otro). */
  status: string;
}

type Dialog =
  | { kind: 'processing'; title: string; message: string; successMessage: string; accent: string; phase: 'working' | 'success' }
  | { kind: 'verification' }
  | null;

const CARD_REJECTED = 'Tu banco rechazó la operación por fondos insuficientes. Prueba con otra tarjeta u otro método de pago.';

type RequiredShippingField = 'fullName' | 'phone' | 'department' | 'province' | 'district' | 'addressLine';

const getShippingFieldErrors = (a: ShippingAddress): Partial<Record<RequiredShippingField | 'reference', string>> => {
  const err: Partial<Record<RequiredShippingField | 'reference', string>> = {};
  const name = a.fullName.trim();
  const phone = a.phone.trim();
  const dep = a.department.trim();
  const prov = a.province.trim();
  const dist = a.district.trim();
  const addr = a.addressLine.trim();
  const ref = (a.reference || '').trim();

  if (!name) err.fullName = 'Escribe el nombre de quien recibe.';
  else if (name.length > 120) err.fullName = 'El nombre admite hasta 120 caracteres.';

  if (!phone) err.phone = 'Ingresa tu teléfono.';
  else if (!/^[+\d][\d\s-]{5,19}$/.test(phone) || phone.length < 6 || phone.length > 20) {
    err.phone = 'Escribe un teléfono válido (solo números, mín. 6 dígitos).';
  }

  if (!dep) err.department = 'Escribe el departamento.';
  else if (dep.length > 60) err.department = 'El departamento admite hasta 60 caracteres.';

  if (!prov) err.province = 'Escribe la provincia.';
  else if (prov.length > 60) err.province = 'La provincia admite hasta 60 caracteres.';

  if (!dist) err.district = 'Escribe el distrito.';
  else if (dist.length > 60) err.district = 'El distrito admite hasta 60 caracteres.';

  if (!addr) err.addressLine = 'Escribe la dirección.';
  else if (addr.length > 200) err.addressLine = 'La dirección admite hasta 200 caracteres.';

  if (ref.length > 200) err.reference = 'La referencia admite hasta 200 caracteres.';

  return err;
};

export const CheckoutPage: React.FC = () => {
  const { items, subtotal, clearCart, replaceItems } = useCart();
  const { user, userProfile } = useAuth();
  const { navigateTo } = useNavigation();

  const defaultAddress: ShippingAddress = {
    fullName: '',
    phone: '',
    department: '',
    province: '',
    district: '',
    addressLine: '',
    reference: ''
  };
  const initialDraft = useMemo(() => readCheckoutDraft(user?.uid), []);

  const [authOpen, setAuthOpen] = useState(false);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethodId>(initialDraft?.shippingMethod ?? 'estandar');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(initialDraft?.paymentMethod ?? 'yape');
  const [address, setAddress] = useState<ShippingAddress>(initialDraft?.address ?? defaultAddress);
  const hydratedUidRef = useRef<string | null>(initialDraft && user?.uid ? user.uid : null);
  const [issues, setIssues] = useState<CartIssue[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [done, setDone] = useState<Done | null>(null);

  // Estado del pago (los valores escritos NO suben aquí: solo «listo / no listo» y el resultado de la tarjeta)
  const [walletState, setWalletState] = useState<WalletState | null>(null);
  const [cardState, setCardState] = useState<CardState | null>(null);
  const [revealPayment, setRevealPayment] = useState(false);
  const [revealShipping, setRevealShipping] = useState(false);
  const [touchedShipping, setTouchedShipping] = useState<Partial<Record<keyof ShippingAddress, boolean>>>({});
  const [cardNotice, setCardNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const dialogResolve = useRef<((ok: boolean) => void) | null>(null);
  const timers = useRef<number[]>([]);
  const shippingRef = useRef<HTMLDivElement>(null);
  const paymentRef = useRef<HTMLDivElement>(null);

  // Copias en refs: «Confirmar» siempre lee el último estado aunque se pulse justo después de un cambio.
  const walletRef = useRef<WalletState | null>(null);
  const cardRef = useRef<CardState | null>(null);
  const onWalletState = useCallback((s: WalletState) => { walletRef.current = s; setWalletState(s); }, []);
  const onCardState = useCallback((s: CardState) => { cardRef.current = s; setCardState(s); }, []);

  useEffect(() => () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    dialogResolve.current?.(false);
  }, []);

  const persistDraft = useCallback(
    (nextAddress: ShippingAddress, nextShipping: ShippingMethodId, nextPayment: PaymentMethodId) => {
      if (!user?.uid) return;
      saveCheckoutDraft({
        uid: user.uid,
        address: nextAddress,
        shippingMethod: nextShipping,
        paymentMethod: nextPayment
      });
    },
    [user?.uid]
  );

  const changeMethod = (m: PaymentMethodId) => {
    if (m === paymentMethod) return;
    walletRef.current = null;
    cardRef.current = null;
    setWalletState(null);
    setCardState(null);
    setRevealPayment(false);
    setCardNotice(null);
    setErrors([]);
    setPaymentMethod(m);
    persistDraft(address, shippingMethod, m);
  };

  const changeShipping = (s: ShippingMethodId) => {
    setShippingMethod(s);
    persistDraft(address, s, paymentMethod);
  };

  // Restaura borrador de sessionStorage (si existe para esta cuenta) o sugiere datos del perfil una vez.
  useEffect(() => {
    if (!user?.uid) {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === user.uid) return;

    const draft = readCheckoutDraft(user.uid);
    if (draft) {
      setAddress(draft.address);
      setShippingMethod(draft.shippingMethod);
      setPaymentMethod(draft.paymentMethod);
      hydratedUidRef.current = user.uid;
      return;
    }

    if (!userProfile) return;
    const a = userProfile.addresses?.[0];
    setAddress((prev) => ({
      fullName: prev.fullName || a?.fullName || userProfile.fullName || '',
      phone: prev.phone || a?.phone || userProfile.phone || '',
      department: prev.department || a?.department || '',
      province: prev.province || a?.province || '',
      district: prev.district || a?.district || '',
      addressLine: prev.addressLine || a?.addressLine || '',
      reference: prev.reference || a?.reference || ''
    }));
    hydratedUidRef.current = user.uid;
  }, [user?.uid, userProfile]);

  // Revisión inicial de disponibilidad y precios (actualiza el carrito si algo cambió)
  const runCheck = async (): Promise<OrderItem[] | null> => {
    setChecking(true);
    try {
      const r = await revalidateCart(items);
      setIssues(r.issues);
      if (r.issues.length) replaceItems(r.refreshedItems);
      return r.issues.length ? null : r.lines;
    } catch (e) {
      setErrors([describeOrderError(e, 'cliente')]);
      return null;
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (items.length && !done) void runCheck();
    // Solo al entrar a la página; antes de confirmar se vuelve a revisar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewTotals = useMemo(() => {
    const subtotalCents = items.reduce((acc, i) => acc + toCents(i.unitPrice) * i.quantity, 0);
    const shippingCents = SHIPPING_OPTIONS[shippingMethod].priceCents;
    return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
  }, [items, subtotal, shippingMethod]);

  const setField = (k: keyof ShippingAddress, v: string) => {
    setAddress((prev) => {
      const next = { ...prev, [k]: v };
      persistDraft(next, shippingMethod, paymentMethod);
      return next;
    });
    setErrors([]); // los avisos se vuelven a calcular al pulsar «Confirmar pedido»
  };

  // ---------------------------------------------------------------------------
  // Pago: ¿qué falta y cuándo se crea el pedido?
  // ---------------------------------------------------------------------------
  const isWallet = paymentMethod === 'yape' || paymentMethod === 'plin';
  const shippingFieldErrors = useMemo(() => getShippingFieldErrors(address), [address]);
  const shippingReady = Object.keys(shippingFieldErrors).length === 0;
  const paymentReady = isWallet ? Boolean(walletState?.ready) : Boolean(cardState?.ready);
  const paymentSummary =
    isWallet ? `${paymentLabel(paymentMethod)} · ${paymentMethod === 'yape' ? 'Celular con código' : 'Autorización'}` : paymentLabel(paymentMethod);

  const touchShipping = (k: keyof ShippingAddress) => {
    setTouchedShipping((prev) => (prev[k] ? prev : { ...prev, [k]: true }));
  };

  const shippingFieldUi = (k: keyof ShippingAddress, isRequired = true) => {
    const err = shippingFieldErrors[k];
    const value = (address[k] || '').trim();
    const showErr = Boolean(
      err && (touchedShipping[k] || revealShipping || paymentReady || value.length > 0)
    );
    const pending = Boolean(isRequired && err && !showErr);
    const cls = `${input} ${
      showErr
        ? '!border-red-400 bg-red-50/30 focus:!border-red-500'
        : pending
          ? '!border-amber-300'
          : ''
    }`;
    return { err, showErr, pending, cls };
  };

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  /** Muestra «Verificando…». Resuelve false si la clienta cancela. */
  const runProcessing = (d: Omit<Extract<Dialog, { kind: 'processing' }>, 'kind' | 'phase'>, withSuccess: boolean) =>
    new Promise<boolean>((resolve) => {
      dialogResolve.current = resolve;
      setDialog({ kind: 'processing', phase: 'working', ...d });
      later(() => {
        if (dialogResolve.current !== resolve) return;
        if (!withSuccess) {
          dialogResolve.current = null;
          setDialog(null);
          resolve(true);
          return;
        }
        setDialog({ kind: 'processing', phase: 'success', ...d });
        later(() => {
          if (dialogResolve.current !== resolve) return;
          dialogResolve.current = null;
          setDialog(null);
          resolve(true);
        }, 900);
      }, 1500);
    });

  const runVerification = () =>
    new Promise<boolean>((resolve) => {
      dialogResolve.current = resolve;
      setDialog({ kind: 'verification' });
    });

  const closeDialog = (ok: boolean) => {
    const r = dialogResolve.current;
    dialogResolve.current = null;
    setDialog(null);
    r?.(ok);
  };

  const confirm = async () => {
    if (submittingRef.current) return; // doble clic
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const w = walletRef.current;
    const c = cardRef.current;
    const shippingErrsNow = getShippingFieldErrors(address);
    const shippingOkNow = Object.keys(shippingErrsNow).length === 0;
    const readyNow = isWallet ? Boolean(w?.ready) : Boolean(c?.ready);
    // Verificación en pantalla antes de crear el pedido.
    const authFirst = true;
    if (!shippingOkNow || !readyNow) {
      if (!shippingOkNow) setRevealShipping(true);
      if (!readyNow) setRevealPayment(true);
      const msgs = [
        ...Object.values(shippingErrsNow),
        ...(!readyNow ? ['Completa los datos de pago para confirmar tu pedido.'] : [])
      ];
      setErrors(msgs);
      if (!shippingOkNow) {
        shippingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        paymentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setErrors([]);
    setCardNotice(null);
    try {
      // 1) Revalidar contra Firestore justo antes de crear el pedido
      const r = await revalidateCart(items);
      if (r.issues.length) {
        replaceItems(r.refreshedItems);
        setIssues(r.issues);
        setErrors(['Revisamos tu pedido con el catálogo actual y hubo cambios. Revísalos y vuelve a confirmar.']);
        return;
      }
      setIssues([]);
      const lines = r.lines;

      // 2) Validar el formulario de envío
      const formErrors = validateCheckout({ customerName: address.fullName, lines, shippingMethod, paymentMethod, address });
      if (formErrors.length) {
        setErrors(formErrors);
        return;
      }
      const totals = computeTotals(lines, shippingMethod);

      // 3) Verificación en pantalla (no se conecta con nadie ni guarda nada)
      if (authFirst) {
        if (paymentMethod === 'tarjeta') {
          const outcome = cardRef.current?.outcome ?? 'aprobada';
          if (outcome === 'verificacion') {
            const verified = await runVerification();
            if (!verified) {
              setErrors(['Cancelaste la verificación. No se creó ningún pedido y tu carrito se conserva.']);
              return;
            }
          }
          const finished = await runProcessing(
            {
              title: 'Pago con tarjeta',
              message: 'Verificando los datos de tu tarjeta…',
              successMessage: 'Datos verificados.',
              accent: '#102B50'
            },
            outcome !== 'rechazada'
          );
          if (!finished) {
            setErrors(['Cancelaste la verificación. No se creó ningún pedido y tu carrito se conserva.']);
            return;
          }
          if (outcome === 'rechazada') {
            setCardNotice(CARD_REJECTED);
            return; // no se crea el pedido
          }
        } else {
          const plin = paymentMethod === 'plin';
          const ok = await runProcessing(
            {
              title: plin ? 'Pago con Plin' : 'Pago con Yape',
              message: plin ? `Verificando la autorización de ${walletRef.current?.bank || 'tu banco'}…` : 'Verificando el código de aprobación…',
              successMessage: plin ? 'Autorización verificada.' : 'Código verificado.',
              accent: WALLET_ACCENT[paymentMethod]
            },
            true
          );
          if (!ok) {
            setErrors(['Cancelaste la verificación. No se creó ningún pedido y tu carrito se conserva.']);
            return;
          }
        }
      }

      // 4) Mismo ID para reintentos del MISMO pedido (evita duplicados). Solo el método, sin datos de pago.
      const signature = JSON.stringify({ u: user.uid, l: lines.map((l) => [l.variantId, l.quantity, l.unitPriceCents]), shippingMethod, paymentMethod, totals: totals.totalCents, a: address });
      let attempt = readAttempt();
      if (!attempt || attempt.signature !== signature) {
        attempt = { orderId: newOrderId(), signature };
        saveAttempt(attempt);
      }

      // 5) La transacción confirma la compra y descuenta el stock; el carrito se vacía solo si salió bien
      const placed = await placeOrder({
        orderId: attempt.orderId,
        customerName: userProfile?.fullName || address.fullName,
        lines,
        shippingMethod,
        paymentMethod,
        address
      });
      // Aviso a Make (hoja + correo): solo si el pedido es nuevo; nunca afecta la compra.
      if (placed.created) {
        const unitsTotal = (placed.items?.length ? placed.items : lines).reduce((a, l) => a + l.quantity, 0);
        notifyOrderConfirmed({
          pedido: placed.code,
          correo: user.email || userProfile?.email || '',
          nombre: userProfile?.fullName || address.fullName,
          productos: (placed.items?.length ? placed.items : lines).map((l) => `${l.productName} (${l.colorName}, ${l.size}) x${l.quantity}`).join('; '),
          prendas: unitsTotal,
          total: placed.totalCents / 100,
          envio: SHIPPING_OPTIONS[shippingMethod].label,
          pago: paymentLabel(paymentMethod),
          estado: 'Confirmado'
        });
      }
      const flow: DoneFlow = 'registrado';
      clearCart();
      saveAttempt(null);
      clearCheckoutDraft();
      setDone({
        code: placed.code,
        totalCents: placed.totalCents,
        paymentMethod,
        flow,
        lines: placed.items?.length ? placed.items : lines,
        status: placed.status
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      if (e instanceof PlaceOrderError) {
        // El catálogo cambió justo antes de comprar: no se creó el pedido ni se descontó stock.
        try {
          const r = await revalidateCart(items);
          replaceItems(r.refreshedItems);
        } catch {
          /* se muestran igual los avisos del servidor */
        }
        setIssues(e.issues);
        setErrors(['No se confirmó la compra porque algo cambió en el catálogo. No se descontó stock y tu carrito se actualizó: revísalo y vuelve a confirmar.']);
      } else {
        setErrors([describeOrderError(e, 'cliente')]);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Pedido recibido
  // ---------------------------------------------------------------------------
  if (done) {
    const pm = PAYMENT_METHODS.find((p) => p.id === done.paymentMethod) || PAYMENT_METHODS[0];
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16" data-testid="checkout-done" data-flow={done.flow}>
        <div className={card + ' text-center !space-y-5'}>
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="font-editorial text-3xl font-semibold text-[#102B50]">¡Compra confirmada!</h1>
            <p className="text-sm text-gray-600">Tu pedido quedó confirmado y ya reservamos tus prendas.</p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Número de pedido</span>
            <div className="font-mono text-xl font-bold text-[#102B50]" data-testid="order-code">{done.code}</div>
            <div className="text-xs text-gray-600">
              Estado: <b data-testid="done-status">{done.status === 'confirmado' ? 'Confirmado' : STATUS_LABEL[done.status as OrderStatus] || done.status}</b>
            </div>
          </div>
          <div className="text-left rounded-xl border border-[#E9E9EC] p-3 sm:p-4 space-y-3" data-testid="done-summary">
            <ul className="divide-y divide-gray-100" data-testid="done-lines">
              {done.lines.map((l) => (
                <li key={l.lineId} className="py-2.5 flex gap-3 items-start">
                  {l.productImage ? (
                    <img src={l.productImage} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0 bg-gray-50" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#102B50] leading-snug line-clamp-2">{l.productName}</div>
                    <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full border border-black/15 flex-shrink-0" style={{ backgroundColor: l.colorHex }} />
                        {l.colorName}
                      </span>
                      <span>· Talla {l.size} · {l.quantity} × {formatSoles(l.unitPriceCents)}</span>
                    </div>
                    <div className="sm:hidden font-mono text-sm text-[#102B50] mt-0.5">{formatSoles(l.subtotalCents)}</div>
                  </div>
                  <div className="hidden sm:block font-mono text-sm text-[#102B50] flex-shrink-0">{formatSoles(l.subtotalCents)}</div>
                </li>
              ))}
            </ul>
            <div className="flex justify-between items-baseline border-t border-gray-100 pt-2">
              <span className="text-sm font-semibold text-[#102B50]">Total</span>
              <span className="font-mono text-base font-bold text-[#102B50]" data-testid="done-total">{formatSoles(done.totalCents)}</span>
            </div>
          </div>
          <div className="text-left rounded-xl border border-[#E9E9EC] p-3 sm:p-4 space-y-3" data-testid="done-payment">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-gray-500 uppercase tracking-wider font-semibold text-[11px]">Método de pago</span>
              <b className="text-[#102B50] text-sm text-right" data-testid="done-payment-label">{pm.label}</b>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed" data-testid="done-payment-demo">
              Puedes seguir el estado de tu pedido en Mis pedidos.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigateTo('mi-cuenta')}
              className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              data-testid="done-orders"
            >
              Consulta el estado de tu pedido
            </button>
            <button
              type="button"
              onClick={() => navigateTo('colecciones')}
              className="px-6 py-2.5 bg-white border border-[#E9E9EC] text-[#102B50] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
            >
              Seguir comprando
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Carrito vacío
  // ---------------------------------------------------------------------------
  if (!items.length) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 mx-auto text-[#102B50]/40" />
        <h1 className="font-editorial text-3xl font-semibold text-[#102B50]">Tu carrito está vacío</h1>
        {issues.length > 0 && (
          <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 text-left list-disc pl-6" role="status" data-testid="checkout-issues">
            {issues.map((i) => <li key={i.lineId + i.kind}>{i.message}</li>)}
          </ul>
        )}
        <button
          type="button"
          onClick={() => navigateTo('colecciones')}
          className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
        >
          Ver colecciones
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Formulario + resumen
  // ---------------------------------------------------------------------------
  const buttonText = submitting ? 'Confirmando compra…' : checking ? 'Revisando disponibilidad…' : 'Confirmar pedido';
  const buttonDisabled = submitting || checking || !shippingReady || !paymentReady;
  const confirmHint = !user
    ? null
    : !shippingReady && !paymentReady
      ? 'Completa tus datos de envío · Completa los datos de pago'
      : !shippingReady
        ? 'Completa tus datos de envío'
        : !paymentReady
          ? 'Completa los datos de pago'
          : null;

  return (
    <div className={`max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 ${user ? 'pb-32 lg:pb-10' : 'pb-10'} space-y-6`} data-testid="checkout">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigateTo('colecciones')} className="p-2 rounded-lg border border-[#E9E9EC] bg-white text-[#102B50] cursor-pointer" aria-label="Volver">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102B50]">Finalizar compra</h1>
          <p className="text-xs text-gray-500">Revisa tus datos, elige cómo pagar y confirma tu pedido.</p>
        </div>
      </div>

      {issues.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-1" role="status" data-testid="checkout-issues">
          <div className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Actualizamos tu carrito con el catálogo actual:</div>
          <ul className="list-disc pl-5">{issues.map((i) => <li key={i.lineId + i.kind}>{i.message}</li>)}</ul>
        </div>
      )}
      {errors.length > 0 && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700" role="alert" data-testid="checkout-errors">
          <ul className="list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {!user ? (
            <div className={card + ' text-center'}>
              <Lock className="w-8 h-8 mx-auto text-[#102B50]/60" />
              <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">Inicia sesión para confirmar tu compra</h2>
              <p className="text-xs text-gray-600 max-w-sm mx-auto">
                Tu carrito se conserva: productos, colores, tallas y cantidades seguirán aquí después de iniciar sesión.
              </p>
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Iniciar sesión o crear cuenta
              </button>
            </div>
          ) : (
            <>
              <div className={card + ' scroll-mt-24'} ref={shippingRef} data-testid="shipping-section">
                <h2 className="font-editorial text-xl font-semibold text-[#102B50]">Datos de envío</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(() => {
                    const f = shippingFieldUi('fullName');
                    return (
                      <div className="sm:col-span-2">
                        <label className={label} htmlFor="co-name">
                          Nombre de quien recibe
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-name"
                          className={f.cls}
                          value={address.fullName}
                          onChange={(e) => setField('fullName', e.target.value)}
                          onBlur={() => touchShipping('fullName')}
                          aria-invalid={f.showErr || undefined}
                          autoComplete="name"
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('phone');
                    return (
                      <div>
                        <label className={label} htmlFor="co-phone">
                          Teléfono
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-phone"
                          className={f.cls}
                          inputMode="tel"
                          value={address.phone}
                          onChange={(e) => setField('phone', e.target.value)}
                          onBlur={() => touchShipping('phone')}
                          aria-invalid={f.showErr || undefined}
                          autoComplete="tel"
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('department');
                    return (
                      <div>
                        <label className={label} htmlFor="co-dep">
                          Departamento
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-dep"
                          className={f.cls}
                          placeholder="Ej. Lima"
                          value={address.department}
                          onChange={(e) => setField('department', e.target.value)}
                          onBlur={() => touchShipping('department')}
                          aria-invalid={f.showErr || undefined}
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('province');
                    return (
                      <div>
                        <label className={label} htmlFor="co-prov">
                          Provincia
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-prov"
                          className={f.cls}
                          placeholder="Ej. Lima"
                          value={address.province}
                          onChange={(e) => setField('province', e.target.value)}
                          onBlur={() => touchShipping('province')}
                          aria-invalid={f.showErr || undefined}
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('district');
                    return (
                      <div>
                        <label className={label} htmlFor="co-dist">
                          Distrito
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-dist"
                          className={f.cls}
                          value={address.district}
                          onChange={(e) => setField('district', e.target.value)}
                          onBlur={() => touchShipping('district')}
                          aria-invalid={f.showErr || undefined}
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('addressLine');
                    return (
                      <div className="sm:col-span-2">
                        <label className={label} htmlFor="co-addr">
                          Dirección
                          {f.pending && <span className="ml-1.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">· Obligatorio</span>}
                        </label>
                        <input
                          id="co-addr"
                          className={f.cls}
                          value={address.addressLine}
                          onChange={(e) => setField('addressLine', e.target.value)}
                          onBlur={() => touchShipping('addressLine')}
                          aria-invalid={f.showErr || undefined}
                          autoComplete="street-address"
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                  {(() => {
                    const f = shippingFieldUi('reference', false);
                    return (
                      <div className="sm:col-span-2">
                        <label className={label} htmlFor="co-ref">Referencia (opcional)</label>
                        <input
                          id="co-ref"
                          className={f.cls}
                          value={address.reference || ''}
                          onChange={(e) => setField('reference', e.target.value)}
                          onBlur={() => touchShipping('reference')}
                          aria-invalid={f.showErr || undefined}
                        />
                        {f.showErr && <p className="mt-1 text-[11px] text-red-700" role="alert">{f.err}</p>}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className={card}>
                <h2 className="font-editorial text-xl font-semibold text-[#102B50]">Envío</h2>
                <div className="space-y-2">
                  {Object.values(SHIPPING_OPTIONS).map((o) => (
                    <label key={o.id} className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer ${shippingMethod === o.id ? 'border-[#102B50] bg-[#FAF8F5]' : 'border-gray-200'}`}>
                      <span className="flex items-center gap-3">
                        <input type="radio" name="shipping" checked={shippingMethod === o.id} onChange={() => changeShipping(o.id)} />
                        <span>
                          <span className="block text-sm font-semibold text-[#102B50]">{o.label}</span>
                          <span className="block text-[11px] text-gray-500">{o.description}</span>
                        </span>
                      </span>
                      <span className="font-mono text-sm text-[#102B50]">{formatSoles(o.priceCents)}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className={card + ' scroll-mt-24'} data-testid="payment-section" ref={paymentRef}>
                <h2 className="font-editorial text-xl font-semibold text-[#102B50]">Selecciona tu método de pago</h2>
                <PaymentMethodPicker value={paymentMethod} onChange={changeMethod} />
                <div className="rounded-xl border border-[#E9E9EC] p-3 sm:p-4" data-testid="payment-panel" data-method={paymentMethod}>
                  {isWallet && (
                    <WalletPayment
                      key={paymentMethod}
                      method={paymentMethod as 'yape' | 'plin'}
                      totalCents={previewTotals.totalCents}
                      reveal={revealPayment}
                      onState={onWalletState}
                    />
                  )}
                  {paymentMethod === 'tarjeta' && (
                    <CardPayment totalCents={previewTotals.totalCents} reveal={revealPayment} notice={cardNotice} onState={onCardState} />
                  )}
                </div>
                <p className="text-[11px] text-gray-400 flex items-center gap-1.5" data-testid="payment-note">
                  <Info className="w-3.5 h-3.5 flex-shrink-0" /> {DEMO_PAYMENT_NOTE}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Resumen */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 min-w-0">
          <div className={card}>
            <h2 className="font-editorial text-xl font-semibold text-[#102B50]">Tu pedido</h2>
            <ul className="divide-y divide-gray-100">
              {items.map((i) => {
                const thumb = imagesForColor(i.product, i.selectedColor?.name)?.[0] || i.product.images?.[0];
                return (
                  <li key={i.id} className="py-3 flex gap-3">
                    {thumb ? (
                      <img src={thumb} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0 bg-gray-50" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="w-14 h-14 rounded-lg bg-gray-100 flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[#102B50] truncate">{i.product.name}</div>
                      <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full border border-black/15" style={{ backgroundColor: i.selectedColor.hex }} />
                        {i.selectedColor.name} · Talla {i.selectedSize} · × {i.quantity}
                      </div>
                    </div>
                    <div className="font-mono text-sm text-[#102B50]">{formatSoles(toCents(i.unitPrice) * i.quantity)}</div>
                  </li>
                );
              })}
            </ul>
            <div className="space-y-1.5 text-xs text-gray-600 border-t border-gray-100 pt-3">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono text-[#102B50]">{formatSoles(previewTotals.subtotalCents)}</span></div>
              <div className="flex justify-between"><span>{SHIPPING_OPTIONS[shippingMethod].label}</span><span className="font-mono text-[#102B50]">{formatSoles(previewTotals.shippingCents)}</span></div>
              {user && (
                <div className="flex justify-between gap-3"><span>Método de pago</span><span className="text-[#102B50] font-medium text-right" data-testid="summary-payment">{paymentSummary}</span></div>
              )}
              <div className="flex justify-between text-base font-semibold text-[#102B50] pt-2 border-t border-gray-100">
                <span>Total</span><span className="font-mono" data-testid="checkout-total">{formatSoles(previewTotals.totalCents)}</span>
              </div>
            </div>
            {user && (
              <div className="hidden lg:block space-y-2">
                <button
                  type="button"
                  onClick={() => void confirm()}
                  disabled={buttonDisabled}
                  className="w-full py-3 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  data-testid="confirm-desktop"
                >
                  {buttonText}
                </button>
                {confirmHint && <p className="text-[11px] text-[#102B50]/80 text-center" data-testid="confirm-hint-desktop">{confirmHint}</p>}
              </div>
            )}
            <p className="text-[11px] text-gray-400 text-center">Los precios y el stock se verifican con el catálogo antes de enviar.</p>
          </div>
        </div>
      </div>

      {/* Barra fija en celulares: total + «Confirmar pedido» (solo con sesión iniciada) */}
      {user && (
        <div
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E9E9EC] shadow-[0_-6px_18px_rgba(16,43,80,0.08)] px-4 pt-2.5"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          data-testid="mobile-bar"
        >
          <div className="max-w-6xl mx-auto flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] uppercase tracking-wider text-gray-500 truncate">Total · {paymentSummary}</span>
              <span className="block font-mono text-base font-bold text-[#102B50]" data-testid="mobile-total">{formatSoles(previewTotals.totalCents)}</span>
            </div>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={buttonDisabled}
              className="flex-shrink-0 px-5 py-3 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              data-testid="confirm-mobile"
            >
              {buttonText}
            </button>
          </div>
          {confirmHint && <p className="max-w-6xl mx-auto text-[10px] text-[#102B50]/80 mt-1" data-testid="confirm-hint-mobile">{confirmHint}</p>}
        </div>
      )}

      {dialog?.kind === 'processing' && (
        <ProcessingDialog
          title={dialog.title}
          message={dialog.message}
          successMessage={dialog.successMessage}
          accent={dialog.accent}
          phase={dialog.phase}
          totalCents={previewTotals.totalCents}
          onCancel={() => closeDialog(false)}
        />
      )}
      {dialog?.kind === 'verification' && (
        <VerificationDialog totalCents={previewTotals.totalCents} onVerify={() => closeDialog(true)} onCancel={() => closeDialog(false)} />
      )}

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        message="Inicia sesión para confirmar tu compra. Tu carrito se conserva."
        onSuccess={() => setAuthOpen(false)}
      />
    </div>
  );
};
