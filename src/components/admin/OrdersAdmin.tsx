/**
 * MIRIZ · Portal › Pedidos (flujo definitivo).
 * - Los pedidos llegan «Confirmados» con el stock ya descontado por el servidor: no hay confirmación manual.
 * - La administradora marca «Enviado» y «Entregado» (las reglas solo permiten esas transiciones).
 * - Cancelar antes del envío lo hace el servidor (función cancelOrder): devuelve el stock una sola vez.
 *   Después del envío no se cancela ni se devuelve stock automáticamente.
 * - Pedidos históricos «Pendiente» / «En preparación»: se muestran tal cual y se pueden cancelar.
 * - Las acciones se bloquean mientras se ejecutan (doble clic) y son idempotentes en el servicio.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PAYMENT_METHODS, SHIPPING_OPTIONS, formatSoles } from '../../config/commerce';
import {
  ADMIN_CANCELLABLE,
  LEGACY_STATUSES,
  NEXT_STATUS,
  STATUS_LABEL,
  cancelOrderAdmin,
  advanceOrder,
  describeOrderError,
  subscribeAllOrders
} from '../../services/orderService';
import { notifyOrderStatus, type OrderStatusWebhookValue } from '../../services/makeNotify';
import { OrderProgress, OrderStatusBadge } from '../account/MyOrders';
import type { Order, OrderStatus } from '../../types/index';

type Filter = OrderStatus | 'todos';
const MAIN_FILTERS: Filter[] = ['confirmado', 'enviado', 'entregado', 'cancelado', 'todos'];
const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmado: 'Marcar como «Enviado»',
  preparacion: 'Marcar como «Enviado»',
  enviado: 'Marcar como «Entregado»'
};

const STATUS_TO_MAKE: Partial<Record<OrderStatus, OrderStatusWebhookValue>> = {
  preparacion: 'preparando',
  enviado: 'en camino',
  entregado: 'entregado'
};

interface Modal {
  kind: 'avanzar' | 'cancelar';
  order: Order;
}

export const OrdersAdmin: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('confirmado');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [tracking, setTracking] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string; details?: string[] } | null>(null);

  useEffect(() => subscribeAllOrders(setOrders, (e) => setLoadError(describeOrderError(e, 'administradora'))), []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: orders?.length || 0 };
    (orders || []).forEach((o) => (c[o.status] = (c[o.status] || 0) + 1));
    return c;
  }, [orders]);
  // Los filtros de estados históricos solo aparecen si hay pedidos en ellos.
  const filters: Filter[] = [...MAIN_FILTERS.slice(0, 4), ...LEGACY_STATUSES.filter((s) => (counts[s] || 0) > 0), 'todos'];
  const visible = (orders || []).filter((o) => filter === 'todos' || o.status === filter);
  const selected = (orders || []).find((o) => o.id === selectedId) || null;

  // El mensaje del resultado solo se borra al ELEGIR OTRO pedido (C1.3.1).
  const lastSelectedRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastSelectedRef.current !== selectedId) setMessage(null);
    lastSelectedRef.current = selectedId;
  }, [selectedId]);

  const run = async (fn: () => Promise<string>) => {
    if (busyRef.current) return; // doble clic
    busyRef.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      setMessage({ kind: 'ok', text });
      setModal(null);
      setTracking('');
      setReason('');
    } catch (e: any) {
      // Si la cancelación se rechazó, se muestran las líneas que impiden devolver el stock.
      setMessage({ kind: 'error', text: describeOrderError(e, 'administradora'), details: Array.isArray(e?.details?.problems) ? e.details.problems : undefined });
      setModal(null);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const doAdvance = (o: Order) =>
    run(async () => {
      const target = NEXT_STATUS[o.status]!;
      const r = await advanceOrder(o.id, user!.uid, o.status, { trackingCode: tracking });
      if (!r.already) {
        const estado = STATUS_TO_MAKE[target];
        if (estado) notifyOrderStatus(o, estado);
      }
      return r.already ? `El pedido ya estaba «${STATUS_LABEL[target]}».` : `Pedido ${o.code}: «${STATUS_LABEL[target]}».`;
    });
  const doCancel = (o: Order) =>
    run(async () => {
      const r = await cancelOrderAdmin(o.id, reason);
      if (r.already) return `El pedido ${o.code} ya estaba cancelado. No se volvió a devolver stock.`;
      return `Pedido ${o.code} cancelado.${r.restored ? ' Stock devuelto al catálogo.' : ''}${r.notes.length ? ' ' + r.notes.join(' ') : ''}`;
    });


  return (
    <div className="space-y-4" data-testid="orders-admin">
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${filter === f ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-white text-[#102B50] border-[#E9E9EC]'}`}
          >
            {f === 'todos' ? 'Todos' : STATUS_LABEL[f]} <span className="font-mono opacity-70">{counts[f] || 0}</span>
          </button>
        ))}
      </div>

      {loadError && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{loadError}</p>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E9E9EC] p-4 shadow-xs">
          {orders === null ? (
            <p className="text-xs text-gray-400 py-6 text-center">Cargando pedidos…</p>
          ) : visible.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No hay pedidos en este estado.</p>
          ) : (
            <ul className="divide-y divide-gray-100 max-h-[620px] overflow-y-auto">
              {visible.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(o.id)}
                    className={`w-full text-left p-2.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer ${selectedId === o.id ? 'bg-[#FAF8F5] ring-1 ring-[#102B50]/20' : 'hover:bg-gray-50'}`}
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-xs font-bold text-[#102B50]">{o.code}</span>
                      <span className="block text-[11px] text-gray-500 truncate">{o.customerName || o.customerEmail} · {formatDate(o.createdAt)}</span>
                    </span>
                    <span className="text-right flex-shrink-0 space-y-0.5">
                      <span className="block font-mono text-xs font-semibold text-[#102B50]">{formatSoles(o.totalCents)}</span>
                      <OrderStatusBadge status={o.status} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="xl:col-span-7">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-[#E9E9EC] p-10 text-center text-xs text-gray-500">Elige un pedido de la lista.</div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E9E9EC] p-5 shadow-xs space-y-4" data-testid="order-detail">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">Pedido</span>
                  <h3 className="font-mono text-xl font-bold text-[#102B50]">{selected.code}</h3>
                  <p className="text-xs text-gray-500">{selected.customerName} · {selected.customerEmail} · {formatDate(selected.createdAt)}</p>
                </div>
                <OrderStatusBadge status={selected.status} />
              </div>

              <OrderProgress order={selected} />

              {message && (
                <div className={`p-3 rounded-lg text-xs border ${message.kind === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`} role="status">
                  <p className="font-semibold">{message.text}</p>
                  {message.details && message.details.length > 0 && <ul className="list-disc pl-4 mt-1">{message.details.map((d) => <li key={d}>{d}</li>)}</ul>}
                </div>
              )}

              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-xs min-w-[420px]">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#102B50]">
                      <th className="p-2 text-left">Producto</th>
                      <th className="p-2 text-right">Cant.</th>
                      <th className="p-2 text-right">Precio</th>
                      <th className="p-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {selected.items.map((l) => {
                      return (
                        <tr key={l.lineId}>
                          <td className="p-2">
                            <div className="font-semibold text-[#102B50]">{l.productName}</div>
                            <div className="text-[11px] text-gray-500">{l.colorName} · {l.size}{l.sku ? <span className="font-mono"> · {l.sku}</span> : null}</div>
                          </td>
                          <td className="p-2 text-right">{l.quantity}</td>
                          <td className="p-2 text-right font-mono whitespace-nowrap">{formatSoles(l.unitPriceCents)}</td>
                          <td className="p-2 text-right font-mono whitespace-nowrap">{formatSoles(l.subtotalCents)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-0.5">
                  <div className="font-semibold text-[#102B50]">{SHIPPING_OPTIONS[selected.shippingMethod]?.label || selected.shippingMethod}</div>
                  <div>{selected.shippingAddress.fullName} · {selected.shippingAddress.phone}</div>
                  <div>{selected.shippingAddress.addressLine}, {selected.shippingAddress.district}, {selected.shippingAddress.province}, {selected.shippingAddress.department}</div>
                  {selected.shippingAddress.reference && <div className="text-gray-500">Ref.: {selected.shippingAddress.reference}</div>}
                  {selected.trackingCode && <div>Seguimiento: <b className="font-mono">{selected.trackingCode}</b></div>}
                </div>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1">
                  <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatSoles(selected.subtotalCents)}</span></div>
                  <div className="flex justify-between"><span>Envío</span><span className="font-mono">{formatSoles(selected.shippingCents)}</span></div>
                  <div className="flex justify-between font-semibold text-[#102B50] border-t border-gray-200 pt-1"><span>Total</span><span className="font-mono">{formatSoles(selected.totalCents)}</span></div>
                  <div className="text-[11px] text-gray-500 flex items-center justify-between gap-2" data-testid="admin-payment">
                    <span>Pago: <b className="text-[#102B50]">{PAYMENT_METHODS.find((p) => p.id === selected.paymentMethod)?.label || selected.paymentMethod}</b></span>
                  </div>
                  {selected.priceCheck && (
                    <div className={`text-[11px] ${selected.priceCheck.acceptedDifferences ? 'text-amber-800' : 'text-emerald-700'}`}>
                      {selected.priceCheck.acceptedDifferences ? 'Confirmado aceptando diferencias de precio.' : 'Precios verificados al confirmar.'}
                    </div>
                  )}
                  <div className={`text-[11px] ${selected.stockApplied ? 'text-emerald-700' : 'text-gray-500'}`} data-testid="admin-stock-state">
                    {selected.stockApplied ? 'Stock descontado del catálogo.' : 'Sin stock descontado.'}
                  </div>
                </div>
              </div>

              {selected.status === 'confirmado' && selected.statusHistory[0]?.by === 'sistema' && (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-start gap-2" data-testid="order-auto-confirmed">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Confirmado automáticamente al completar la compra. El stock ya se descontó; no hace falta confirmarlo.</span>
                </p>
              )}
              {LEGACY_STATUSES.includes(selected.status) && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-start gap-2" data-testid="order-legacy-note">
                  <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    Pedido anterior al flujo automático.{' '}
                    {selected.status === 'pendiente'
                      ? 'No descontó stock y ya no se confirma manualmente: puede quedar así o cancelarse (sin cambios en el inventario).'
                      : 'Ya tenía el stock descontado: puede marcarse como «Enviado» o cancelarse antes del envío (devuelve el stock una vez).'}
                  </span>
                </p>
              )}

              {/* Acciones */}
              <div className="flex flex-wrap gap-2 pt-1">
                {NEXT_STATUS[selected.status] && (
                  <button type="button" disabled={busy} onClick={() => setModal({ kind: 'avanzar', order: selected })} className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white cursor-pointer disabled:opacity-50">
                    {NEXT_LABEL[selected.status]}
                  </button>
                )}
                {ADMIN_CANCELLABLE.includes(selected.status) && (
                  <button type="button" disabled={busy} onClick={() => setModal({ kind: 'cancelar', order: selected })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50">
                    Cancelar pedido
                  </button>
                )}
              </div>

              <details className="text-xs text-gray-600">
                <summary className="cursor-pointer text-[#102B50] font-semibold">Historial</summary>
                <ul className="mt-2 space-y-1">
                  {selected.statusHistory.map((h, i) => {
                    const cleanNote = h.note
                      ? (/avance simulado/i.test(h.note) ? 'Actualización automática de estado' : h.note.replace(/\s*\(pago simulado\)/gi, ''))
                      : '';
                    return (
                      <li key={i}>{formatDate(h.at)} · <b>{STATUS_LABEL[h.status]}</b> ({h.by}){cleanNote ? ` — ${cleanNote}` : ''}</li>
                    );
                  })}
                </ul>
              </details>
            </div>
          )}
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-semibold text-[#102B50]">
                  {modal.kind === 'avanzar' ? NEXT_LABEL[modal.order.status] : 'Cancelar pedido'}
                </h3>
                <p className="text-xs text-gray-600">
                  Pedido <b className="font-mono">{modal.order.code}</b> · {formatSoles(modal.order.totalCents)}.{' '}
                  {modal.kind === 'avanzar' && NEXT_STATUS[modal.order.status] === 'enviado' && 'Después del envío el pedido ya no se puede cancelar desde el portal.'}
                  {modal.kind === 'cancelar' && (modal.order.stockApplied ? 'El stock descontado se devolverá al catálogo una sola vez.' : 'Este pedido no descontó stock: el inventario no cambia.')}
                </p>
              </div>
            </div>
            {modal.kind === 'avanzar' && NEXT_STATUS[modal.order.status] === 'enviado' && (
              <input value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} placeholder="Código de seguimiento (opcional)" className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]" />
            )}
            {modal.kind === 'cancelar' && (
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} placeholder="Motivo de la cancelación (obligatorio)" className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]" />
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setModal(null)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] cursor-pointer disabled:opacity-50">
                Volver
              </button>
              <button
                type="button"
                disabled={busy || (modal.kind === 'cancelar' && !reason.trim())}
                onClick={() => void (modal.kind === 'avanzar' ? doAdvance(modal.order) : doCancel(modal.order))}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${modal.kind === 'cancelar' ? 'bg-red-600' : 'bg-[#102B50]'}`}
              >
                {busy ? 'Procesando…' : modal.kind === 'cancelar' ? 'Sí, cancelar' : 'Sí, continuar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
