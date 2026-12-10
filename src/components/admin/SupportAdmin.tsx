/**
 * MIRIZ · Portal › Solicitudes y Reseñas (atención a la clienta).
 *
 * - CasesAdmin: problemas, consultas, cambios y devoluciones que registran las clientas (casos de B0).
 *   La administradora lee el caso, responde por mensaje y cambia su estado. Ninguna acción toca pedidos ni stock.
 * - ReviewsAdmin: moderación de las calificaciones: publicar o rechazar (con nota).
 *
 * Las reglas exigen acceso reciente del portal (30 min): si vence, Firestore rechaza y se pide renovarlo.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Send, Star, ZoomIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PhotoLightbox } from '../common/PhotoLightbox';
import { ReviewCommentDisplay } from '../reviews/ReviewCommentDisplay';
import {
  CASE_REASON_LABEL,
  CASE_SOLUTION_LABEL,
  CASE_STATUS_LABEL,
  CASE_TYPE_LABEL,
  REVIEW_STATUS_LABEL
} from '../../config/postSale';
import {
  hasUnread,
  markCaseRead,
  sendCaseMessage,
  subscribeAllCases,
  subscribeCaseMessages,
  updateCaseAdmin
} from '../../services/caseService';
import { moderateReview, subscribeAllReviews } from '../../services/reviewService';
import { describePostSaleError } from '../../services/postSaleShared';
import type { CaseMessage, CaseStatus, ProductReview, ReviewStatus, SupportCase } from '../../types/postSale';

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

const chip = 'px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer';
const chipOn = 'bg-[#102B50] text-white border-[#102B50]';
const chipOff = 'bg-white text-[#102B50] border-[#E9E9EC]';

const CASE_STATUSES = Object.keys(CASE_STATUS_LABEL) as CaseStatus[];
type CaseFilter = 'abiertos' | 'todos';

// ===========================================================================
// Solicitudes
// ===========================================================================
const CaseDetail: React.FC<{ c: SupportCase }> = ({ c }) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<CaseMessage[]>([]);
  const [text, setText] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [status, setStatus] = useState<CaseStatus>(c.status);
  const [note, setNote] = useState(c.resolutionNote || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setStatus(c.status);
    setNote(c.resolutionNote || '');
  }, [c.id, c.status, c.resolutionNote]);

  useEffect(() => {
    setMsg(null);
    const un = subscribeCaseMessages(c.id, setMessages, (e) => setMsg({ kind: 'error', text: describePostSaleError(e, 'administradora') }));
    if (hasUnread(c, 'atencion')) void markCaseRead(c.id, 'atencion').catch(() => undefined);
    return un;
  }, [c.id]);

  const run = async (fn: () => Promise<void>, ok: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: 'ok', text: ok });
    } catch (e) {
      setMsg({ kind: 'error', text: describePostSaleError(e, 'administradora') });
    } finally {
      setBusy(false);
    }
  };

  const bubble = 'max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed';
  return (
    <div className="bg-white rounded-2xl border border-[#E9E9EC] p-4 space-y-4" data-testid="case-detail">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm font-bold text-[#102B50]">{c.code}</span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-800">{CASE_STATUS_LABEL[c.status]}</span>
        </div>
        <p className="text-xs text-gray-600">
          {CASE_TYPE_LABEL[c.type]} · {CASE_REASON_LABEL[c.reason]} · Solicita: {CASE_SOLUTION_LABEL[c.requestedSolution]}
        </p>
        <p className="text-xs text-gray-600">
          {c.customerName} ({c.customerEmail || 'sin correo'}){c.orderCode ? ` · Pedido ${c.orderCode}` : ''}{c.productName ? ` · ${c.productName}` : ''}
        </p>
      </div>

      <div className="space-y-2">
        <div className={`${bubble} bg-[#FAF8F5] border border-[#E9E9EC] text-[#102B50]`}>
          <div className="whitespace-pre-wrap">{c.description}</div>
          <div className="text-[9px] text-gray-400 mt-1">{c.customerName} · {when(c.createdAt)}</div>
        </div>
        {messages.map((m) => (
          <div key={m.id} className={`${bubble} ${m.authorRole === 'atencion' ? 'bg-[#102B50] text-white ml-auto' : 'bg-[#FAF8F5] border border-[#E9E9EC] text-[#102B50]'}`}>
            <div className="whitespace-pre-wrap">{m.text}</div>
            <div className={`text-[9px] mt-1 ${m.authorRole === 'atencion' ? 'text-white/60' : 'text-gray-400'}`}>
              {m.authorRole === 'atencion' ? 'MIRIZ' : c.customerName} · {when(m.createdAt)}
            </div>
          </div>
        ))}
      </div>

      {c.status !== 'cerrado' && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Responder a la clienta"
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]"
              data-testid="case-reply-input"
            />
            <button
              type="button"
              disabled={busy || !text.trim()}
              onClick={() =>
                void run(async () => {
                  await sendCaseMessage({ caseId: c.id, uid: user!.uid, role: 'atencion', text, newStatus: waiting ? 'esperando_clienta' : undefined });
                  setText('');
                }, 'Mensaje enviado.')
              }
              aria-label="Enviar respuesta"
              className="px-3 rounded-lg bg-[#102B50] text-white disabled:opacity-40 cursor-pointer"
              data-testid="case-reply-send"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-gray-600">
            <input type="checkbox" checked={waiting} onChange={(e) => setWaiting(e.target.checked)} /> Marcar «Esperando tu respuesta» al enviar
          </label>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto] items-end border-t border-gray-100 pt-3">
        <label className="text-[11px] font-semibold text-[#102B50] space-y-1">
          Estado
          <select value={status} onChange={(e) => setStatus(e.target.value as CaseStatus)} className="block w-full text-xs px-2 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]">
            {CASE_STATUSES.map((s) => <option key={s} value={s}>{CASE_STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="text-[11px] font-semibold text-[#102B50] space-y-1">
          Nota de resolución (la clienta la ve)
          <input value={note} maxLength={1500} onChange={(e) => setNote(e.target.value)} className="block w-full text-xs px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]" />
        </label>
        <button
          type="button"
          disabled={busy || (status === c.status && note === (c.resolutionNote || ''))}
          onClick={() => void run(() => updateCaseAdmin(c.id, user!.uid, { status, resolutionNote: note }), 'Caso actualizado.')}
          className="px-4 py-2 rounded-lg bg-[#102B50] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
        >
          Guardar
        </button>
      </div>
      {msg && (
        <p className={`text-xs rounded-lg p-2.5 border ${msg.kind === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</p>
      )}
    </div>
  );
};

export const CasesAdmin: React.FC = () => {
  const [cases, setCases] = useState<SupportCase[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CaseFilter>('abiertos');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => subscribeAllCases(setCases, (e) => setError(describePostSaleError(e, 'administradora'))), []);

  const visible = useMemo(
    () => (cases || []).filter((c) => filter === 'todos' || !['cerrado', 'resuelto', 'rechazado'].includes(c.status)),
    [cases, filter]
  );
  const selected = (cases || []).find((c) => c.id === selectedId) || null;

  return (
    <div className="space-y-4" data-testid="cases-admin">
      <div>
        <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">Solicitudes de clientas</h3>
        <p className="text-xs text-gray-500">Problemas con pedidos, consultas, cambios y devoluciones. Responde y actualiza el estado desde aquí.</p>
      </div>
      <div className="flex gap-2">
        {(['abiertos', 'todos'] as CaseFilter[]).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`${chip} ${filter === f ? chipOn : chipOff}`}>
            {f === 'abiertos' ? 'Abiertas' : 'Todas'}
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}
      {cases === null && !error && <p className="text-xs text-gray-400 py-6 text-center">Cargando solicitudes…</p>}
      {cases !== null && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className="space-y-2">
            {visible.length === 0 && <li className="text-xs text-gray-400 py-6 text-center">No hay solicitudes en esta vista.</li>}
            {visible.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left rounded-xl border p-3 cursor-pointer ${selectedId === c.id ? 'border-[#102B50] bg-[#102B50]/5' : 'border-[#E9E9EC] bg-white hover:bg-[#FAF8F5]'}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#102B50]">{c.code}</span>
                    <span className="flex items-center gap-1.5">
                      {hasUnread(c, 'atencion') && <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700">Nuevo</span>}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-800">{CASE_STATUS_LABEL[c.status]}</span>
                    </span>
                  </span>
                  <span className="block text-[11px] text-gray-600 mt-0.5">{CASE_TYPE_LABEL[c.type]} · {CASE_REASON_LABEL[c.reason]}</span>
                  <span className="block text-[11px] text-gray-400">{c.customerName} · {when(c.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div>{selected ? <CaseDetail key={selected.id} c={selected} /> : <p className="text-xs text-gray-400 py-6 text-center">Elige una solicitud para verla y responder.</p>}</div>
        </div>
      )}
    </div>
  );
};

// ===========================================================================
// Reseñas
// ===========================================================================
const REVIEW_FILTERS: ReviewStatus[] = ['pendiente', 'publicado', 'rechazado'];

export const ReviewsAdmin: React.FC = () => {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<ProductReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewStatus>('pendiente');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number; title: string } | null>(null);

  useEffect(() => subscribeAllReviews(setReviews, (e) => setError(describePostSaleError(e, 'administradora'))), []);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (reviews || []).forEach((r) => (c[r.status] = (c[r.status] || 0) + 1));
    return c;
  }, [reviews]);
  const visible = (reviews || []).filter((r) => r.status === filter);

  const decide = async (r: ProductReview, decision: 'publicado' | 'rechazado') => {
    if (busyId) return;
    setBusyId(r.id);
    setMsg(null);
    try {
      await moderateReview(r.id, user!.uid, decision, notes[r.id] || '', r.updatedAt);
      setMsg({ kind: 'ok', text: decision === 'publicado' ? 'Reseña publicada.' : 'Reseña rechazada.' });
    } catch (e) {
      setMsg({ kind: 'error', text: describePostSaleError(e, 'administradora') });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="reviews-admin">
      <div>
        <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">Moderación de reseñas</h3>
        <p className="text-xs text-gray-500">Las calificaciones de clientas con pedido entregado llegan «En revisión». Publícalas o recházalas.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {REVIEW_FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`${chip} ${filter === f ? chipOn : chipOff}`}>
            {REVIEW_STATUS_LABEL[f]} ({counts[f] || 0})
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}
      {msg && <p className={`text-xs rounded-lg p-2.5 border ${msg.kind === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</p>}
      {reviews === null && !error && <p className="text-xs text-gray-400 py-6 text-center">Cargando reseñas…</p>}
      {reviews !== null && visible.length === 0 && <p className="text-xs text-gray-400 py-6 text-center">No hay reseñas en esta vista.</p>}
      <ul className="space-y-3">
        {visible.map((r) => (
          <li key={r.id} className="bg-white rounded-2xl border border-[#E9E9EC] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#102B50]">{r.productName} <span className="text-[11px] font-normal text-gray-500">· {r.colorName} · Talla {r.size}</span></span>
              <span className="flex items-center gap-0.5" aria-label={`${r.rating} de 5 estrellas`}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${n <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />)}
              </span>
            </div>
            <ReviewCommentDisplay
              comment={r.comment}
              textClassName="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap"
            />
            {r.photos && r.photos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1" data-testid={`admin-review-photos-${r.id}`}>
                {r.photos.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightbox({ photos: r.photos!, index: idx, title: `${r.productName} · ${r.authorName}` })}
                    className="group relative w-20 h-20 rounded-xl overflow-hidden border border-[#E9E9EC] bg-[#FAF8F5] cursor-pointer hover:border-[#102B50]/50 transition-colors"
                    aria-label={`Ampliar foto ${idx + 1} de ${r.authorName}`}
                  >
                    <img src={src} alt={`Foto ${idx + 1} de ${r.authorName}`} className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-[#102B50]/0 group-hover:bg-[#102B50]/20 flex items-center justify-center transition-colors">
                      <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 drop-shadow" />
                    </span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[11px] text-gray-400">{r.authorName} · {when(r.updatedAt)}{r.editCount > 0 ? ` · editada ${r.editCount} ${r.editCount === 1 ? 'vez' : 'veces'}` : ''}</p>
            {r.moderationNote && <p className="text-[11px] text-gray-500">Nota: {r.moderationNote}</p>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={notes[r.id] || ''}
                maxLength={300}
                onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                placeholder="Nota de moderación (opcional)"
                className="flex-1 min-w-[160px] text-xs px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5]"
              />
              {r.status !== 'publicado' && (
                <button type="button" disabled={busyId === r.id} onClick={() => void decide(r, 'publicado')} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer">Publicar</button>
              )}
              {r.status !== 'rechazado' && (
                <button type="button" disabled={busyId === r.id} onClick={() => void decide(r, 'rechazado')} className="px-3 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold disabled:opacity-40 cursor-pointer">Rechazar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {lightbox && (
        <PhotoLightbox
          photos={lightbox.photos}
          initialIndex={lightbox.index}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
};
