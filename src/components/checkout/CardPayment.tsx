/**
 * MIRIZ C1.3.1 · Tarjeta de crédito o débito.
 * - Titular, vencimiento (futuro) y CVV (3 dígitos, 4 en American Express) se aceptan con su formato.
 * - El NÚMERO solo puede ser una de las tarjetas de prueba (TEST_CARDS), protegido por una guardia: si se
 *   escribe o pega otra cosa, el campo se vacía. Una tarjeta real no se puede completar.
 * - La tarjeta elegida decide el resultado (aprobada · pide código del banco · rechazada), como una pasarela
 *   en modo de pruebas. «Ver tarjetas de prueba» es un desplegable discreto.
 * - La tarjeta visual acompaña al formulario (refleja lo escrito y gira con el CVV).
 * Nada de lo escrito sale de este componente: el padre solo recibe «listo / no listo» y el resultado.
 */
import React, { useEffect, useState } from 'react';
import { Nfc, XCircle } from 'lucide-react';
import { CARD_INSTALLMENTS, DEMO_TEST_DATA, TEST_CARDS, formatSoles, type CardOutcome } from '../../config/commerce';
import { DemoField } from './DemoFields';
import {
  GUARD_MESSAGE,
  cardBrand,
  cardLength,
  checkCardNumber,
  checkCvv,
  checkExpiry,
  checkHolder,
  cvvLength,
  findTestCard,
  formatCardNumber,
  formatExpiry,
  guardCardNumber,
  installmentCents,
  normalizeHolder,
  onlyDigits
} from './paymentDemo';

export interface CardState {
  ready: boolean;
  /** Resultado que corresponde a la tarjeta de prueba escrita (null si aún no está completa). */
  outcome: CardOutcome | null;
}

interface Props {
  totalCents: number;
  reveal: boolean;
  /** Mensaje del último intento (por ejemplo, una tarjeta rechazada). */
  notice: string | null;
  onState: (s: CardState) => void;
}

const BRAND_MARK: Record<string, string> = { visa: 'VISA', mastercard: 'Mastercard', amex: 'AMEX' };

export const CardPayment: React.FC<Props> = ({ totalCents, reveal, notice, onState }) => {
  const [type, setType] = useState<'credito' | 'debito'>('credito');
  const [installments, setInstallments] = useState(1);
  const [holder, setHolder] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [numberGuard, setNumberGuard] = useState<string | null>(null);
  const [cvvFocus, setCvvFocus] = useState(false);
  const [touched, setTouched] = useState({ holder: false, number: false, expiry: false, cvv: false });

  const checks = {
    holder: checkHolder(holder),
    number: checkCardNumber(number),
    expiry: checkExpiry(expiry),
    cvv: checkCvv(cvv, number)
  };
  const ready = Object.values(checks).every((c) => c.state === 'valid');
  const outcome = checks.number.state === 'valid' ? findTestCard(number)?.outcome ?? null : null;

  useEffect(() => {
    onState({ ready, outcome });
  }, [ready, outcome, onState]);

  // Al cambiar a/desde American Express, el CVV se ajusta a su largo.
  useEffect(() => {
    setCvv((c) => c.slice(0, cvvLength(number)));
  }, [number]);

  const onNumber = (raw: string) => {
    const g = guardCardNumber(raw);
    setNumber(g.digits);
    setNumberGuard(g.violated ? GUARD_MESSAGE.card : null);
  };
  const onCvv = (raw: string) => setCvv(onlyDigits(raw).slice(0, cvvLength(number)));
  const fillTestData = () => {
    const testCard = TEST_CARDS[0].number;
    setNumber(testCard);
    setNumberGuard(null);
    setHolder(DEMO_TEST_DATA.cardHolder);
    setExpiry(DEMO_TEST_DATA.cardExpiry);
    setCvv(cardBrand(testCard) === 'amex' ? DEMO_TEST_DATA.cardCvvAmex : DEMO_TEST_DATA.cardCvv);
    setTouched({ holder: true, number: true, expiry: true, cvv: true });
  };

  const face = 'absolute inset-0 rounded-2xl overflow-hidden shadow-md text-white';
  const hidden: React.CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
  const len = cardLength(number);
  const shownNumber = formatCardNumber((number + '•'.repeat(len)).slice(0, len));
  const brand = cardBrand(number);
  const typeLabel = type === 'credito' ? 'Crédito' : 'Débito';

  return (
    <div className="space-y-4" data-testid="card-payment">
      {/* Crédito / débito */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FAF8F5] border border-[#E9E9EC]" role="radiogroup" aria-label="Tipo de tarjeta">
        {(['credito', 'debito'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${type === t ? 'bg-white text-[#102B50] shadow-xs ring-1 ring-[#102B50]/15' : 'text-[#102B50]/70'}`}
            data-testid={`card-type-${t}`}
          >
            {t === 'credito' ? 'Crédito' : 'Débito'}
          </button>
        ))}
      </div>

      {/* Tarjeta visual (apoyo; refleja lo escrito) */}
      <div className="w-full max-w-[340px] mx-auto sm:mx-0" style={{ perspective: '1000px' }} aria-hidden="true">
        <div
          className="relative w-full aspect-[1.586/1] transition-transform duration-500 motion-reduce:transition-none"
          style={{ transformStyle: 'preserve-3d', transform: cvvFocus ? 'rotateY(180deg)' : 'none' }}
          data-testid="card-visual"
          data-flipped={cvvFocus ? 'true' : 'false'}
          data-brand={brand || ''}
        >
          <div className={face} style={{ ...hidden, background: 'linear-gradient(135deg, #102B50 0%, #1D4375 55%, #3B5F8F 100%)' }}>
            <span className="absolute -right-10 -top-12 w-44 h-44 rounded-full bg-white/10" />
            <span className="absolute -left-14 -bottom-16 w-48 h-48 rounded-full bg-[#F5DCE5]/10" />
            <div className="relative h-full flex flex-col justify-between p-4 sm:p-5">
              <div className="flex items-start justify-between">
                <span className="font-editorial text-lg tracking-[0.3em]">MIRIZ</span>
                <span className="text-[9px] uppercase tracking-widest bg-white/15 rounded px-1.5 py-0.5">{typeLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-9 h-7 rounded-md" style={{ background: 'linear-gradient(135deg, #E9D9A6, #C8A95A)' }} />
                <Nfc className="w-5 h-5 opacity-80" />
              </div>
              <span className="font-mono text-base sm:text-lg tracking-[0.12em] whitespace-nowrap">{shownNumber}</span>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-[8px] uppercase tracking-widest opacity-70">Titular</span>
                  <span className="block text-xs font-semibold uppercase truncate">{holder || 'Nombre del titular'}</span>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="block text-[8px] uppercase tracking-widest opacity-70">Vence</span>
                  <span className="block font-mono text-xs">{expiry || 'MM/AA'}</span>
                </div>
                <span className="flex-shrink-0 text-sm font-bold italic tracking-wide min-w-[3rem] text-right" data-testid="card-brand">{brand ? BRAND_MARK[brand] : ''}</span>
              </div>
            </div>
          </div>
          <div className={face} style={{ ...hidden, transform: 'rotateY(180deg)', background: 'linear-gradient(135deg, #1D4375 0%, #102B50 100%)' }}>
            <span className="absolute left-0 right-0 top-5 h-9 bg-black/70" />
            <span className="absolute left-4 right-4 top-[4.25rem] flex items-center gap-2">
              <span className="flex-1 h-7 rounded bg-white/85" />
              <span className="font-mono text-xs bg-white text-[#102B50] rounded px-2 py-1 min-w-[2.75rem] text-center">{(cvv + '••••').slice(0, cvvLength(number))}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Formulario (es el que decide) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <DemoField
          className="sm:col-span-2"
          label="Número de tarjeta"
          value={formatCardNumber(number)}
          onChange={onNumber}
          check={checks.number}
          reveal={reveal || touched.number}
          onBlur={() => setTouched((t) => ({ ...t, number: true }))}
          guard={numberGuard}
          inputMode="numeric"
          placeholder="•••• •••• •••• ••••"
          maxLength={23}
          testId="card-number"
          mono
        />
        <DemoField
          className="sm:col-span-2"
          label="Nombre del titular"
          value={holder}
          onChange={(raw) => setHolder(normalizeHolder(raw))}
          check={checks.holder}
          reveal={reveal || touched.holder}
          onBlur={() => setTouched((t) => ({ ...t, holder: true }))}
          placeholder="Como figura en la tarjeta"
          maxLength={26}
          testId="card-holder"
        />
        <DemoField
          label="Vencimiento"
          value={expiry}
          onChange={(raw) => setExpiry(formatExpiry(raw))}
          check={checks.expiry}
          reveal={reveal || touched.expiry}
          onBlur={() => setTouched((t) => ({ ...t, expiry: true }))}
          inputMode="numeric"
          placeholder="MM/AA"
          maxLength={5}
          testId="card-expiry"
          mono
        />
        <DemoField
          label="CVV"
          value={cvv}
          onChange={onCvv}
          check={checks.cvv}
          reveal={reveal || touched.cvv}
          onFocus={() => setCvvFocus(true)}
          onBlur={() => { setCvvFocus(false); setTouched((t) => ({ ...t, cvv: true })); }}
          inputMode="numeric"
          placeholder={cvvLength(number) === 4 ? '••••' : '•••'}
          maxLength={4}
          testId="card-cvv"
          mono
        />
      </div>

      {/* Cuotas (solo crédito) */}
      {type === 'credito' && (
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1" id="card-installments-label">Cuotas</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="card-installments-label">
            {CARD_INSTALLMENTS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={installments === n}
                onClick={() => setInstallments(n)}
                className={`min-w-12 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${installments === n ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-white text-[#102B50] border-[#E9E9EC]'}`}
                data-testid={`card-installments-${n}`}
              >
                {n === 1 ? 'Sin cuotas' : `${n} cuotas`}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-gray-500" data-testid="card-installment-amount">
            {installments === 1
              ? `Un solo pago de ${formatSoles(totalCents)}.`
              : `${installments} cuotas de ≈ ${formatSoles(installmentCents(totalCents, installments))}, sin intereses.`}
          </p>
        </div>
      )}

      {notice && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-start gap-1.5" role="alert" data-testid="card-notice">
          <XCircle className="w-4 h-4 flex-shrink-0" /> {notice}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={fillTestData}
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#102B50]/25 bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:bg-[#102B50] hover:text-white transition-colors cursor-pointer"
          data-testid="test-data-card-use"
        >
          Completar con datos de prueba
        </button>
      </div>
    </div>
  );
};
