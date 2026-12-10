/** MIRIZ C1.3 · Selector de método de pago (3 métodos: Yape, Plin y Tarjeta). */
import React from 'react';
import { CreditCard, Smartphone } from 'lucide-react';
import { PAYMENT_METHODS, type PaymentMethodOption } from '../../config/commerce';
import type { PaymentMethodId } from '../../types/index';
import { WALLET_ACCENT } from './PaymentInstructions';

const METHOD_ICON: Record<PaymentMethodOption['kind'], React.FC<{ className?: string }>> = {
  billetera: Smartphone,
  tarjeta: CreditCard
};

export const PaymentMethodPicker: React.FC<{ value: PaymentMethodId; onChange: (m: PaymentMethodId) => void }> = ({ value, onChange }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Método de pago">
    {PAYMENT_METHODS.map((m) => {
      const Icon = METHOD_ICON[m.kind];
      const active = value === m.id;
      return (
        <label
          key={m.id}
          className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#102B50]/30 ${
            m.kind === 'tarjeta' ? 'sm:col-span-2' : ''
          } ${
            active ? 'border-[#102B50] bg-[#FAF8F5] ring-1 ring-[#102B50]' : 'border-gray-200 hover:border-gray-300 bg-white'
          }`}
          data-testid={`method-${m.id}`}
        >
          <input type="radio" name="payment" className="sr-only" checked={active} onChange={() => onChange(m.id)} />
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${active ? 'bg-[#102B50] text-white' : 'bg-[#FAF8F5] text-[#102B50]'}`}
            style={m.kind === 'billetera' && active ? { backgroundColor: WALLET_ACCENT[m.id] } : undefined}
          >
            <Icon className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#102B50] leading-tight">{m.label}</span>
            <span className="block text-[11px] text-gray-500 leading-tight mt-0.5">{m.hint}</span>
          </span>
          <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${active ? 'border-[#102B50] bg-[#102B50] shadow-[inset_0_0_0_2px_#fff]' : 'border-gray-300'}`} aria-hidden="true" />
        </label>
      );
    })}
  </div>
);
