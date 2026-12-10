/**
 * MIRIZ C1.3.1 · Transferencia bancaria.
 * - Antes de confirmar: vista previa de la ficha (cuentas inutilizables, con un solo distintivo) y pasos.
 * - Después de crear el pedido: ficha con la referencia, botones «Copiar» y el campo «Número de operación»
 *   (4 a 20 letras, números o guiones). Lo escrito NO se guarda (las reglas C1 no lo permiten).
 */
import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { DEMO_TEST_DATA } from '../../config/commerce';
import { DemoField, TestDataBox } from './DemoFields';
import { BankDetails, TransferSteps } from './PaymentInstructions';
import { checkOperation, normalizeOperation } from './paymentDemo';

export const TransferPreview: React.FC<{ totalCents: number }> = ({ totalCents }) => (
  <div className="space-y-3" data-testid="transfer-preview">
    <BankDetails totalCents={totalCents} />
    <TransferSteps totalCents={totalCents} />
  </div>
);

export const TransferCompletion: React.FC<{ totalCents: number; code: string }> = ({ totalCents, code }) => {
  const [op, setOp] = useState('');
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState<'form' | 'informed' | 'later'>('form');
  const check = checkOperation(op);

  const inform = () => {
    setTried(true);
    if (check.state !== 'valid') return;
    setOp(''); // no se conserva
    setStatus('informed');
  };

  return (
    <div className="space-y-4" data-testid="transfer-completion">
      <BankDetails totalCents={totalCents} code={code} />
      <TransferSteps totalCents={totalCents} code={code} />

      {status === 'form' && (
        <div className="rounded-xl border border-[#E9E9EC] p-3 space-y-3" data-testid="operation-form">
          <span className="block text-sm font-semibold text-[#102B50]">Informa tu número de operación</span>
          <DemoField
            label="Número de operación"
            value={op}
            onChange={(raw) => setOp(normalizeOperation(raw))}
            check={check}
            reveal={touched || tried}
            onBlur={() => setTouched(true)}
            placeholder="Ej.: 00123456"
            maxLength={20}
            testId="operation-number"
            mono
          />
          <TestDataBox
            testId="test-data-operation"
            hint="Puedes usar cualquier número de 4 a 20 letras o números."
            items={[{ label: 'Número de operación', value: DEMO_TEST_DATA.operationNumber }]}
            onUseAll={() => setOp(DEMO_TEST_DATA.operationNumber)}
            useAllLabel="Usar número de prueba"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={inform}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider bg-[#102B50] text-white cursor-pointer disabled:opacity-50"
              data-testid="operation-submit"
            >
              Informar número de operación
            </button>
            <button
              type="button"
              onClick={() => { setOp(''); setStatus('later'); }}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border border-[#E9E9EC] text-[#102B50] cursor-pointer"
              data-testid="operation-later"
            >
              Lo haré después
            </button>
          </div>
        </div>
      )}

      {status === 'informed' && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5 flex items-start gap-2" role="status" data-testid="operation-informed">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>¡Gracias! Registramos tu número de operación (demostración: no se verifica ningún pago real).</span>
        </p>
      )}
      {status === 'later' && (
        <p className="text-xs text-gray-600 bg-[#FAF8F5] border border-[#E9E9EC] rounded-lg px-3 py-2.5" role="status" data-testid="operation-later-note">
          Tu pedido ya está confirmado. Puedes seguir su estado en Mi cuenta → Mis pedidos.
        </p>
      )}
    </div>
  );
};
