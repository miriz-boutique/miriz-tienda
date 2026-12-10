import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookOpen, Check, CheckCircle2, Copy, Printer, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  COMPLAINT_DEMO_DATA_WARNING,
  COMPLAINT_DEMO_NOTICE,
  COMPLAINT_KIND_HELP,
  COMPLAINT_KIND_LABEL,
  COMPLAINT_RECEIPT_NOTICE,
  POST_SALE_LIMITS
} from '../../config/postSale';
import { submitComplaint, validateComplaintDraft } from '../../services/complaintService';
import { describePostSaleError } from '../../services/postSaleShared';
import type { ComplaintKind, ComplaintReceipt } from '../../types/postSale';

interface Props {
  onSuccess?: (receipt: ComplaintReceipt) => void;
  compact?: boolean;
}

const formatDateTime = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('es-PE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—';

const formatDateOnly = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      })
    : '—';

export const ComplaintBookForm: React.FC<Props> = ({ onSuccess, compact = false }) => {
  const { user, userProfile } = useAuth();
  const L = POST_SALE_LIMITS.complaint;

  const [kind, setKind] = useState<ComplaintKind>('reclamo');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [itemKind, setItemKind] = useState<'producto' | 'servicio'>('producto');
  const [itemDescription, setItemDescription] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [amountSoles, setAmountSoles] = useState('');
  const [detail, setDetail] = useState('');
  const [consumerRequest, setConsumerRequest] = useState('');
  const [acknowledgedDemo, setAcknowledgedDemo] = useState(false);

  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ComplaintReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setFullName((prev) => prev || userProfile.fullName || '');
      setPhone((prev) => prev || userProfile.phone || '');
    }
    if (user?.email) {
      setEmail((prev) => prev || user.email || '');
    }
  }, [userProfile, user?.email]);

  const resetForm = () => {
    setReceipt(null);
    setError(null);
    setItemDescription('');
    setOrderCode('');
    setAmountSoles('');
    setDetail('');
    setConsumerRequest('');
    setAcknowledgedDemo(false);
  };

  const handleCopyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* portapapeles no disponible */
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;

    const trimmedAmount = amountSoles.trim();
    let amountCents: number | undefined;
    if (trimmedAmount) {
      const parsed = Number(trimmedAmount.replace(',', '.'));
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 1_000_000) {
        setError('El monto referencial ingresado no es válido.');
        return;
      }
      amountCents = Math.round(parsed * 100);
    }

    const draft = {
      kind,
      consumer: {
        fullName,
        email,
        phone,
        addressLine: addressLine.trim() || undefined
      },
      item: {
        kind: itemKind,
        description: itemDescription,
        amountCents,
        orderCode: orderCode.trim() ? orderCode.trim().toUpperCase() : undefined
      },
      detail,
      consumerRequest,
      acknowledgedDemo
    };

    const validationErrors = validateComplaintDraft(draft);
    if (validationErrors.length > 0) {
      setError(validationErrors[0]);
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await submitComplaint(draft, user?.uid);
      setReceipt(res);
      onSuccess?.(res);
    } catch (err) {
      setError(describePostSaleError(err, user ? 'cliente' : 'visitante'));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const fieldCls =
    'w-full text-sm px-3.5 py-2.5 rounded-lg border border-[#E9E9EC] bg-[#FAF8F5] text-[#102B50] focus:outline-none focus:border-[#102B50]';
  const labelCls = 'block text-xs font-semibold text-[#102B50] mb-1';

  if (receipt) {
    return (
      <div
        className={`bg-white rounded-2xl border border-[#E9E9EC] ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'} shadow-xs space-y-6`}
        data-testid="complaint-receipt"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E9E9EC] pb-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Constancia de registro simulado
              </span>
              <h3 className="font-editorial text-2xl font-semibold text-[#102B50]">
                Hoja registrada en Libro de Reclamaciones
              </h3>
            </div>
          </div>

          <div className="bg-[#FAF8F5] border border-[#E9E9EC] rounded-xl px-4 py-2.5 flex items-center gap-3 self-start sm:self-auto">
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                N.º de registro demo
              </span>
              <span className="font-mono text-base font-bold text-[#102B50]" data-testid="complaint-receipt-code">
                {receipt.displayCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode(receipt.displayCode)}
              className="p-2 rounded-lg border border-[#E9E9EC] bg-white text-[#102B50] hover:bg-[#FAF8F5] cursor-pointer"
              title="Copiar código"
              aria-label="Copiar código de constancia"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-700" />
          <p className="leading-relaxed">{COMPLAINT_RECEIPT_NOTICE}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1.5">
            <div className="font-semibold text-[#102B50] uppercase tracking-wider text-[10px]">
              Datos de registro
            </div>
            <div>
              <span className="text-gray-500">Fecha y hora: </span>
              <strong className="text-[#102B50]">{formatDateTime(receipt.registeredAt)}</strong>
            </div>
            <div>
              <span className="text-gray-500">Tipo: </span>
              <strong className="text-[#102B50]">{COMPLAINT_KIND_LABEL[receipt.entry.kind]}</strong>
            </div>
            <div>
              <span className="text-gray-500">Plazo referencial de respuesta (15 días hábiles): </span>
              <strong className="text-[#102B50]">{formatDateOnly(receipt.approxDueDate)}</strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC] space-y-1.5">
            <div className="font-semibold text-[#102B50] uppercase tracking-wider text-[10px]">
              Consumidor(a) · Datos de prueba
            </div>
            <div className="font-semibold text-[#102B50]">{receipt.entry.consumer.fullName}</div>
            <div className="text-gray-600">{receipt.entry.consumer.email} · {receipt.entry.consumer.phone}</div>
            {receipt.entry.consumer.addressLine && (
              <div className="text-gray-500">{receipt.entry.consumer.addressLine}</div>
            )}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#E9E9EC] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
            <div>
              <span className="text-gray-500">Bien contratado ({receipt.entry.item.kind}): </span>
              <strong className="text-[#102B50]">{receipt.entry.item.description}</strong>
            </div>
            <div className="flex items-center gap-3 font-mono text-[#102B50]">
              {receipt.entry.item.orderCode && <span>Pedido: {receipt.entry.item.orderCode}</span>}
              {typeof receipt.entry.item.amountCents === 'number' && (
                <span>S/ {(receipt.entry.item.amountCents / 100).toFixed(2)}</span>
              )}
            </div>
          </div>
          <div>
            <span className="block font-semibold text-[#102B50] mb-1">Detalle registrado:</span>
            <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">{receipt.entry.detail}</p>
          </div>
          <div>
            <span className="block font-semibold text-[#102B50] mb-1">Pedido del consumidor:</span>
            <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">{receipt.entry.consumerRequest}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E9E9EC] text-xs font-semibold text-[#102B50] hover:bg-[#FAF8F5] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Imprimir constancia
          </button>

          <button
            type="button"
            onClick={resetForm}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#102B50] text-white text-xs font-semibold hover:bg-[#1D4375] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Registrar otra hoja
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`bg-white rounded-2xl border border-[#E9E9EC] ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'} shadow-xs space-y-6`}
      data-testid="complaint-form"
    >
      {/* Academic Demo Disclaimer */}
      <div className="rounded-xl bg-[#FAF8F5] border border-[#102B50]/20 p-4 space-y-2">
        <div className="flex items-center gap-2 text-[#102B50]">
          <BookOpen className="w-4 h-4 flex-shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider">
            Libro de Reclamaciones · Demostración académica
          </span>
        </div>
        <p className="text-xs text-[#102B50]/85 leading-relaxed">{COMPLAINT_DEMO_NOTICE}</p>
        <p className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {COMPLAINT_DEMO_DATA_WARNING}
        </p>
      </div>

      {/* 1. Consumer details */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-[#102B50] border-b border-[#E9E9EC] pb-2 w-full">
          1. Identificación del consumidor(a)
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="lr-name">Nombre completo (de prueba) *</label>
            <input
              id="lr-name"
              type="text"
              required
              maxLength={L.nameMax}
              placeholder="Ej. Valeria Torres (dato ficticio)"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="lr-email">Correo electrónico (de prueba) *</label>
            <input
              id="lr-email"
              type="email"
              required
              maxLength={L.emailMax}
              placeholder="ejemplo@correo.test"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="lr-phone">Teléfono / Celular (de prueba) *</label>
            <input
              id="lr-phone"
              type="tel"
              required
              maxLength={20}
              placeholder="900 000 000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="lr-address">Dirección referencial (opcional)</label>
            <input
              id="lr-address"
              type="text"
              maxLength={L.addressMax}
              placeholder="Ej. Av. Demo 123, Lima"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              className={fieldCls}
            />
          </div>
        </div>
      </fieldset>

      {/* 2. Contracted item */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-[#102B50] border-b border-[#E9E9EC] pb-2 w-full">
          2. Identificación del bien contratado
        </legend>

        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de bien contratado">
          {(['producto', 'servicio'] as const).map((k) => {
            const active = itemKind === k;
            return (
              <label
                key={k}
                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer text-xs font-semibold ${
                  active
                    ? 'border-[#102B50] bg-[#FAF8F5] text-[#102B50] ring-1 ring-[#102B50]'
                    : 'border-[#E9E9EC] text-gray-600 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="lr-item-kind"
                  checked={active}
                  onChange={() => setItemKind(k)}
                  className="accent-[#102B50]"
                />
                <span className="capitalize">{k}</span>
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="lr-item-desc">Descripción del producto o servicio *</label>
            <input
              id="lr-item-desc"
              type="text"
              required
              maxLength={L.itemMax}
              placeholder="Ej. Polo Básico Algodón Pima · Talla M"
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="lr-order-code">Número de pedido (opcional)</label>
            <input
              id="lr-order-code"
              type="text"
              maxLength={18}
              placeholder="MZ-AAAAMMDD-XXXXXX"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              className={`${fieldCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="lr-amount">Monto reclamado S/ (opcional)</label>
            <input
              id="lr-amount"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={amountSoles}
              onChange={(e) => setAmountSoles(e.target.value)}
              className={`${fieldCls} font-mono tabular-nums`}
            />
          </div>
        </div>
      </fieldset>

      {/* 3. Complaint or Grievance */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-[#102B50] border-b border-[#E9E9EC] pb-2 w-full">
          3. Detalle de la reclamación y pedido
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de registro">
          {(['reclamo', 'queja'] as ComplaintKind[]).map((k) => {
            const active = kind === k;
            return (
              <label
                key={k}
                className={`p-3.5 rounded-xl border cursor-pointer space-y-1 transition-colors ${
                  active
                    ? 'border-[#102B50] bg-[#FAF8F5] ring-1 ring-[#102B50]'
                    : 'border-[#E9E9EC] hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#102B50]">
                  <input
                    type="radio"
                    name="lr-kind"
                    checked={active}
                    onChange={() => setKind(k)}
                    className="accent-[#102B50]"
                  />
                  <span>{COMPLAINT_KIND_LABEL[k]}</span>
                </div>
                <p className="text-[11px] text-gray-500 leading-relaxed pl-5">
                  {COMPLAINT_KIND_HELP[k]}
                </p>
              </label>
            );
          })}
        </div>

        <div>
          <label className={labelCls} htmlFor="lr-detail">Detalle de lo ocurrido *</label>
          <textarea
            id="lr-detail"
            rows={4}
            required
            maxLength={L.detailMax}
            placeholder={`Describe los hechos ocurridos (${L.detailMin} a ${L.detailMax} caracteres)`}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            className={fieldCls}
          />
          <span className="block text-[10px] text-gray-400 mt-1 tabular-nums">
            {detail.trim().length} / {L.detailMax} caracteres (mínimo {L.detailMin})
          </span>
        </div>

        <div>
          <label className={labelCls} htmlFor="lr-request">Pedido / solución que solicitas *</label>
          <textarea
            id="lr-request"
            rows={3}
            required
            maxLength={L.requestMax}
            placeholder={`Indica qué solución esperas (${L.requestMin} a ${L.requestMax} caracteres)`}
            value={consumerRequest}
            onChange={(e) => setConsumerRequest(e.target.value)}
            className={fieldCls}
          />
          <span className="block text-[10px] text-gray-400 mt-1 tabular-nums">
            {consumerRequest.trim().length} / {L.requestMax} caracteres (mínimo {L.requestMin})
          </span>
        </div>
      </fieldset>

      {/* 4. Academic confirmation */}
      <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E9E9EC] bg-[#FAF8F5] cursor-pointer">
        <input
          type="checkbox"
          checked={acknowledgedDemo}
          onChange={(e) => setAcknowledgedDemo(e.target.checked)}
          className="mt-0.5 accent-[#102B50]"
          data-testid="complaint-ack"
        />
        <span className="text-xs text-[#102B50] leading-relaxed">
          Entiendo que este formulario es una <strong>demostración académica</strong> inspirada en el Libro de Reclamaciones y que la constancia generada es referencial y sin validez legal.
        </span>
      </label>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert" data-testid="complaint-error">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <p className="text-[11px] text-gray-500">
          Al enviar se generará un código referencial DEMO-LR-AAAA-XXXXXX y su constancia en pantalla.
        </p>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] px-6 py-2.5 bg-[#102B50] text-white text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-[#1D4375] transition-colors cursor-pointer disabled:opacity-50 flex-shrink-0"
          data-testid="complaint-submit"
        >
          {busy ? 'Registrando…' : 'Registrar hoja de reclamación'}
        </button>
      </div>
    </form>
  );
};
