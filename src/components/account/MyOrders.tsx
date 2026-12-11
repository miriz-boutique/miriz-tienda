/**
 * MIRIZ · Mi cuenta › Mis pedidos (flujo definitivo).
 * Lista en tiempo real de los pedidos de la clienta y detalle con el recorrido
 * Confirmado → Enviado → Entregado. «Cancelado» se muestra como excepción.
 * Pedidos históricos: «Pendiente» y «En preparación» se muestran tal cual (no se convierten);
 * un «Pendiente» histórico se puede seguir cancelando desde aquí, como antes.
 * C1.3.1 (sin cambios): en celulares la barra muestra «Paso N de 3 · Estado»; el nombre del producto
 * ocupa hasta 2 líneas y el color va junto a su círculo.
 * Modo simulación: el pedido avanza solo a «Enviado» y «Entregado» pasado un tiempo (commerce.ts), con la
 * hora de cada paso; «¿Algo salió mal?» y «Hablar con MIRIZ» abren casos de posventa; «Califica tu pedido»
 * se activa al estar entregado (ver OrderSupport.tsx).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronDown, ChevronUp, Headset, ShoppingBag, Star, XCircle, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNavigation } from '../../context/NavigationContext';
import { SHIPPING_OPTIONS, formatSoles, paymentLabel } from '../../config/commerce';
import {
  STATUS_FLOW,
  STATUS_LABEL,
  advanceMyOrderSimulated,
  cancelMyOrder,
  describeOrderError,
  flowStep,
  simulatedDueAt,
  subscribeMyOrders
} from '../../services/orderService';
import { subscribeMyCases } from '../../services/caseService';
import { subscribeMyReviews } from '../../services/reviewService';
import type { Order, OrderStatus } from '../../types/index';
import type { CaseType, ProductReview, SupportCase } from '../../types/postSale';
import { CaseList, DeleteReviewModal, OrderHelpBar, OrderTrackerCard, RateButton, RateOrderModal, ReportProblemModal } from './OrderSupport';
import { OrderPaymentInstructions } from '../checkout/PaymentInstructions'; // MIRIZ C1.3

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const formatHistoryNote = (note?: string): string | undefined => {
  if (!note) return undefined;
  if (/avance simulado/i.test(note)) return 'Actualización automática de estado';
  return note.replace(/\s*\(pago simulado\)/gi, '');
};

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <span
    className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded ${
      status === 'cancelado'
        ? 'bg-red-50 text-red-700'
        : status === 'entregado'
          ? 'bg-emerald-50 text-emerald-700'
          : status === 'pendiente'
            ? 'bg-amber-50 text-amber-800'
            : status === 'enviado'
              ? 'bg-indigo-50 text-indigo-800'
              : 'bg-sky-50 text-sky-800'
    }`}
    data-testid="order-status-badge"
    data-status={status}
  >
    {STATUS_LABEL[status]}
  </span>
);

/** Qué significa el estado actual, en palabras de la clienta. */
export const STATUS_HINT: Record<OrderStatus, string> = {
  confirmado: 'Tu compra está confirmada y tus prendas ya están reservadas. Te avisaremos cuando salga.',
  enviado: 'Tu pedido salió y está en camino.',
  entregado: 'Tu pedido fue entregado.',
  cancelado: 'Este pedido fue cancelado.',
  pendiente: 'Pedido anterior al flujo automático: queda pendiente de revisión por MIRIZ.',
  preparacion: 'Pedido anterior al flujo automático: MIRIZ lo está preparando para enviarlo.'
};

/** Recorrido normal. Si el pedido está cancelado se muestra un aviso en su lugar. */
export const OrderProgress: React.FC<{ order: Order }> = ({ order }) => {
  if (order.status === 'cancelado') {
    return (
      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex gap-2" data-testid="order-cancelled">
        <XCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>
          <b>Pedido cancelado.</b>
          {order.cancelReason ? ` Motivo: ${order.cancelReason}` : ''}
        </span>
      </div>
    );
  }
  const current = flowStep(order.status);
  if (current < 0) {
    // «Pendiente» histórico: no forma parte del recorrido nuevo
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900" data-testid="order-legacy">
        Estado actual: <b>{STATUS_LABEL[order.status]}</b>. {STATUS_HINT[order.status]}
      </div>
    );
  }
  return (
    <div className="space-y-1.5" data-testid="order-progress">
      <p className="text-xs text-[#102B50]" data-testid="order-current-status">
        Estado actual: <b>{STATUS_LABEL[order.status]}</b>
        <span className="text-gray-500"> · {STATUS_HINT[order.status]}</span>
      </p>
      <ol className="grid grid-cols-3 gap-1" aria-label="Seguimiento del pedido">
        {STATUS_FLOW.map((s, i) => (
          <li key={s} className="flex flex-col items-center text-center gap-1 min-w-0">
            <span className={`w-full h-1.5 rounded-full ${i <= current ? 'bg-[#102B50]' : 'bg-gray-200'}`} />
            {/* En celulares las etiquetas se resumen en «Paso N de 3»: se muestran desde 640 px */}
            <span
              className={`hidden sm:block w-full text-[10px] leading-tight break-words ${i === current ? 'font-bold text-[#102B50]' : i < current ? 'text-[#102B50]/70' : 'text-gray-400'}`}
              aria-current={i === current ? 'step' : undefined}
            >
              {STATUS_LABEL[s]}
            </span>
          </li>
        ))}
      </ol>
      <p className="sm:hidden text-[11px] text-gray-500" data-testid="order-progress-mobile">
        Paso {current + 1} de {STATUS_FLOW.length} · <b className="text-[#102B50]">{STATUS_LABEL[order.status]}</b>
      </p>
    </div>
  );
};

export const MyOrders: React.FC = () => {
  const { user } = useAuth();
  const { navigateTo, showToast, pendingDeepLink, clearPendingDeepLink } = useNavigation();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [report, setReport] = useState<{ mode: CaseType; orderId?: string } | null>(null);
  const [rateOrderId, setRateOrderId] = useState<string | null>(null);
  const [deleteReviewOrderId, setDeleteReviewOrderId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const advancing = useRef<Set<string>>(new Set());
  const didAutoOpen = useRef(false);

  useEffect(() => {
    if (!user) return;
    setError(null);
    return subscribeMyOrders(
      user.uid,
      (list) => {
        setOrders(list);
        if (!didAutoOpen.current && list.length > 0) {
          didAutoOpen.current = true;
          const active = list.find((o) => o.status === 'confirmado' || o.status === 'enviado');
          setOpenId(active ? active.id : list[0].id);
        }
      },
      (e) => setError(describeOrderError(e, 'cliente'))
    );
  }, [user?.uid]);

  // Solicitudes y calificaciones: si las reglas de posventa no están publicadas, la lista queda vacía
  // (el error se explica al intentar reportar o calificar) y los pedidos siguen funcionando.
  useEffect(() => {
    if (!user) {
      setCases([]);
      setReviews([]);
      return;
    }
    setCases([]);
    setReviews([]);
    const offCases = subscribeMyCases(user.uid, setCases, () => setCases([]));
    const offReviews = subscribeMyReviews(user.uid, setReviews, () => setReviews([]));
    return () => {
      offCases();
      offReviews();
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!pendingDeepLink) return;
    if (pendingDeepLink === 'pedidos') {
      clearPendingDeepLink();
      return;
    }
    if (pendingDeepLink === 'problema') {
      clearPendingDeepLink();
      setReport({ mode: 'problema' });
      return;
    }
    if (pendingDeepLink === 'ayuda') {
      clearPendingDeepLink();
      setReport({ mode: 'consulta' });
      return;
    }
    if (orders === null && !error) return;
    clearPendingDeepLink();
    if (pendingDeepLink === 'resena') {
      const delivered = [...(orders || [])]
        .filter((o) => o.status === 'entregado')
        .sort((a, b) => (b.deliveredAt || b.createdAt || '').localeCompare(a.deliveredAt || a.createdAt || ''));
      if (delivered.length > 0) {
        setOpenId(delivered[0].id);
        setRateOrderId(delivered[0].id);
      } else {
        showToast('Aún no tienes un pedido entregado para calificar.');
      }
    }
  }, [pendingDeepLink, orders, error, clearPendingDeepLink, showToast]);

  const tryAdvanceDueOrders = useCallback(() => {
    if (!user || !orders) return;
    const now = Date.now();
    orders.forEach((o) => {
      const due = simulatedDueAt(o);
      // Pequeño buffer de 200 ms para alinear el reloj del navegador con serverTimestamp() de Firestore.
      if (due === null || now < due + 200 || advancing.current.has(o.id)) return;
      advancing.current.add(o.id);
      advanceMyOrderSimulated(o.id, user.uid)
        .then(() => {
          window.setTimeout(() => advancing.current.delete(o.id), 1000);
        })
        .catch(() => {
          // Si el reloj local va adelantado respecto al servidor, reintenta en 1 s
          window.setTimeout(() => advancing.current.delete(o.id), 1000);
        });
    });
  }, [orders, user]);

  // Seguimiento SIMULADO: temporizadores exactos (5000 ms) + actualización fluida cada 500 ms + al volver a la pestaña.
  useEffect(() => {
    if (!user || !orders) return;
    const activeOrders = orders.filter((o) => o.status === 'confirmado' || o.status === 'enviado');
    if (activeOrders.length === 0) return;

    tryAdvanceDueOrders();

    // Timers exactos para el momento en que vence cada pedido activo
    const exactTimers: number[] = [];
    const now = Date.now();
    activeOrders.forEach((o) => {
      const due = simulatedDueAt(o);
      if (due !== null) {
        const wait = Math.max(200, due + 250 - now);
        exactTimers.push(window.setTimeout(tryAdvanceDueOrders, wait));
      }
    });

    const interval = window.setInterval(() => {
      setNowMs(Date.now());
      tryAdvanceDueOrders();
    }, 500);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        tryAdvanceDueOrders();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);

    return () => {
      exactTimers.forEach((id) => window.clearTimeout(id));
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [orders, user, tryAdvanceDueOrders]);

  const doCancel = async () => {
    if (!user || !cancelTarget || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await cancelMyOrder(cancelTarget.id, user.uid, cancelReason);
      showToast(`Pedido ${cancelTarget.code} cancelado.`);
      setCancelTarget(null);
      setCancelReason('');
    } catch (e) {
      setActionError(describeOrderError(e, 'cliente'));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <div className="border-b border-[#E9E9EC] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-[#102B50]">Mis Pedidos</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Sigue el estado de tu pedido: Confirmado → Enviado → Entregado.
        </p>
      </div>
      {orders && orders.length > 0 && !error && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReport({ mode: 'problema' })}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-800 hover:bg-rose-100/70 cursor-pointer"
            data-testid="orders-report-top"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Reportar un problema
          </button>
          <button
            type="button"
            onClick={() => setReport({ mode: 'consulta' })}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:bg-[#F5DCE5]/30 cursor-pointer"
            data-testid="orders-support"
          >
            <Headset className="w-3.5 h-3.5" /> Hablar con MIRIZ
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6" data-testid="my-orders">
      {header}
      {error ? (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>
      ) : orders === null ? (
        <p className="text-xs text-gray-400 py-8 text-center">Cargando tus pedidos…</p>
      ) : orders.length === 0 ? (
        <div className="py-12 text-center space-y-4 max-w-sm mx-auto">
          <div className="w-14 h-14 rounded-full bg-[#FAF8F5] border border-[#E9E9EC] flex items-center justify-center mx-auto text-[#102B50]/50">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h3 className="font-editorial text-xl font-semibold text-[#102B50]">Aún no tienes pedidos registrados</h3>
          <p className="text-xs text-gray-500 leading-relaxed">
            Cuando realices una compra en MIRIZ, podrás hacer el seguimiento de envío y entrega en esta sección.
          </p>
          <button
            onClick={() => navigateTo('colecciones')}
            className="px-6 py-2.5 bg-[#102B50] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer"
          >
            Explorar catálogo
          </button>
        </div>
      ) : (
      <ul className="space-y-3">
        {orders.map((o) => {
          const open = openId === o.id;
          const units = o.items.reduce((a, l) => a + l.quantity, 0);
          const stepIdx = flowStep(o.status);
          const uniqueProductIds = Array.from(new Set(o.items.map((l) => l.productId)));
          const orderReviews = user
            ? reviews.filter(
                (r) =>
                  Boolean(r.id) &&
                  r.userId === user.uid &&
                  r.orderId === o.id &&
                  uniqueProductIds.includes(r.productId)
              )
            : [];
          const hasOrderReviews = orderReviews.length > 0;
          const reviewedAll =
            uniqueProductIds.length > 0 &&
            uniqueProductIds.every((pid) => orderReviews.some((r) => r.productId === pid));

          return (
            <li key={o.id} className="rounded-2xl border border-[#E9E9EC] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : o.id)}
                className="w-full text-left p-4 space-y-2.5 cursor-pointer hover:bg-[#FAF8F5] transition-colors"
                aria-expanded={open}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="space-y-0.5">
                    <span className="block font-mono text-sm font-bold text-[#102B50]">{o.code}</span>
                    <span className="block text-[11px] text-gray-500">
                      {formatDate(o.createdAt)} · {units} {units === 1 ? 'unidad' : 'unidades'}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    {o.status === 'entregado' && !open && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#102B50] bg-[#F5DCE5]/60 px-2 py-0.5 rounded">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        {reviewedAll ? 'Calificado' : 'Listo para calificar'}
                      </span>
                    )}
                    <OrderStatusBadge status={o.status} />
                    <span className="font-mono text-sm font-semibold text-[#102B50] tabular-nums">{formatSoles(o.totalCents)}</span>
                    {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                  </span>
                </div>

                {/* Compact 3-state progress bar always visible on card */}
                {!open && stepIdx >= 0 && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1" aria-hidden="true">
                    {STATUS_FLOW.map((s, idx) => (
                      <div key={s} className="space-y-1">
                        <div className={`h-1 rounded-full ${idx <= stepIdx ? (o.status === 'entregado' ? 'bg-emerald-600' : 'bg-[#102B50]') : 'bg-gray-200'}`} />
                        <span className={`block text-[10px] ${idx === stepIdx ? 'font-semibold text-[#102B50]' : 'text-gray-400'}`}>
                          {STATUS_LABEL[s]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </button>

              {open && (
                <div className="px-4 pb-4 space-y-4 border-t border-gray-100 pt-4">
                  {flowStep(o.status) >= 0 && o.status !== 'preparacion' ? <OrderTrackerCard order={o} nowMs={nowMs} /> : <OrderProgress order={o} />}

                  {o.status !== 'cancelado' && flowStep(o.status) >= 0 && (
                    <RateButton
                      order={o}
                      reviewedAll={reviewedAll}
                      hasReviews={hasOrderReviews}
                      onClick={() => setRateOrderId(o.id)}
                      onDeleteReview={() => setDeleteReviewOrderId(o.id)}
                    />
                  )}

                  {o.trackingCode && (
                    <p className="text-xs text-[#102B50] flex items-center gap-1.5">
                      <Truck className="w-4 h-4" /> Código de seguimiento: <b className="font-mono">{o.trackingCode}</b>
                    </p>
                  )}

                  <ul className="divide-y divide-gray-100">
                    {o.items.map((l) => (
                      <li key={l.lineId} className="py-2.5 flex gap-3 items-start" data-testid="order-line">
                        {l.productImage ? (
                          <img src={l.productImage} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0 bg-gray-50" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-[#102B50] leading-snug line-clamp-2" data-testid="order-line-name">{l.productName}</div>
                          <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap" data-testid="order-line-color">
                              <span className="w-2.5 h-2.5 rounded-full border border-black/15 flex-shrink-0" style={{ backgroundColor: l.colorHex }} />
                              {l.colorName}
                            </span>
                            <span className="whitespace-nowrap">· Talla {l.size}</span>
                            <span className="whitespace-nowrap">· {l.quantity} × {formatSoles(l.unitPriceCents)}</span>
                          </div>
                          {/* En celulares el subtotal va debajo: así el nombre usa todo el ancho */}
                          <div className="sm:hidden font-mono text-sm text-[#102B50] mt-0.5">{formatSoles(l.subtotalCents)}</div>
                        </div>
                        <div className="hidden sm:block font-mono text-sm text-[#102B50] flex-shrink-0">{formatSoles(l.subtotalCents)}</div>
                      </li>
                    ))}
                  </ul>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-0.5">
                      <div className="font-semibold text-[#102B50]">Envío · {SHIPPING_OPTIONS[o.shippingMethod]?.label || o.shippingMethod}</div>
                      <div className="text-gray-600">{o.shippingAddress.fullName} · {o.shippingAddress.phone}</div>
                      <div className="text-gray-600">{o.shippingAddress.addressLine}, {o.shippingAddress.district}, {o.shippingAddress.province}, {o.shippingAddress.department}</div>
                      {o.shippingAddress.reference && <div className="text-gray-500">Ref.: {o.shippingAddress.reference}</div>}
                    </div>
                    <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1">
                      <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatSoles(o.subtotalCents)}</span></div>
                      <div className="flex justify-between"><span>Envío</span><span className="font-mono">{formatSoles(o.shippingCents)}</span></div>
                      <div className="flex justify-between font-semibold text-[#102B50] border-t border-gray-200 pt-1"><span>Total</span><span className="font-mono">{formatSoles(o.totalCents)}</span></div>
                      <div className="flex justify-between gap-2 text-[11px] text-gray-500 pt-1" data-testid="order-payment">
                        <span>Método de pago</span>
                        <span className="text-[#102B50] font-medium text-right">{paymentLabel(o.paymentMethod)}</span>
                      </div>
                      {o.status === 'pendiente' && (
                        <div className="text-right">
                          <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200" data-testid="order-payment-status">
                            Pendiente de confirmación
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {o.status === 'pendiente' && (
                    <details className="text-xs text-gray-600 rounded-xl border border-[#E9E9EC] p-3" data-testid="order-instructions">
                      <summary className="cursor-pointer text-[#102B50] font-semibold">Ver instrucciones de pago</summary>
                      <div className="mt-3">
                        <OrderPaymentInstructions method={o.paymentMethod} totalCents={o.totalCents} code={o.code} />
                      </div>
                    </details>
                  )}

                  <details className="text-xs text-gray-600">
                    <summary className="cursor-pointer text-[#102B50] font-semibold">Historial del pedido</summary>
                    <ul className="mt-2 space-y-1">
                      {o.statusHistory.map((h, i) => {
                        const cleanNote = formatHistoryNote(h.note);
                        return (
                          <li key={i}>
                            {formatDate(h.at)} · <b>{STATUS_LABEL[h.status]}</b>
                            {cleanNote ? ` — ${cleanNote}` : ''}
                          </li>
                        );
                      })}
                    </ul>
                  </details>

                  <CaseList cases={cases.filter((c) => c.orderId === o.id)} />

                  {o.status !== 'cancelado' && (
                    <OrderHelpBar onReport={() => setReport({ mode: 'problema', orderId: o.id })} onContact={() => setReport({ mode: 'consulta', orderId: o.id })} />
                  )}

                  {o.status === 'pendiente' && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => { setCancelTarget(o); setActionError(null); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Cancelar pedido
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      )}

      {report && <ReportProblemModal mode={report.mode} orders={orders || []} initialOrderId={report.orderId} onClose={() => setReport(null)} />}
      {rateOrderId && orders?.find((x) => x.id === rateOrderId) && (
        <RateOrderModal order={orders.find((x) => x.id === rateOrderId)!} reviews={reviews} onClose={() => setRateOrderId(null)} />
      )}
      {(() => {
        const delOrder = deleteReviewOrderId ? orders?.find((x) => x.id === deleteReviewOrderId) : undefined;
        if (!delOrder) return null;
        const pids = Array.from(new Set(delOrder.items.map((l) => l.productId)));
        const delReviews = user
          ? reviews.filter(
              (r) =>
                Boolean(r.id) &&
                r.userId === user.uid &&
                r.orderId === delOrder.id &&
                pids.includes(r.productId)
            )
          : [];
        if (delReviews.length === 0) return null;
        return (
          <DeleteReviewModal
            order={delOrder}
            reviews={delReviews}
            onClose={() => setDeleteReviewOrderId(null)}
            onDeleted={(deleted) => {
              setReviews((prev) => prev.filter((r) => r.id !== deleted.id));
              showToast('Tu reseña fue eliminada.');
            }}
          />
        );
      })()}

      {cancelTarget && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[110] bg-[#102B50]/50 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E9E9EC] shadow-2xl p-6 space-y-4">
            <h3 className="font-editorial text-xl font-semibold text-[#102B50]">Cancelar pedido</h3>
            <p className="text-sm text-gray-600">
              ¿Segura que deseas cancelar el pedido <b className="font-mono">{cancelTarget.code}</b>? Esta acción no se puede deshacer.
            </p>
            <textarea
              rows={2}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Motivo (opcional)"
              className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]"
            />
            {actionError && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{actionError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setCancelTarget(null)} className="px-4 py-2 rounded-lg border border-[#E9E9EC] text-sm text-[#102B50] cursor-pointer disabled:opacity-50">
                Volver
              </button>
              <button type="button" disabled={busy} onClick={() => void doCancel()} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
                {busy ? 'Cancelando…' : 'Sí, cancelar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
