/**
 * MIRIZ C1.3.1 · Yape y Plin.
 * - Formulario directo (sin pestañas ni QR): celular (9 dígitos, empieza con 9) y código de 6 dígitos
 *   (Yape: aprobación · Plin: banco + autorización).
 * - Se acepta cualquier valor con ese formato; no hay conexión con Yape, Plin ni bancos.
 * Los valores escritos viven solo en este componente: al cambiar de método se borran y nunca se guardan.
 */
import React, { useEffect, useState } from 'react';
import { DEMO_TEST_DATA, PLIN_BANKS, formatSoles } from '../../config/commerce';
import { CodeBoxes, DemoField } from './DemoFields';
import { WALLET_ACCENT } from './PaymentInstructions';
import { checkCode, checkPhone, formatPhone, onlyDigits } from './paymentDemo';

export interface WalletState {
  ready: boolean;
  bank: string | null;
}

interface Props {
  method: 'yape' | 'plin';
  totalCents: number;
  /** El padre pide mostrar todos los mensajes (se intentó confirmar con datos incompletos). */
  reveal: boolean;
  onState: (s: WalletState) => void;
}

export const WalletPayment: React.FC<Props> = ({ method, totalCents, reveal, onState }) => {
  const isYape = method === 'yape';
  const accent = WALLET_ACCENT[method];
  const [bank, setBank] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState({ phone: false, code: false, bank: false });

  const CODE_LENGTH = 6;
  const codeWhat = isYape ? 'código de aprobación' : 'código de autorización';
  const phoneCheck = checkPhone(phone);
  const codeCheck = checkCode(code, CODE_LENGTH, codeWhat);
  const bankOk = isYape || Boolean(bank);
  const ready = phoneCheck.state === 'valid' && codeCheck.state === 'valid' && bankOk;

  useEffect(() => {
    onState({ ready, bank });
  }, [ready, bank, onState]);

  const onCode = (raw: string) => setCode(onlyDigits(raw).slice(0, CODE_LENGTH));

  const useTestData = () => {
    setPhone(DEMO_TEST_DATA.phone);
    setCode(DEMO_TEST_DATA.approvalCode);
    if (!isYape) setBank((prev) => prev || PLIN_BANKS[0]);
    setTouched({ phone: true, code: true, bank: true });
  };

  return (
    <div className="space-y-4" data-testid={`wallet-${method}`}>
      <div className="space-y-4">
        {!isYape && (
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1" id="plin-bank-label">Elige tu banco</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="plin-bank-label">
              {PLIN_BANKS.map((b) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={bank === b}
                  onClick={() => { setBank(b); setTouched((t) => ({ ...t, bank: true })); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    bank === b ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-white text-[#102B50] border-[#E9E9EC] hover:border-gray-300'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
            {!bank && (reveal || touched.bank) && (
              <p className="mt-1 text-[11px] text-red-700" role="alert" data-field-state="empty">Elige tu banco.</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <DemoField
            label={isYape ? 'Celular de Yape' : 'Celular de Plin'}
            value={formatPhone(phone)}
            onChange={(raw) => setPhone(onlyDigits(raw).slice(0, 9))}
            check={phoneCheck}
            reveal={reveal || touched.phone}
            onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
            inputMode="numeric"
            placeholder="9XX XXX XXX"
            maxLength={11}
            testId={`${method}-phone`}
            mono
          />
          <CodeBoxes
            label={isYape ? 'Código de aprobación' : 'Código de autorización'}
            length={CODE_LENGTH}
            value={code}
            onChange={onCode}
            check={codeCheck}
            reveal={reveal || touched.code}
            onBlur={() => setTouched((t) => ({ ...t, code: true }))}
            testId={`${method}-code`}
          />
        </div>

        <div className="flex items-center justify-between text-xs rounded-lg px-3 py-2 border border-[#E9E9EC]">
          <span className="text-gray-500 inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accent }} /> Total a pagar
          </span>
          <b className="font-mono text-[#102B50]">{formatSoles(totalCents)}</b>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={useTestData}
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#102B50]/25 bg-[#FAF8F5] text-xs font-semibold text-[#102B50] hover:bg-[#102B50] hover:text-white transition-colors cursor-pointer"
            data-testid={`test-data-${method}-use`}
          >
            Completar con datos de prueba
          </button>
        </div>
      </div>
    </div>
  );
};
