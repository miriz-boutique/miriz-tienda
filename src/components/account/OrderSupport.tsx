/**
 * MIRIZ · Mis pedidos › seguimiento, ayuda y calificación (modo simulación).
 *
 * - OrderTrackerCard: seguimiento Confirmado → Enviado → Entregado con la HORA de cada paso.
 *   El avance es SIMULADO (ver SIM_* en commerce.ts); lo dispara MyOrders.
 * - ReportProblemModal: «¿Algo salió mal? Reportar un problema» y «Hablar con MIRIZ» (consulta).
 *   Usan el servicio de casos de B0 (`caseService`): tipos «problema» y «consulta». No tocan pedidos ni stock.
 * - CaseList / CaseThread: las solicitudes de la clienta con su estado y la conversación con MIRIZ.
 * - RateOrderModal: calificación de 1 a 5 estrellas, «¿Qué destacarías?», comentario opcional y
 *   «¿La volverías a elegir?». Se guarda como reseña de B0 (`reviewService`): queda «En revisión».
 *   Se activa solo cuando el pedido está Entregado.
 *
 * No agrega campos nuevos a Firestore: las opciones elegidas se escriben dentro del texto del comentario.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Camera, Check, Headset, ImagePlus, Loader2, Lock, MessageCircle, Send, Star, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { STATUS_FLOW, STATUS_LABEL, flowStep, simulatedArrivalAt, simulatedDueAt } from '../../services/orderService';
import {
  CASE_REASON_LABEL,
  CASE_REASONS_BY_TYPE,
  CASE_SOLUTION_LABEL,
  CASE_SOLUTIONS_BY_TYPE,
  CASE_STATUS_LABEL,
  CASE_TYPE_LABEL,
  POST_SALE_LIMITS,
  PROBLEM_POLICY_TEXT,
  REVIEW_STATUS_LABEL
} from '../../config/postSale';
import {
  createCase,
  hasUnread,
  markCaseRead,
  sendCaseMessage,
  subscribeCaseMessages
} from '../../services/caseService';
import { abbreviateName, deleteMyReview, submitReview } from '../../services/reviewService';
import { describePostSaleError } from '../../services/postSaleShared';
import { compressReviewImage } from '../../utils/imageCompress';
import type { CaseMessage, CaseReason, CaseSolution, CaseType, ProductReview, SupportCase } from '../../types/postSale';
import type { Order, OrderStatus } from '../../types/index';

const timeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
const dateTimeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

/** Si las reglas de posventa (B0) aún no están publicadas, Firestore responde «permission-denied». */
const supportError = (e: unknown): string => {
  const base = describePostSaleError(e, 'cliente');
  return (e as any)?.code === 'permission-denied'
    ? `${base} Si el problema continúa, avisa a MIRIZ: puede faltar publicar las reglas de posventa.`
    : base;
};

// ===========================================================================
// Seguimiento
// ===========================================================================
const HEADLINE: Record<string, { title: string; sub: (o: Order) => string }> = {
  confirmado: {
    title: 'Tu compra está confirmada',
    sub: (o) => {
      const eta = simulatedArrivalAt(o);
      return eta ? `Llegada estimada a las ${timeOf(new Date(eta).toISOString())}` : 'Ya reservamos tus prendas';
    }
  },
  enviado: {
    title: 'Tu pedido está en camino',
    sub: (o) => {
      const eta = simulatedArrivalAt(o);
      return eta ? `Llega aprox. a las ${timeOf(new Date(eta).toISOString())}` : 'Salió hacia tu dirección';
    }
  },
  entregado: {
    title: '¡Tu pedido llegó!',
    sub: (o) => `Entregado a las ${timeOf(o.deliveredAt || o.statusHistory.find((h) => h.status === 'entregado')?.at)}`
  }
};

const STEP_NAME: Record<string, string> = { confirmado: 'Confirmado', enviado: 'Enviado', entregado: 'Entregado' };

const formatCountdown = (ms: number): string => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec} s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
};

export const OrderTrackerCard: React.FC<{ order: Order; nowMs?: number }> = ({ order, nowMs }) => {
  const current = flowStep(order.status);
  const head = HEADLINE[order.status] || HEADLINE.confirmado;
  const now = nowMs ?? Date.now();
  const nextDue = simulatedDueAt(order);
  const remainingMs = nextDue !== null ? nextDue - now : null;
  const progressPct = current <= 0 ? 0 : current === 1 ? 50 : 100;

  const stepTime = (s: OrderStatus): string | undefined => {
    const ev = order.statusHistory.find((h) => h.status === s);
    if (ev) return ev.at;
    if (s === 'confirmado') return order.confirmedAt || order.createdAt;
    if (s === 'entregado') return order.deliveredAt;
    return undefined;
  };

  return (
    <div className="rounded-2xl bg-[#102B50] text-white p-4 sm:p-5 space-y-4" data-testid="order-tracker" data-status={order.status}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
        <span className="inline-flex items-center gap-2 bg-white/12 rounded-lg px-2.5 py-1">
          <span className={`w-2 h-2 rounded-full ${order.status === 'entregado' ? 'bg-emerald-300' : 'bg-[#F5DCE5]'}`} />
          {order.status === 'entregado' ? 'Entrega completada' : 'Seguimiento de tu pedido'}
        </span>
        <span className="text-white/75 font-mono normal-case tracking-normal">{order.code}</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h4 className="font-editorial text-xl sm:text-2xl font-semibold leading-tight" data-testid="order-tracker-title">{head.title}</h4>
          <p className="text-xs text-white/80 mt-0.5">{head.sub(order)}</p>
        </div>
        {order.status !== 'entregado' && remainingMs !== null && (
          <div className="bg-white/10 border border-white/15 rounded-lg px-3 py-1.5 text-[11px] font-mono tabular-nums text-[#F5DCE5] flex-shrink-0" data-testid="order-countdown">
            {remainingMs > 0
              ? `Siguiente paso (${order.status === 'confirmado' ? 'Enviado' : 'Entregado'}) en ${formatCountdown(remainingMs)}`
              : `Actualizando a ${order.status === 'confirmado' ? 'Enviado' : 'Entregado'}…`}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl p-3.5 sm:p-4 text-[#102B50] space-y-2.5">
        {/* Visual progress bar connecting the 3 stages */}
        <div className="relative h-2 bg-gray-100 rounded-full overflow-hidden mx-6 sm:mx-10" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-700 ${order.status === 'entregado' ? 'bg-emerald-600' : 'bg-[#102B50]'}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ol className="grid grid-cols-3 gap-2" aria-label="Seguimiento del pedido">
          {STATUS_FLOW.map((s, i) => {
            const done = i < current || order.status === 'entregado';
            const active = i === current && order.status !== 'entregado';
            const t = stepTime(s);
            return (
              <li key={s} className="flex flex-col items-center text-center gap-1 min-w-0" aria-current={active ? 'step' : undefined}>
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-colors ${
                    done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : active
                        ? 'bg-[#102B50] border-[#102B50] text-white'
                        : 'bg-white border-dashed border-gray-300 text-gray-400'
                  }`}
                >
                  {done ? <Check className="w-4 h-4" /> : i + 1}
                </span>
                <span className={`text-xs leading-tight ${active || done ? 'font-bold text-[#102B50]' : 'text-gray-400'}`}>{STEP_NAME[s]}</span>
                <span className="text-[10px] text-gray-500 font-mono tabular-nums" data-testid={`order-tracker-time-${s}`}>{done || active ? timeOf(t) : '—'}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="text-[11px] text-white/70">
        El estado de tu pedido se actualiza automáticamente en esta pantalla.
      </p>
    </div>
  );
};

// ===========================================================================
// Reportar un problema / Hablar con MIRIZ
// ===========================================================================
interface ReportProps {
  mode: CaseType; // 'problema' | 'consulta'
  orders: Order[];
  initialOrderId?: string;
  onClose: () => void;
}

export const ReportProblemModal: React.FC<ReportProps> = ({ mode, orders, initialOrderId, onClose }) => {
  const { user, userProfile } = useAuth();
  const candidates = useMemo(() => orders.filter((o) => o.status !== 'cancelado'), [orders]);
  const [orderId, setOrderId] = useState(initialOrderId && candidates.some((o) => o.id === initialOrderId) ? initialOrderId : mode === 'problema' ? candidates[0]?.id || '' : '');
  const [productId, setProductId] = useState('');
  const reasons = CASE_REASONS_BY_TYPE[mode];
  const solutions = CASE_SOLUTIONS_BY_TYPE[mode];
  const [reason, setReason] = useState<CaseReason>(reasons[0]);
  const [solution, setSolution] = useState<CaseSolution>(solutions[0]);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [doneCode, setDoneCode] = useState<string | null>(null);

  const order = candidates.find((o) => o.id === orderId);
  const L = POST_SALE_LIMITS.case;
  const isProblem = mode === 'problema';

  useEffect(() => {
    if (isProblem && !orderId && candidates.length > 0) {
      setOrderId(initialOrderId && candidates.some((o) => o.id === initialOrderId) ? initialOrderId : candidates[0].id);
    }
  }, [isProblem, orderId, candidates, initialOrderId]);

  const submit = async () => {
    if (!user || busyRef.current) return;
    if (isProblem && !order) return setError('Elige el pedido del que quieres hablar.');
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const line = order?.items.find((l) => l.productId === productId);
      const r = await createCase({
        uid: user.uid,
        customerName: userProfile?.fullName || user.displayName || 'Clienta MIRIZ',
        customerEmail: user.email || userProfile?.email || '',
        order,
        draft: {
          type: mode,
          orderId: order?.id,
          productId: line?.productId,
          productName: line?.productName,
          reason,
          description,
          requestedSolution: solution
        }
      });
      setDoneCode(r.code);
    } catch (e) {
      setError(supportError(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const field = 'w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5] text-[#102B50]';
  return (
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="report-modal">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E9E9EC] shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-editorial text-xl font-semibold text-[#102B50]">{isProblem ? '¿Algo salió mal?' : 'Hablar con MIRIZ'}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {isProblem ? 'Cuéntanos qué pasó con tu pedido y te ayudamos.' : 'Escríbenos tu consulta y te respondemos por aquí.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1 text-gray-400 hover:text-[#102B50] cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        {doneCode ? (
          <div className="text-center space-y-3 py-4" data-testid="report-done">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto"><Check className="w-6 h-6" /></div>
            <p className="font-semibold text-[#102B50]">Recibimos tu solicitud</p>
            <p className="font-mono text-sm font-bold text-[#102B50]">{doneCode}</p>
            <p className="text-xs text-gray-600">Puedes seguirla y escribirnos en «Tus solicitudes», dentro de tu pedido.</p>
            <button type="button" onClick={onClose} className="px-5 py-2 bg-[#102B50] text-white text-xs font-semibold rounded-lg cursor-pointer">Listo</button>
          </div>
        ) : (
          <>
            {isProblem && <p className="text-[11px] text-gray-600 bg-[#FAF8F5] border border-[#E9E9EC] rounded-lg p-2.5">{PROBLEM_POLICY_TEXT}</p>}
            <label className="block text-xs font-semibold text-[#102B50] space-y-1">
              {isProblem ? 'Pedido' : 'Pedido (opcional)'}
              <select className={field} value={orderId} onChange={(e) => { setOrderId(e.target.value); setProductId(''); }}>
                {!isProblem && <option value="">Sin pedido: consulta general</option>}
                {isProblem && candidates.length === 0 && <option value="">No tienes pedidos disponibles</option>}
                {candidates.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} · {STATUS_LABEL[o.status]}</option>
                ))}
              </select>
            </label>
            {order && order.items.length > 1 && (
              <label className="block text-xs font-semibold text-[#102B50] space-y-1">
                Producto (opcional)
                <select className={field} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">Todo el pedido</option>
                  {Array.from(new Map(order.items.map((l) => [l.productId, l])).values()).map((l) => (
                    <option key={l.productId} value={l.productId}>{l.productName}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-xs font-semibold text-[#102B50] space-y-1">
              {isProblem ? '¿Qué pasó?' : 'Tema'}
              <select className={field} value={reason} onChange={(e) => setReason(e.target.value as CaseReason)}>
                {reasons.map((r) => <option key={r} value={r}>{CASE_REASON_LABEL[r]}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#102B50] space-y-1">
              {isProblem ? '¿Qué solución prefieres?' : 'Qué necesitas'}
              <select className={field} value={solution} onChange={(e) => setSolution(e.target.value as CaseSolution)}>
                {solutions.map((s) => <option key={s} value={s}>{CASE_SOLUTION_LABEL[s]}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#102B50] space-y-1">
              Cuéntanos más
              <textarea
                rows={4}
                maxLength={L.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isProblem ? 'Describe lo que ocurrió (mínimo 20 caracteres)' : 'Escribe tu consulta (mínimo 20 caracteres)'}
                className={field}
              />
              <span className="block text-[10px] text-gray-400 font-normal">{description.trim().length} / {L.descriptionMax}</span>
            </label>
            {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5" data-testid="report-error">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 rounded-lg border border-[#E9E9EC] text-sm text-[#102B50] cursor-pointer disabled:opacity-50">Volver</button>
              <button type="button" disabled={busy} onClick={() => void submit()} className="px-4 py-2 rounded-lg bg-[#102B50] text-white text-sm font-semibold cursor-pointer disabled:opacity-50" data-testid="report-send">
                {busy ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ===========================================================================
// Solicitudes del pedido y conversación
// ===========================================================================
const CaseThread: React.FC<{ c: SupportCase }> = ({ c }) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<CaseMessage[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = c.status === 'cerrado';

  useEffect(() => {
    const un = subscribeCaseMessages(c.id, setMessages, (e) => setError(supportError(e)));
    if (hasUnread(c, 'cliente')) void markCaseRead(c.id, 'cliente').catch(() => undefined);
    return un;
  }, [c.id]);

  const send = async () => {
    if (!user || busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sendCaseMessage({ caseId: c.id, uid: user.uid, role: 'cliente', text });
      setText('');
    } catch (e) {
      setError(supportError(e));
    } finally {
      setBusy(false);
    }
  };

  const bubble = 'max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed';
  return (
    <div className="space-y-2 pt-2" data-testid="case-thread">
      <div className={`${bubble} bg-[#102B50] text-white ml-auto`}>
        <div className="whitespace-pre-wrap">{c.description}</div>
        <div className="text-[9px] text-white/60 mt-1">Tú · {dateTimeOf(c.createdAt)}</div>
      </div>
      {messages.map((m) => (
        <div key={m.id} className={`${bubble} ${m.authorRole === 'cliente' ? 'bg-[#102B50] text-white ml-auto' : 'bg-[#FAF8F5] border border-[#E9E9EC] text-[#102B50]'}`}>
          <div className="whitespace-pre-wrap">{m.text}</div>
          <div className={`text-[9px] mt-1 ${m.authorRole === 'cliente' ? 'text-white/60' : 'text-gray-400'}`}>
            {m.authorRole === 'cliente' ? 'Tú' : 'MIRIZ'} · {dateTimeOf(m.createdAt)}
          </div>
        </div>
      ))}
      {c.resolutionNote && (
        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2"><b>Respuesta de MIRIZ:</b> {c.resolutionNote}</p>
      )}
      {error && <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>}
      {closed ? (
        <p className="text-[11px] text-gray-500">Esta solicitud está cerrada. Si necesitas algo más, registra una nueva.</p>
      ) : (
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void send(); }}
            maxLength={POST_SALE_LIMITS.message.textMax}
            placeholder="Escribe un mensaje a MIRIZ"
            className="flex-1 text-xs px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]"
          />
          <button type="button" disabled={busy || !text.trim()} onClick={() => void send()} aria-label="Enviar mensaje" className="px-3 rounded-lg bg-[#102B50] text-white disabled:opacity-40 cursor-pointer">
            <Send className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export const CaseList: React.FC<{ cases: SupportCase[] }> = ({ cases }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  if (cases.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="order-cases">
      <h4 className="text-xs font-semibold text-[#102B50] flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /> Tus solicitudes</h4>
      <ul className="space-y-2">
        {cases.map((c) => {
          const open = openId === c.id;
          return (
            <li key={c.id} className="rounded-xl border border-[#E9E9EC] p-3">
              <button type="button" onClick={() => setOpenId(open ? null : c.id)} className="w-full flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer" aria-expanded={open}>
                <span className="space-y-0.5">
                  <span className="block font-mono text-xs font-bold text-[#102B50]">{c.code}</span>
                  <span className="block text-[11px] text-gray-500">{CASE_TYPE_LABEL[c.type]} · {CASE_REASON_LABEL[c.reason]}</span>
                </span>
                <span className="flex items-center gap-2">
                  {hasUnread(c, 'cliente') && <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700">Nuevo mensaje</span>}
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-800">{CASE_STATUS_LABEL[c.status]}</span>
                </span>
              </button>
              {open && <CaseThread c={c} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// ===========================================================================
// Ayuda del pedido (botones visibles de posventa)
// ===========================================================================
export const OrderHelpBar: React.FC<{ onReport: () => void; onContact: () => void }> = ({ onReport, onContact }) => (
  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-gray-100" data-testid="order-help">
    <button
      type="button"
      onClick={onReport}
      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-800 hover:bg-rose-100/70 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
      data-testid="order-report"
    >
      <AlertTriangle className="w-4 h-4 flex-shrink-0" /> Reportar un problema
    </button>
    <button
      type="button"
      onClick={onContact}
      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#102B50]/20 bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:bg-[#F5DCE5]/30 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
      data-testid="order-contact"
    >
      <Headset className="w-4 h-4 flex-shrink-0" /> Hablar con MIRIZ
    </button>
  </div>
);

// ===========================================================================
// Calificación
// ===========================================================================
const RATING_LABEL = ['', 'Muy mala', 'Regular', 'Buena', 'Muy buena', 'Excelente'];
const HIGHLIGHTS = ['Puntual', 'Buena calidad', 'Buen acabado', 'Talla correcta', 'Bien empacado', 'Atención amable'];

/** Botón «Califica tu pedido»: bloqueado hasta que el pedido esté Entregado y destacado al entregarse. */
export const RateButton: React.FC<{
  order: Order;
  onClick: () => void;
  reviewedAll?: boolean;
  hasReviews?: boolean;
  onDeleteReview?: () => void;
}> = ({ order, onClick, reviewedAll, hasReviews, onDeleteReview }) => {
  const ready = order.status === 'entregado';
  if (!ready) {
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          disabled
          className="w-full min-h-[42px] py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 bg-[#102B50]/10 text-[#102B50]/60 border border-[#E9E9EC] cursor-not-allowed"
          data-testid="order-rate"
        >
          <Lock className="w-4 h-4" /> Calificar pedido (disponible al entregarse)
        </button>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-[#102B50]/25 bg-[#F5DCE5]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-0.5">
        <p className="text-xs font-bold text-[#102B50] flex items-center gap-1.5">
          <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
          {reviewedAll ? '¡Gracias por calificar este pedido!' : '¡Tu pedido ya fue entregado!'}
        </p>
        <p className="text-[11px] text-[#102B50]/75">
          {reviewedAll
            ? 'Puedes actualizar tus estrellas o comentario cuando lo desees.'
            : 'Comparte tu calificación con estrellas y un comentario sobre tu compra.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={onClick}
          className="min-h-[42px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 bg-[#102B50] text-white cursor-pointer hover:bg-[#1D4375] shadow-xs flex-shrink-0 transition-colors"
          data-testid="order-rate"
        >
          <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
          {reviewedAll ? 'Editar calificación' : 'Califica tu pedido'}
        </button>
        {Boolean(hasReviews) && onDeleteReview && (
          <button
            type="button"
            onClick={onDeleteReview}
            className="px-2.5 py-2 rounded-xl border border-red-200 bg-white/90 text-[11px] font-semibold text-red-700 hover:bg-red-50 transition-colors inline-flex items-center gap-1 cursor-pointer"
            data-testid="order-delete-review"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Eliminar mi reseña
          </button>
        )}
      </div>
    </div>
  );
};

export const DeleteReviewModal: React.FC<{
  order: Order;
  reviews: ProductReview[];
  onClose: () => void;
  onDeleted: (deleted: ProductReview) => void;
}> = ({ order, reviews, onClose, onDeleted }) => {
  const { user } = useAuth();
  const [selectedProductId, setSelectedProductId] = useState<string>(reviews[0]?.productId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!reviews.some((r) => r.productId === selectedProductId) && reviews[0]) {
      setSelectedProductId(reviews[0].productId);
    }
  }, [reviews, selectedProductId]);

  const target = reviews.find((r) => r.productId === selectedProductId) || reviews[0];
  if (!target) return null;

  const confirmDelete = async () => {
    if (!user || busy) return;
    if (target.userId && target.userId !== user.uid) {
      setError('Solo puedes eliminar tu propia reseña.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteMyReview(user.uid, target.productId);
      onDeleted(target);
      onClose();
    } catch (e) {
      setError(supportError(e));
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-[#102B50]/50 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="delete-review-modal">
      <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E9E9EC] shadow-2xl p-6 space-y-4">
        <div className="space-y-1.5">
          <h3 className="font-editorial text-xl font-semibold text-[#102B50]">¿Eliminar tu reseña?</h3>
          <p className="text-sm text-gray-600">Esta acción no se puede deshacer.</p>
          <p className="text-[11px] text-gray-400 font-mono">Pedido {order.code}</p>
        </div>

        {reviews.length === 1 ? (
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] p-3 text-xs text-[#102B50]">
            <p className="font-semibold">{target.productName}</p>
            {(target.colorName || target.size) && (
              <p className="text-[11px] text-gray-500 mt-0.5">
                {[target.colorName, target.size ? `Talla ${target.size}` : ''].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#102B50]">Elige el producto cuya reseña deseas eliminar:</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {reviews.map((r) => (
                <label
                  key={r.id}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                    r.productId === target.productId
                      ? 'border-[#102B50] bg-[#102B50]/5 text-[#102B50] font-semibold'
                      : 'border-[#E9E9EC] text-gray-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="delete-review-product"
                    value={r.productId}
                    checked={r.productId === target.productId}
                    onChange={() => setSelectedProductId(r.productId)}
                    className="accent-[#102B50]"
                  />
                  <span className="min-w-0 truncate">{r.productName}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5" data-testid="delete-review-error">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#E9E9EC] text-sm text-[#102B50] hover:bg-[#FAF8F5] cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirmDelete()}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
            data-testid="confirm-delete-review"
          >
            {busy ? 'Eliminando…' : 'Eliminar'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const RateOrderModal: React.FC<{ order: Order; reviews: ProductReview[]; onClose: () => void }> = ({ order, reviews, onClose }) => {
  const { user, userProfile } = useAuth();
  const lines = useMemo(() => Array.from(new Map(order.items.map((l) => [l.productId, l])).values()), [order]);
  const byProduct = useMemo(() => new Map(reviews.map((r) => [r.productId, r])), [reviews]);
  const [productId, setProductId] = useState(lines.find((l) => !byProduct.has(l.productId))?.productId || lines[0].productId);
  const existing = byProduct.get(productId);
  const [rating, setRating] = useState(existing?.rating || 0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [again, setAgain] = useState<'Sí' | 'No' | null>(null);
  const [photos, setPhotos] = useState<string[]>(existing?.photos || []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const pick = (id: string) => {
    const rev = byProduct.get(id);
    setProductId(id);
    setRating(rev?.rating || 0);
    setTags([]);
    setText('');
    setAgain(null);
    setPhotos(rev?.photos || []);
    setPhotoError(null);
    setError(null);
    setDoneFor(null);
  };

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const maxPhotos = POST_SALE_LIMITS.review.maxPhotos;
    const remaining = maxPhotos - photos.length;
    if (remaining <= 0) {
      setPhotoError(`Puedes agregar hasta ${maxPhotos} fotos por reseña.`);
      return;
    }
    const chosen = Array.from(files).slice(0, remaining);
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const compressed: string[] = [];
      for (const file of chosen) {
        const dataUrl = await compressReviewImage(file);
        compressed.push(dataUrl);
      }
      setPhotos((prev) => [...prev, ...compressed].slice(0, maxPhotos));
      if (files.length > remaining) {
        setPhotoError(`Solo se agregaron ${remaining} ${remaining === 1 ? 'foto' : 'fotos'} (máximo ${maxPhotos}).`);
      }
    } catch (e: any) {
      setPhotoError(e?.message || 'No se pudo procesar la imagen. Intenta con otra foto.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotoError(null);
  };

  const line = lines.find((l) => l.productId === productId)!;
  const canSend = rating >= 1 && again !== null && !busy && !photoBusy;

  const submit = async () => {
    if (!user || !canSend) return;
    setBusy(true);
    setError(null);
    try {
      const comment = [
        tags.length ? `Lo que más destacó: ${tags.join(', ')}.` : '',
        `¿La volvería a elegir? ${again}.`,
        text.trim()
      ].filter(Boolean).join(' ');
      await submitReview(user.uid, {
        orderId: order.id,
        productId: line.productId,
        productName: line.productName,
        colorName: line.colorName,
        size: line.size,
        authorName: abbreviateName(userProfile?.fullName || user.displayName || ''),
        rating,
        comment,
        photos
      });
      setDoneFor(line.productId);
    } catch (e) {
      setError(supportError(e));
    } finally {
      setBusy(false);
    }
  };

  const firstName = (userProfile?.fullName || user?.displayName || '').split(/\s+/)[0] || 'Clienta';
  const pendingOthers = lines.filter((l) => l.productId !== doneFor && !byProduct.has(l.productId));
  return (
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="rate-modal">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E9E9EC] shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider font-semibold text-[#102B50]/60">Califica tu pedido</p>
            <h3 className="font-editorial text-xl font-semibold text-[#102B50]">¿Cómo te fue con tu compra?</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1 text-gray-400 hover:text-[#102B50] cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        {doneFor ? (
          <div className="text-center space-y-3 py-4" data-testid="rate-done">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto"><Check className="w-7 h-7" /></div>
            <h4 className="font-editorial text-2xl font-semibold text-[#102B50]">¡Gracias, {firstName}!</h4>
            <p className="text-xs text-gray-600">Guardamos tu calificación de {rating} {rating === 1 ? 'estrella' : 'estrellas'}. Quedó en revisión y se publicará cuando MIRIZ la apruebe.</p>
            {pendingOthers.length > 0 && (
              <button type="button" onClick={() => pick(pendingOthers[0].productId)} className="px-4 py-2 rounded-lg border border-[#102B50] text-[#102B50] text-xs font-semibold cursor-pointer">
                Calificar otro producto del pedido
              </button>
            )}
            <div><button type="button" onClick={onClose} className="px-5 py-2 bg-[#102B50] text-white text-xs font-semibold rounded-lg cursor-pointer">Listo</button></div>
          </div>
        ) : (
          <>
            {lines.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Productos del pedido">
                {lines.map((l) => (
                  <button key={l.productId} type="button" role="tab" aria-selected={l.productId === productId} onClick={() => pick(l.productId)}
                    className={`flex-shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${l.productId === productId ? 'border-[#102B50] bg-[#102B50]/5 font-semibold' : 'border-[#E9E9EC]'}`}>
                    {l.productImage ? <img src={l.productImage} alt="" className="w-7 h-7 rounded object-cover" referrerPolicy="no-referrer" /> : null}
                    <span className="max-w-[110px] truncate text-left text-[#102B50]">{l.productName}</span>
                    {byProduct.has(l.productId) && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-3">
              {line.productImage ? <img src={line.productImage} alt="" className="w-12 h-12 rounded-lg object-cover bg-gray-50" referrerPolicy="no-referrer" /> : <span className="w-12 h-12 rounded-lg bg-gray-100" />}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#102B50] line-clamp-2">{line.productName}</div>
                <div className="text-[11px] text-gray-500">{line.colorName} · Talla {line.size}</div>
              </div>
            </div>
            {existing && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Ya calificaste este producto ({REVIEW_STATUS_LABEL[existing.status]}). Si envías de nuevo, tu calificación se actualiza y vuelve a revisión.
              </p>
            )}

            <div className="text-center space-y-1">
              <div className="flex justify-center gap-1.5" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} onClick={() => setRating(n)} className="p-1 cursor-pointer" data-testid={`star-${n}`}>
                    <Star className={`w-9 h-9 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
                  </button>
                ))}
              </div>
              <p className="text-xs font-semibold text-[#102B50] h-4" data-testid="rate-label">{RATING_LABEL[rating]}</p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#102B50]/70">¿Qué destacarías?</p>
              <div className="flex flex-wrap gap-1.5">
                {HIGHLIGHTS.map((h) => {
                  const on = tags.includes(h);
                  return (
                    <button key={h} type="button" aria-pressed={on} onClick={() => setTags(on ? tags.filter((t) => t !== h) : [...tags, h])}
                      className={`px-3 py-1.5 rounded-full border text-xs cursor-pointer ${on ? 'bg-[#102B50]/10 border-[#102B50] text-[#102B50] font-semibold' : 'border-gray-200 text-gray-600'}`}>
                      {on && <Check className="w-3 h-3 inline mr-1" />}{h}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#102B50]/70">Cuéntanos algo <span className="font-normal normal-case text-gray-400">(opcional)</span></span>
              <textarea rows={3} maxLength={700} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cuéntanos qué salió muy bien" className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]" />
            </label>

            <div className="space-y-2" data-testid="rate-photos-section">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#102B50]/70">
                  Agrega fotos de tu prenda <span className="font-normal normal-case text-gray-400">(opcional, máx. 2)</span>
                </span>
                <span className="text-[10px] font-mono text-gray-400 tabular-nums">
                  {photos.length} / {POST_SALE_LIMITS.review.maxPhotos}
                </span>
              </div>

              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handlePhotoFiles(e.target.files);
                  e.target.value = '';
                }}
                data-testid="rate-photo-upload-input"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoFiles(e.target.files);
                  e.target.value = '';
                }}
                data-testid="rate-photo-camera-input"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={photoBusy || photos.length >= POST_SALE_LIMITS.review.maxPhotos}
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:border-[#102B50]/40 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  data-testid="rate-photo-upload-btn"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Subir foto
                </button>
                <button
                  type="button"
                  disabled={photoBusy || photos.length >= POST_SALE_LIMITS.review.maxPhotos}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:border-[#102B50]/40 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  data-testid="rate-photo-camera-btn"
                >
                  <Camera className="w-3.5 h-3.5" /> Tomar foto
                </button>
              </div>

              {photoBusy && (
                <p className="inline-flex items-center gap-1.5 text-[11px] text-[#102B50]/75" role="status">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Procesando y optimizando imagen…
                </p>
              )}

              {photoError && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {photoError}
                </p>
              )}

              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2.5 pt-1" data-testid="rate-photo-previews">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E9E9EC] bg-[#FAF8F5]">
                      <img src={src} alt={`Foto adjunta ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label={`Eliminar foto ${idx + 1}`}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#102B50]/85 text-white flex items-center justify-center hover:bg-[#102B50] cursor-pointer shadow-xs"
                        data-testid={`rate-photo-remove-${idx}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#102B50]">¿La volverías a elegir?</span>
              <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden" role="radiogroup">
                {(['Sí', 'No'] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={again === v} onClick={() => setAgain(v)} className={`px-4 py-1.5 text-xs font-semibold cursor-pointer ${again === v ? 'bg-[#102B50] text-white' : 'bg-white text-[#102B50]'}`}>{v}</button>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5" data-testid="rate-error">{error}</p>}
            <button type="button" disabled={!canSend} onClick={() => void submit()} className="w-full py-2.5 rounded-xl bg-[#102B50] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer" data-testid="rate-send">
              {busy ? 'Enviando…' : 'Enviar calificación'}
            </button>
            <p className="text-[10px] text-center text-gray-500">Tu calificación se muestra con tu nombre abreviado y pasa por una revisión antes de publicarse.</p>
          </>
        )}
      </div>
    </div>
  );
};
